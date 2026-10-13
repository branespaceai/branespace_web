import { strict as assert } from 'node:assert';
import { createServer, request as httpsRequest, type Server } from 'node:https';
import { execFileSync } from 'node:child_process';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { toNodeHandler } from 'better-auth/node';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { build } from 'esbuild';
import {
  identityOptions,
  createIdentity,
  type IdentityConfiguration,
} from '../../id/src/auth/config.ts';
import { identityHandler } from '../../id/src/http/handler.ts';
import { registerClient } from '../../id/src/auth/client-registration.ts';

const workspaceRoot = fileURLToPath(new URL('../../../', import.meta.url));
process.chdir(workspaceRoot);

export const registryOrigin = 'https://registry.example.invalid';
export const issuer = 'https://id.example.invalid';
export const coreResource = 'https://workspace.example.invalid';
export const account = {
  name: 'Registry Proof',
  email: 'registry-proof@example.invalid',
  password: randomBytes(32).toString('base64url'),
};

export async function fixture(kind: 'node' | 'worker', contributors = false, emailScope = false) {
  const directory = await mkdtemp(join(tmpdir(), 'registry-identity-'));
  const cleanup: Array<() => Promise<unknown>> = [];
  const close = async () => {
    for (const action of cleanup.reverse()) await action();
    await rm(directory, { recursive: true, force: true });
  };
  try {
    const keyPath = join(directory, 'key.pem');
    const certPath = join(directory, 'cert.pem');
    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-days',
        '1',
        '-subj',
        '/CN=id.example.invalid',
        '-addext',
        'subjectAltName=DNS:id.example.invalid,DNS:registry.example.invalid',
        '-keyout',
        keyPath,
        '-out',
        certPath,
      ],
      { stdio: 'ignore' },
    );
    const key = await readFile(keyPath, 'utf8');
    const cert = await readFile(certPath, 'utf8');
    const endpoints = new Map<string, number>();
    // Real HTTPS sockets, certificate chain and DNS SAN validation, with local routing only.
    const transport: typeof fetch = async (input, init = {}) => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      const port = endpoints.get(url.hostname);
      assert(port, 'Unexpected external request');
      const headers = new Headers(init.headers);
      headers.set('host', url.host);
      const body = init.body instanceof URLSearchParams ? init.body.toString() : init.body;
      return new Promise((resolve, reject) => {
        const request = httpsRequest(
          {
            hostname: '127.0.0.1',
            servername: url.hostname,
            port,
            ca: cert,
            rejectUnauthorized: true,
            agent: false,
            path: url.pathname + url.search,
            method: init.method ?? 'GET',
            headers: Object.fromEntries(headers),
          },
          (response) => {
            const chunks: Buffer[] = [];
            response.on('data', (chunk) => chunks.push(chunk));
            response.on('end', () => {
              const responseHeaders = new Headers();
              for (let i = 0; i < response.rawHeaders.length; i += 2)
                responseHeaders.append(response.rawHeaders[i]!, response.rawHeaders[i + 1]!);
              resolve(
                new Response(Buffer.concat(chunks), {
                  status: response.statusCode!,
                  headers: responseHeaders,
                }),
              );
            });
          },
        );
        request.on('error', (error) =>
          reject(
            new Error(`Fixture HTTPS request failed: ${url.hostname}${url.pathname}`, {
              cause: error,
            }),
          ),
        );
        request.end(body);
      });
    };
    let nodeServer: Server | undefined;
    let identityWorker: Miniflare | undefined;
    let database: IdentityConfiguration['database'];
    const secret = randomBytes(48).toString('base64url');
    const idConfig = { issuer, secret, coreResource };
    if (kind === 'node') {
      database = new DatabaseSync(join(directory, 'identity.sqlite'));
      const auth = createIdentity({ ...idConfig, database });
      nodeServer = createServer({ key, cert }, toNodeHandler(identityHandler(auth)));
      cleanup.push(async () => {
        nodeServer!.closeAllConnections();
        await new Promise<void>((resolve) => nodeServer!.close(() => resolve()));
        (database as DatabaseSync).close();
      });
      await new Promise<void>((resolve) => nodeServer!.listen(0, '127.0.0.1', resolve));
      const address = nodeServer.address();
      assert(address && typeof address === 'object');
      endpoints.set('id.example.invalid', address.port);
    } else {
      await build({
        absWorkingDir: workspaceRoot,
        entryPoints: ['apps/id/src/runtimes/cloudflareWorkers/worker.ts'],
        outfile: join(directory, 'id.mjs'),
        bundle: true,
        platform: 'neutral',
        conditions: ['workerd', 'worker', 'browser'],
        target: 'es2023',
        format: 'esm',
        external: ['node:*', 'cloudflare:*'],
      });
      identityWorker = new Miniflare(
        convertV4MiniflareOptions({
          modules: true,
          script: await readFile(join(directory, 'id.mjs'), 'utf8'),
          compatibilityDate: '2026-08-05',
          compatibilityFlags: ['nodejs_compat'],
          https: true,
          httpsKey: key,
          httpsCert: cert,
          port: 0,
          d1Databases: ['ID_DB'],
          bindings: { ID_ISSUER: issuer, ID_SECRET: secret, ID_CORE_RESOURCE: coreResource },
          telemetry: { enabled: false },
        }),
      );
      cleanup.push(() => identityWorker!.dispose());
      endpoints.set('id.example.invalid', Number((await identityWorker.ready).port));
      database = (await identityWorker.getD1Database('ID_DB')) as IdentityConfiguration['database'];
    }
    const config = { ...idConfig, database };
    const operator = betterAuth(identityOptions(config, true));
    await (await getMigrations(identityOptions(config, true))).runMigrations();
    const user = await operator.api.signUpEmail({ body: account });
    const session = await operator.api.signInEmail({ body: account, returnHeaders: true });
    const headers = new Headers({
      cookie: session.headers
        .getSetCookie()
        .map((value) => value.split(';')[0])
        .join('; '),
    });
    const client = await registerClient(operator, headers, config, {
      client_name: 'Registry',
      redirect_uris: [`${registryOrigin}/api/account/callback`],
      contact_email: emailScope,
    });
    assert.equal(client.scope, emailScope ? 'openid email' : 'openid');
    assert.equal(client.token_endpoint_auth_method, 'client_secret_post');
    assert(client.client_secret);
    assert.equal(
      (await operator.api.adminListOAuthResources({ headers })).length,
      0,
      'Identity client creates no Core resource',
    );
    const coreClient = await registerClient(operator, headers, config, {
      client_name: 'Core',
      purpose: 'core',
      redirect_uris: ['http://127.0.0.1:49152/callback'],
    });
    assert.equal(coreClient.application_type, 'native');
    assert.equal(coreClient.token_endpoint_auth_method, 'none');
    assert.equal(coreClient.scope, 'openid branespace:connect');
    assert.equal(coreClient.client_secret, undefined);
    assert.equal((await operator.api.adminListOAuthResources({ headers })).length, 1);
    await operator.api.signOut({ headers });
    await build({
      absWorkingDir: workspaceRoot,
      entryPoints: ['apps/registry/src/worker/index.ts'],
      outfile: join(directory, 'registry.mjs'),
      bundle: true,
      platform: 'neutral',
      conditions: ['workerd', 'worker', 'browser'],
      target: 'es2023',
      format: 'esm',
    });
    const faults = {
      unavailable: false,
      issuerMismatch: false,
      badSignature: false,
      userinfoMismatch: false,
    };
    const sourceResponses = new Map<string, Uint8Array>();
    const options = convertV4MiniflareOptions({
      modules: true,
      script: await readFile(join(directory, 'registry.mjs'), 'utf8'),
      compatibilityDate: '2026-08-05',
      compatibilityFlags: ['nodejs_compat'],
      https: true,
      httpsKey: key,
      httpsCert: cert,
      port: 0,
      d1Databases: ['REGISTRY_DB'],
      r2Buckets: ['PLUGIN_PACKAGES', 'PLUGIN_QUARANTINE'],
      resourcePersistencePath: join(directory, 'registry-state'),
      bindings: {
        REGISTRY_ID: 'ai.branespace.registry.proof',
        REGISTRY_NAME: 'Proof',
        REGISTRY_ORIGIN: registryOrigin,
        REGISTRY_ID_ISSUER: issuer,
        REGISTRY_ID_CLIENT_ID: client.client_id,
        REGISTRY_ID_CLIENT_SECRET: client.client_secret,
        ...(contributors ? { REGISTRY_CONTRIBUTORS: 'enabled' } : {}),
        ...(emailScope ? { REGISTRY_ID_EMAIL_SCOPE: 'enabled' } : {}),
      },
      outboundService: async (request: Request) => {
        if (sourceResponses.has(request.url)) return new Response(sourceResponses.get(request.url));
        if (new URL(request.url).hostname !== 'id.example.invalid')
          return new Response(null, { status: 503 });
        if (faults.unavailable)
          return new Response('private-provider-error-sentinel', { status: 503 });
        const response = await transport(request.url, {
          method: request.method,
          headers: request.headers,
          body: request.method === 'POST' ? await request.text() : undefined,
        });
        if (
          (faults.issuerMismatch && request.url.endsWith('/.well-known/openid-configuration')) ||
          (faults.badSignature && request.url.endsWith('/api/auth/oauth2/token')) ||
          (faults.userinfoMismatch && request.url.endsWith('/api/auth/oauth2/userinfo'))
        ) {
          const body = await response.json();
          if (faults.userinfoMismatch && request.url.endsWith('/api/auth/oauth2/userinfo'))
            body.sub = 'wrong-subject';
          if (faults.issuerMismatch) body.issuer = 'https://different-issuer.example.invalid';
          if (faults.badSignature && body.id_token) {
            const parts = body.id_token.split('.');
            parts[2] = (parts[2][0] === 'A' ? 'B' : 'A') + parts[2].slice(1);
            body.id_token = parts.join('.');
          }
          return Response.json(body);
        }
        return response;
      },
      telemetry: { enabled: false },
    });
    let registry = new Miniflare(options);
    cleanup.push(() => registry.dispose());
    endpoints.set('registry.example.invalid', Number((await registry.ready).port));
    const registryDb = await registry.getD1Database('REGISTRY_DB');
    const migrations = contributors
      ? [
          '0001_initial',
          '0003_manifest_integrity',
          '0004_quarantine_prototype_catalog',
          '0005_registry_identity',
          '0006_authenticated_publication',
          '0007_contributor_submissions',
          '0008_registry_email',
        ]
      : ['0005_registry_identity'];
    for (const migration of migrations)
      await registryDb.exec(
        (await readFile(`apps/registry/migrations/${migration}.sql`, 'utf8'))
          .split('\n')
          .filter((line) => !line.startsWith('--'))
          .join(' '),
      );
    if (contributors)
      await registryDb.exec(
        'CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT NOT NULL)',
      );
    return {
      transport,
      faults,
      registryDb,
      sourceResponses,
      packages: await registry.getR2Bucket('PLUGIN_PACKAGES'),
      quarantine: await registry.getR2Bucket('PLUGIN_QUARANTINE'),
      userId: user.user.id,
      clientId: client.client_id,
      config,
      operator,
      async restart() {
        await registry.dispose();
        registry = new Miniflare(options);
        endpoints.set('registry.example.invalid', Number((await registry.ready).port));
        return {
          registryDb: await registry.getD1Database('REGISTRY_DB'),
          packages: await registry.getR2Bucket('PLUGIN_PACKAGES'),
          quarantine: await registry.getR2Bucket('PLUGIN_QUARANTINE'),
        };
      },
      close,
    };
  } catch (error) {
    await close();
    throw error;
  }
}

