import { strict as assert } from 'node:assert';
import test from 'node:test';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash, generateKeyPairSync, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fixture, Browser, registryOrigin, issuer } from './identity-support.ts';

const dir = await mkdtemp(join(tmpdir(), 'registry-contributor-test-'));
await build({
  stdin: {
    contents: `export * from './src/contributors/intake/policy'; export * from './src/contributors/intake/archive';
  export * from './src/contributors/intake/validation'; export * from './src/contributors/intake/storage';
  export * from './src/contributors/signer/service'; export * from './src/worker/publication_store';`,
    resolveDir: process.cwd() + '/apps/registry',
  },
  bundle: true,
  format: 'cjs',
  platform: 'node',
  outfile: join(dir, 'library.cjs'),
});
const lib = createRequire(import.meta.url)(join(dir, 'library.cjs'));
const mit = (await readFile('node_modules/solid-js/LICENSE', 'utf8')).replace(
  '2016-2025 Ryan Carniato',
  '2026 Example Contributor',
);
const encoded = (v: unknown) => new TextEncoder().encode(lib.canonical(v));
const sha = (v: Uint8Array) => createHash('sha256').update(v).digest('hex');
const gitSha = (v: Uint8Array) =>
  createHash('sha1').update(`blob ${v.length}\0`).update(v).digest('hex');

