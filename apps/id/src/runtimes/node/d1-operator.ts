import { runD1Operator } from './d1-process.ts';

try {
  const result = await runD1Operator(process.argv[2]);
  process.stdout.write(JSON.stringify(result) + '\n');
} catch {
  process.stderr.write('ID D1 operator did not confirm completion. The operation or remote proxy may remain uncertain; inspect before any retry. No credentials were logged.\n');
  process.exitCode = 1;
}
