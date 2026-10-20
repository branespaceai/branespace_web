/** Fixed existing staging resources. No production or release-signing target. */
import assert from 'node:assert/strict';

export const ACCOUNT = 'ac41b93d510977ab50ab06e6d28535ce';
export const APPS = ['site', 'docs', 'registry', 'id'];
export const origin = app => `https://branespace-${app}-staging.ivansivak.workers.dev`;
export const buildEnvironment = {
  VITE_BRANESPACE_SITE_ORIGIN: origin('site'),
  VITE_BRANESPACE_DOCS_ORIGIN: origin('docs'),
  VITE_BRANESPACE_REGISTRY_ORIGIN: origin('registry'),
  CLOUDFLARE_ENV: 'staging',
  CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
  CLOUDFLARE_CF_FETCH_ENABLED: 'false',
  WRANGLER_SEND_METRICS: 'false', WRANGLER_WRITE_LOGS: 'false', CI: 'true',
};
const definitions = {
  site: {
    config: 'apps/site/wrangler.jsonc', main: 'apps/site/src/worker/index.ts', assets: 'apps/site/dist',
    vars: { SITE_MODE: 'live', APPLICATION_RELEASE_CHANNEL: 'staging' },
    r2_buckets: [{ binding: 'APPLICATION_RELEASES', bucket_name: 'branespace-app-releases-staging' }],
    rules: [{ type: 'Text', globs: ['**/coming-soon.html'], fallthrough: false }],
    assetsPolicy: { binding: 'ASSETS', not_found_handling: 'none', run_worker_first: true },
  },
  docs: {
    config: 'apps/docs/wrangler.jsonc', assets: 'apps/docs/dist', vars: {},
    assetsPolicy: { not_found_handling: 'single-page-application' },
  },
  registry: {
    config: 'apps/registry/wrangler.jsonc',
    generated: 'apps/registry/dist/branespace_official_registry/wrangler.json',
    main: 'apps/registry/dist/branespace_official_registry/index.js', assets: 'apps/registry/dist/client',
    vars: {
      REGISTRY_ID: 'ai.branespace.registry.staging', REGISTRY_NAME: 'Branespace staging Registry',
      REGISTRY_ORIGIN: origin('registry'), DEFAULT_LOCAL_BRANESPACE_URL: 'http://127.0.0.1:47371',
      REGISTRY_ID_ISSUER: origin('id'), REGISTRY_ID_CLIENT_ID: 'KdWyMbrvgpbFxOFfUTghfNTEYBKWPeSH',
      REGISTRY_TUF_ROOT_SHA256: 'c6abdbd71de3a47b4f57270a2f941e88a306ef3e67e94dc3e07b72aaba5eb140',
      REGISTRY_CONTRIBUTORS: 'enabled', MAIL_FROM: 'noreply@branespace.ai',
      REGISTRY_EMAIL: 'enabled', REGISTRY_ID_EMAIL_SCOPE: 'enabled',
    },
    d1_databases: [{ binding: 'REGISTRY_DB', database_name: 'branespace-registry-staging',
      database_id: '311df6e2-affa-4a6c-ba1a-848b5710e182' }],
    r2_buckets: [
      { binding: 'PLUGIN_PACKAGES', bucket_name: 'branespace-registry-packages-staging' },
      { binding: 'PLUGIN_QUARANTINE', bucket_name: 'branespace-registry-quarantine-staging' },
    ],
    compatibility_flags: ['global_fetch_strictly_public'], triggers: { crons: ['*/5 * * * *'] },
    assetsPolicy: { binding: 'ASSETS', not_found_handling: 'single-page-application',
      run_worker_first: ['/api/*', '/.well-known/*', '/plugins/*', '/publishers/*'] },
  },
  id: {
    config: 'apps/id/infra/cloudflareWorkers/wrangler.jsonc',
    main: 'apps/id/dist/worker/index.mjs', assets: 'apps/id/dist/assets',
    vars: { ID_ISSUER: origin('id'), MAIL_FROM: 'noreply@branespace.ai', ID_ENROLLMENT: 'enabled' },
    d1_databases: [{ binding: 'ID_DB', database_name: 'branespace-id-staging',
      database_id: '5190f168-1726-4818-b819-b2e1521315ce' }],
    compatibility_flags: ['nodejs_compat'],
    assetsPolicy: { binding: 'ASSETS', run_worker_first: true, not_found_handling: 'single-page-application' },
  },
};

export function target(app) {
  assert.ok(APPS.includes(app), 'Choose site, docs, registry or id.');
  return structuredClone(definitions[app]);
}

export function configuration(app, assetsDirectory, main) {
  const t = target(app);
  const config = {
    name: `branespace-${app}-staging`, account_id: ACCOUNT, compatibility_date: '2026-08-05',
    workers_dev: true, preview_urls: false, routes: [], keep_vars: true,
    assets: { ...t.assetsPolicy, directory: assetsDirectory }, vars: t.vars,
  };
  for (const field of ['r2_buckets', 'd1_databases', 'compatibility_flags', 'triggers', 'rules']) {
    if (t[field]) config[field] = t[field];
  }
  if (app === 'id' || app === 'registry') {
    config.send_email = [{ name: 'EMAIL', allowed_sender_addresses: ['noreply@branespace.ai'] }];
  }
  if (main) config.main = main;
  return config;
}

export function validateSource(app, source, generated) {
  const t = target(app);
  const rootFields = ['$schema', 'name', 'main', 'compatibility_date', 'compatibility_flags',
    'assets', 'vars', 'rules', 'env', 'd1_databases', 'r2_buckets'];
  assert.ok(Object.keys(source).every(key => rootFields.includes(key)), 'Unexpected source configuration setting.');
  const stage = source.env?.staging;
  assert.ok(stage, 'Explicit staging configuration is required.');
  const allowed = ['name', 'account_id', 'workers_dev', 'preview_urls', 'routes', 'vars', 'assets',
    'd1_databases', 'r2_buckets', 'compatibility_flags', 'triggers', 'send_email'];
  assert.ok(Object.keys(stage).every(key => allowed.includes(key)), 'Unexpected staging setting.');
  const combined = { ...source, ...stage, vars: stage.vars ?? {},
    assets: stage.assets ?? source.assets };
  const expected = configuration(app, '', '');
  for (const candidate of [combined, ...(generated ? [generated] : [])]) {
    for (const field of ['name', 'account_id', 'workers_dev', 'preview_urls', 'routes', 'compatibility_date']) {
      assert.deepEqual(candidate[field], expected[field], `Unexpected staging ${field}.`);
    }
    for (const field of ['r2_buckets', 'd1_databases', 'compatibility_flags', 'triggers', 'send_email']) {
      const actual = structuredClone(candidate[field] ?? (field === 'triggers' ? { crons: [] } : []));
      if (field === 'd1_databases') for (const db of actual) delete db.migrations_dir;
      assert.deepEqual(actual, expected[field] ?? (field === 'triggers' ? { crons: [] } : []), `Unexpected staging ${field}.`);
    }
    const vars = { ...candidate.vars };
    // This operator-managed catalog must never be copied from the source default.
    if (app === 'site') delete vars.APPLICATION_DOWNLOADS;
    assert.deepEqual(vars, t.vars, 'Unexpected staging variables.');
    const assets = { ...candidate.assets }; delete assets.directory;
    assert.deepEqual(assets, t.assetsPolicy, 'Unexpected staging asset policy.');
  }
  return t;
}
