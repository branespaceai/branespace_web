import type { IdentityConfiguration } from '../auth/config.ts';
import { accountFingerprints, clientFingerprints, recoveryConfiguration, recoveryAdapter, snapshot, type RecoveryEvidence } from './evidence.ts';

// Called only by the independent operator under external writer/ingress exclusion.
// No transaction emulation: interrupted D1 work stays closed and is explicitly resumed.
export async function reconcileCurrent(config: IdentityConfiguration, target: unknown, evidence: RecoveryEvidence,
  approvedClientIds: string[], retain: (value: RecoveryEvidence) => Promise<void>) {
  if (evidence.format !== 'braneid-recovery-v1' || !['captured', 'reconciling'].includes(evidence.state)
    || evidence.configuration !== await recoveryConfiguration(config, target)) {
    throw new Error('Recovery evidence does not admit this operation.');
  }
  const approval = [...approvedClientIds].sort();
  if (evidence.state === 'reconciling' && JSON.stringify(approval) !== JSON.stringify(evidence.approvedClientIds)) {
    throw new Error('Interrupted recovery requires the same approval.');
  }
  const adapter = await recoveryAdapter(config), data = await snapshot(adapter);
  const currentAccounts = new Map(evidence.accounts.map((row) => [row.id, row]));
  const currentClients = new Map(evidence.clients.map((row) => [row.id, row]));
  const accounts = await accountFingerprints(data, evidence.recoveryId);
  const clients = await clientFingerprints(data, evidence.recoveryId);
  const preserved = new Set(accounts.filter((row) => row.eligible && currentAccounts.get(row.id)?.eligible
    && currentAccounts.get(row.id)?.digest === row.digest).map((row) => row.id));
  const eligibleClients = new Set(clients.filter((row) => currentClients.get(row.id)?.eligible
    && currentClients.get(row.id)?.digest === row.digest).map((row) => row.id));
  if (approval.some((id) => !eligibleClients.has(id))) throw new Error('A selected client lacks current matching evidence.');
  const approved = new Set(approval);
  const resourceIds = new Set(data.oauthClientResource.filter((row) => approved.has(String(row.clientId))).map((row) => row.resourceId));
  const applying: RecoveryEvidence = { ...evidence, state: 'reconciling', approvedClientIds: approval };
  // Persist custody before the first database mutation; a completed journal is never reusable.
  await retain(applying);
  await adapter.updateMany({ model: 'oauthClient', where: [], update: { disabled: true } });
  await adapter.updateMany({ model: 'oauthResource', where: [], update: { disabled: true } });
  for (const row of data.account) if (!preserved.has(row.id)) {
    await adapter.update({ model: 'account', where: [{ field: 'id', value: row.id }], update: { password: null } });
  }
  for (const model of ['oauthAccessToken', 'oauthRefreshToken', 'oauthConsent', 'session', 'verification', 'oauthClientAssertion', 'jwks']) {
    await adapter.deleteMany({ model, where: [] });
  }
  for (const row of data.oauthResource) if (resourceIds.has(row.identifier)) {
    await adapter.update({ model: 'oauthResource', where: [{ field: 'id', value: row.id }], update: { disabled: false } });
  }
  for (const row of data.oauthClient) if (approved.has(String(row.clientId))) {
    await adapter.update({ model: 'oauthClient', where: [{ field: 'id', value: row.id }], update: { disabled: false } });
  }
  const result = { preservedPasswords: preserved.size, closedPasswords: data.account.length - preserved.size,
    approvedClients: approved.size, closedClients: data.oauthClient.length - approved.size };
  await retain({ ...applying, state: 'reconciled', result });
  return result;
}


export async function finishRecovery(config: IdentityConfiguration, target: unknown, evidence: RecoveryEvidence,
  retain: (value: RecoveryEvidence) => Promise<void>) {
  if (evidence.state !== 'reconciled'
    || evidence.configuration !== await recoveryConfiguration(config, target)) {
    throw new Error('Reconciled current recovery required.');
  }
  const adapter = await recoveryAdapter(config), data = await snapshot(adapter);
  const actual = await clientFingerprints(data, evidence.recoveryId);
  const expected = new Map(evidence.clients.filter((row) => evidence.approvedClientIds?.includes(row.id)).map((row) => [row.id, row]));
  for (const repair of evidence.clientRepairs ?? []) expected.set(repair.id, repair);
  for (const client of data.oauthClient) {
    const id = String(client.clientId), approved = expected.get(id), current = actual.find((row) => row.id === id);
    if (approved) {
      if (!current?.eligible || current.digest !== approved.digest) throw new Error('Client activation requires inspection.');
      expected.delete(id);
    } else if (client.disabled !== true) throw new Error('Unapproved active client requires inspection.');
  }
  if (expected.size) throw new Error('Approved client is missing.');
  // Retire temporary operator sessions even when their sign-out acknowledgement failed.
  for (const model of ['session', 'verification']) await adapter.deleteMany({ model, where: [] });
  await retain({ ...evidence, state: 'complete' });
}
