import { constants } from 'node:fs';
import { open, rename, unlink } from 'node:fs/promises';
import { dirname, isAbsolute } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { IdentityConfiguration } from '../../auth/config.ts';
import { captureCurrent, recoveryConfiguration, recoveryAdapter, snapshot, clientFingerprints, type RecoveryEvidence } from '../../recovery/evidence.ts';
import { reconcileCurrent, finishRecovery } from '../../recovery/reconcile.ts';
import { exactObject, protectedText, operateFromFiles, type RecoveryCommand } from './operator-files.ts';

const maximumEvidenceBytes = 8 * 1024 * 1024;
async function syncParent(path: string) {
  const parent = await open(dirname(path), constants.O_RDONLY);
  try { await parent.sync(); } finally { await parent.close(); }
}
async function writeNew(path: string, value: unknown) {
  const bytes = Buffer.from(JSON.stringify(value) + '\n');
  if (bytes.length > maximumEvidenceBytes) throw new Error('Recovery evidence exceeds its bound.');
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(bytes); await file.sync(); } finally { await file.close(); }
  await syncParent(path);
}
function evidenceInput(value: unknown): RecoveryEvidence {
  const object = exactObject(value, ['format', 'recoveryId', 'configuration', 'capturedAt', 'state',
    'accounts', 'clients', 'approvedClientIds', 'clientRepairs', 'result'],
  ['format', 'recoveryId', 'configuration', 'capturedAt', 'state', 'accounts', 'clients']);
  if (object.format !== 'braneid-recovery-v1' || typeof object.recoveryId !== 'string'
    || typeof object.configuration !== 'string' || !/^[a-f0-9]{64}$/.test(object.configuration)
    || typeof object.capturedAt !== 'string' || !Number.isFinite(Date.parse(object.capturedAt))
    || !['captured', 'reconciling', 'reconciled', 'complete'].includes(String(object.state))) throw new Error('Invalid recovery evidence.');
  for (const name of ['accounts', 'clients', 'clientRepairs']) {
    const rows = name === 'clientRepairs' ? object[name] ?? [] : object[name];
    if (!Array.isArray(rows) || rows.length > 10_000) throw new Error('Invalid recovery evidence.');
    const ids = new Set<string>();
    for (const value of rows) {
      const fields = name === 'accounts' ? ['id', 'digest', 'eligible'] : ['id', 'digest', 'eligible', 'bindingDigest'];
      const row = exactObject(value, fields, fields);
      if (typeof row.id !== 'string' || !row.id || row.id.length > 512 || ids.has(row.id)
        || typeof row.digest !== 'string' || !/^[a-f0-9]{64}$/.test(row.digest)
        || typeof row.eligible !== 'boolean'
        || (name !== 'accounts' && (typeof row.bindingDigest !== 'string' || !/^[a-f0-9]{64}$/.test(row.bindingDigest)))) throw new Error('Invalid recovery evidence.');
      ids.add(row.id);
    }
  }
  if (object.state !== 'captured' && (!Array.isArray(object.approvedClientIds)
    || object.approvedClientIds.some((id) => typeof id !== 'string'))) throw new Error('Invalid recovery approval.');
  return object as unknown as RecoveryEvidence;
}

export async function recoverFromFiles(config: IdentityConfiguration, target: unknown, command: RecoveryCommand,
  env: NodeJS.ProcessEnv = process.env): Promise<Record<string, boolean>> {
  if (env.ID_MAINTENANCE !== 'closed') throw new Error('Independent closed maintenance required.');
  const input = exactObject(JSON.parse(await protectedText(env.ID_RECOVERY_INPUT_FILE)),
    command !== 'recovery-reconcile' ? ['recoveryId'] : ['recoveryId', 'reapproveClientIds'],
    command !== 'recovery-reconcile' ? ['recoveryId'] : ['recoveryId', 'reapproveClientIds']);
  if (typeof input.recoveryId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(input.recoveryId)) {
    throw new Error('Explicit recovery UUID required.');
  }
  const path = env.ID_RECOVERY_EVIDENCE_FILE;
  if (!path || !isAbsolute(path) || path === env.ID_RECOVERY_INPUT_FILE) throw new Error('Independent protected evidence path required.');
  const lockPath = `${path}.lock`;
  const lock = await open(lockPath, 'wx', 0o600);
  try {
    await lock.writeFile(JSON.stringify({ process: process.pid, recoveryId: input.recoveryId }));
    await lock.sync(); await syncParent(lockPath);
    if (command === 'recovery-capture') {
      await writeNew(path, await captureCurrent(config, target, input.recoveryId));
      return { recoveryEvidenceWritten: true };
    }
    const evidence = evidenceInput(JSON.parse(await protectedText(path, maximumEvidenceBytes)));
    if (evidence.recoveryId !== input.recoveryId) throw new Error('Recovery identity mismatch.');
    const retain = async (updated: RecoveryEvidence) => {
      const temporary = `${path}.${randomUUID()}.pending`;
      try { await writeNew(temporary, updated); await rename(temporary, path); await syncParent(path); }
      finally { await unlink(temporary).catch((error: NodeJS.ErrnoException) => { if (error.code !== 'ENOENT') throw error; }); }
    };
    if (command === 'recovery-finish') {
      await finishRecovery(config, target, evidence, retain);
      return { recoveryComplete: true };
    }
    if (command === 'recovery-repair-client') {
      const client = exactObject(JSON.parse(await protectedText(env.ID_CLIENT_INPUT_FILE)),
        ['client_id', 'client_name', 'redirect_uris', 'purpose'], ['client_id', 'client_name', 'redirect_uris', 'purpose']);
      if (evidence.state !== 'reconciled'
        || evidence.configuration !== await recoveryConfiguration(config, target)
        || typeof client.client_id !== 'string'
        || !evidence.clients.some((entry) => entry.id === client.client_id && entry.eligible)) {
        throw new Error('Current client admission and open recovery window required.');
      }
      const restored = await clientFingerprints(await snapshot(await recoveryAdapter(config)), evidence.recoveryId);
      const currentBinding = evidence.clients.find((entry) => entry.id === client.client_id)!.bindingDigest;
      if (restored.find((entry) => entry.id === client.client_id)?.bindingDigest !== currentBinding) {
        throw new Error('Client identity, owner and authentication method must remain unchanged.');
      }
      await operateFromFiles(config, 'repair-client', env, client, async () => {
        const data = await snapshot(await recoveryAdapter(config));
        const prepared = (await clientFingerprints(data, evidence.recoveryId)).find((row) => row.id === client.client_id);
        if (!prepared) throw new Error('Prepared client is missing.');
        await retain({ ...evidence, clientRepairs: [...(evidence.clientRepairs ?? []).filter((row) => row.id !== client.client_id),
          { ...prepared, eligible: true }] });
      });
      return { clientRecoveryConfirmed: true };
    }
    const clients = input.reapproveClientIds;
    if (!Array.isArray(clients) || clients.length > 100 || clients.some((id) => typeof id !== 'string' || !id || id.length > 512)
      || new Set(clients).size !== clients.length) throw new Error('Explicit bounded client approval required.');
    await reconcileCurrent(config, target, evidence, clients, retain);
    return { recoveryReconciled: true };
  } finally { await lock.close(); await unlink(lockPath); await syncParent(lockPath); }
}
