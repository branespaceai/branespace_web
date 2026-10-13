import { createIdentity, type IdentityConfiguration } from '../../auth/config.ts';
import { identityHandler } from '../../http/handler.ts';

import { readIdentitySecret } from '../../auth/secrets.ts';
import { maintenanceResponse } from '../../http/maintenance.ts';

interface Environment {
  ID_MAINTENANCE?: string;
  ID_DB: NonNullable<IdentityConfiguration['database']>;
  ID_ISSUER: string;
  ID_SECRET: string;
  ID_CORE_RESOURCE?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Environment): Promise<Response> {
    try {
    const maintenance = maintenanceResponse(env.ID_MAINTENANCE);
    if (maintenance) return maintenance;
    const auth = createIdentity({ issuer: env.ID_ISSUER, ...readIdentitySecret(env.ID_SECRET), database: env.ID_DB, coreResource: env.ID_CORE_RESOURCE });
    return await identityHandler(auth, env.ASSETS ? (input) => env.ASSETS!.fetch(input) : undefined)(request);
    } catch { return Response.json({ error: 'identity_service_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
  },
};
