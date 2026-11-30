import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const compiled = await build({ stdin: { contents: `
  export { publicationRoutes, publish } from './publication';
  export { default as worker } from './index';
  export { RegistryRepository } from './repository';
  export { pluginSlug, resolveLegacyPluginSlug } from './catalog-slugs';
  export { canonical } from './publication_store';
`, resolveDir: root + 'src/worker' }, bundle: true, platform: 'node', format: 'esm', write: false });
const temporary = await mkdtemp(join(tmpdir(), 'branespace-publication-slugs-'));
after(() => rm(temporary, { recursive: true, force: true }));
const bundle = join(temporary, 'fixture.mjs');
await writeFile(bundle, compiled.outputFiles[0].text);
const { publicationRoutes, publish, worker, RegistryRepository, pluginSlug, resolveLegacyPluginSlug, canonical } =
  await import(pathToFileURL(bundle).href);
const migrations = await Promise.all((await readdir(root + 'migrations')).filter(name => name.endsWith('.sql')).sort()
  .map(async name => [name, await readFile(root + 'migrations/' + name, 'utf8')]));
const repair = migrations.find(([name]) => name === '0009_canonical_plugin_slugs.sql')[1];
const digest = value => createHash('sha256').update(value).digest('hex');

function database(t, repaired = true) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE)');
  for (const [name, sql] of migrations) if (repaired || name !== '0009_canonical_plugin_slugs.sql') db.exec(sql);
  const statement = (sql, parameters = []) => ({
    bind: (...values) => statement(sql, values),
    async first() { return db.prepare(sql).get(...parameters) ?? null; },
    async all() { return { success: true, results: db.prepare(sql).all(...parameters) }; },
    async run() { db.prepare(sql).run(...parameters); return { success: true, results: [] }; },
  });
  const binding = { prepare: statement, async batch(statements) {
    db.exec('BEGIN IMMEDIATE');
    try { const result = []; for (const item of statements) result.push(await item.run()); db.exec('COMMIT'); return result; }
    catch (error) { db.exec('ROLLBACK'); throw error; }
  } };
  return { db, binding };
}

function insertPlugin(db, id, slug) {
  const plugin = { ...db.prepare('SELECT * FROM plugins LIMIT 1').get(), id, slug, status: 'published' };
  const insert = (table, row) => db.prepare(`INSERT INTO ${table}(${Object.keys(row)}) VALUES (${Object.keys(row).map(() => '?')})`)
    .run(...Object.values(row));
  insert('plugins', plugin);
  const manifest = canonical({ id, version: plugin.current_version, name: plugin.display_name });
  insert('plugin_versions', { ...db.prepare('SELECT * FROM plugin_versions LIMIT 1').get(),
    plugin_id: id, version: plugin.current_version, channel: plugin.release_channel, status: 'published',
    artifact_sha256: digest(id), manifest_json: manifest, manifest_sha256: digest(manifest) });
  return plugin;
}

