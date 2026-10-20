import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { readFile, stat, writeFile } from 'node:fs/promises';
import { betterAuth } from 'better-auth';
import { identityOptions } from '../src/auth/config.ts';
import { randomUUID, randomBytes } from 'node:crypto';
import { createLocalJWKSet, jwtVerify } from 'jose';
import { recoveryFixture } from './recovery-fixture.ts';
import { account, Browser, provision, verifyLogin, authorization, exchange, confidentialLogin } from './protocol-support.ts';
import { operateIdentity } from '../src/auth/operator.ts';
import { recoveryAdapter, snapshot } from '../src/recovery/evidence.ts';

for (const kind of ['postgres', 'd1'] as const) test(`compiled ${kind} ID recovery preserves only reconciled passwords and separately approved clients`, {
  timeout: 90_000, skip: kind === 'postgres' && process.env.ID_TEST_DOCKER_TLS !== '1',
}, async (t) => {
  const started = Date.now();
  const milestone = (phase: string) => t.diagnostic(`Recovery fixture: ${phase} (${Date.now() - started}ms)`);
  const fixture = await recoveryFixture(kind);
  try {
    const { userId, clientId } = await provision(fixture.config());
    const changed = { name: 'Changed', email: 'changed@example.invalid', password: randomBytes(32).toString('base64url') };
    const deleted = { name: 'Deleted', email: 'deleted@example.invalid', password: randomBytes(32).toString('base64url') };
    const rebound = { name: 'Rebound', email: 'rebound@example.invalid', password: randomBytes(32).toString('base64url') };
    const changedUser = await operateIdentity(fixture.config(), 'create-account', changed) as { accountId: string };
    const deletedUser = await operateIdentity(fixture.config(), 'create-account', deleted) as { accountId: string };
    const reboundUser = await operateIdentity(fixture.config(), 'create-account', rebound) as { accountId: string };
    let adapter = await recoveryAdapter(fixture.config());
    const initial = await snapshot(adapter);
    const primary = initial.oauthClient.find((row) => row.clientId === clientId)!;
    const revokedClient = randomUUID(), changedClient = randomUUID(), unapprovedClient = randomUUID(), resourceClient = randomUUID();
    const unsupportedClient = randomUUID(), transferredClient = randomUUID(), methodClient = randomUUID();
    for (const id of [revokedClient, changedClient, unapprovedClient, resourceClient, unsupportedClient, transferredClient, methodClient]) {
      const { id: _id, ...data } = primary;
      await adapter.create({ model: 'oauthClient', data: { ...data, clientId: id, tokenEndpointAuthMethod: id === unsupportedClient ? 'private_key_jwt' : data.tokenEndpointAuthMethod } });
    }
    const separateResource = 'https://secondary-resource.example.invalid';
    assert(initial.oauthResource[0]);
    const { id: _id, ...resource } = initial.oauthResource[0];
    await adapter.create({ model: 'oauthResource', data: { ...resource, identifier: separateResource } });
    await adapter.create({ model: 'oauthClientResource', data: { clientId: resourceClient, resourceId: separateResource } });
    await fixture.start();
    const browser = new Browser(fixture.issuer, fixture.transport);
    const before = await verifyLogin(browser, clientId, userId);
    const beforeToken = before.tokens.id_token; assert(beforeToken);
    const code = await authorization(browser, clientId);
    const previousCookie = browser.cookie;
    await fixture.backup();
    milestone('original accounts and backup prepared');
    await fixture.start();
    assert.equal((await exchange(browser, code)).status, 200);
    assert.equal((await exchange(browser, code)).status, 400);
    await browser.request('/api/auth/sign-out', {});
    const newPassword = randomBytes(32).toString('base64url');
    await operateIdentity(fixture.config(), 'recover-account', { email: changed.email, newPassword });
    adapter = await recoveryAdapter(fixture.config());
    await adapter.delete({ model: 'user', where: [{ field: 'id', value: deletedUser.accountId }] });
    await adapter.update({ model: 'user', where: [{ field: 'id', value: reboundUser.accountId }], update: { email: 'renamed@example.invalid' } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: revokedClient }], update: { disabled: true } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: changedClient }], update: { redirectUris: ['http://127.0.0.1:49153/changed'] } });
    await adapter.update({ model: 'oauthResource', where: [{ field: 'identifier', value: separateResource }], update: { accessTokenTtl: 60 } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: transferredClient }], update: { userId: changedUser.accountId } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: methodClient }],
      update: { applicationType: 'web', tokenEndpointAuthMethod: 'client_secret_post' } });
    await fixture.start('closed');
    assert.equal((await browser.request('/api/auth/sign-in/email', account)).status, 503);
    assert.equal((await browser.request('/.well-known/openid-configuration')).status, 503);
    const recoveryId = randomUUID();
    await assert.rejects(fixture.operator('recovery-capture', { recoveryId }, { ID_MAINTENANCE: undefined }));
    assert.deepEqual(await fixture.operator('recovery-capture', { recoveryId }), { recoveryEvidenceWritten: true });
    assert.equal((await stat(fixture.env.ID_RECOVERY_EVIDENCE_FILE!)).mode & 0o777, 0o600);
    const captured = await fixture.evidence();
    assert.equal(captured.state, 'captured');
    const content = await readFile(fixture.env.ID_RECOVERY_EVIDENCE_FILE!, 'utf8');
    for (const secret of [account.password, changed.password, newPassword, beforeToken, previousCookie]) assert(!content.includes(secret));
    await assert.rejects(fixture.operator('recovery-capture', { recoveryId }), 'capture cannot overwrite independent evidence');
    await fixture.restore();
    milestone('post-backup changes captured and backup restored');
    await fixture.start('closed');
    const approve = { recoveryId, reapproveClientIds: [clientId] };
    await assert.rejects(fixture.operator('recovery-reconcile', { ...approve, recoveryId: randomUUID() }));
    await assert.rejects(fixture.operator('recovery-reconcile', approve, { ID_RECOVERY_EVIDENCE_FILE: `${fixture.root}/missing.json` }));
    if (kind === 'postgres') await assert.rejects(fixture.operator('recovery-reconcile', approve, { ID_CORE_RESOURCE: 'https://wrong-resource.example.invalid' }));
    for (const id of [revokedClient, changedClient, resourceClient, unsupportedClient, transferredClient, methodClient]) {
      await assert.rejects(fixture.operator('recovery-reconcile', { recoveryId, reapproveClientIds: [id] }));
    }
    assert.equal((await fixture.evidence()).state, 'captured', 'rejected approval must not begin mutation');
    await fixture.retirementFault(true);
    await assert.rejects(fixture.operator('recovery-reconcile', approve));
    assert.equal((await fixture.evidence()).state, 'reconciling');
    adapter = await recoveryAdapter(fixture.config());
    const partial = await snapshot(adapter);
    assert(partial.oauthClient.every((row) => row.disabled === true));
    assert.equal((await browser.request('/api/auth/get-session')).status, 503, 'failure cannot reopen the configured service');
    await assert.rejects(fixture.operator('recovery-reconcile', { recoveryId, reapproveClientIds: [] }), 'resume cannot silently change approval');
    await fixture.retirementFault(false);
    assert.deepEqual(await fixture.operator('recovery-reconcile', approve), { recoveryReconciled: true });
    const complete = await fixture.evidence();
    assert.equal(complete.state, 'reconciled');
    milestone('failure and resumption of reconciliation checked');
    assert.deepEqual(complete.result, { preservedPasswords: 1, closedPasswords: 3, approvedClients: 1, closedClients: 7 });
    adapter = await recoveryAdapter(fixture.config());
    for (const model of ['session', 'verification', 'oauthConsent', 'oauthAccessToken', 'oauthRefreshToken', 'oauthClientAssertion', 'jwks']) {
      assert.equal(await adapter.count({ model }), 0, `${model} must not regain authority`);
    }
    const restored = await snapshot(adapter);
    assert(restored.user.some((row) => row.id === userId));
    assert(restored.user.some((row) => row.id === changedUser.accountId));
    assert.deepEqual(restored.oauthClient.filter((row) => row.disabled !== true).map((row) => row.clientId), [clientId]);
    assert.equal((await browser.request('/api/auth/sign-in/email', account)).status, 503, 'operator does not reopen admission');
    const ownerInput = `${fixture.root}/owner.json`, clientInput = `${fixture.root}/client.json`;
    await writeFile(ownerInput, JSON.stringify({ email: account.email, password: account.password }), { mode: 0o600 });
    const repairEnvironment = { ID_ACCOUNT_INPUT_FILE: ownerInput, ID_CLIENT_INPUT_FILE: clientInput,
      ID_CLIENT_OUTPUT_FILE: `${fixture.root}/unadmitted-client-output.json` };
    for (const id of [revokedClient, unsupportedClient, transferredClient, methodClient, randomUUID()]) {
      await writeFile(clientInput, JSON.stringify({ client_id: id, client_name: 'Unadmitted',
        redirect_uris: ['http://127.0.0.1:49152/oidc/callback'], purpose: 'core' }), { mode: 0o600 });
      await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, repairEnvironment));
      await assert.rejects(stat(repairEnvironment.ID_CLIENT_OUTPUT_FILE), 'identity admission fails before output or client mutation');
    }
    await adapter.update({ model: 'oauthResource', where: [{ field: 'identifier', value: fixture.config().coreResource }], update: { disabled: true } });
    await writeFile(clientInput, JSON.stringify({ client_id: unapprovedClient, client_name: 'Unapproved resource',
      redirect_uris: ['http://127.0.0.1:49152/oidc/callback'], purpose: 'core' }), { mode: 0o600 });
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, repairEnvironment), 'client repair cannot reopen resource policy');
    await adapter.update({ model: 'oauthResource', where: [{ field: 'identifier', value: fixture.config().coreResource }], update: { disabled: false } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: unapprovedClient }], update: { disabled: false } });
    await assert.rejects(fixture.operator('recovery-finish', { recoveryId }), 'unapproved active client prevents completion');
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: unapprovedClient }], update: { disabled: true } });
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }], update: { redirectUris: ['http://127.0.0.1:49153/tampered'] } });
    await assert.rejects(fixture.operator('recovery-finish', { recoveryId }), 'changed approved registration prevents completion');
    await adapter.update({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }], update: { redirectUris: primary.redirectUris } });
    assert.deepEqual(await fixture.operator('recovery-finish', { recoveryId }), { recoveryComplete: true });
    assert.equal((await fixture.evidence()).state, 'complete');
    milestone('client admission and completion checks passed');
    await fixture.start();
    const oldSession = new Browser(fixture.issuer, fixture.transport); oldSession.cookie = previousCookie;
    assert.equal(await (await oldSession.request('/api/auth/get-session')).json(), null);
    for (const credentials of [changed, { email: changed.email, password: newPassword }, deleted, rebound]) {
      assert.equal((await new Browser(fixture.issuer, fixture.transport).request('/api/auth/sign-in/email', credentials)).status, 401);
    }
    for (const id of [revokedClient, changedClient, unapprovedClient, resourceClient, unsupportedClient, transferredClient, methodClient]) {
      const query = new URLSearchParams({ client_id: id, response_type: 'code',
        redirect_uri: 'http://127.0.0.1:49152/oidc/callback', scope: 'openid',
        code_challenge: 'A'.repeat(43), code_challenge_method: 'S256', state: randomUUID() });
      const denied = await browser.request(`/api/auth/oauth2/authorize?${query}`);
      const target = denied.status === 302 ? denied.headers.get('location') : (await denied.json()).url;
      assert(target && new URL(target, fixture.issuer).searchParams.get('error') === 'client_disabled');
    }
    milestone('restored sessions, accounts and unapproved clients rejected');
    const fresh = new Browser(fixture.issuer, fixture.transport);
    const after = await verifyLogin(fresh, clientId, userId);
    const apiCode = await authorization(fresh, clientId, { resource: fixture.config().coreResource, scope: 'openid branespace:connect' });
    const apiResponse = await exchange(fresh, apiCode, { resource: fixture.config().coreResource });
    assert.equal(apiResponse.status, 200);
    const apiTokens = await apiResponse.json();
    const apiProof = await jwtVerify(apiTokens.access_token, createLocalJWKSet(after.jwks), {
      issuer: fixture.issuer, audience: fixture.config().coreResource, typ: 'at+jwt', algorithms: ['ES256'] });
    assert.equal(apiProof.payload.sub, userId);
    await assert.rejects(jwtVerify(beforeToken, createLocalJWKSet(after.jwks), { issuer: fixture.issuer, audience: clientId }));
    // Cached keys cannot be recalled; the relying application's freshness bounds remain necessary.
    await jwtVerify(beforeToken, createLocalJWKSet(before.jwks), { issuer: fixture.issuer, audience: clientId });
    await operateIdentity(fixture.config(), 'recover-account', { email: changed.email, newPassword });
    const recovered = new Browser(fixture.issuer, fixture.transport);
    assert.equal((await recovered.request('/api/auth/sign-in/email', { email: changed.email, password: newPassword })).status, 200);
    assert.equal((await (await recovered.request('/api/auth/get-session')).json()).user.id, changedUser.accountId);
    await assert.rejects(fixture.operator('recovery-reconcile', approve), 'completed evidence cannot authorize another rollback');
    assert.equal((await (await recovered.request('/api/auth/get-session')).json()).user.id, changedUser.accountId, 'rejected reuse cannot retire a new session');
  } finally {
    milestone('cleaning up disposable resources');
    await fixture.cleanup();
    milestone('disposable resources removed');
  }
});

