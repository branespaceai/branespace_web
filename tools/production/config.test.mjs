import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productionConfig } from './config.mjs';

const publicInputs = {
  CLOUDFLARE_ACCOUNT_ID: 'a'.repeat(32),
  ID_D1_ID: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa',
  REGISTRY_D1_ID: 'bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb',
  REGISTRY_TUF_ROOT_SHA256: 'b'.repeat(64),
  REGISTRY_ID_CLIENT_ID: 'disposable-test-client',
  ID_SECRET: 'must-never-be-forwarded',
};

test('production uses four custom domains and a private signer', async () => {
  for (const app of ['site', 'docs', 'id', 'registry', 'signer']) {
    const config = await productionConfig(app, publicInputs);
    assert.equal(config.workers_dev, false);
    assert.equal(config.preview_urls, false);
    assert.ok(!JSON.stringify(config).includes('must-never-be-forwarded'));
    assert.ok(!JSON.stringify(config).includes('-staging'));
    if (app === 'signer') assert.deepEqual(config.routes, []);
    else assert.deepEqual(config.routes, [{ pattern: app === 'site' ? 'branespace.ai' : app + '.branespace.ai', custom_domain: true }]);
    if (app === 'site') {
      assert.equal(config.vars.SITE_MODE, 'live');
      assert.equal(config.keep_vars, true);
      assert.equal(config.vars.APPLICATION_DOWNLOADS, undefined);
      assert.equal(config.vars.APPLICATION_INSTALL_RELEASE, undefined);
    }
  }
});

test('registry rejects absent public coordinates or reuse of staging identities', async () => {
  for (const values of [{ ...publicInputs, REGISTRY_TUF_ROOT_SHA256: '' },
    { ...publicInputs, ID_D1_ID: publicInputs.REGISTRY_D1_ID },
    { ...publicInputs, REGISTRY_D1_ID: '311df6e2-affa-4a6c-ba1a-848b5710e182' },
    { ...publicInputs, REGISTRY_ID_CLIENT_ID: 'KdWyMbrvgpbFxOFfUTghfNTEYBKWPeSH' }]) {
    await assert.rejects(productionConfig('registry', values));
  }
});
