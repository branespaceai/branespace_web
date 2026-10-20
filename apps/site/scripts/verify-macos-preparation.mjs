/** Local composition checks use inert bytes, not Apple signatures or release evidence. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, chmod, link, mkdir, mkdtemp, readFile, realpath, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { macosPlan, prepareMacOSPlan } from './prepare-macos-release.mjs';
import { publicationPlan } from './stage-application-release.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const empty = JSON.stringify({ schemaVersion: 1, files: [] });
const absent = path => assert.rejects(access(path), { code: 'ENOENT' });
const origin = 'https://branespace-site-staging.ivansivak.workers.dev';

async function fixture(architecture = 'arm64', copies = 1) {
  const root = await mkdtemp(join(await realpath(tmpdir()), 'brane-macos-plan-'));
  const image = 'inert final image, including a simulated staple';
  const submitted = 'inert original image';
  const facts = bytes => ({ sha256: sha(bytes), size: Buffer.byteLength(bytes) });
  const report = { id: '01234567-89ab-cdef-0123-456789abcdef', state: 'stapled_verified',
    status: 'Accepted', team_id: 'A1B2C3D4E5', image: facts(image), submitted_image: facts(submitted),
    submitted_image_sha256: sha(submitted), issue_count: 0, release_qualified: false, publication_eligible: false };
  const imageUrl = `${origin}/downloads/0.1.0rc1/macos-26.0.1/${architecture}/7/Branespace.dmg`;
  const pins = { RELEASE_VERSION: '0.1.0rc1', OS_VERSION: '26.0.1', ARCHITECTURE: architecture,
    BUNDLE_BUILD: '7', IMAGE_SHA256: report.image.sha256, IMAGE_SIZE: String(report.image.size),
    IMAGE_URL: imageUrl, TEAM_ID: report.team_id };
  const block = Object.entries(pins).map(([key, value]) => `    readonly ${key}=${value}`).join('\n') + '\n';
  // The two copies model the ordinary and elevated scopes of the shared-package template.
  const script = '#!/bin/bash\n# Inert test. Unicode bytes: ✓\n' + block.repeat(copies);
  const paths = { notarization: join(root, 'result.json'), image: join(root, 'Branespace.dmg'),
    installer: join(root, 'install.sh'), 'image-url': imageUrl, output: join(root, 'plan.json') };
  const save = () => writeFile(paths.notarization, JSON.stringify(report), { mode: 0o600 });
  await save();
  await writeFile(paths.image, image, { mode: 0o644 });
  await writeFile(paths.installer, script, { mode: 0o600 });
  return { root, report, paths, pins, script, save, run: () => prepareMacOSPlan(paths),
    close: () => rm(root, { recursive: true, force: true }) };
}

for (const architecture of ['arm64', 'x86_64']) for (const copies of [1, 2]) {
  test(`${architecture}, ${copies} pin scopes: final stapled bytes reach the actual batch planner`, async () => {
    const f = await fixture(architecture, copies);
    try {
      assert.deepEqual(await f.run(), { schemaVersion: 1, channel: 'staging', paths: 2,
        sourceBytesVerified: true, installerPinsVerified: true, signaturesVerified: false,
        uploaded: false, publicationEligible: false });
      assert.equal((await stat(f.paths.output)).mode & 0o777, 0o600);
      const text = await readFile(f.paths.output, 'utf8');
      const plan = JSON.parse(text);
      assert.deepEqual(plan.files, [
        { path: new URL(f.paths['image-url']).pathname, file: f.paths.image, ...f.report.image },
        { path: new URL(f.paths['image-url']).pathname.replace('Branespace.dmg', 'install.sh'),
          file: f.paths.installer, sha256: sha(f.script), size: Buffer.byteLength(f.script) },
      ]);
      assert.notEqual(plan.files[0].sha256, f.report.submitted_image_sha256);
      const prepared = publicationPlan(text, empty);
      assert.equal(prepared.candidate.files.length, 2);
      assert.equal(prepared.objects.length, 2);
    } finally { await f.close(); }
  });
}

test('the actual CLI composes local files with an empty home and no credentials', async () => {
  const f = await fixture();
  try {
    const home = join(f.root, 'empty-home');
    await mkdir(home, { mode: 0o700 });
    const args = Object.entries(f.paths).flatMap(([key, value]) => [`--${key}`, value]);
    const result = JSON.parse(execFileSync(process.execPath,
      [fileURLToPath(new URL('./prepare-macos-release.mjs', import.meta.url)), ...args],
      { env: { HOME: home, PATH: dirname(process.execPath) }, encoding: 'utf8', timeout: 5000 }));
    assert.equal(result.sourceBytesVerified, true);
    assert.equal(result.uploaded, false);
    await absent(join(home, '.aws'));
  } finally { await f.close(); }
});

test('unfinished, malformed or qualified metadata cannot produce an upload plan', async () => {
  const f = await fixture();
  try {
    for (const change of [
      { state: 'submitted' }, { status: 'In Progress' }, { status: 'Rejected' },
      { release_qualified: true }, { publication_eligible: true }, { team_id: '' },
      { id: 'not-a-job-id' }, { issue_count: -1 }, { issue_count: 0.5 },
      { submitted_image_sha256: sha('other submission') },
      { image: { ...f.report.image, size: 0 } }, { image: { ...f.report.image, sha256: 'invalid' } },
      { image: { ...f.report.image, extra: true } }, { submitted_image: undefined },
    ]) assert.throws(() => macosPlan({ ...f.report, ...change }, f.script, f.paths),
      { code: 'unsupported_macos_preparation_record' });
    await absent(f.paths.output);
  } finally { await f.close(); }
});

test('foreign origins, normalized paths and unsupported release coordinates are rejected', async () => {
  const f = await fixture();
  try {
    const url = f.paths['image-url'];
    for (const candidate of [
      url.replace(origin, 'https://branespace.ai'), url.replace('https:', 'http:'),
      url.replace(origin, 'https://someone@branespace-site-staging.ivansivak.workers.dev'),
      `${url}?token=not-a-secret`, `${url}#fragment`, url.replace('/downloads/', '/extra/../downloads/'),
      url.replace('/0.1.0rc1/', '/latest/'), url.replace('/arm64/', '/universal/'),
      url.replace('/7/', '/0/'), url.replace('/macos-26.0.1/', '/linux-26.0.1/'),
      url.replace('Branespace.dmg', 'install.sh'),
    ]) assert.throws(() => macosPlan(f.report, f.script, { ...f.paths, 'image-url': candidate }));
    await absent(f.paths.output);
  } finally { await f.close(); }
});

test('every literal installer pin and both elevation scopes must match the selected image', async () => {
  const f = await fixture('arm64', 2);
  try {
    for (const [key, value] of Object.entries(f.pins)) {
      // Change only the first scope: the second correct occurrence cannot mask it.
      const changed = f.script.replace(`readonly ${key}=${value}`, `readonly ${key}=wrong`);
      assert.throws(() => macosPlan(f.report, changed, f.paths), { code: 'installer_pin_differs_from_selected_release' });
      const missing = f.script.replaceAll(`    readonly ${key}=${value}\n`, '');
      assert.throws(() => macosPlan(f.report, missing, f.paths), { code: 'installer_pin_differs_from_selected_release' });
    }
    assert.throws(() => macosPlan(f.report, f.script + f.script, f.paths), { code: 'installer_pin_differs_from_selected_release' });
    const oldHash = f.script.replaceAll(f.report.image.sha256, f.report.submitted_image_sha256);
    assert.throws(() => macosPlan(f.report, oldHash, f.paths), { code: 'installer_pin_differs_from_selected_release' });
  } finally { await f.close(); }
});

test('changed bytes, wrong length and missing images leave no plan', async () => {
  for (const change of ['bytes', 'length', 'missing']) {
    const f = await fixture();
    try {
      if (change === 'missing') await rm(f.paths.image);
      else await writeFile(f.paths.image, Buffer.alloc(f.report.image.size + (change === 'length' ? 1 : 0), 'x'));
      await assert.rejects(f.run(), { code: change === 'missing' ? 'ENOENT' : `input_${change === 'bytes' ? 'checksum' : 'size'}_mismatch` });
      await absent(f.paths.output);
    } finally { await f.close(); }
  }
});

test('linked or shared-writable images and nonprivate controls are refused', async () => {
  for (const change of ['symlink', 'hardlink', 'writable', 'notarization', 'installer']) {
    const f = await fixture();
    try {
      if (change === 'symlink') {
        const target = join(f.root, 'aliased-image');
        await writeFile(target, await readFile(f.paths.image));
        await rm(f.paths.image); await symlink(target, f.paths.image);
      } else if (change === 'hardlink') await link(f.paths.image, join(f.root, 'other-link'));
      else await chmod(f.paths[change === 'writable' ? 'image' : change], change === 'writable' ? 0o666 : 0o644);
      await assert.rejects(f.run(), { code: change === 'symlink' ? 'indirect_input_path' : 'input_custody_invalid' });
      await absent(f.paths.output);
    } finally { await f.close(); }
  }
});

test('indirect output parents and shared-writable output directories are refused', async () => {
  const f = await fixture();
  try {
    const directory = join(f.root, 'output');
    const alias = join(f.root, 'output-alias');
    await mkdir(directory, { mode: 0o700 }); await symlink(directory, alias);
    await assert.rejects(prepareMacOSPlan({ ...f.paths, output: join(alias, 'plan.json') }),
      { code: 'output_directory_custody_invalid' });
    await chmod(directory, 0o777);
    await assert.rejects(prepareMacOSPlan({ ...f.paths, output: join(directory, 'plan.json') }),
      { code: 'output_directory_custody_invalid' });
    await absent(join(directory, 'plan.json'));
  } finally { await f.close(); }
});

test('existing output survives later edits and invalid script bytes cannot create another plan', async () => {
  const f = await fixture();
  try {
    await f.run();
    const original = await readFile(f.paths.output, 'utf8');
    await assert.rejects(f.run(), { code: 'EEXIST' });
    assert.equal(await readFile(f.paths.output, 'utf8'), original);
    // readPrivateControl decodes UTF-8, but verifySource must still compare the original bytes.
    await writeFile(f.paths.installer, Buffer.concat([Buffer.from(f.script), Buffer.from([0xff])]));
    const output = join(f.root, 'second-plan.json');
    await assert.rejects(prepareMacOSPlan({ ...f.paths, output }), { code: 'input_size_mismatch' });
    await absent(output);
    assert.equal(await readFile(f.paths.output, 'utf8'), original);
  } finally { await f.close(); }
});
