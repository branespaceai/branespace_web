import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { createPrivateKey } from 'node:crypto';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const candidateDirectory = process.argv[2];
assert(candidateDirectory, 'Supply a disposable prepared candidate directory.');
const output = join(tmpdir(), `branespace-publication-check-${process.pid}.cjs`);
await build({ stdin: { contents: "export { publicationRoutes } from './publication'; export { renewMetadata } from './renewal';", resolveDir: join(root, 'src/worker') }, bundle: true, platform: 'node', format: 'cjs', outfile: output });
const { publicationRoutes, renewMetadata } = createRequire(import.meta.url)(output);
const candidate = JSON.parse(await readFile(join(candidateDirectory, 'candidate.json'), 'utf8'));
const blobs = new Map(await Promise.all((await readdir(join(candidateDirectory, 'objects'))).map(async digest =>
  ['registry-v1/sha256/' + digest, new Uint8Array(await readFile(join(candidateDirectory, 'objects', digest)))])));
const database = new DatabaseSync(':memory:');
for (const name of (await readdir(join(root, 'migrations'))).sort()) {
  if (name.endsWith('.sql')) database.exec(await readFile(join(root, 'migrations', name), 'utf8'));
}
const pluginId = JSON.parse(candidate.releases[0].manifest).id;
const prototype = database.prepare('SELECT * FROM plugins LIMIT 1').get();
prototype.id = pluginId; prototype.slug = 'old-disposable-fixture'; prototype.status = 'quarantined';
prototype.tags_json = '["prototype"]'; prototype.screenshots_json = '["/old-fixture.svg"]';
const columns = Object.keys(prototype);
database.prepare(`INSERT INTO plugins(${columns.join(',')}) VALUES (${columns.map(() => '?').join(',')})`).run(...Object.values(prototype));
database.prepare("INSERT INTO plugin_permissions(plugin_id,permission_id,title,description,risk) VALUES (?,'old-fixture','Old claim','Prototype only','high')").run(pluginId);
let lastError;
let effects = 0;
let race = false, lostAcknowledgement = false;
const statement = (sql, parameters = []) => ({
  bind: (...values) => statement(sql, values),
  async first() { return database.prepare(sql).get(...parameters) ?? null; },
  async all() { return { success: true, results: database.prepare(sql).all(...parameters) }; },
  async run() { effects++; database.prepare(sql).run(...parameters); return { success: true, results: [] }; },
});
const env = { REGISTRY_ID: candidate.registryId, REGISTRY_TUF_ROOT_SHA256: candidate.metadata.root,
  REGISTRY_PUBLICATION_TOKEN: 'disposable-publication-unit-fixture-'.repeat(2),
  REGISTRY_DB: {
    prepare: statement,
    async batch(statements) {
      if (race) database.prepare("UPDATE registry_publication_head SET generation=?").run('f'.repeat(32));
      database.exec('BEGIN IMMEDIATE');
      try { const result = []; for (const item of statements) result.push(await item.run()); database.exec('COMMIT'); if (lostAcknowledgement) throw new Error('test acknowledgement lost'); return result; }
      catch (error) { if (!lostAcknowledgement) database.exec('ROLLBACK'); lastError = error.message; throw error; }
    },
  },
  PLUGIN_PACKAGES: {
    async get(key) { const raw = blobs.get(key); return raw ? { body: new Response(raw).body, size: raw.length, httpEtag: 'fixture' } : null; },
    async put(key, value) { effects++; if (!blobs.has(key)) blobs.set(key, value); },
  },
};
const headers = { authorization: 'Bearer ' + env.REGISTRY_PUBLICATION_TOKEN };
const canonical = value => value === null || typeof value !== 'object' ? JSON.stringify(value)
  : Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']'
  : '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
const request = (value, authorized = true) => new Request('http://127.0.0.1/api/publisher/v1/releases',
  { method: 'POST', headers: authorized ? headers : {}, body: canonical(value) });
const denied = await publicationRoutes(request(candidate, false), env);
assert.equal(denied.status, 401); assert.equal(effects, 0);
const packageEntry = [...blobs].find(([, raw]) => raw[0] === 0x50 && raw[1] === 0x4b);
assert(packageEntry); blobs.delete(packageEntry[0]);
assert.equal((await publicationRoutes(request(candidate), env)).status, 422);
assert.equal(database.prepare('SELECT generation FROM registry_publication_head').get().generation, '');
blobs.set(...packageEntry);
race = true;
assert.equal((await publicationRoutes(request(candidate), env)).status, 503);
assert.equal(database.prepare('SELECT count(*) AS count FROM registry_publications').get().count, 0);
assert.equal(database.prepare('SELECT count(*) AS count FROM registry_tuf_metadata').get().count, 0);
race = false; database.prepare("UPDATE registry_publication_head SET generation=''").run();
lostAcknowledgement = true;
const published = await publicationRoutes(request(candidate), env);
assert.equal(published.status, 503);
assert.equal((await published.json()).error, 'publication_outcome_unknown');
lostAcknowledgement = false;
const receipt = await publicationRoutes(new Request('http://127.0.0.1/api/publisher/v1/publications/' + candidate.generation, { headers }), env);
assert.equal(receipt.status, 200, lastError);
assert.equal((await receipt.json()).generation, candidate.generation);
assert.equal(database.prepare('SELECT count(*) AS count FROM registry_publications').get().count, 1);
assert.equal(database.prepare('SELECT count(*) AS count FROM registry_tuf_targets').get().count, 2);
assert.equal(database.prepare('SELECT count(*) AS count FROM plugin_permissions WHERE plugin_id=?').get(pluginId).count, 0);
assert.equal(database.prepare('SELECT screenshots_json FROM plugins WHERE id=?').get(pluginId).screenshots_json, '[]');
assert.equal((await publicationRoutes(request(candidate), env)).status, 409);
assert.equal(database.prepare('SELECT count(*) AS count FROM registry_publications').get().count, 1);
if (process.argv[3]) {
  for (const role of ['timestamp', 'snapshot']) {
    const key = createPrivateKey(await readFile(join(process.argv[3], role + '.pem')));
    env['REGISTRY_TUF_' + role.toUpperCase() + '_KEY'] = key.export({ type: 'pkcs8', format: 'der' }).toString('base64');
  }
  const actualNow = Date.now;
  try {
    Date.now = () => actualNow() + 13 * 3600000;
    await renewMetadata(env);
    assert.equal(database.prepare("SELECT count(*) AS count FROM registry_publications WHERE kind='renewal'").get().count, 1);
    assert.equal(database.prepare("SELECT max(version) AS version FROM registry_tuf_metadata WHERE role='timestamp'").get().version, 2);
    await renewMetadata(env);
    assert.equal(database.prepare('SELECT count(*) AS count FROM registry_publications').get().count, 2);
  } finally { Date.now = actualNow; }
}
console.log('Publication checks passed: authority, missing objects, concurrent CAS rollback, uncertain commit reconciliation, immutable visibility, stale replay, and renewal.');
database.close();
