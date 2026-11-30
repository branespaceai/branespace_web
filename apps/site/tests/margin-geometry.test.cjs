const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { load } = require('./load-typescript.cjs');
const { marginLayout, marginReveal, backingSize, MARGIN_FIELD } = load('src/lib/marginGeometry.ts');
const fixture = (width = 1440) => ({
  viewportWidth: width, viewportHeight: 900,
  contentLeft: (width - Math.min(1320, width - 96)) / 2,
  contentRight: (width + Math.min(1320, width - 96)) / 2,
  headerBottom: 82, pageTop: 82, pageBottom: 6000,
});

test('the margin canvases never enter the content column, including the safety gap', () => {
  for (const width of [1080, 1117, 1280, 1440, 1600, 1920, 2560, 3840]) {
    const m = fixture(width), result = marginLayout(m);
    assert.ok(result.available);
    assert.ok(result.left <= m.contentLeft - MARGIN_FIELD.contentGap);
    assert.ok(width - result.right >= m.contentRight + MARGIN_FIELD.contentGap);
    assert.ok(result.left <= 260 && result.right <= 260);
  }
});
test('a mobile viewport or cramped margin disables the effect rather than shrinking content', () => {
  for (const width of [320, 390, 768, 1024, 1079]) assert.equal(marginLayout(fixture(width)).available, false);
  assert.equal(marginLayout({ ...fixture(), contentLeft: 28 }).available, false);
  assert.equal(marginLayout({ ...fixture(), contentRight: 1420 }).available, false);
});
test('vertical layout excludes the sticky header, footer and offscreen home', () => {
  const result = marginLayout(fixture());
  assert.equal(result.top, 82); assert.equal(result.height, 818);
  assert.equal(marginLayout({ ...fixture(), pageBottom: 650 }).height, 568);
  assert.equal(marginLayout({ ...fixture(), pageBottom: -10 }).height, 0);
  assert.equal(marginLayout({ ...fixture(), pageTop: 1000 }).height, 0);
});
test('invalid measurements produce no visible area', () => {
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.equal(marginLayout({ ...fixture(), contentLeft: value }).available, false);
  }
  assert.equal(marginLayout({ ...fixture(), contentLeft: 900, contentRight: 800 }).available, false);
});
test('strength increases gently with real margin space', () => {
  let previous = 0;
  for (const width of [1080, 1440, 1480, 1560, 1680, 1920]) {
    const { strength } = marginLayout(fixture(width));
    assert.ok(strength >= previous && strength <= 1);
    previous = strength;
  }
});
test('fractional layout measurements are rounded away from content', () => {
  const m = { ...fixture(), contentLeft: 60.4, contentRight: 1379.6, headerBottom: 82.3 };
  const result = marginLayout(m);
  assert.equal(result.left, 42); assert.equal(result.right, 42); assert.equal(result.top, 83);
});
test('backing stores are bounded at high density and extreme viewport sizes', () => {
  for (const dpr of [1, 1.25, 2, 3, 4, NaN]) {
    for (const height of [600, 900, 2160, 4000]) {
      const size = backingSize(260, height, dpr);
      assert.ok(size.width >= 1 && size.height >= 1);
      assert.ok(size.width * size.height <= MARGIN_FIELD.pixelsPerCanvas);
      assert.ok(size.width <= 260 * MARGIN_FIELD.maximumPixelRatio);
    }
  }
});
test('the scene stays out of the full-width hero and fades in underneath it', () => {
  // Canvas from y = 82 to 900. The hero ends below the viewport: nothing shows.
  assert.deepEqual({ ...marginReveal(82, 818, 962) }, { cut: 818, fade: 0, shown: 0 });
  // Scrolling brings the end of the hero up the canvas; the fade never exceeds what is covered or what shows.
  const partial = marginReveal(82, 818, 482);
  assert.deepEqual({ ...partial }, { cut: 400, fade: MARGIN_FIELD.revealFade, shown: 418 });
  assert.equal(marginReveal(82, 818, 882).fade, 18);
  assert.equal(marginReveal(82, 818, 100).fade, 18);
  // Once the hero has left, the canvases are whole again, exactly as before.
  assert.deepEqual({ ...marginReveal(82, 818, 82) }, { cut: 0, fade: 0, shown: 818 });
  assert.deepEqual({ ...marginReveal(82, 818, -400) }, { cut: 0, fade: 0, shown: 818 });
  for (const value of [NaN, Infinity]) assert.equal(marginReveal(82, 818, value).shown, 0);
  assert.equal(marginReveal(82, 0, 500).shown, 0);
});
test('the hero is the only full-width band, and the margins measure the page column, not the hero', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  const home = read('src/pages/HomePage.tsx');
  assert.match(home, /<AmbientMargins page=\{\(\) => home\} content=\{\(\) => contentColumn\} revealBelow=\{\(\) => hero\} \/>/);
  assert.match(home, /<div class="hero-body hero-wide">/);
  assert.match(home, /<div class="page-width margin-column" ref=\{contentColumn\} aria-hidden="true" \/>/);
  assert.equal((home.match(/hero-wide/g) || []).length, 1);
  const animator = read('src/lib/marginAnimator.ts');
  assert.match(animator, /canvas\.style\.pointerEvents = reveal\.cut > 0 \? 'none' : ''/);
});
test('the old central hero scene remains removed; margin interaction stays confined to the outer canvases', () => {
  const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
  assert.ok(!fs.existsSync(path.join(__dirname, '../src/components/HeroBraneScene.tsx')));
  const home = read('src/pages/HomePage.tsx');
  assert.match(home, /<AmbientMargins page=/);
  assert.doesNotMatch(home, /HeroBraneScene|hero-scene|data-motion-scene/);
  assert.doesNotMatch(read('src/pages/HomePage.css'), /ambient-drift|hero-scene/);
  const animator = read('src/lib/marginAnimator.ts');
  assert.match(animator, /addEventListener\('pointermove'/);
  assert.doesNotMatch(animator, /window\.addEventListener\('pointermove'|document\.addEventListener\('pointermove'/);
  const component = read('src/components/AmbientMargins.tsx');
  assert.equal((component.match(/<canvas/g) || []).length, 2);
  assert.equal((component.match(/aria-hidden="true"/g) || []).length, 2);
});
