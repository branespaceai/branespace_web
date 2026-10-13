/** Syntax-only guard. `npm run typecheck` is still required in the real monorepo. */
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function walk(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]); }
const files = walk(path.join(root, 'src')).filter(file => /\.(ts|tsx)$/.test(file) && !file.endsWith('.d.ts'));
const diagnostics = [];
for (const fileName of files) {
  const result = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), { fileName, reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve, isolatedModules: true } });
  diagnostics.push(...(result.diagnostics || []).filter(item => item.category === ts.DiagnosticCategory.Error));
}
if (diagnostics.length) {
  console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, { getCanonicalFileName: x => x, getCurrentDirectory: () => root, getNewLine: () => '\n' }));
  process.exitCode = 1;
} else console.log(`Syntax checked ${files.length} TypeScript/TSX files. Not a typecheck or a production build.`);
