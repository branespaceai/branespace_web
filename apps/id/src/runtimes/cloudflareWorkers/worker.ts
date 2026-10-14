import type { EmailBinding } from '@branespace/transactional-email';
import { EnrollmentStore } from '../../enrollment/store.ts';
import { createIdentity, type IdentityConfiguration } from '../../auth/config.ts';
import { identityHandler } from '../../http/handler.ts';

import { readIdentitySecret } from '../../auth/secrets.ts';
import { maintenanceResponse } from '../../http/maintenance.ts';

interface Environment {
  ID_MAINTENANCE?: string;
  ID_ENROLLMENT?: string;
  MAIL_FROM?: string;
  EMAIL?: EmailBinding;
  ID_DB: NonNullable<IdentityConfiguration['database']>;
  ID_ISSUER: string;
  ID_SECRET: string;
  ID_CORE_RESOURCE?: string;
  ASSETS?: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(
    request: Request,
    env: Environment,
    context: { waitUntil(task: Promise<unknown>): void },
  ): Promise<Response> {
    try {
      const maintenance = maintenanceResponse(env.ID_MAINTENANCE);
      if (maintenance) return maintenance;
      const enabled = env.ID_ENROLLMENT === 'enabled';
      if ((env.ID_ENROLLMENT && !enabled) || (enabled && (!env.EMAIL || !env.MAIL_FROM)))
        throw new Error('Email enrollment unavailable');
      const database = env.ID_DB as unknown as {
        prepare(sql: string): {
          bind(...values: (string | number | null)[]): { first<T>(): Promise<T | null> };
        };
      };
      const enrollment = enabled
        ? {
            from: env.MAIL_FROM!,
            mail: env.EMAIL!,
            store: new EnrollmentStore({
              one: (sql, values) =>
                database
                  .prepare(sql.replace(/\$(\d+)/g, '?$1'))
                  .bind(...values)
                  .first(),
            }),
            background: (task: Promise<unknown>) => context.waitUntil(task),
            clientAddress: (input?: Request) => input?.headers.get('cf-connecting-ip') ?? 'unknown',
          }
        : undefined;
      const auth = createIdentity({
        issuer: env.ID_ISSUER,
        ...readIdentitySecret(env.ID_SECRET),
        database: env.ID_DB,
        coreResource: env.ID_CORE_RESOURCE,
        enrollment,
      });
      return await identityHandler(
        auth,
        env.ASSETS ? (input) => env.ASSETS!.fetch(input) : undefined,
      )(request);
    } catch {
      return Response.json(
        { error: 'identity_service_unavailable' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  },
};
