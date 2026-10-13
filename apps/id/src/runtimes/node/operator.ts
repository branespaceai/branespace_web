import { getMigrations } from 'better-auth/db/migration';
import { identityOptions } from '../../auth/config.ts';
import { nodeConfiguration } from './environment.ts';
import { operateFromFiles, operatorCommand, isRecoveryCommand } from './operator-files.ts';

import { recoverFromFiles } from './recovery-files.ts';

// No HTTP listener. Authority is the independently supplied operator DB credential.
let config: Awaited<ReturnType<typeof nodeConfiguration>> | undefined;
try {
  config = await nodeConfiguration();
  if (process.argv[2] === 'schema') {
    const plan = await getMigrations(identityOptions(config, true));
    process.stdout.write(await plan.compileMigrations());
  } else {
    const command = operatorCommand(process.argv[2]);
    let result: Record<string, unknown>;
    if (isRecoveryCommand(command)) {
      const selected = await config.database.query('SELECT current_database() AS database, current_schema() AS schema');
      if (!selected.rows[0]?.schema) throw new Error('Selected identity namespace required.');
      const endpoint = new URL(config.database.options.connectionString!);
      const host = endpoint.hostname, port = endpoint.port || '5432';
      result = await recoverFromFiles(config, { runtime: 'postgres', host, port, ...selected.rows[0] }, command);
    } else result = await operateFromFiles(config, command);
    process.stdout.write(JSON.stringify(result) + '\n');
  }
} catch {
  process.stderr.write('ID operator action failed. Its outcome may be uncertain; inspect before any retry. No credentials were logged.\n');
  process.exitCode = 1;
} finally {
  try { await config?.database.end(); }
  catch {
    process.stderr.write('ID operator cleanup failed. Inspect operator state before another action. No credentials were logged.\n');
    process.exitCode = 1;
  }
}
