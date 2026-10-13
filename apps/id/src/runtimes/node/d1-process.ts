import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { operatorCommand } from './operator-files.ts';

const REQUEST_MS = 60_000;
const SETTLEMENT_MS = 3_000;

// One short-lived process owns platform initialization, library mutation and
// disposal. Platform initialization can fail before returning a disposal handle.
// Reaping local processes cannot prove the outcome of a remote mutation/preview.
export async function runD1Operator(
  commandValue: string | undefined,
  environment: NodeJS.ProcessEnv = process.env,
  deadlineMs = REQUEST_MS,
): Promise<Record<string, unknown>> {
  const command = operatorCommand(commandValue);
  if (!Number.isInteger(deadlineMs) || deadlineMs < 1 || deadlineMs > REQUEST_MS)
    throw new Error('Invalid deadline.');
  if (process.platform === 'win32') throw new Error('D1 operator process custody requires POSIX.');
  const path = fileURLToPath(
    new URL(
      import.meta.url.endsWith('.ts') ? './d1-worker.ts' : './d1-worker.mjs',
      import.meta.url,
    ),
  );
  const env: NodeJS.ProcessEnv = {
    PATH: environment.PATH,
    HOME: environment.HOME,
    TMPDIR: environment.TMPDIR,
    ID_D1_TARGET_FILE: environment.ID_D1_TARGET_FILE,
    ID_ACCOUNT_INPUT_FILE: environment.ID_ACCOUNT_INPUT_FILE,
    ID_CLIENT_INPUT_FILE: environment.ID_CLIENT_INPUT_FILE,
    ID_CLIENT_OUTPUT_FILE: environment.ID_CLIENT_OUTPUT_FILE,
    ID_MAINTENANCE: environment.ID_MAINTENANCE,
    ID_RECOVERY_INPUT_FILE: environment.ID_RECOVERY_INPUT_FILE,
    ID_RECOVERY_EVIDENCE_FILE: environment.ID_RECOVERY_EVIDENCE_FILE,
    WRANGLER_SEND_METRICS: 'false',
    WRANGLER_LOG: 'none',
    WRANGLER_WRITE_LOGS: 'false',
    CLOUDFLARE_CF_FETCH_ENABLED: 'false',
    CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
  };
  const child = spawn(process.execPath, ['--experimental-strip-types', path, command], {
    env,
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  return await new Promise((resolve, reject) => {
    let result: Record<string, unknown> | undefined;
    let interrupted = false;
    let force: NodeJS.Timeout | undefined;
    const signal = (name: NodeJS.Signals) => {
      if (!child.pid) return;
      try {
        process.kill(-child.pid, name);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ESRCH') interrupted = true;
      }
    };
    const interrupt = () => {
      if (interrupted) return;
      interrupted = true;
      signal('SIGTERM');
      force = setTimeout(() => signal('SIGKILL'), SETTLEMENT_MS);
    };
    const deadline = setTimeout(interrupt, deadlineMs);
    process.on('SIGTERM', interrupt);
    process.on('SIGINT', interrupt);
    child.on('message', (message: unknown) => {
      if (!message || typeof message !== 'object') return;
      const reply = message as { ok?: unknown; result?: unknown };
      const value = reply.result;
      if (reply.ok !== true || !value || typeof value !== 'object' || Array.isArray(value)) return;
      const fields = value as Record<string, unknown>;
      if (Object.keys(fields).length !== 1) return;
      if (
        (command === 'create-account' &&
          typeof fields.accountId === 'string' &&
          /^[A-Za-z0-9_-]{1,128}$/.test(fields.accountId)) ||
        (command === 'enable-client-email' && fields.clientEmailEnabled === true) ||
        (command === 'recover-account' && fields.recovered === true) ||
        (command === 'create-client' && fields.clientCredentialsWritten === true) ||
        (command === 'recovery-capture' && fields.recoveryEvidenceWritten === true) ||
        (command === 'recovery-reconcile' && fields.recoveryReconciled === true) ||
        (command === 'recovery-repair-client' && fields.clientRecoveryConfirmed === true) ||
        (command === 'recovery-finish' && fields.recoveryComplete === true) ||
        (command === 'rewrap-keys' && fields.encryptionKeysRewrapped === true)
      )
        result = fields;
    });
    child.on('error', () => {
      interrupted = true;
    });
    child.once('close', (code) => {
      clearTimeout(deadline);
      if (force) clearTimeout(force);
      process.removeListener('SIGTERM', interrupt);
      process.removeListener('SIGINT', interrupt);
      // The group is ours; settle any platform helper left after its leader.
      signal('SIGKILL');
      if (!interrupted && code === 0 && result) resolve(result);
      else reject(new Error('D1 operator outcome unconfirmed.'));
    });
  });
}