export class Browser {
  readonly cookies = new Map<string, Map<string, string>>();
  readonly transport: typeof fetch;
  constructor(transport: typeof fetch) {
    this.transport = transport;
  }
  async request(url: string, init: RequestInit = {}) {
    const origin = new URL(url).origin;
    const headers = new Headers(init.headers);
    const jar = this.cookies.get(origin) ?? new Map<string, string>();
    if (jar.size)
      headers.set('cookie', Array.from(jar, ([key, value]) => `${key}=${value}`).join('; '));
    const response = await this.transport(url, { ...init, headers });
    for (const value of response.headers.getSetCookie()) {
      const pair = value.split(';')[0]!;
      const equal = pair.indexOf('=');
      if (value.includes('Max-Age=0')) jar.delete(pair.slice(0, equal));
      else jar.set(pair.slice(0, equal), pair.slice(equal + 1));
    }
    this.cookies.set(origin, jar);
    return response;
  }
  async login(credentials = account, scope = 'openid') {
    const start = await this.request(`${registryOrigin}/api/account/login`, {
      method: 'POST',
      headers: { origin: registryOrigin },
    });
    assert.equal(start.status, 303);
    const authorization = start.headers.get('location')!;
    assert.equal(new URL(authorization).searchParams.get('scope'), scope);
    assert.equal(new URL(authorization).searchParams.has('resource'), false);
    let response = await this.request(authorization);
    let target = new URL(
      response.status === 302 ? response.headers.get('location')! : (await response.json()).url,
      issuer,
    );
    if (target.pathname === '/sign-in') {
      response = await this.request(`${issuer}/api/auth/sign-in/email`, {
        method: 'POST',
        headers: { origin: issuer, 'content-type': 'application/json' },
        body: JSON.stringify({ ...credentials, oauth_query: target.search.slice(1) }),
      });
      assert.equal(response.status, 200);
      target = new URL((await response.json()).url, issuer);
    }
    if (target.pathname === '/consent') {
      response = await this.request(`${issuer}/api/auth/oauth2/consent`, {
        method: 'POST',
        headers: { origin: issuer, 'content-type': 'application/json' },
        body: JSON.stringify({ accept: true, oauth_query: target.search.slice(1) }),
      });
      assert.equal(response.status, 200);
      target = new URL((await response.json()).url, issuer);
    }
    assert.equal(target.origin + target.pathname, `${registryOrigin}/api/account/callback`);
    assert.equal(target.searchParams.get('error'), null);
    return target.href;
  }
}