// Disposable signatures and objects exercise the real publication handler. The
// package is an inert byte fixture: this test does not claim archive installability.
function candidate(ids, binding, version = '0.1.0') {
  const blobs = new Map();
  const store = raw => { const sha = digest(raw); blobs.set('registry-v1/sha256/' + sha, raw); return sha; };
  const keys = {}, roles = {}, privateKeys = {};
  for (const role of ['root', 'targets', 'snapshot', 'timestamp']) {
    const pair = generateKeyPairSync('ed25519');
    const key = { keytype: 'ed25519', scheme: 'ed25519', keyval: { public: pair.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex') } };
    const id = digest(canonical(key)); keys[id] = key; roles[role] = { keyids: [id], threshold: 1 }; privateKeys[role] = pair.privateKey;
  }
  const envelope = (role, days, body) => {
    const signed = { _type: role, spec_version: '1.0.31', version: 1,
      expires: new Date(Date.now() + days * 86400000).toISOString(), ...body };
    return Buffer.from(canonical({ signed, signatures: [{ keyid: roles[role].keyids[0],
      sig: sign(null, Buffer.from(canonical(signed)), privateKeys[role]).toString('hex') }] }));
  };
  const registryId = 'ai.branespace.registry.test', targets = {}, releases = [];
  const target = (path, raw) => { const sha = store(raw); targets[path] = { length: raw.length, hashes: { sha256: sha } }; return sha; };
  for (const pluginId of ids) {
    const manifest = canonical({ id: pluginId, version, name: 'Disposable plugin' });
    const raw = Buffer.from('inert publication fixture for ' + pluginId);
    const packagePath = 'packages/' + digest(raw) + '.bspkg';
    const packageSha = target(packagePath, raw);
    const release = Buffer.from(canonical({ schemaVersion: 1, profile: 'branespace.registry.package.v1',
      registryId, pluginId, version, name: 'Disposable plugin', manifestSha256: digest(manifest),
      package: { target: packagePath, sha256: packageSha, sizeBytes: raw.length },
      source: { repository: 'https://github.com/branespaceai/branespace_plugins', commit: 'a'.repeat(40), subpath: 'fixture' },
      license: 'AGPL-3.0-only', compatibility: { python: '>=3.14', coreVersion: '>=0.1.0', platforms: ['macos'], architectures: ['arm64'] }, files: [] }));
    releases.push({ releaseSha256: target(`releases/${pluginId}/${version}.json`, release), manifest,
      summary: 'Disposable publication check', description: '', category: 'skills' });
  }
  const rootRaw = envelope('root', 365, { consistent_snapshot: true, keys, roles });
  const targetsRaw = envelope('targets', 89, { targets });
  const ref = raw => ({ version: 1, length: raw.length, hashes: { sha256: digest(raw) } });
  const snapshotRaw = envelope('snapshot', 6, { meta: { 'targets.json': ref(targetsRaw) } });
  const timestampRaw = envelope('timestamp', 0.5, { meta: { 'snapshot.json': ref(snapshotRaw) } });
  const metadata = { root: store(rootRaw), targets: store(targetsRaw), snapshot: store(snapshotRaw), timestamp: store(timestampRaw) };
  const value = { schemaVersion: 1, registryId, generation: 'a'.repeat(32), previousGeneration: '', metadata, releases };
  const env = { REGISTRY_DB: binding, REGISTRY_ID: registryId, REGISTRY_TUF_ROOT_SHA256: metadata.root,
    REGISTRY_NAME: 'Disposable Registry', REGISTRY_ORIGIN: 'https://registry.example.invalid',
    REGISTRY_PUBLICATION_TOKEN: 'disposable-local-publication-test-'.repeat(2),
    PLUGIN_PACKAGES: { async get(key) { const raw = blobs.get(key); return raw ? { body: new Response(raw).body, size: raw.length } : null; } } };
  const requestFor = changes => new Request(env.REGISTRY_ORIGIN + '/api/publisher/v1/releases', { method: 'POST',
    headers: { authorization: 'Bearer ' + env.REGISTRY_PUBLICATION_TOKEN }, body: canonical({ ...value, ...changes }) });
  return { env, request: requestFor({}), requestFor };
}

test('official channel is visible on the public list, detail and version resources', async t => {
  for (const [channel, version] of [['stable', '0.3.47'], ['beta', '0.4.0-beta.2'], ['alpha', '0.4.0-alpha.1']]) {
    const { db, binding } = database(t);
    const id = 'ai.branespace.fixture_release';
    const { env, requestFor } = candidate([id], binding, version);
    const request = requestFor({ releaseChannel: channel });
    const expectedDigest = digest(await request.clone().text());
    const result = await worker.fetch(request, env);
    assert.equal(result.status, 200);
    assert.equal((await result.json()).candidateSha256, expectedDigest);
    assert.equal(db.prepare('SELECT candidate_sha256 FROM registry_publications').get().candidate_sha256, expectedDigest);
    const path = '/api/registry/v1/plugins';
    const read = suffix => worker.fetch(new Request(env.REGISTRY_ORIGIN + path + suffix), env);
    const json = async suffix => { const response = await read(suffix); assert.equal(response.status, 200); return response.json(); };
    assert.equal((await json('')).items.find(item => item.id === id).releaseChannel, channel);
    assert.equal((await json('/' + id)).releaseChannel, channel);
    assert.equal((await json('/' + id + '/versions')).items[0].channel, channel);
    assert.equal((await json('/' + id + '/versions/' + version)).channel, channel);
    db.prepare('UPDATE plugins SET release_channel=? WHERE id=?').run(channel === 'stable' ? 'alpha' : 'stable', id);
    assert.equal((await json('')).items.some(item => item.id === id), false);
    assert.equal((await read('/' + id)).status, 404);
  }
});

test('old candidates keep their channel, and immutable versions cannot be relabeled', async t => {
  for (const initial of [undefined, 'stable']) {
    const { db, binding } = database(t);
    const id = 'ai.branespace.existing';
    const { env, request, requestFor } = candidate([id], binding);
    const channel = initial ?? 'alpha';
    assert.equal((await publicationRoutes(initial ? requestFor({ releaseChannel: initial }) : request, env)).status, 200);
    const next = { previousGeneration: 'a'.repeat(32), generation: 'b'.repeat(32) };
    const changed = channel === 'alpha' ? 'stable' : 'alpha';
    assert.equal((await publicationRoutes(requestFor({ ...next, releaseChannel: changed }), env)).status, 422);
    assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 1);
    assert.equal((await publicationRoutes(requestFor(next), env)).status, 200);
    const plugin = await new RegistryRepository(binding).getPlugin(id);
    assert.equal(plugin.releaseChannel, channel);
    assert.deepEqual(plugin.versions.map(row => row.channel), [channel]);
  }
});

test('an ineligible version, invalid channel or community selection cannot publish', async t => {
  for (const [version, channel] of [['0.1.0-beta.1', 'stable'], ['v1.0', 'stable'], ['01.0.0', 'stable'],
    ['0.1.0', 'nightly'], ['0.1.0', null]]) {
    const { db, binding } = database(t);
    const { env, requestFor } = candidate(['ai.branespace.ineligible'], binding, version);
    assert.equal((await publicationRoutes(requestFor({ releaseChannel: channel }), env)).status, 422);
    assert.equal(db.prepare('SELECT generation FROM registry_publication_head').get().generation, '');
    assert.equal(db.prepare('SELECT count(*) AS n FROM registry_tuf_targets').get().n, 0);
  }
  const { db, binding } = database(t);
  const { env, requestFor } = candidate(['ai.branespace.ineligible'], binding);
  const input = await requestFor({ releaseChannel: 'stable' }).json();
  await assert.rejects(() => publish(env, input, digest(canonical(input)), {
    publisherId: 'community.p' + 'a'.repeat(32), additions: [],
  }), /Only the official publisher/);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 0);
});

