const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const source=read('src/pages/EnterprisePage.tsx'),css=read('src/pages/EnterprisePage.css');
test('every enterprise section shares the page width and gutters',()=>{
 assert.match(css,/\.bs-enterprise > section\s*\{\s*width: var\(--page\); margin-inline: auto;/);
 assert.doesNotMatch(css,/width:\s*100vw/);
});
test('new visual treatment does not introduce cursor halos, busy hero layers or touch traps',()=>{
 for (const file of ['src/lib/braneWebGL.ts','src/lib/braneCanvas.ts']) assert.doesNotMatch(read(file),/createRadialGradient|drawHoverAura/);
 assert.doesNotMatch(read('src/lib/marginAnimator.ts'),/hasInteractiveHover|forceFrame|createRadialGradient/);
 assert.match(read('src/components/AmbientMargins.css'),/touch-action: auto/);
 assert.doesNotMatch(read('src/components/AmbientMargins.css'),/touch-action: none/);
});
