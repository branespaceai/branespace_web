/** Render a production Workers config from public deployment coordinates. */
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const idOrigin = 'https://id.branespace.ai';
const registryOrigin = 'https://registry.branespace.ai';
const sender = 'noreply@branespace.ai';
const sourceConfig = {
  site: 'apps/site/wrangler.jsonc',
  docs: 'apps/docs/wrangler.jsonc',
  registry: 'apps/registry/wrangler.jsonc',
  id: 'apps/id/infra/cloudflareWorkers/wrangler.jsonc',
  signer: 'apps/registry/workflows/release-signer.staging.jsonc',
};

function publicValue(values, key, pattern) {
  const value = values[key];
  assert.ok(typeof value === 'string' && pattern.test(value), `Missing or invalid production ${key}.`);
  return value;
}

export async function productionConfig(app, values) {
  assert.ok(Object.hasOwn(sourceConfig, app), 'Choose site, docs, id, registry or signer.');
  const source = JSON.parse(await readFile(resolve(root, sourceConfig[app]), 'utf8'));
  const config = {
    name: app === 'signer' ? 'branespace-registry-signer' : source.name,
    account_id: publicValue(values, 'CLOUDFLARE_ACCOUNT_ID', /^[a-f0-9]{32}$/),
    compatibility_date: source.compatibility_date,
    workers_dev: false,
    preview_urls: false,
    routes: app === 'signer' ? [] : [{ pattern: app === 'site' ? 'branespace.ai' : app + '.branespace.ai', custom_domain: true }],
    keep_vars: true,
  };
  const publicVars = {};
  if (app === 'docs' || app === 'site') {
    config.assets = { ...source.assets, directory: resolve(root, 'apps', app, 'dist') };
    if (app === 'docs') delete config.assets.binding;
    if (app === 'site') {
      config.main = resolve(root, 'apps/site/src/worker/index.ts');
      config.rules = source.rules;
      Object.assign(publicVars, { SITE_MODE: 'live', APPLICATION_RELEASE_CHANNEL: 'production' });
      config.r2_buckets = [{ binding: 'APPLICATION_RELEASES', bucket_name: 'branespace-app-releases' }];
      // Explicit package publication supplies the download map and current release independently.
    }
  } else {
    const identity = app === 'id';
    const dbKey = identity ? 'ID_D1_ID' : 'REGISTRY_D1_ID';
    const database_id = publicValue(values, dbKey, /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
    const registry = JSON.parse(await readFile(resolve(root, sourceConfig.registry), 'utf8'));
    const id = JSON.parse(await readFile(resolve(root, sourceConfig.id), 'utf8'));
    const staging = registry.env.staging;
    assert.ok(![staging, id.env.staging].some(stage => stage.d1_databases.some(db => db.database_id === database_id)),
      'A production database must be distinct from the staging databases.');
    assert.ok(!values.ID_D1_ID || !values.REGISTRY_D1_ID || values.ID_D1_ID !== values.REGISTRY_D1_ID,
      'Identity and Registry require separate databases.');
    config.d1_databases = [{ binding: identity ? 'ID_DB' : 'REGISTRY_DB', database_id,
      database_name: identity ? 'branespace-id' : 'branespace-registry',
      migrations_dir: resolve(root, identity ? 'apps/id/migrations/d1' : 'apps/registry/migrations') }];
    if (identity) {
      config.main = resolve(root, 'apps/id/dist/worker/index.mjs');
      config.assets = { ...source.assets, directory: resolve(root, 'apps/id/dist/assets') };
      config.compatibility_flags = ['nodejs_compat'];
      Object.assign(publicVars, { ID_ISSUER: idOrigin, ID_ENROLLMENT: 'enabled' });
    } else {
      const fingerprint = publicValue(values, 'REGISTRY_TUF_ROOT_SHA256', /^[a-f0-9]{64}$/);
      assert.notEqual(fingerprint, staging.vars.REGISTRY_TUF_ROOT_SHA256, 'Use the production Registry root.');
      Object.assign(publicVars, { REGISTRY_ID: 'ai.branespace.registry.official', REGISTRY_TUF_ROOT_SHA256: fingerprint });
      config.r2_buckets = [
        { binding: 'PLUGIN_PACKAGES', bucket_name: 'branespace-registry-packages' },
        { binding: 'PLUGIN_QUARANTINE', bucket_name: 'branespace-registry-quarantine' },
      ];
      if (app === 'signer') {
        config.main = resolve(root, 'apps/registry/src/contributors/signer/index.ts');
        publicVars.REGISTRY_SIGNER = 'enabled';
        config.triggers = source.triggers;
      } else {
        config.main = resolve(root, 'apps/registry/dist/branespace_official_registry/index.js');
        config.assets = { ...source.assets, directory: resolve(root, 'apps/registry/dist/client') };
        config.compatibility_flags = ['global_fetch_strictly_public'];
        config.triggers = { crons: ['*/5 * * * *'] };
        const client = publicValue(values, 'REGISTRY_ID_CLIENT_ID', /^[A-Za-z0-9_.-]{1,128}$/);
        assert.notEqual(client, staging.vars.REGISTRY_ID_CLIENT_ID, 'Use the production OIDC client.');
        Object.assign(publicVars, { REGISTRY_NAME: 'Official Branespace Registry', REGISTRY_ORIGIN: registryOrigin,
          DEFAULT_LOCAL_BRANESPACE_URL: 'http://127.0.0.1:47371', REGISTRY_ID_ISSUER: idOrigin,
          REGISTRY_ID_CLIENT_ID: client, REGISTRY_CONTRIBUTORS: 'enabled', REGISTRY_EMAIL: 'enabled',
          REGISTRY_ID_EMAIL_SCOPE: 'enabled' });
      }
    }
    if (identity || app === 'registry') {
      publicVars.MAIL_FROM = sender;
      config.send_email = [{ name: 'EMAIL', allowed_sender_addresses: [sender] }];
    }
  }
  config.vars = publicVars;
  return config;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [app, output] = process.argv.slice(2);
  assert.ok(output && process.argv.length === 4, 'Usage: node tools/production/config.mjs APP NEW_CONFIG_PATH');
  const config = await productionConfig(app, process.env);
  await writeFile(output, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
}