// Keep the live-code proof separate from the longer account/client failure matrix.
// No token lifetime or clock is changed: inspect the actual persisted expiry.
for (const kind of ['postgres', 'd1'] as const) test(`compiled ${kind} recovery retires a restored code before its original expiry`, {
  timeout: 90_000, skip: kind === 'postgres' && process.env.ID_TEST_DOCKER_TLS !== '1',
}, async () => {
  const fixture = await recoveryFixture(kind);
  try {
    const { userId, clientId } = await provision(fixture.config());
    await fixture.start();
    const browser = new Browser(fixture.issuer, fixture.transport);
    const code = await authorization(browser, clientId);
    const adapter = await recoveryAdapter(fixture.config());
    const rows = await adapter.findMany<{ expiresAt: Date }>({ model: 'verification', limit: 2 });
    assert.equal(rows.length, 1, 'fixture has exactly one unconsumed authorization code');
    const expiresAt = new Date(rows[0]!.expiresAt).getTime();
    assert(Number.isFinite(expiresAt) && Date.now() < expiresAt);
    await fixture.backup();
    await fixture.start();
    assert.equal((await exchange(browser, code)).status, 200, 'original code was redeemable');
    assert.equal((await exchange(browser, code)).status, 400, 'original code was consumed once');
    await fixture.start('closed');
    const recoveryId = randomUUID();
    await fixture.operator('recovery-capture', { recoveryId });
    await fixture.restore();
    await fixture.start('closed');
    assert.equal(await (await recoveryAdapter(fixture.config())).count({ model: 'verification' }), 1,
      'restoration actually brings the unconsumed code back');
    await fixture.operator('recovery-reconcile', { recoveryId, reapproveClientIds: [clientId] });
    await fixture.operator('recovery-finish', { recoveryId });
    await fixture.start();
    const rejected = await exchange(browser, code);
    assert(Date.now() < expiresAt, 'code-retirement proof must finish before the recorded expiry');
    assert.equal(rejected.status, 400);
    assert.equal((await rejected.json()).error, 'invalid_grant');
    assert.equal(await (await recoveryAdapter(fixture.config())).count({ model: 'verification' }), 0);
    await verifyLogin(new Browser(fixture.issuer, fixture.transport), clientId, userId);
  } finally { await fixture.cleanup(); }
});

