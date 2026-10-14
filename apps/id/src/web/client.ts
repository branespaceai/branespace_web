import { createAuthClient } from 'better-auth/solid';
import { oauthProviderClient } from '@better-auth/oauth-provider/client';
export const auth = createAuthClient({ plugins: [oauthProviderClient()] });