test('signed publication gives underscore identities usable canonical detail and manifest links', async t => {
  const { db, binding } = database(t);
  const id = 'ai.branespace.core.agentic_engine';
  const fixture = candidate([id], binding);
  assert.equal((await publicationRoutes(fixture.request, fixture.env)).status, 200);
  const repository = new RegistryRepository(binding);
  const page = await repository.listPlugins({ pageSize: 50 });
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].slug, 'ai-branespace-core-agentic-engine');
  for (const key of [id, page.items[0].slug, 'ai-branespace-core-agentic_engine']) {
    assert.equal((await repository.getPlugin(key)).id, id);
    assert.equal((await repository.getPublishedManifest(key, '0.1.0')).pluginId, id);
  }
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 1);
});

test('publication refuses a slug already owned by another identity without committing', async t => {
  const { db, binding } = database(t);
  insertPlugin(db, 'ai.branespace.fixture-existing', 'ai-branespace-fixture-collision');
  const fixture = candidate(['ai.branespace.fixture_collision'], binding);
  assert.equal((await publicationRoutes(fixture.request, fixture.env)).status, 422);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM plugins WHERE id='ai.branespace.fixture_collision'").get().n, 0);
});

test('two identities that normalize to one slug cannot partially publish', async t => {
  const { db, binding } = database(t);
  const fixture = candidate(['ai.branespace.fixture_one', 'ai.branespace.fixture-one'], binding);
  assert.equal((await publicationRoutes(fixture.request, fixture.env)).status, 422);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_tuf_targets').get().n, 0);
  assert.equal(db.prepare('SELECT generation FROM registry_publication_head').get().generation, '');
});

test('migration repairs legacy output only and retains release bytes and old URLs', async t => {
  const { db, binding } = database(t, false);
  const id = 'ai.branespace.skill.local__Test-';
  const oldSlug = id.replaceAll('.', '-');
  const plugin = insertPlugin(db, id, oldSlug);
  insertPlugin(db, 'ai.branespace.custom', 'hand-selected-slug');
  const before = db.prepare('SELECT * FROM plugin_versions ORDER BY plugin_id,version').all();
  db.exec(repair);
  assert.equal(db.prepare('SELECT slug FROM plugins WHERE id=?').get(id).slug, 'ai-branespace-skill-local-test');
  assert.equal(db.prepare("SELECT slug FROM plugins WHERE id='ai.branespace.custom'").get().slug, 'hand-selected-slug');
  assert.deepEqual(db.prepare('SELECT * FROM plugin_versions ORDER BY plugin_id,version').all(), before);
  const repository = new RegistryRepository(binding);
  assert.equal((await repository.getPlugin(oldSlug)).id, id);
  assert.equal((await repository.getPublishedManifest(oldSlug, plugin.current_version)).pluginId, id);
  assert.equal(await resolveLegacyPluginSlug(binding, 'hand_selected_slug'), 'hand_selected_slug');
  for (const slug of ['', 'bad_slug', 'UPPER', 'a--b', '-a', 'a-', 'x'.repeat(129), 'a/b']) {
    assert.throws(() => db.prepare('UPDATE plugins SET slug=? WHERE id=?').run(slug, id), /noncanonical_catalog_slug/);
  }
});

test('a migration collision leaves all original URLs intact', t => {
  const { db } = database(t, false);
  insertPlugin(db, 'ai.branespace.collision_one', 'ai-branespace-collision_one');
  insertPlugin(db, 'ai.branespace.other', 'ai-branespace-collision-one');
  const before = db.prepare('SELECT id,slug FROM plugins ORDER BY id').all();
  assert.throws(() => db.exec(repair), /UNIQUE constraint failed/);
  assert.deepEqual(db.prepare('SELECT id,slug FROM plugins ORDER BY id').all(), before);
});

test('slug derivation accepts bounded coordinates without relaxing the public grammar', () => {
  assert.equal(pluginSlug('ai.branespace.local__Windows.-'), 'ai-branespace-local-windows');
  assert.equal(pluginSlug('a'.repeat(128)), 'a'.repeat(128));
  for (const value of ['', 'x'.repeat(129), '../x', 'é', 'a/b', 'a\nb']) assert.throws(() => pluginSlug(value));
});
