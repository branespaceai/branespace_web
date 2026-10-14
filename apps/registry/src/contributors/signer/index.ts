import { runSigner, type SignerEnv } from './service';
import type { WorkerExecutionContextLike } from '../../worker/env';
export default {
  // No public route or caller-supplied signing payload. The signer claims exact approved rows.
  async fetch() {
    return new Response(null, { status: 404 });
  },
  async scheduled(_event: unknown, env: SignerEnv, context: WorkerExecutionContextLike) {
    context.waitUntil(runSigner(env));
  },
};