for (const kind of ['postgres', 'd1'] as const) test(`compiled ${kind} restore operator repairs a changed client without restoring its old secret or identity`, {
  timeout: 90_000, skip: kind === 'postgres' && process.env.ID_TEST_DOCKER_TLS !== '1',
}, async () => {
  const fixture = await recoveryFixture(kind);
  try {
    const initial = await provision(fixture.config());
    const otherOwner = { name: 'Other owner', email: 'other-owner@example.invalid', password: randomBytes(32).toString('base64url') };
    await operateIdentity(fixture.config(), 'create-account', otherOwner);
    const oldCallback = 'https://registry.example.invalid/old-callback';
    const newCallback = 'https://registry.example.invalid/api/account/callback';
    const created = await operateIdentity(fixture.config(), 'create-client', account,
      { client_name: 'Registry', redirect_uris: [oldCallback], purpose: 'identity' });
    assert('clientId' in created && typeof created.clientId === 'string' && typeof created.clientSecret === 'string');
    const clientId = created.clientId, oldSecret = created.clientSecret;
    const native = await operateIdentity(fixture.config(), 'create-client', account,
      { client_name: 'Native Core', redirect_uris: ['http://127.0.0.1:49153/old-callback'], purpose: 'core' });
    assert('clientId' in native && typeof native.clientId === 'string');
    await fixture.start();
    const browser = new Browser(fixture.issuer, fixture.transport);
    assert.equal((await confidentialLogin(browser, clientId, oldSecret, oldCallback)).subject, initial.userId);
    await fixture.backup();
    const auth = betterAuth(identityOptions(fixture.config(), true));
    const session = await auth.api.signInEmail({ body: account, returnHeaders: true });
    const headers = new Headers({ cookie: session.headers.getSetCookie().map((value) => value.split(';')[0]).join('; ') });
    await auth.api.adminUpdateOAuthClient({ headers, body: { client_id: clientId, update: { redirect_uris: [newCallback] } } });
    const changedSecret = (await auth.api.rotateClientSecret({ headers, body: { client_id: clientId } })).client_secret;
    assert(typeof changedSecret === 'string');
    await auth.api.adminUpdateOAuthClient({ headers, body: { client_id: native.clientId,
      update: { redirect_uris: ['http://127.0.0.1:49152/oidc/callback'] } } });
    await auth.api.signOut({ headers });
    await fixture.start('closed');
    const recoveryId = randomUUID();
    await fixture.operator('recovery-capture', { recoveryId });
    await fixture.restore(); await fixture.start('closed');
    await fixture.operator('recovery-reconcile', { recoveryId, reapproveClientIds: [initial.clientId] });
    const adapter = await recoveryAdapter(fixture.config());
    const row = () => adapter.findOne<Record<string, unknown>>({ model: 'oauthClient', where: [{ field: 'clientId', value: clientId }] });
    assert.equal((await row())?.disabled, true);
    const accountPath = `${fixture.root}/owner.json`, clientPath = `${fixture.root}/client.json`, output = `${fixture.root}/client-output.json`;
    const repair = { client_id: clientId, client_name: 'Restored Registry', redirect_uris: [newCallback], purpose: 'identity' as const };
    await writeFile(accountPath, JSON.stringify({ email: account.email, password: account.password }), { mode: 0o600 });
    await writeFile(clientPath, JSON.stringify(repair), { mode: 0o600 });
    const environment = { ID_ACCOUNT_INPUT_FILE: accountPath, ID_CLIENT_INPUT_FILE: clientPath, ID_CLIENT_OUTPUT_FILE: output };
    await assert.rejects(fixture.operator('repair-client', { recoveryId }, environment), 'repair cannot bypass its restore journal');
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId: randomUUID() }, environment));
    const wrongOwnerPath = `${fixture.root}/wrong-owner.json`;
    await writeFile(wrongOwnerPath, JSON.stringify({ email: otherOwner.email, password: otherOwner.password }), { mode: 0o600 });
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, {
      ...environment, ID_ACCOUNT_INPUT_FILE: wrongOwnerPath, ID_CLIENT_OUTPUT_FILE: `${fixture.root}/wrong-owner-output.json`,
    }), 'an authenticated different account cannot approve the client repair');
    const originalHash = (await row())?.clientSecret;
    await assert.rejects(operateIdentity(fixture.config(), 'repair-client', account, repair, async () => { throw new Error('Owned output unavailable.'); }));
    assert.equal((await row())?.disabled, true, 'credential retention failure cannot enable the client');
    assert((await row())?.clientSecret !== originalHash, 'failure occurred after the actual library secret rotation');
    await fixture.clientFault('activation', true);
    const preparedPath = `${fixture.root}/activation-failed.json`;
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, { ...environment, ID_CLIENT_OUTPUT_FILE: preparedPath }));
    assert.equal(JSON.parse(await readFile(preparedPath, 'utf8')).provisioning, 'repair_prepared');
    assert.equal((await row())?.disabled, true);
    assert.equal((await fixture.evidence()).clientRepairs[0].id, clientId, 'prepared custody precedes activation');
    await assert.rejects(fixture.operator('recovery-finish', { recoveryId }), 'a saved secret is not proof of activation');
    await fixture.clientFault('activation', false);
    await fixture.clientFault('signout', true);
    assert.deepEqual(await fixture.operator('recovery-repair-client', { recoveryId }, environment), { clientRecoveryConfirmed: true });
    assert.equal((await row())?.disabled, false);
    assert((await adapter.count({ model: 'session' })) > 0, 'library sign-out success does not prove database retirement');
    await assert.rejects(fixture.operator('recovery-finish', { recoveryId }), 'completion requires actual session retirement');
    assert.equal((await fixture.evidence()).state, 'reconciled');
    await fixture.clientFault('signout', false);
    const retained = JSON.parse(await readFile(output, 'utf8'));
    assert.equal(retained.clientId, clientId); assert.equal(retained.provisioning, 'repair_prepared');
    assert.equal((await stat(output)).mode & 0o777, 0o600);
    assert(typeof retained.clientSecret === 'string' && retained.clientSecret !== oldSecret && retained.clientSecret !== changedSecret);
    assert.equal((await row())?.userId, initial.userId);
    assert.equal((await row())?.disabled, false);
    assert.deepEqual((await row())?.redirectUris, [newCallback]);
    assert.equal((await browser.request('/api/auth/sign-in/email', account)).status, 503);
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, environment), 'the protected result cannot be overwritten');
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, { ...environment, ID_CLIENT_OUTPUT_FILE: `${fixture.root}/retry.json` }), 'an already active client is not silently rotated again');
    await writeFile(clientPath, JSON.stringify({ client_id: native.clientId, client_name: 'Restored native Core',
      redirect_uris: ['http://127.0.0.1:49152/oidc/callback'], purpose: 'core' }), { mode: 0o600 });
    const nativeOutput = `${fixture.root}/native-output.json`;
    assert.deepEqual(await fixture.operator('recovery-repair-client', { recoveryId }, {
      ...environment, ID_CLIENT_OUTPUT_FILE: nativeOutput,
    }), { clientRecoveryConfirmed: true });
    const retainedNative = JSON.parse(await readFile(nativeOutput, 'utf8'));
    assert.equal(retainedNative.clientId, native.clientId);
    assert.equal(retainedNative.clientSecret, undefined, 'native clients never receive a shared secret');
    await writeFile(clientPath, JSON.stringify(repair), { mode: 0o600 });
    assert.deepEqual(await fixture.operator('recovery-finish', { recoveryId }), { recoveryComplete: true });
    assert.equal(await adapter.count({ model: 'session' }), 0, 'completion retires the temporary operator session');
    await assert.rejects(fixture.operator('recovery-repair-client', { recoveryId }, { ...environment, ID_CLIENT_OUTPUT_FILE: `${fixture.root}/after-completion.json` }));
    await assert.rejects(fixture.operator('recovery-finish', { recoveryId }));
    await fixture.start();
    assert.equal((await confidentialLogin(browser, clientId, retained.clientSecret, newCallback)).subject, initial.userId);
    assert.deepEqual(await confidentialLogin(browser, clientId, oldSecret, newCallback), { status: 400, error: 'invalid_client' });
    assert.deepEqual(await confidentialLogin(browser, clientId, changedSecret, newCallback), { status: 400, error: 'invalid_client' });
    const oldRedirect = await confidentialLogin(browser, clientId, retained.clientSecret, oldCallback);
    assert(oldRedirect.error, 'historical callback no longer authorizes a login');
    await verifyLogin(new Browser(fixture.issuer, fixture.transport), initial.clientId, initial.userId);
    const nativeBrowser = new Browser(fixture.issuer, fixture.transport);
    const nativeCode = await authorization(nativeBrowser, native.clientId, { resource: fixture.config().coreResource, scope: 'openid branespace:connect' });
    const nativeResponse = await exchange(nativeBrowser, nativeCode, { resource: fixture.config().coreResource });
    assert.equal(nativeResponse.status, 200);
    const nativeTokens = await nativeResponse.json();
    const nativeKeys = createLocalJWKSet(await (await nativeBrowser.request('/api/auth/jwks')).json());
    const nativeIdentity = await jwtVerify(nativeTokens.id_token, nativeKeys, { issuer: fixture.issuer, audience: native.clientId, algorithms: ['ES256'] });
    const nativeAccess = await jwtVerify(nativeTokens.access_token, nativeKeys, { issuer: fixture.issuer, audience: fixture.config().coreResource, typ: 'at+jwt', algorithms: ['ES256'] });
    assert.equal(nativeIdentity.payload.sub, initial.userId); assert.equal(nativeIdentity.payload.nonce, nativeCode.nonce);
    assert.equal(nativeAccess.payload.sub, initial.userId);
    assert.equal((await row())?.clientId, clientId);
  } finally { await fixture.cleanup(); }
});
