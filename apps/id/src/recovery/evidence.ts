import { identitySecrets } from '../auth/secrets.ts';
import { createIdentity, type IdentityConfiguration, type Identity } from '../auth/config.ts';

type Adapter = Awaited<Identity['$context']>['adapter'];
export type Row = Record<string, unknown> & { id: string };
export interface Snapshot { user: Row[]; account: Row[]; oauthClient: Row[]; oauthResource: Row[]; oauthClientResource: Row[] }
export interface Fingerprint { id: string; digest: string; eligible: boolean }
export interface ClientFingerprint extends Fingerprint { bindingDigest: string }
export interface RecoveryEvidence {
  format: 'braneid-recovery-v1'; recoveryId: string; configuration: string; capturedAt: string;
  state: 'captured' | 'reconciling' | 'reconciled' | 'complete'; accounts: Fingerprint[]; clients: ClientFingerprint[];
  approvedClientIds?: string[];
  clientRepairs?: ClientFingerprint[];
  result?: { preservedPasswords: number; closedPasswords: number; approvedClients: number; closedClients: number };
}

const models = ['user', 'account', 'oauthClient', 'oauthResource', 'oauthClientResource'] as const;
const maximumRows = 10_000;
function canonical(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([, field]) => field !== undefined).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, field]) => [key, canonical(field)]));
  return value;
}
export async function fingerprint(value: unknown): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(canonical(value))));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
export function recoveryConfiguration(config: IdentityConfiguration, target: unknown) {
  return fingerprint([config.issuer, identitySecrets(config), config.coreResource ?? null, target]);
}
export async function recoveryAdapter(config: IdentityConfiguration): Promise<Adapter> {
  const context = await createIdentity(config).$context;
  if (!context.checkSchema) throw new Error('Schema validation unavailable.');
  await context.checkSchema();
  return context.adapter;
}
export async function snapshot(adapter: Adapter): Promise<Snapshot> {
  const result = {} as Snapshot;
  for (const model of models) {
    const rows = await adapter.findMany<Row>({ model, limit: maximumRows + 1, sortBy: { field: 'id', direction: 'asc' } });
    if (rows.length > maximumRows || new Set(rows.map((row) => row.id)).size !== rows.length
      || rows.some((row) => typeof row.id !== 'string' || !row.id)) throw new Error('Recovery snapshot exceeds its profile.');
    result[model] = rows;
  }
  // Supporting another login method needs its own reconciliation semantics.
  if (result.account.some((row) => row.providerId !== 'credential' || row.accessToken || row.refreshToken || row.idToken)) {
    throw new Error('Unsupported recovery login method.');
  }
  return result;
}
export async function accountFingerprints(data: Snapshot, recoveryId: string): Promise<Fingerprint[]> {
  const users = new Map(data.user.map((row) => [row.id, row]));
  return await Promise.all(data.account.map(async (row) => {
    const user = users.get(String(row.userId));
    return { id: row.id, eligible: !!user && typeof row.password === 'string' && row.password.length > 0,
      digest: await fingerprint([recoveryId, { id: row.id, accountId: row.accountId,
        providerId: row.providerId, userId: row.userId, password: row.password },
        user && { id: user.id, email: user.email, emailVerified: user.emailVerified, createdAt: user.createdAt }]) };
  }));
}
export async function clientFingerprints(data: Snapshot, recoveryId: string): Promise<ClientFingerprint[]> {
  const resources = new Map(data.oauthResource.map((row) => [String(row.identifier), row]));
  const withoutDisabled = ({ disabled: _disabled, ...row }: Row) => row;
  return await Promise.all(data.oauthClient.map(async (client) => {
    const links = data.oauthClientResource.filter((row) => row.clientId === client.clientId);
    const selected = links.map((link) => resources.get(String(link.resourceId)));
    // Other client methods can have their own replay state (for example JWT
    // assertion identifiers). Do not reopen one by clearing that state.
    const supportedMethod = client.tokenEndpointAuthMethod === 'none' || client.tokenEndpointAuthMethod === 'client_secret_post';
    return { id: String(client.clientId), eligible: supportedMethod && client.disabled !== true
      && selected.every((row) => row && row.disabled !== true),
      bindingDigest: await fingerprint([recoveryId, client.id, client.clientId, client.userId,
        client.tokenEndpointAuthMethod, client.applicationType, client.subjectType ?? 'public']),
      digest: await fingerprint([recoveryId, withoutDisabled(client), links, selected.map((row) => row && withoutDisabled(row))]) };
  }));
}
export async function captureCurrent(config: IdentityConfiguration, target: unknown, recoveryId: string): Promise<RecoveryEvidence> {
  const data = await snapshot(await recoveryAdapter(config));
  return { format: 'braneid-recovery-v1', recoveryId, state: 'captured', capturedAt: new Date().toISOString(),
    configuration: await recoveryConfiguration(config, target),
    accounts: await accountFingerprints(data, recoveryId), clients: await clientFingerprints(data, recoveryId) };
}
