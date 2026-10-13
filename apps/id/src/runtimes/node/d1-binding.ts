import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import type { RemoteProxySession } from 'wrangler';
import type { IdentityConfiguration } from '../../auth/config.ts';
import { protectedText } from './operator-files.ts';
import type { D1Target } from './d1-target.ts';

// Explicit inputs only: no Wrangler config discovery, dotenv, extra bindings,
// automatic local fallback, or Cloudflare Request.cf metadata fetch.
export async function openD1(target: D1Target) {
  let proxy: RemoteProxySession | undefined;
  let runtime: Miniflare | undefined;
  async function close() {
    try { await runtime?.dispose(); }
    finally { await proxy?.dispose(); }
  }
  try {
    if (target.mode === 'remote') {
      const apiToken = (await protectedText(target.api_token_file)).trim();
      const { startRemoteProxySession } = await import('wrangler');
      proxy = await startRemoteProxySession({ ID_DB: { type: 'd1', database_id: target.database_id } },
        { auth: { accountId: target.account_id, apiToken: { apiToken } } });
      await proxy.ready;
      if (!proxy.remoteProxyConnectionString) throw new Error('Remote D1 binding unavailable.');
    }
    runtime = new Miniflare(convertV4MiniflareOptions({
      modules: true, script: '', compatibilityDate: '2026-08-05', cf: false,
      telemetry: { enabled: false },
      ...(target.mode === 'local' ? { resourcePersistencePath: target.persistence_path } : {}),
      d1Databases: { ID_DB: proxy
        ? { id: target.database_id, remoteProxyConnectionString: proxy.remoteProxyConnectionString }
        : target.database_id },
    }));
    const database = await runtime.getD1Database('ID_DB');
    return { database: database as IdentityConfiguration['database'], close };
  } catch {
    await close();
    throw new Error('D1 operator binding unavailable.');
  }
}