async function bootstrap(env: any) {
  const keys: Record<string, unknown> = {},
    roles: Record<string, unknown> = {},
    privateKeys: Record<string, CryptoKey> = {};
  for (const role of ['root', 'targets', 'snapshot', 'timestamp']) {
    const pair = generateKeyPairSync('ed25519');
    const publicHex = pair.publicKey
      .export({ format: 'der', type: 'spki' })
      .subarray(-32)
      .toString('hex');
    const key = { keytype: 'ed25519', scheme: 'ed25519', keyval: { public: publicHex } },
      id = sha(encoded(key));
    keys[id] = key;
    roles[role] = { keyids: [id], threshold: 1 };
    const raw = pair.privateKey.export({ format: 'der', type: 'pkcs8' });
    privateKeys[role] = await crypto.subtle.importKey('pkcs8', raw, 'Ed25519', false, ['sign']);
    if (role !== 'root') env[`REGISTRY_TUF_${role.toUpperCase()}_KEY`] = raw.toString('base64');
  }
  const objects: Record<string, Uint8Array> = {};
  const sign = async (role: string, value: unknown) => {
    const sig = Buffer.from(
      await crypto.subtle.sign('Ed25519', privateKeys[role]!, encoded(value)),
    ).toString('hex');
    const raw = encoded({
      signed: value,
      signatures: [{ keyid: (roles[role] as any).keyids[0], sig }],
    });
    objects[role] = raw;
    await lib.putObject(env, raw);
    return { version: 1, length: raw.length, hashes: { sha256: sha(raw) } };
  };
  const exp = (days: number) =>
    new Date(Date.now() + days * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
  await sign('root', {
    _type: 'root',
    spec_version: '1.0.31',
    version: 1,
    expires: exp(365),
    consistent_snapshot: true,
    keys,
    roles,
  });
  const t = await sign('targets', {
    _type: 'targets',
    spec_version: '1.0.31',
    version: 1,
    expires: exp(89),
    targets: {},
  });
  const s = await sign('snapshot', {
    _type: 'snapshot',
    spec_version: '1.0.31',
    version: 1,
    expires: exp(7),
    meta: { 'targets.json': t },
  });
  await sign('timestamp', {
    _type: 'timestamp',
    spec_version: '1.0.31',
    version: 1,
    expires: exp(1),
    meta: { 'snapshot.json': s },
  });
  env.REGISTRY_TUF_ROOT_SHA256 = sha(objects.root!);
  const refs = Object.fromEntries(Object.entries(objects).map(([r, b]) => [r, sha(b)]));
  await env.REGISTRY_DB.prepare(
    'UPDATE registry_publication_head SET generation=?,root_sha256=?,targets_sha256=?,snapshot_sha256=?,timestamp_sha256=?,updated_at=?',
  )
    .bind(
      'a'.repeat(32),
      refs.root,
      refs.targets,
      refs.snapshot,
      refs.timestamp,
      new Date().toISOString(),
    )
    .run();
  for (const [r, b] of Object.entries(objects))
    await env.REGISTRY_DB.prepare(
      'INSERT INTO registry_tuf_metadata(role,version,sha256,size_bytes) VALUES (?,1,?,?)',
    )
      .bind(r, sha(b), b.length)
      .run();
  return objects.root!;
}

test('braneID → private submission → exact source validation → separate signer → immutable publication', async () => {
  const f = await fixture('node', true);
  try {
    const browser = new Browser(f.transport);
    const api = (path: string, method = 'GET', body?: unknown) =>
      browser.request(registryOrigin + '/api/contributors/' + path, {
        method,
        headers: { origin: registryOrigin, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    assert.equal((await api('profile')).status, 401);
    assert.equal((await browser.request(await browser.login())).status, 303);
    const bad = await browser.request(registryOrigin + '/api/contributors/profile', {
      method: 'POST',
      headers: { origin: 'https://evil.invalid', 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(bad.status, 403);
    const pubResponse = await api('profile', 'POST', { displayName: 'Example Contributor' });
    assert.equal(pubResponse.status, 201, await pubResponse.clone().text());
    const publisher = await pubResponse.json();
    assert.match(publisher.id, /^community\.p[0-9a-f]{32}$/);
    assert.deepEqual(
      await (await api('profile', 'POST', { displayName: 'Ignored rename' })).json(),
      publisher,
    );
    const manifest = lib.declarativeManifest(publisher.id + '.records', 'My records', '0.1.0');
    const files = new Map([
      ['LICENSE', new TextEncoder().encode(mit)],
      ['plugin.json', encoded(manifest)],
    ]);
    const raw = lib.archiveBytes(files);
    assert.equal(lib.recognizedMit(files.get('LICENSE')), true);
    const commit = 'b'.repeat(40),
      repo = 'https://github.com/example/contribution';
    const core = resolve(process.env.BRANESPACE_CORE_ROOT ?? '../branespace');
    const coreVersion = execFileSync(
      core + '/.venv/bin/python',
      ['-B', '-c', 'from branespace.release_identity import __version__\nprint(__version__)'],
      { cwd: core, encoding: 'utf8' },
    ).trim();
    const input = {
      pluginId: manifest.id,
      version: manifest.version,
      name: manifest.name,
      summary: 'Personal record type',
      description: 'A title-only record type.',
      license: 'MIT',
      repository: repo,
      commit,
      subpath: 'plugin',
      packageSha256: sha(raw),
      packageSize: raw.length,
      platforms: ['darwin'],
      architectures: ['arm64'],
      coreVersion,
    };
    f.sourceResponses.set(
      `https://api.github.com/repos/example/contribution/git/trees/${commit}?recursive=1`,
      encoded({
        truncated: false,
        tree: [...files].map(([path, data]) => ({
          path: 'plugin/' + path,
          mode: '100644',
          type: 'blob',
          size: data.length,
          sha: gitSha(data),
        })),
      }),
    );
    f.sourceResponses.set(
      `https://raw.githubusercontent.com/example/contribution/${commit}/branespace-publisher.json`,
      encoded({ registryId: 'ai.branespace.registry.proof', publisherId: publisher.id }),
    );
    const created = await api('submissions', 'POST', input);
    assert.equal(created.status, 201, await created.clone().text());
    const row = await created.json();
    assert.equal(
      (await api('submissions', 'POST', input)).status,
      409,
      'same immutable coordinate cannot race',
    );
    const anonymous = new Browser(f.transport);
    assert.equal(
      (await anonymous.request(registryOrigin + '/api/contributors/submissions/' + row.id)).status,
      401,
    );
    const upload = await browser.request(
      registryOrigin + `/api/contributors/submissions/${row.id}/upload`,
      {
        method: 'PUT',
        headers: {
          origin: registryOrigin,
          'content-type': 'application/vnd.branespace.plugin+zip',
        },
        body: raw,
      },
    );
    assert.equal(upload.status, 202, await upload.clone().text());
    let state: any;
    for (let i = 0; i < 100; i++) {
      state = await (await api('submissions/' + row.id)).json();
      if (
        state.state === 'approved' ||
        state.state === 'validation_blocked' ||
        state.state === 'rejected'
      )
        break;
      await new Promise((r) => setTimeout(r, 30));
    }
    assert.equal(state.state, 'approved', JSON.stringify(state));
    assert.equal(state.approval.kind, 'automatic');
    assert.equal(
      (await browser.request(registryOrigin + '/api/registry/v1/plugins/' + manifest.id)).status,
      404,
      'not listed while only approved',
    );
    const env = {
      REGISTRY_ID: 'ai.branespace.registry.proof',
      REGISTRY_DB: f.registryDb,
      PLUGIN_PACKAGES: f.packages,
      PLUGIN_QUARANTINE: f.quarantine,
      REGISTRY_SIGNER: 'enabled',
    };
    const root = await bootstrap(env);
    await lib.publishSubmission(env, row.id);
    state = await (await api('submissions/' + row.id)).json();
    assert.equal(state.state, 'published', JSON.stringify(state));
    const publicPlugin = await browser.request(
      registryOrigin + '/api/registry/v1/plugins/' + manifest.id,
    );
    assert.equal(publicPlugin.status, 200, await publicPlugin.clone().text());
    const listing = await publicPlugin.json();
    assert.equal(listing.official, false);
    assert.equal(listing.releaseChannel, 'alpha');
    assert.equal(listing.versions[0].channel, 'alpha');
    const served = await browser.request(registryOrigin + '/api/registry/v1/artifacts/' + sha(raw));
    assert.equal(served.status, 200);
    assert.equal(sha(new Uint8Array(await served.arrayBuffer())), sha(raw));
    // Exact bytes emitted by the Worker signer are handed to real Core acquisition below.
    const proof = join(dir, 'proof');
    await import('node:fs/promises').then((fs) => fs.mkdir(proof));
    const current = await lib.head(env),
      paths: any = {};
    for (const role of ['root', 'targets', 'snapshot', 'timestamp']) {
      const value = await lib.objectBytes(env, current[role + '_sha256']);
      const version = JSON.parse(new TextDecoder().decode(value)).signed.version;
      paths[
        `/api/registry/v1/tuf/metadata/${role === 'timestamp' ? '' : version + '.'}${role}.json`
      ] = Buffer.from(value).toString('base64');
    }
    for (const target of (
      await f.registryDb.prepare('SELECT path,sha256,size_bytes FROM registry_tuf_targets').all()
    ).results) {
      const parent = target.path.slice(0, target.path.lastIndexOf('/')),
        name = target.path.slice(target.path.lastIndexOf('/') + 1);
      paths[`/api/registry/v1/tuf/targets/${parent}/${target.sha256}.${name}`] = Buffer.from(
        await lib.objectBytes(env, target.sha256),
      ).toString('base64');
    }
    await writeFile(
      join(proof, 'objects.json'),
      JSON.stringify({
        registryId: env.REGISTRY_ID,
        pluginId: manifest.id,
        version: manifest.version,
        rootSha256: sha(root),
        paths,
      }),
    );
    const output = execFileSync(
      core + '/.venv/bin/python',
      [
        '-B',
        process.cwd() + '/apps/registry/scripts/verify-contributor-install.py',
        join(proof, 'objects.json'),
      ],
      { cwd: core, encoding: 'utf8', timeout: 60000 },
    );
    assert.match(output, /installed and activated/);
    // A distinct real braneID account sees neither submissions nor review access by default.
    const otherAccount = {
      name: 'Reviewer Fixture',
      email: 'reviewer@example.invalid',
      password: randomBytes(32).toString('base64url'),
    };
    const otherUser = await f.operator.api.signUpEmail({ body: otherAccount });
    const reviewer = new Browser(f.transport);
    assert.equal((await reviewer.request(await reviewer.login(otherAccount))).status, 303);
    const reviewApi = (path: string, method = 'GET', body?: unknown) =>
      reviewer.request(registryOrigin + '/api/contributors/' + path, {
        method,
        headers: { origin: registryOrigin, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    assert.equal((await reviewApi('submissions/' + row.id)).status, 404);
    assert.equal((await reviewApi('review')).status, 403);
    await f.registryDb
      .prepare(
        "INSERT INTO registry_reviewer_memberships(issuer,subject,state,created_at) VALUES (?,?,'active',?)",
      )
      .bind(issuer, otherUser.user.id, new Date().toISOString())
      .run();
    assert.equal((await reviewApi('review')).status, 200);
    // Preserve the subject but change the issuer: it must not inherit the same review authority.
    await f.registryDb
      .prepare('UPDATE registry_reviewer_memberships SET issuer=? WHERE subject=?')
      .bind('https://private-id.example.invalid', otherUser.user.id)
      .run();
    assert.equal((await reviewApi('review')).status, 403);
    await f.registryDb
      .prepare('UPDATE registry_reviewer_memberships SET issuer=? WHERE subject=?')
      .bind(issuer, otherUser.user.id)
      .run();
    const submit = async (
      version: string,
      options: { manual?: boolean; native?: boolean; badSource?: boolean } = {},
    ) => {
      const m = lib.declarativeManifest(manifest.id, manifest.name, version);
      const fileMap = new Map([
        [
          'LICENSE',
          new TextEncoder().encode(
            options.manual ? mit.replace('Example Contributor', 'René Contributor') : mit,
          ),
        ],
        ['plugin.json', encoded(m)],
      ]);
      if (options.native)
        fileMap.set(
          'runtime.py',
          new TextEncoder().encode('raise RuntimeError("untrusted code must never run")'),
        );
      const archive = lib.archiveBytes(fileMap),
        shaCommit = createHash('sha1').update(version).digest('hex');
      const data = {
        ...input,
        version,
        packageSha256: sha(archive),
        packageSize: archive.length,
        commit: shaCommit,
      };
      f.sourceResponses.set(
        `https://api.github.com/repos/example/contribution/git/trees/${shaCommit}?recursive=1`,
        encoded({
          truncated: false,
          tree: [...fileMap].map(([path, bytes]) => ({
            path: 'plugin/' + path,
            mode: '100644',
            type: 'blob',
            size: bytes.length,
            sha: options.badSource ? 'f'.repeat(40) : gitSha(bytes),
          })),
        }),
      );
      f.sourceResponses.set(
        `https://raw.githubusercontent.com/example/contribution/${shaCommit}/branespace-publisher.json`,
        encoded({ registryId: env.REGISTRY_ID, publisherId: publisher.id }),
      );
      const created = await api('submissions', 'POST', data);
      assert.equal(created.status, 201, await created.clone().text());
      const added = await created.json();
      assert.equal(
        (
          await browser.request(
            registryOrigin + `/api/contributors/submissions/${added.id}/upload`,
            {
              method: 'PUT',
              headers: {
                origin: registryOrigin,
                'content-type': 'application/vnd.branespace.plugin+zip',
              },
              body: archive,
            },
          )
        ).status,
        202,
      );
      let read: any;
      for (let i = 0; i < 100; i++) {
        read = await (await api('submissions/' + added.id)).json();
        if (
          ['approved', 'rejected', 'validation_blocked'].includes(read.state) ||
          ((options.manual || options.native) && read.state === 'needs_review')
        )
          break;
        await new Promise((r) => setTimeout(r, 30));
      }
      return read;
    };
    const manual = await submit('0.1.1', { manual: true });
    assert.equal(manual.state, 'needs_review', JSON.stringify(manual));
    await f.registryDb
      .prepare(
        "INSERT INTO registry_reviewer_memberships(issuer,subject,state,created_at) VALUES (?,?,'active',?)",
      )
      .bind(issuer, f.userId, new Date().toISOString())
      .run();
    const decision = {
      decision: 'approve',
      revision: manual.revision,
      reason: 'Reviewed the complete MIT license and copyright notice.',
    };
    assert.equal(
      (await api('submissions/' + manual.id + '/decision', 'POST', decision)).status,
      403,
      'reviewer cannot approve their own publisher',
    );
    assert.equal(
      (await reviewApi('submissions/' + manual.id + '/decision', 'POST', decision)).status,
      200,
    );
    const stale = {
      ...env,
      REGISTRY_DB: {
        prepare: f.registryDb.prepare.bind(f.registryDb),
        batch: async (statements: any[]) => {
          const result = await f.registryDb.batch(statements);
          throw new Error('synthetic response lost after committed batch');
          return result;
        },
      },
    };
    await lib.publishSubmission(stale, manual.id);
    assert.equal(
      (await (await api('submissions/' + manual.id)).json()).state,
      'published',
      'lost acknowledgement reconciles committed state without retry',
    );
    const native = await submit('0.1.2', { native: true });
    assert.equal(native.state, 'needs_review');
    assert(native.report.blockers.includes('executable_security_review'));
    assert.equal(
      (
        await reviewApi('submissions/' + native.id + '/decision', 'POST', {
          decision: 'approve',
          revision: native.revision,
          reason: 'Cannot waive missing mandatory checks.',
        })
      ).status,
      409,
    );
    const badSource = await submit('0.1.3', { badSource: true });
    assert.equal(badSource.state, 'rejected');
    assert.equal(badSource.report.error, 'source_bytes_mismatch');
    const changed = await submit('0.1.4');
    assert.equal(changed.state, 'approved');
    const changedRow = await new lib.SubmissionStore(env).get(changed.id);
    await f.quarantine.put(lib.quarantineKey(changedRow), new TextEncoder().encode('altered'));
    await assert.rejects(() => lib.publishSubmission(env, changed.id));
    assert.equal(
      await f.registryDb
        .prepare('SELECT 1 FROM plugin_versions WHERE plugin_id=? AND version=?')
        .bind(manifest.id, '0.1.4')
        .first(),
      null,
    );
    const staleReport = await submit('0.1.5');
    assert.equal(staleReport.state, 'approved');
    const previousNow = Date.now;
    try {
      Date.now = () => previousNow() + 86400001;
      await assert.rejects(() => lib.publishSubmission(env, staleReport.id));
    } finally {
      Date.now = previousNow;
    }
    Object.assign(f, await f.restart());
    Object.assign(env, {
      REGISTRY_DB: f.registryDb,
      PLUGIN_PACKAGES: f.packages,
      PLUGIN_QUARANTINE: f.quarantine,
    });
    assert.equal(
      (await (await api('submissions/' + native.id)).json()).state,
      'needs_review',
      'queue survives process restart',
    );
    const revoked = await submit('0.1.6');
    assert.equal(revoked.state, 'approved');
    // Revocation during the final batch rolls back catalog, signed target membership and receipt together.
    const concurrent = {
      ...env,
      REGISTRY_DB: {
        prepare: f.registryDb.prepare.bind(f.registryDb),
        batch: async (statements: any[]) => {
          await f.registryDb
            .prepare(
              "UPDATE registry_publisher_memberships SET state='revoked',revision=revision+1 WHERE publisher_id=?",
            )
            .bind(publisher.id)
            .run();
          return f.registryDb.batch(statements);
        },
      },
    };
    await lib.publishSubmission(concurrent, revoked.id);
    assert.equal(
      (await f.registryDb
        .prepare('SELECT state FROM registry_submissions WHERE id=?')
        .bind(revoked.id)
        .first())!.state,
      'outcome_unknown',
    );
    assert.equal(
      await f.registryDb
        .prepare('SELECT 1 FROM plugin_versions WHERE plugin_id=? AND version=?')
        .bind(manifest.id, '0.1.6')
        .first(),
      null,
    );
    // Revocation prevents further membership or submission access.
    await f.registryDb
      .prepare(
        "UPDATE registry_publisher_memberships SET state='revoked',revision=revision+1 WHERE publisher_id=?",
      )
      .bind(publisher.id)
      .run();
    await f.registryDb
      .prepare(
        "UPDATE registry_reviewer_memberships SET state='revoked',revision=revision+1 WHERE issuer=? AND subject=?",
      )
      .bind(issuer, f.userId)
      .run();
    assert.equal((await api('submissions/' + row.id)).status, 404);
    assert.equal((await api('profile', 'POST', { displayName: 'Bypass' })).status, 409);
  } finally {
    await f.close();
  }
});

test('canonical package parsing rejects active content as automatically eligible and corrupt archives', async () => {
  assert.throws(() => lib.text('bad\ud800', 128));
  assert.equal(lib.text('Records 🪐', 128), 'Records 🪐');
  assert.equal(lib.text('Two\nparagraphs', 128, true), 'Two\nparagraphs');
  const input = {
    pluginId: 'community.p' + '1'.repeat(32) + '.records',
    name: 'Records',
    version: '0.1.0',
    license: 'MIT',
  };
  const manifest = lib.declarativeManifest(input.pluginId, input.name, input.version);
  const files = new Map([
    ['LICENSE', new TextEncoder().encode(mit)],
    ['plugin.json', encoded(manifest)],
  ]);
  const valid = lib.archiveBytes(files);
  assert.deepEqual([...lib.parseArchive(valid).keys()], ['LICENSE', 'plugin.json']);
  for (const position of [0, 6, 14, valid.length - 22, valid.length - 1]) {
    const altered = valid.slice();
    altered[position] ^= 1;
    assert.throws(() => lib.parseArchive(altered));
  }
  assert.throws(() => lib.canonicalJson(new TextEncoder().encode('{"id":"a","id":"b"}')));
  files.set('runtime.py', new TextEncoder().encode('raise RuntimeError("must never run")'));
  const raw = lib.archiveBytes(files);
  const found = await lib.inspectPackage(
    { ...input, packageSha256: sha(raw), packageSize: raw.length },
    raw,
  );
  assert.equal(found.closed, false);
  assert.equal(
    lib.isDeclarative({ ...manifest, entrypoints: { backend: 'runtime' } }, input),
    false,
  );
  assert.equal(lib.isDeclarative({ ...manifest, skills: [{ path: 'SKILL.md' }] }, input), false);
});

test.after(async () => {
  await rm(dir, { recursive: true, force: true });
});
