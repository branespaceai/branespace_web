const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { load } = require('./load-typescript.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const home = read('src/pages/HomePage.tsx');
const css = read('src/pages/HomePage.css');

test('homepage removes eyebrow labels, decorative tags, circles and the closing sidebar', () => {
  for (const token of ['A local AI operating space', 'class="eyebrow"', 'closing-rings', 'closing-points', 'closing-panel', 'Ideas persist further', 'CLOSING_POINTS']) assert.ok(!home.includes(token), token);
  assert.ok(home.includes('class="closing-body"'));
  assert.ok(home.includes('We cannot predict every model'));
});
test('primary narrative uses six minimum-height chapters without scroll trapping', () => {
  assert.equal((home.match(/<section class="[^"]*\bchapter\b/g) || []).length, 6);
  assert.match(css, /min-block-size:\s*calc\(100svh - var\(--site-header-height\)\)/);
  assert.doesNotMatch(css, /scroll-snap|height:\s*100(?:s|d)?vh|overflow-y:\s*(scroll|hidden)/);
  assert.ok(home.includes('<div class="benefits"'), 'benefits remain part of the first chapter');
});
test('original approved logo is an image rather than replacement SVG geometry', () => {
  const mark = read('src/components/BrandMark.tsx');
  assert.match(mark, /<img/);
  assert.doesNotMatch(mark, /<svg|<path|<defs/);
  const provenance = JSON.parse(read('public/brand/asset-provenance.json'));
  assert.equal(provenance.logo.source, 'Branespace_Letterspace_Logo_Kit_v1');
  for (const file of ['/brand/branespace-unified-gradient-on-dark.svg','/brand/branespace-unified-gradient-on-light.svg','/favicon.png','/favicon.ico','/apple-touch-icon.png']) assert.ok(file in provenance.logo.files, file);
  for (const [file, { sha256 }] of Object.entries(provenance.logo.files)) assert.equal(createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../public',file))).digest('hex'), sha256, file);
});
test('the persistent-space illustration is a decorative SVG with real, accessible controls', () => {
  const component = read('src/components/SpaceStack.tsx');
  assert.match(component, /<svg class="space-art"[^>]*aria-hidden="true">/);
  assert.doesNotMatch(component, /<img\b|branes-strings/);
  assert.match(component, /aria-pressed=/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /<For each=\{SPACE_LABELS\}>/);
  assert.match(read('src/pages/HomePage.tsx'), /<SpaceStack \/>/);
  assert.ok(!fs.existsSync(path.join(__dirname, '../src/components/ManifoldGraphic.tsx')));
});
test('video frame remains early on mobile and drops its small decorative labels', () => {
  const film = read('src/components/ProductFilm.tsx');
  for (const token of ['film-topline', 'film-corner', 'status-dot', 'Local · Modular · Connected']) assert.ok(!film.includes(token),token);
  assert.match(css, /\.hero-media\s*\{[^}]*grid-row:\s*2/);
  assert.match(css, /\.hero-description\s*\{[^}]*grid-row:\s*3/);
  assert.doesNotMatch(film, /coming soon|on its way|upcoming/i);
  assert.ok(film.includes('This is a visual concept, not recorded product footage.'));
});
test('decorative motion is drawn on canvases, with one shared accessible motion preference', () => {
  assert.doesNotMatch(css, /animation:\s*ambient-drift|data-in-view/);
  const preference = read('src/components/MotionPreference.tsx');
  assert.ok(preference.includes('createContext<MotionPreference>'));
  assert.ok(preference.includes("query.removeEventListener('change', update)"));
  assert.ok(preference.includes("document.removeEventListener('visibilitychange', visibility)"));
  assert.ok(preference.includes('<Show when={preference.available()}>'));
  assert.ok(preference.includes('Pause animations') && preference.includes('Resume animations'));
  assert.ok(!preference.includes('margin animation'), 'the control pauses the hero field as well as the margins');
  assert.ok(read('src/components/AppLayout.tsx').includes('<MotionProvider>'));
});
test('enterprise also removes its redundant small kickers without changing draft semantics', () => {
  const enterprise = read('src/pages/EnterprisePage.tsx');
  assert.doesNotMatch(enterprise, /<p class="bs-enterprise-kicker"/);
  assert.ok(enterprise.includes('Nothing has been sent yet.'));
});
