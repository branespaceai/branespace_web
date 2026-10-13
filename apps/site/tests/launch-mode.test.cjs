const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { load } = require('./load-typescript.cjs');

const root = path.resolve(__dirname, '..');
const comingSoon = fs.readFileSync(path.join(root, 'src/worker/coming-soon.html'), 'utf8');
const metadata = fs.readFileSync(path.join(root, 'public/oauth/client-metadata.json'), 'utf8');
const worker = load('src/worker/index.ts', {
  Request, Response,
  require(name) {
    assert.equal(name, './coming-soon.html');
    return { default: comingSoon };
  },
}).default;

function environment(mode) {
  const calls = [];
  return {
    calls,
    SITE_MODE: mode,
    ASSETS: {
      async fetch(request) {
        calls.push(request);
        const name = new URL(request.url).pathname;
        const asset = {
          '/': ['<html>Full Branespace site</html>', 'text/html'],
          '/index.html': ['<html>Full Branespace site</html>', 'text/html'],
          '/assets/app.js': ['console.log("Full site");', 'application/javascript'],
          '/oauth/client-metadata.json': [metadata, 'application/json'],
        }[name];
        if (!asset) return new Response('Not found', { status: 404 });
        return new Response(request.method === 'HEAD' ? null : asset[0], {
          headers: { 'Content-Type': asset[1], 'X-Content-Type-Options': 'nosniff' },
        });
      },
    },
  };
}

function page(pathname = '/', method = 'GET') {
  return new Request(`https://branespace.ai${pathname}`, {
    method, headers: { Accept: 'text/html' },
  });
}

test('the holding page preserves the HTML published on 2026-09-11 exactly', () => {
  assert.equal(createHash('sha256').update(comingSoon).digest('hex'),
    '915cccc3c2d49a0b492d86b7416ca36cb6edfe444d84b58602748a9793332215');
});

test('missing, invalid, or coming-soon mode serves only the existing holding page', async () => {
  for (const mode of [undefined, '', 'coming-soon', 'LIVE', 'typo']) {
    const env = environment(mode);
    for (const route of ['/', '/index.html', '/get-started', '/enterprise', '/unknown', '/?SITE_MODE=live']) {
      const response = await worker.fetch(page(route), env);
      assert.equal(response.status, 200);
      assert.equal(await response.text(), comingSoon);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.match(response.headers.get('Content-Security-Policy'), /default-src 'none'/);
    }
    assert.equal(env.calls.length, 0);
  }
});

test('unpublished bundles and sitemap are not served in coming-soon mode', async () => {
  const env = environment('coming-soon');
  for (const route of ['/assets/app.js', '/assets/app.js.map', '/sitemap.xml']) {
    const response = await worker.fetch(new Request(`https://branespace.ai${route}`), env);
    assert.equal(response.status, 404);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
  assert.equal(env.calls.length, 0);
});

test('OAuth metadata stays JSON and keeps the local callbacks in both modes', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const response = await worker.fetch(page('/oauth/client-metadata.json'), environment(mode));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('Content-Type'), 'application/json');
    assert.equal(await response.text(), metadata);
    assert.ok(JSON.parse(metadata).redirect_uris.includes('http://127.0.0.1:8774/api/v1/oauth/callback'));
  }
});

test('operational requests bypass the switch, including methods and navigation headers', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const env = environment(mode);
    for (const route of ['/api', '/api/missing', '/oauth/missing', '/.well-known/missing']) {
      const request = page(route, 'POST');
      const response = await worker.fetch(request, env);
      assert.equal(response.status, 404);
      assert.equal(env.calls.at(-1), request);
      assert.equal(await response.text(), 'Not found');
    }
  }
});

test('live mode serves assets and SPA pages while missing JSON stays a 404', async () => {
  const env = environment('live');
  for (const route of ['/', '/get-started', '/enterprise']) {
    const response = await worker.fetch(page(route), env);
    assert.equal(await response.text(), '<html>Full Branespace site</html>');
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  }
  assert.equal((await worker.fetch(new Request('https://branespace.ai/missing.json'), env)).status, 404);
  assert.equal((await worker.fetch(new Request('https://branespace.ai/assets/app.js'), env)).status, 200);
});

test('HEAD and unsupported document methods have correct responses', async () => {
  for (const mode of ['coming-soon', 'live']) {
    const env = environment(mode);
    const head = await worker.fetch(page('/', 'HEAD'), env);
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    const post = await worker.fetch(page('/', 'POST'), env);
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('Allow'), 'GET, HEAD');
  }
});

test('the same worker switches coming-soon to live and back without changing metadata', async () => {
  const env = environment('coming-soon');
  for (const mode of ['coming-soon', 'live', 'coming-soon']) {
    env.SITE_MODE = mode;
    const response = await worker.fetch(page(), env);
    assert.equal(await response.text(), mode === 'live' ? '<html>Full Branespace site</html>' : comingSoon);
    const identity = await worker.fetch(page('/oauth/client-metadata.json'), env);
    assert.equal(await identity.text(), metadata);
  }
});

test('deployment always runs the worker before assets and has no global SPA fallback', () => {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.jsonc'), 'utf8'));
  assert.equal(config.main, './src/worker/index.ts');
  assert.equal(config.assets.directory, './dist');
  assert.equal(config.assets.run_worker_first, true);
  assert.equal(config.assets.not_found_handling, 'none');
  assert.equal(config.vars.SITE_MODE, 'coming-soon');
});
