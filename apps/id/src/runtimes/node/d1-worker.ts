import { d1Target } from './d1-target.ts';
import { openD1 } from './d1-binding.ts';
import { operateFromFiles, operatorCommand, protectedText, isRecoveryCommand } from './operator-files.ts';

import { readIdentitySecret } from '../../auth/secrets.ts';
import { recoverFromFiles } from './recovery-files.ts';

// This entrypoint runs only as an owned operator child with a private IPC pipe.
// stdout/stderr are suppressed by the owner; only a closed result crosses IPC.
let binding: Awaited<ReturnType<typeof openD1>> | undefined;
let targetMode: 'local' | 'remote' | undefined;
try {
  if (!process.send) throw new Error('Owned operator process required.');
  const command = operatorCommand(process.argv[2]);
  const target = d1Target(JSON.parse(await protectedText(process.env.ID_D1_TARGET_FILE)));
  targetMode = target.mode;
  const secrets = readIdentitySecret(await protectedText(target.secret_file));
  binding = await openD1(target);
  const config = { issuer: target.issuer, ...secrets, database: binding.database, coreResource: target.core_resource };
  const result = isRecoveryCommand(command)
    ? await recoverFromFiles(config, { runtime: 'd1', mode: target.mode, databaseId: target.database_id,
      location: target.mode === 'local' ? target.persistence_path : target.account_id }, command)
    : await operateFromFiles(config, command);
  await binding.close(); binding = undefined;
  process.send({ ok: true, result });
} catch {
  try { await binding?.close(); } catch { /* The owner still bounds and settles this child. */ }
  process.send?.({ ok: false, remoteCleanupUnverified: targetMode === 'remote' });
  process.exitCode = 1;
} finally { process.disconnect?.(); }
