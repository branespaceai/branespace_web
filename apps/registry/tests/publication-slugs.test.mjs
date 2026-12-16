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

function database(t, repaired = true, path = ':memory:') {
  const db = new DatabaseSync(path);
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
function signingKeys() {
  const keys = {}, roles = {}, privateKeys = {};
  for (const role of ['root', 'targets', 'snapshot', 'timestamp']) {
    const pair = generateKeyPairSync('ed25519');
    const key = { keytype: 'ed25519', scheme: 'ed25519', keyval: { public: pair.publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex') } };
    const id = digest(canonical(key)); keys[id] = key; roles[role] = { keyids: [id], threshold: 1 }; privateKeys[role] = pair.privateKey;
  }
  return { keys, roles, privateKeys };
}

function candidate(ids, binding, version = '0.1.0', previous, platforms = ['darwin', 'linux', 'win32'], coreVersion = '0.1.0', source = {}) {
  const blobs = previous?.blobs ?? new Map();
  const store = raw => { const sha = digest(raw); blobs.set('registry-v1/sha256/' + sha, raw); return sha; };
  const authority = previous?.authority ?? signingKeys();
  const { keys, roles, privateKeys } = authority;
  const sequence = (previous?.sequence ?? 0) + 1;
  const envelope = (role, days, body) => {
    const signed = { _type: role, spec_version: '1.0.31', version: sequence,
      expires: new Date(Date.now() + days * 86400000).toISOString(), ...body };
    return Buffer.from(canonical({ signed, signatures: [{ keyid: roles[role].keyids[0],
      sig: sign(null, Buffer.from(canonical(signed)), privateKeys[role]).toString('hex') }] }));
  };
  const registryId = 'ai.branespace.registry.test', targets = { ...previous?.targets }, releases = [];
  const target = (path, raw) => { const sha = store(raw); targets[path] = { length: raw.length, hashes: { sha256: sha } }; return sha; };
  for (const pluginId of ids) {
    const manifest = canonical({ id: pluginId, version, name: 'Disposable plugin' });
    const raw = Buffer.from('inert publication fixture for ' + pluginId + '@' + version);
    const packagePath = 'packages/' + digest(raw) + '.bspkg';
    const packageSha = target(packagePath, raw);
    const release = Buffer.from(canonical({ schemaVersion: 1, profile: 'branespace.registry.package.v1',
      registryId, pluginId, version, name: 'Disposable plugin', manifestSha256: digest(manifest),
      package: { target: packagePath, sha256: packageSha, sizeBytes: raw.length },
      source: { repository: 'https://github.com/branespaceai/branespace_plugins', commit: 'a'.repeat(40), subpath: 'fixture', ...source },
      license: 'AGPL-3.0-only', compatibility: { python: '3.14', coreVersion, platforms, architectures: ['arm64'] }, files: [] }));
    releases.push({ releaseSha256: target(`releases/${pluginId}/${version}.json`, release), manifest,
      summary: 'Disposable publication check ' + version, description: '', category: 'skills' });
  }
  const rootRaw = previous?.rootRaw ?? envelope('root', 365, { consistent_snapshot: true, keys, roles });
  const targetsRaw = envelope('targets', 89, { targets });
  const ref = raw => ({ version: sequence, length: raw.length, hashes: { sha256: digest(raw) } });
  const snapshotRaw = envelope('snapshot', 6, { meta: { 'targets.json': ref(targetsRaw) } });
  const timestampRaw = envelope('timestamp', 0.5, { meta: { 'snapshot.json': ref(snapshotRaw) } });
  const metadata = { root: store(rootRaw), targets: store(targetsRaw), snapshot: store(snapshotRaw), timestamp: store(timestampRaw) };
  const generation = previous ? sequence.toString(16).padStart(32, '0') : 'a'.repeat(32);
  const value = { schemaVersion: 1, registryId, generation, previousGeneration: previous?.generation ?? '', metadata, releases };
  const env = { REGISTRY_DB: binding, REGISTRY_ID: registryId, REGISTRY_TUF_ROOT_SHA256: metadata.root,
    REGISTRY_NAME: 'Disposable Registry', REGISTRY_ORIGIN: 'https://registry.example.invalid',
    REGISTRY_PUBLICATION_TOKEN: 'disposable-local-publication-test-'.repeat(2),
    PLUGIN_PACKAGES: { async get(key) { const raw = blobs.get(key); return raw ? { body: new Response(raw).body, size: raw.length } : null; } } };
  const requestFor = changes => new Request(env.REGISTRY_ORIGIN + '/api/publisher/v1/releases', { method: 'POST',
    headers: { authorization: 'Bearer ' + env.REGISTRY_PUBLICATION_TOKEN }, body: canonical({ ...value, ...changes }) });
  return { env, request: requestFor({}), requestFor, generation, authority, sequence, targets, blobs, rootRaw };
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

test('Featured uses editorial order before pagination and survives new releases', async t => {
  const { db, binding } = database(t);
  const studio = 'ai.branespace.shumbark', mail = 'ai.branespace.skill.gmail', other = 'ai.branespace.fixture';
  const first = candidate([other, mail, studio], binding);
  const submit = fixture => publicationRoutes(fixture.requestFor({ releaseChannel: 'stable' }), fixture.env);
  assert.equal((await submit(first)).status, 200);
  const read = async suffix => {
    const url = first.env.REGISTRY_ORIGIN + '/api/registry/v1/plugins' + suffix;
    const response = await worker.fetch(new Request(url), first.env);
    assert.equal(response.status, 200);
    return response.json();
  };
  const ids = result => result.items.map(item => item.id);
  const page = await read('?featured=true&pageSize=1&page=2');
  assert.equal(page.total, 2);
  assert.equal(page.totalPages, 2);
  assert.deepEqual(ids(page), [mail]);
  assert.equal(page.items[0].featured, true);
  assert.deepEqual(ids(await read('')), [studio, mail, other]);
  assert.deepEqual(ids(await read('?featured=false')), [other]);
  assert.deepEqual(ids(await read('?featured=true&publisher=branespace&q=gmail')), [mail]);

  assert.equal((await submit(candidate([studio], binding, '0.1.1', first))).status, 200);
  const detail = await read('/' + studio);
  assert.equal(detail.currentVersion, '0.1.1');
  assert.equal(detail.featured, true);
  db.prepare('UPDATE plugins SET featured=1 WHERE id=?').run(other);
  db.prepare("UPDATE plugin_versions SET status='quarantined' WHERE plugin_id=?").run(mail);
  assert.deepEqual(ids(await read('?featured=true')), [studio, other]);
});

test('official screenshots resolve to local assets and stay tied to the exact plugin across releases', async t => {
  const { db, binding } = database(t);
  const studio = 'ai.branespace.shumbark', skill = 'ai.branespace.skill.shumbark';
  const cutroom = 'ai.branespace.cutroom', crm = 'ai.branespace.crm.simple';
  const first = candidate([studio, skill, cutroom, crm], binding);
  const submit = fixture => publicationRoutes(fixture.requestFor({ releaseChannel: 'stable' }), fixture.env);
  assert.equal((await submit(first)).status, 200);
  const repo = new RegistryRepository(binding);
  const snapshot = await repo.getCatalogSnapshot(first.env.REGISTRY_ID);
  const images = id => snapshot.plugins.find(plugin => plugin.id === id).screenshots;
  assert.equal(images(studio).length, 3);
  assert.equal(images(cutroom).length, 2);
  assert.equal(images(crm).length, 2);
  assert.deepEqual(images(skill), []);
  for (const src of snapshot.plugins.flatMap(plugin => plugin.screenshots)) {
    assert.match(src, /^\/screenshots\/[a-z0-9-]+\.webp$/);
    assert.equal((await readFile(root + 'public' + src)).toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal((await submit(candidate([studio], binding, '0.1.1', first))).status, 200);
  assert.deepEqual((await repo.getPlugin(studio)).screenshots, images(studio));
  db.prepare('UPDATE plugins SET official=0 WHERE id=?').run(studio);
  assert.deepEqual((await repo.getPlugin(studio)).screenshots, []);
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

test('preserving current requires one existing official release of the same plugin', async t => {
  const { db, binding } = database(t);
  const id = 'ai.branespace.fixture';
  const current = { pluginId: id, version: '0.1.1' };
  const initial = candidate([id], binding, current.version);
  const held = { releaseChannel: 'stable', preserveCurrent: current };
  const submit = (fixture, options) => publicationRoutes(fixture.requestFor(options), fixture.env);
  assert.equal((await submit(candidate([id], binding, '0.1.2'), held)).status, 422);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 0);
  assert.equal((await submit(initial, { releaseChannel: 'stable' })).status, 200);
  const next = candidate([id], binding, '0.1.2', initial);
  for (const invalid of [null, { ...current, unexpected: true }, { ...current, version: '0.1.0' },
    { ...current, pluginId: 'ai.branespace.someone_else' }]) {
    assert.equal((await submit(next, { ...held, preserveCurrent: invalid })).status, 422);
  }
  assert.equal((await submit(candidate(['ai.branespace.someone_else'], binding, '0.1.2', initial), held)).status, 422);
  assert.equal((await submit(candidate([id, 'ai.branespace.other'], binding, '0.1.2', initial), held)).status, 422);
  assert.equal((await submit(candidate([id], binding, current.version, initial), held)).status, 422);
  assert.equal((await submit(next, { ...held, previousGeneration: '' })).status, 409);
  const body = await next.requestFor({ preserveCurrent: current }).json();
  await assert.rejects(() => publish(next.env, body, digest(canonical(body)), {
    publisherId: 'community.p' + 'a'.repeat(32), additions: [],
  }), /explicitly selected official plugin/);
  db.prepare("UPDATE plugin_versions SET status='quarantined' WHERE plugin_id=?").run(id);
  assert.equal((await submit(next, held)).status, 422);
  assert.equal(db.prepare('SELECT generation FROM registry_publication_head').get().generation, initial.generation);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications').get().n, 1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM plugin_versions WHERE plugin_id=?').get(id).n, 1);
});

test('only an exact Core marker can select a newer, retained official release from active signed targets', async t => {
  const { db, binding } = database(t);
  const id = 'ai.branespace.fixture', other = 'ai.branespace.other', core = '0.1.0-hf5';
  const current = '0.4.0', version = '0.4.1';
  const first = candidate([other, id], binding, current);
  const submit = (fixture, options) => publicationRoutes(fixture.requestFor(options), fixture.env);
  const stable = { releaseChannel: 'stable' };
  const preserveCurrent = { pluginId: id, version: current };
  const held = { ...stable, preserveCurrent };
  assert.equal((await submit(first, stable)).status, 200);
  const source = { commit: 'b'.repeat(40), subpath: 'apps/new fixture' };
  const next = candidate([id], binding, version, first, ['linux'], core, source);
  const unrelated = candidate([id], binding, version, first, ['linux'], core, { repository: 'https://other.invalid' });
  assert.equal((await submit(unrelated, held)).status, 422);
  for (const options of [stable, { preserveCurrent }, { ...held, releaseChannel: 'beta' }]) {
    assert.equal((await submit(next, options)).status, 422);
  }
  for (const older of [current, '0.3.99']) {
    assert.equal((await submit(candidate([id], binding, older, first, ['linux'], core), held)).status, 422);
  }
  assert.equal((await submit(next, held)).status, 200);
  assert.equal((await submit(candidate([id], binding, version, next, ['linux'], core), stable)).status, 422);
  const list = async (query, env = next.env) => {
    const response = await worker.fetch(new Request(env.REGISTRY_ORIGIN + '/api/registry/v1/plugins?' + query), env);
    assert.equal(response.status, 200);
    if (query.includes('coreVersion=')) assert.equal(response.headers.get('cache-control'), 'no-store');
    else assert.match(response.headers.get('cache-control'), /^public,/);
    return response.json();
  };
  const opt = 'coreVersion=' + core;
  const normal = await list('');
  const retained = normal.items.find(item => item.id === id);
  const tree = 'https://github.com/branespaceai/branespace_plugins/tree/';
  assert.equal(retained.currentVersion, current);
  assert.equal(retained.sourceRepositoryUrl, tree + 'a'.repeat(40) + '/fixture');
  const updatedAt = new Date(Date.parse(retained.updatedAt) + 1000).toISOString();
  db.prepare('UPDATE plugin_versions SET published_at=? WHERE plugin_id=? AND version=?').run(updatedAt, id, version);
  const marked = await list(opt);
  assert.deepEqual(marked, { ...normal, items: normal.items.map(item => item.id === id
    ? { ...item, currentVersion: version, compatibility: { kernel: core, platforms: ['linux'] },
      sourceRepositoryUrl: tree + source.commit + '/apps/new%20fixture', updatedAt } : item) });
  const pages = await Promise.all([1, 2].map(n => list(opt + '&pageSize=1&page=' + n)));
  assert.ok(pages.every(page => page.total === 2 && page.totalPages === 2));
  assert.deepEqual(pages.flatMap(page => page.items), marked.items);
  const read = suffix => worker.fetch(new Request(next.env.REGISTRY_ORIGIN + '/api/registry/v1/' + suffix), next.env);
  assert.equal((await (await read('plugins/' + id)).json()).currentVersion, current);
  for (const [v, marker] of [[current, '0.1.0'], [version, core]]) {
    const path = 'plugins/' + id + '/versions/' + v;
    const descriptor = await (await read(path)).json();
    assert.equal(descriptor.compatibility.kernel, marker);
    assert.equal(digest(await (await read(path + '/manifest')).text()), descriptor.manifestSha256);
    const sha = next.targets[`releases/${id}/${v}.json`].hashes.sha256;
    const release = await (await read(`tuf/targets/releases/${id}/${sha}.${v}.json`)).json();
    assert.equal(release.compatibility.coreVersion, marker);
    const pkg = release.package.sha256;
    assert.equal(digest(await (await read(`tuf/targets/packages/${pkg}.${pkg}.bspkg`)).text()), pkg);
  }
  assert.deepEqual(await list(opt + '&q=other'), await list('q=other'));
  for (const query of ['coreVersion=', 'coreVersion=0.1.0', opt + '0', opt + '&' + opt, 'coreVersion=other&' + opt]) {
    assert.deepEqual(await list(query), normal);
  }
  assert.deepEqual(await list(opt, { ...next.env, REGISTRY_TUF_ROOT_SHA256: 'a'.repeat(64) }), normal);
  for (const change of ["status='yanked'", "status='quarantined'", "channel='beta'",
    "signature_status='prototype-unsigned'", "manifest_sha256='wrong'", "artifact_size_bytes=1",
    "compatibility_json='{}'", "published_at='2000-01-01'"]) {
    db.exec('SAVEPOINT scenario');
    db.prepare(`UPDATE plugin_versions SET ${change} WHERE plugin_id=? AND version=?`).run(id, version);
    assert.deepEqual(await list(opt), normal, change);
    db.exec('ROLLBACK TO scenario; RELEASE scenario');
  }
  const tomorrow = Date.now() + 86400000;
  const clock = t.mock.method(Date, 'now', () => tomorrow);
  try { assert.deepEqual(await list(opt), normal); } finally { clock.mock.restore(); }
  const timestamp = db.prepare('SELECT timestamp_sha256 FROM registry_publication_head').get().timestamp_sha256;
  const invalid = JSON.parse(next.blobs.get('registry-v1/sha256/' + timestamp));
  invalid.signatures[0].sig = '0'.repeat(128);
  const bytes = Buffer.from(canonical(invalid));
  next.blobs.set('registry-v1/sha256/' + digest(bytes), bytes);
  db.prepare('UPDATE registry_publication_head SET timestamp_sha256=?').run(digest(bytes));
  assert.deepEqual(await list(opt), normal);
  db.prepare('UPDATE registry_publication_head SET timestamp_sha256=?').run(timestamp);
  assert.deepEqual(await list(opt), marked);
  const release = next.targets[`releases/${id}/${version}.json`];
  next.blobs.delete('registry-v1/sha256/' + release.hashes.sha256);
  assert.deepEqual(await list(opt), normal);
  assert.deepEqual(await list(''), normal);
});

test('Core browse ranks compatible versions numerically and isolates missing release proofs', async t => {
  const { db, binding } = database(t);
  const a = 'ai.branespace.fixture', b = 'ai.branespace.other', core = '0.1.0-hf5';
  const base = '0.4.0';
  let state = candidate([a, b], binding, base);
  const publish = (fixture, preserve = {}) => publicationRoutes(fixture.requestFor({ releaseChannel: 'stable', ...preserve }), fixture.env);
  assert.equal((await publish(state)).status, 200);
  for (const [pluginId, version] of [[a, '0.4.10'], [a, '0.4.2'], [b, '0.4.1']]) {
    state = candidate([pluginId], binding, version, state, ['linux'], core);
    assert.equal((await publish(state, { preserveCurrent: { pluginId, version: base } })).status, 200);
  }
  const browse = async () => {
    const url = state.env.REGISTRY_ORIGIN + '/api/registry/v1/plugins?coreVersion=' + core;
    const result = await worker.fetch(new Request(url), state.env);
    return Object.fromEntries((await result.json()).items.map(item => [item.id, item.currentVersion]));
  };
  assert.deepEqual(await browse(), { [a]: '0.4.10', [b]: '0.4.1' });
  state.blobs.delete('registry-v1/sha256/' + state.targets[`releases/${a}/0.4.10.json`].hashes.sha256);
  assert.deepEqual(await browse(), { [a]: base, [b]: '0.4.1' });
  db.prepare('DELETE FROM registry_tuf_targets WHERE path=?').run(`releases/${b}/0.4.1.json`);
  assert.deepEqual(await browse(), { [a]: base, [b]: base });
});

test('a second version is atomically available while the current listing survives until ordinary promotion', async t => {
  const file = join(temporary, 'multiple-versions.sqlite');
  const { db, binding } = database(t, true, file);
  const id = 'ai.branespace.fixture', old = '0.1.1', next = '0.1.2';
  const first = candidate([id, 'ai.branespace.other'], binding, old);
  assert.equal((await publicationRoutes(first.requestFor({ releaseChannel: 'stable' }), first.env)).status, 200);
  db.prepare('INSERT INTO plugin_permissions VALUES (?,?,?,?,?)').run(id, 'fixture', 'Original', '', 'low');
  db.prepare('INSERT INTO plugin_contributions VALUES (?,?,?,?)').run(id, 'fixture', 1, 'Original');
  db.prepare('INSERT INTO plugin_dependencies VALUES (?,?,?,?)').run(id, 'ai.branespace.other', old, 0);
  const read = (env, path) => worker.fetch(new Request(env.REGISTRY_ORIGIN + '/api/registry/v1/' + path), env);
  const get = async (env, path) => {
    const result = await read(env, path);
    assert.equal(result.status, 200);
    return result.json();
  };
  const path = 'plugins/' + id;
  const original = await get(first.env, path);
  const retained = candidate([id], binding, next, first, ['linux']);
  const options = { releaseChannel: 'beta', preserveCurrent: { pluginId: id, version: old } };
  const request = retained.requestFor(options);
  const candidateSha = digest(await request.clone().text());
  assert.equal((await read(retained.env, path + '/versions/' + next)).status, 404);
  const observer = new DatabaseSync(file, { readOnly: true });
  t.after(() => observer.close());
  const observe = connection => connection.prepare(`SELECT p.current_version AS current,
    h.generation, (SELECT count(*) FROM plugin_versions WHERE plugin_id=p.id) AS versions
    FROM plugins p CROSS JOIN registry_publication_head h WHERE p.id=?`).get(id);
  const before = observe(observer);
  const batch = binding.batch;
  const observations = [];
  binding.batch = rows => batch(rows.map(row => ({ async run() {
    const result = await row.run();
    observations.push(observe(observer));
    return result;
  } })));
  assert.equal((await publicationRoutes(request, retained.env)).status, 200);
  binding.batch = batch;
  assert.ok(observations.length > 1);
  for (const observation of observations) assert.deepEqual(observation, before);
  const committed = new DatabaseSync(file, { readOnly: true });
  try {
    assert.deepEqual({ ...observe(committed) }, { current: old, generation: retained.generation, versions: 2 });
  } finally { committed.close(); }
  assert.equal(observer.prepare('SELECT candidate_sha256 FROM registry_publications WHERE generation=?').get(retained.generation).candidate_sha256, candidateSha);
  assert.equal(observer.prepare('SELECT count(*) AS n FROM registry_tuf_targets').get().n, 6);
  const detail = await get(retained.env, path);
  assert.deepEqual({ ...detail, versions: original.versions }, original);
  assert.equal((await get(retained.env, 'plugins')).items.find(item => item.id === id).currentVersion, old);
  assert.equal((await get(retained.env, 'catalog/snapshot')).plugins.find(item => item.id === id).currentVersion, old);
  assert.deepEqual((await get(retained.env, path + '/versions')).items.map(item => item.version).sort(), [old, next]);
  for (const version of [old, next]) {
    const descriptor = await get(retained.env, path + '/versions/' + version);
    assert.equal(descriptor.version, version);
    assert.equal(descriptor.channel, version === next ? 'beta' : 'stable');
    if (version === next) assert.deepEqual(descriptor.compatibility.platforms, ['linux']);
    const manifest = await read(retained.env, path + '/versions/' + version + '/manifest');
    assert.equal(manifest.status, 200);
    assert.equal(digest(await manifest.text()), descriptor.manifestSha256);
  }
  const promoted = candidate([id], binding, next, retained, ['linux']);
  assert.equal((await publicationRoutes(promoted.request, promoted.env)).status, 200);
  const after = await get(promoted.env, path);
  assert.equal(after.currentVersion, next);
  assert.equal(after.releaseChannel, 'beta');
  assert.deepEqual(after.compatibility.platforms, ['linux']);
  assert.deepEqual(after.versions, detail.versions);
  assert.equal((await get(promoted.env, path + '/versions/' + old)).manifestSha256, original.versions[0].manifestSha256);
  const stale = candidate([id], binding, '0.1.3', promoted);
  assert.equal((await publicationRoutes(stale.requestFor(options), stale.env)).status, 422);
  assert.equal((await read(stale.env, path + '/versions/0.1.3')).status, 404);
  assert.deepEqual(await get(stale.env, path), after);
});

test('a current-release change between review and commit rolls back the complete version publication', async t => {
  const { db, binding } = database(t);
  const id = 'ai.branespace.fixture';
  const first = candidate([id], binding);
  assert.equal((await publicationRoutes(first.request, first.env)).status, 200);
  const successor = candidate([id], binding, '0.1.1', first);
  const batch = binding.batch;
  binding.batch = rows => {
    db.prepare("UPDATE plugins SET status='quarantined' WHERE id=?").run(id);
    return batch(rows);
  };
  const result = await publicationRoutes(successor.requestFor({ preserveCurrent: { pluginId: id, version: '0.1.0' } }), successor.env);
  assert.equal(result.status, 503);
  assert.equal((await result.json()).error, 'publication_outcome_unknown');
  assert.equal(db.prepare('SELECT generation FROM registry_publication_head').get().generation, first.generation);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_publications WHERE generation=?').get(successor.generation).n, 0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM registry_tuf_targets').get().n, 2);
  assert.equal(db.prepare('SELECT count(*) AS n FROM plugin_versions WHERE plugin_id=?').get(id).n, 1);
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
