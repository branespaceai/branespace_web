import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { toNodeHandler } from 'better-auth/node';
import { createIdentity } from '../../auth/config.ts';
import { identityHandler } from '../../http/handler.ts';
import { nodeConfiguration } from './environment.ts';

import { maintenanceResponse } from '../../http/maintenance.ts';

async function main() {
  if (process.env.ID_MAINTENANCE !== undefined) {
    const server = createServer(
      toNodeHandler(async () => maintenanceResponse(process.env.ID_MAINTENANCE)!),
    );
    server.listen(Number(process.env.PORT ?? '5182'), process.env.ID_LISTEN_HOST ?? '127.0.0.1');
    for (const signal of ['SIGTERM', 'SIGINT'] as const)
      process.once(signal, () => {
        server.close();
      });
    return;
  }
  const config = await nodeConfiguration();
  const assetsRoot = resolve(process.env.ID_ASSETS_ROOT ?? 'dist/assets');
  const mime: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
  };
  const auth = createIdentity(config);
  try {
    const context = await auth.$context;
    if (!context.checkSchema) throw new Error('ID schema validation is unavailable');
    await context.checkSchema();
  } catch {
    await config.database.end();
    throw new Error('ID initialization failed');
  }
  const handler = identityHandler(auth, async (request) => {
    const pathname = decodeURIComponent(new URL(request.url).pathname);
    if (!['GET', 'HEAD'].includes(request.method))
      return new Response('Method not allowed', { status: 405 });
    const relative = pathname.startsWith('/assets/') ? pathname.slice(1) : 'index.html';
    const path = resolve(assetsRoot, relative);
    if (!path.startsWith(`${assetsRoot}/`)) return new Response('Not found', { status: 404 });
    try {
      return new Response(request.method === 'HEAD' ? null : await readFile(path), {
        headers: { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' },
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
  const nodeHandler = toNodeHandler(async (request) => {
    try {
      return await handler(request);
    } catch {
      return Response.json(
        { error: 'identity_service_unavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  });
  const server = createServer((request, response) => {
    request.headers['x-brane-client-address'] = request.socket.remoteAddress ?? 'unknown';
    nodeHandler(request, response);
  });
  server.listen(Number(process.env.PORT ?? '5182'), process.env.ID_LISTEN_HOST ?? '127.0.0.1');
  for (const signal of ['SIGTERM', 'SIGINT'] as const)
    process.once(signal, () => {
      server.close(() => {
        void config.database.end();
      });
    });
}

void main().catch(() => {
  process.stderr.write('ID startup failed. Check its schema and protected configuration.\n');
  process.exitCode = 1;
});
