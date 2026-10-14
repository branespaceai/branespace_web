import type { RegistryEnv } from '../../worker/env';
import { publish, type Release } from '../../worker/publication';
import {
  bytes,
  canonical,
  hash,
  head,
  hex,
  metadataSet,
  putObject,
  type Metadata,
  type Role,
  type Target,
} from '../../worker/publication_store';
import { approvalFence, checkedReport, type Approval } from '../intake/approval';
import { metadata, POLICY_VERSION, requireFact } from '../intake/policy';
import { inspectPackage, packageBytes } from '../intake/validation';
import { SubmissionStore, timestamp, type Submission } from '../intake/storage';

export interface SignerEnv extends RegistryEnv {
  REGISTRY_TUF_TARGETS_KEY?: string;
  REGISTRY_SIGNER?: 'enabled';
}
async function sign(
  env: SignerEnv,
  role: 'targets' | 'snapshot' | 'timestamp',
  root: Metadata,
  signed: Metadata['signed'],
) {
  const encoded = env[`REGISTRY_TUF_${role.toUpperCase()}_KEY` as keyof SignerEnv];
  requireFact(typeof encoded === 'string', 'signing_authority_unavailable', 503);
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)),
    'Ed25519',
    false,
    ['sign'],
  );
  const sig = hex(await crypto.subtle.sign('Ed25519', privateKey, bytes(signed)));
  return putObject(
    env,
    bytes({ signed, signatures: [{ keyid: root.signed.roles![role].keyids[0], sig }] }),
  );
}
export async function verifyApproval(env: SignerEnv, row: Submission) {
  const report = checkedReport(row),
    approval = JSON.parse(row.approval_json ?? 'null') as Approval | null;
  requireFact(
    approval &&
      approval.schemaVersion === 1 &&
      approval.policyVersion === POLICY_VERSION &&
      approval.packageSha256 === row.package_sha256 &&
      approval.reportSha256 === (await hash(bytes(report))) &&
      approval.metadataSha256 === (await hash(new TextEncoder().encode(row.metadata_json))) &&
      report.metadataSha256 === approval.metadataSha256 &&
      ['automatic', 'human'].includes(approval.kind) &&
      (approval.kind === 'automatic'
        ? approval.reviewer === null && report.reviewReasons.length === 0
        : !!approval.reviewer),
    'approval_invalid',
    409,
  );
  const store = new SubmissionStore(env),
    fence = approvalFence(approval);
  const current = await store.db
    .prepare(`SELECT id FROM registry_submissions WHERE id=? AND revision=? ${fence.sql}`)
    .bind(row.id, row.revision, ...fence.values)
    .first();
  requireFact(current, 'approval_authority_changed', 409);
  const input = metadata(JSON.parse(row.metadata_json), row.publisher_id),
    raw = await packageBytes(env, row);
  const inspected = await inspectPackage(input, raw);
  requireFact(
    inspected.closed &&
      inspected.manifestSha256 === report.manifestSha256 &&
      inspected.inventorySha256 === report.inventorySha256 &&
      (approval.kind === 'human' || inspected.licenseRecognized),
    'approval_content_changed',
    409,
  );
  return { approval, fence, input, raw, inspected };
}
export async function publishSubmission(env: SignerEnv, id: string): Promise<void> {
  requireFact(env.REGISTRY_SIGNER === 'enabled', 'signer_unavailable', 503);
  const store = new SubmissionStore(env),
    queued = await store.get(id);
  if (!queued || queued.state !== 'approved') return;
  // All authority, content and key availability checks precede the publication attempt.
  const { approval, fence, input, raw, inspected } = await verifyApproval(env, queued);
  requireFact(
    env.REGISTRY_TUF_TARGETS_KEY && env.REGISTRY_TUF_SNAPSHOT_KEY && env.REGISTRY_TUF_TIMESTAMP_KEY,
    'signing_authority_unavailable',
    503,
  );
  const current = await head(env);
  const refs = Object.fromEntries(
    ['root', 'targets', 'snapshot', 'timestamp'].map((role) => [
      role,
      current[(role + '_sha256') as keyof typeof current],
    ]),
  ) as Record<Role, string>;
  const previous = await metadataSet(env, refs);
  const generation = crypto.randomUUID().replaceAll('-', '');
  let row: Submission;
  try {
    row = await store.transition(
      queued,
      'publishing',
      'signer',
      POLICY_VERSION,
      { generation },
      fence.sql,
      fence.values,
    );
  } catch {
    return;
  }
  try {
    await putObject(env, raw);
    const release: Release = {
      schemaVersion: 1,
      profile: 'branespace.registry.package.v2',
      registryId: env.REGISTRY_ID!,
      pluginId: input.pluginId,
      version: input.version,
      name: input.name,
      manifestSha256: inspected.manifestSha256,
      package: {
        target: `packages/${row.package_sha256}.bspkg`,
        sha256: row.package_sha256,
        sizeBytes: row.package_size,
      },
      source: { repository: input.repository, commit: input.commit, subpath: input.subpath },
      license: input.license,
      compatibility: {
        python: '3.14',
        coreVersion: input.coreVersion,
        platforms: input.platforms,
        architectures: input.architectures,
      },
      files: inspected.inventory,
    };
    const releaseRef = await putObject(env, bytes(release));
    const additions: Record<string, Target> = {
      [release.package.target]: { length: raw.length, hashes: { sha256: row.package_sha256 } },
      [`releases/${input.pluginId}/${input.version}.json`]: {
        length: releaseRef.sizeBytes,
        hashes: { sha256: releaseRef.sha256 },
      },
    };
    for (const [path, ref] of Object.entries(additions)) {
      const old = previous.values.targets.signed.targets![path];
      requireFact(!old || canonical(old) === canonical(ref), 'immutable_target_conflict', 409);
    }
    const expiry = (days: number) =>
      new Date(Date.now() + days * 86400000).toISOString().replace(/\.\d{3}Z$/, 'Z');
    const targets = await sign(env, 'targets', previous.values.root, {
      _type: 'targets',
      spec_version: '1.0.31',
      version: previous.values.targets.signed.version + 1,
      expires: expiry(89),
      targets: { ...previous.values.targets.signed.targets, ...additions },
    });
    refs.targets = targets.sha256;
    const snapshot = await sign(env, 'snapshot', previous.values.root, {
      _type: 'snapshot',
      spec_version: '1.0.31',
      version: previous.values.snapshot.signed.version + 1,
      expires: expiry(7),
      meta: {
        'targets.json': {
          version: previous.values.targets.signed.version + 1,
          length: targets.sizeBytes,
          hashes: { sha256: targets.sha256 },
        },
      },
    });
    refs.snapshot = snapshot.sha256;
    const stamp = await sign(env, 'timestamp', previous.values.root, {
      _type: 'timestamp',
      spec_version: '1.0.31',
      version: previous.values.timestamp.signed.version + 1,
      expires: expiry(1),
      meta: {
        'snapshot.json': {
          version: previous.values.snapshot.signed.version + 1,
          length: snapshot.sizeBytes,
          hashes: { sha256: snapshot.sha256 },
        },
      },
    });
    refs.timestamp = stamp.sha256;
    const candidate = {
      schemaVersion: 1,
      generation,
      previousGeneration: current.generation,
      registryId: env.REGISTRY_ID!,
      metadata: refs,
      releases: [
        {
          releaseSha256: releaseRef.sha256,
          manifest: canonical(inspected.manifest),
          summary: input.summary,
          description: input.description,
          category: 'records',
        },
      ],
    };
    const now = timestamp(),
      approvalSha = await hash(bytes(approval));
    const statements = [
      store.db
        .prepare(
          `UPDATE registry_submissions SET state='published',revision=revision+1,actor_kind='signer',actor_ref=?,updated_at=?
      WHERE id=? AND state='publishing' AND revision=? AND policy_version=? AND report_json=? AND approval_json=?
      AND julianday(?) - julianday(json_extract(report_json,'$.checkedAt')) < 1 ${fence.sql}`,
        )
        .bind(
          POLICY_VERSION,
          now,
          row.id,
          row.revision,
          POLICY_VERSION,
          row.report_json,
          row.approval_json,
          now,
          ...fence.values,
        ),
      store.db
        .prepare(
          `INSERT INTO registry_submission_publication_receipts(submission_id,generation,approval_sha256,committed_guard)
        VALUES (?,?,?,CASE WHEN EXISTS (SELECT 1 FROM registry_submissions WHERE id=? AND state='published' AND revision=? AND publication_generation=?) THEN 1 ELSE 0 END)`,
        )
        .bind(row.id, generation, approvalSha, row.id, row.revision + 1, generation),
    ];
    const result = await publish(env, candidate, await hash(bytes(candidate)), {
      publisherId: row.publisher_id,
      additions: statements,
    });
    if (!result.ok) throw new Error('publication_outcome_unknown');
  } catch {
    // The batch may have committed. Read authoritative state, never resend an uncertain attempt.
    const actual = await store.get(row.id);
    if (actual?.state === 'publishing' && actual.revision === row.revision) {
      await store
        .transition(actual, 'outcome_unknown', 'signer', POLICY_VERSION)
        .catch(() => undefined);
    }
  }
}
export async function runSigner(env: SignerEnv): Promise<void> {
  if (env.REGISTRY_SIGNER !== 'enabled' || !env.REGISTRY_DB) return;
  const next = await env.REGISTRY_DB.prepare(
    "SELECT id FROM registry_submissions WHERE state='approved' ORDER BY updated_at LIMIT 1",
  ).first<{ id: string }>();
  if (!next) return;
  try {
    await publishSubmission(env, next.id);
  } catch {
    const store = new SubmissionStore(env),
      row = await store.get(next.id);
    if (row?.state === 'approved')
      await store
        .transition(row, 'validation_blocked', 'signer', POLICY_VERSION, {
          report: {
            error: 'signer_preflight_failed',
            blockers: ['revalidate_current_authority_content_and_signer'],
          },
        })
        .catch(() => undefined);
  }
}
