import type { RegistryEnv } from '../../worker/env';
import { bytes, canonical, hash } from '../../worker/publication_store';
import { bodyBytes } from './body';
import { canonicalJson, fileInventory, parseArchive } from './archive';
import {
  isDeclarative,
  MAX_UPLOAD,
  metadata,
  POLICY_VERSION,
  requireFact,
  SubmissionError,
  type SubmissionMetadata,
} from './policy';
import { memberSql, SubmissionStore, timestamp, type Submission } from './storage';
import { verifySource } from './source';
import { approve } from './approval';

export const quarantineKey = (row: Submission) => `submissions/${row.id}/${row.package_sha256}`;
export async function packageBytes(env: RegistryEnv, row: Submission): Promise<Uint8Array> {
  const object = await env.PLUGIN_QUARANTINE?.get(quarantineKey(row));
  requireFact(object && object.size === row.package_size, 'upload_not_available', 409);
  const raw = await bodyBytes(new Response(object.body), MAX_UPLOAD);
  requireFact(
    raw.length === row.package_size && (await hash(raw)) === row.package_sha256,
    'package_digest_mismatch',
  );
  return raw;
}
const MIT_BODY = `Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`;
export function recognizedMit(raw: Uint8Array): boolean {
  if (raw.length > 4096) return false;
  const value = new TextDecoder('utf-8', { fatal: true }).decode(raw).replace(/\r\n/g, '\n').trim();
  const match =
    /^(?:MIT License\n\s*)?Copyright \(c\) [0-9]{4}(?:-[0-9]{4})? [A-Za-z0-9 .,()'-]{1,128}\n\s*([\s\S]+)$/u.exec(
      value,
    );
  return !!match && match[1]!.replace(/\s+/gu, ' ') === MIT_BODY;
}
export async function inspectPackage(input: SubmissionMetadata, raw: Uint8Array) {
  requireFact(
    (await hash(raw)) === input.packageSha256 && raw.length === input.packageSize,
    'package_digest_mismatch',
  );
  const files = parseArchive(raw);
  requireFact(
    files.get('plugin.json')!.length <= 262144 && files.get('LICENSE')!.length > 0,
    'manifest_or_license_missing',
  );
  const manifest = canonicalJson(files.get('plugin.json')!);
  requireFact(
    typeof manifest === 'object' && manifest !== null && !Array.isArray(manifest),
    'invalid_manifest',
  );
  const shape = manifest as Record<string, unknown>;
  requireFact(
    shape.id === input.pluginId && shape.version === input.version && shape.name === input.name,
    'manifest_identity_mismatch',
  );
  const inventory = await fileInventory(files);
  const closed = files.size === 2 && isDeclarative(manifest, input);
  const searchable =
    canonical(input) + [...files.values()].map((raw) => new TextDecoder().decode(raw)).join('\n');
  requireFact(
    !/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[A-Z0-9]{16}|sk-(?:proj-)?[A-Za-z0-9_-]{32,})/u.test(
      searchable,
    ),
    'possible_embedded_secret',
  );
  return {
    files,
    manifest,
    inventory,
    closed,
    licenseRecognized: input.license === 'MIT' && recognizedMit(files.get('LICENSE')!),
    manifestSha256: await hash(files.get('plugin.json')!),
    inventorySha256: await hash(bytes(inventory)),
  };
}
export interface ValidationReport {
  schemaVersion: 1;
  policyVersion: string;
  checkedAt: string;
  packageSha256: string;
  metadataSha256: string;
  manifestSha256: string;
  inventorySha256: string;
  source: unknown;
  profile: string;
  checks: Record<string, string>;
  blockers: string[];
  reviewReasons: string[];
}
export async function validateSubmission(
  env: RegistryEnv,
  id: string,
  transport: typeof fetch = fetch,
): Promise<void> {
  const store = new SubmissionStore(env);
  const start = await store.get(id);
  if (!start || !['uploaded', 'validation_blocked'].includes(start.state)) return;
  let row: Submission;
  try {
    row = await store.transition(
      start,
      'validating',
      'validator',
      POLICY_VERSION,
      {},
      'AND ' + memberSql,
    );
  } catch {
    return;
  }
  let phase = 'policy';
  try {
    requireFact(row.policy_version === POLICY_VERSION, 'policy_changed');
    const input = metadata(JSON.parse(row.metadata_json), row.publisher_id);
    phase = 'custody';
    const raw = await packageBytes(env, row);
    phase = 'archive';
    const inspected = await inspectPackage(input, raw);
    phase = 'source';
    const source = await verifySource(
      input,
      row.publisher_id,
      env.REGISTRY_ID!,
      inspected.files,
      transport,
    );
    const blockers = inspected.closed
      ? []
      : [
          'core_semantic_validation',
          'dependency_and_advisory_review',
          'isolated_host_rehearsal',
          'executable_security_review',
        ];
    const report: ValidationReport = {
      schemaVersion: 1,
      policyVersion: POLICY_VERSION,
      checkedAt: timestamp(),
      packageSha256: row.package_sha256,
      metadataSha256: await hash(bytes(input)),
      manifestSha256: inspected.manifestSha256,
      inventorySha256: inspected.inventorySha256,
      source,
      profile: inspected.closed ? 'record-title-v1' : 'executable-or-unsupported',
      checks: {
        archive: 'canonical-stored-v1',
        manifest: inspected.closed ? 'closed-core-record-contract-v1' : 'identity-only',
        source: 'exact-commit-and-publisher-claim',
        secrets: 'known-credential-patterns-v1',
        dependencies: inspected.closed ? 'none-by-closed-profile' : 'not-validated',
        executableContent: inspected.closed
          ? 'absent-by-closed-profile'
          : 'requires-isolated-analysis',
        license: inspected.licenseRecognized ? 'exact-mit-text-v1' : 'human-review-required',
      },
      blockers,
      reviewReasons: inspected.closed
        ? inspected.licenseRecognized
          ? []
          : ['license_notices']
        : ['executable_or_unsupported_profile'],
    };
    phase = 'decision';
    const next = await store.transition(
      row,
      'needs_review',
      'validator',
      POLICY_VERSION,
      { report },
      'AND ' + memberSql,
    );
    if (!report.blockers.length && !report.reviewReasons.length) {
      await approve(env, next, null);
    }
  } catch (error) {
    const current = await store.get(id);
    if (!current || current.state !== 'validating' || current.revision !== row.revision) return;
    const code = error instanceof SubmissionError ? error.code : `validation_${phase}_unavailable`;
    const rejected = [
      'package_digest_mismatch',
      'source_namespace_claim_failed',
      'source_bytes_mismatch',
      'source_inventory_mismatch',
      'manifest_identity_mismatch',
      'possible_embedded_secret',
      'noncanonical_archive',
      'invalid_archive',
      'archive_checksum_failed',
    ].includes(code);
    await store
      .transition(
        current,
        rejected ? 'rejected' : 'validation_blocked',
        'validator',
        POLICY_VERSION,
        {
          report: {
            schemaVersion: 1,
            policyVersion: POLICY_VERSION,
            checkedAt: timestamp(),
            error: code,
            blockers: [code],
          },
        },
      )
      .catch(() => undefined);
  }
}
