/** Optional integration check against the REAL Solid/Vite app, not a layout fixture.
 * Requires Playwright in the development environment; adds no production dependency.
 * BRANESPACE_SITE_TEST_URL defaults to http://127.0.0.1:5177.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base = process.env.BRANESPACE_SITE_TEST_URL || 'http://127.0.0.1:5177';
const browser = await chromium.launch({ headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  const controls = page.locator('.site-header .motion-toggle');
  await controls.waitFor({ state: 'visible' });
  const hash = () => page.locator('.ambient-margin').evaluateAll(canvases => canvases.map(c => c.toDataURL()));
  // WebGL where the GPU is usable, otherwise the Canvas 2D fallback; never a mix of neither.
  assert.ok((await page.locator('.ambient-margin').evaluateAll(c => c.map(x => x.dataset.renderer))).every(kind => kind === 'webgl' || kind === 'canvas'));
  // The margins start under the full-width hero, so the checks run one section down.
  await page.locator('#principle').scrollIntoViewIfNeeded();
  await page.evaluate(() => document.querySelector('#principle').scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(200);
  const middle = await page.locator('.principle-grid .section-copy').screenshot();
  const first = await hash();
  await page.waitForTimeout(350);
  assert.notDeepEqual(await hash(), first, 'Animation must actually change the canvases');
  assert.deepEqual(await page.locator('.principle-grid .section-copy').screenshot(), middle, 'The central content must stay still');
  await controls.click();
  assert.equal(await controls.getAttribute('aria-pressed'), 'true');
  const frozen = await hash();
  await page.waitForTimeout(250);
  assert.deepEqual(await hash(), frozen, 'Pause must freeze the exact pose');
  const leftBounds = await page.locator('.ambient-margin-left').boundingBox();
  await page.mouse.move(leftBounds.x + leftBounds.width * .45, leftBounds.y + leftBounds.height * .35);
  await page.waitForTimeout(200);
  assert.deepEqual(await hash(), frozen, 'Hover cannot bypass the pause control');
  assert.equal(await page.locator('.ambient-margin-left').evaluate(c => getComputedStyle(c).touchAction), 'auto');
  await page.reload({ waitUntil: 'networkidle' });
  await controls.waitFor({ state: 'visible' });
  assert.equal(await controls.getAttribute('aria-pressed'), 'true', 'Manual preference must survive reload');
  await controls.click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(50);
  assert.equal(await controls.isDisabled(), true);
  const reduced = await hash();
  await page.waitForTimeout(250);
  assert.deepEqual(await hash(), reduced);
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  for (const width of [320, 390, 768, 1024, 1080, 1117, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await page.waitForTimeout(100);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    // The zero-height .margin-column carries the page column's edges; the hero itself is wider.
    const bounds = await page.locator('.margin-column').evaluate(node => { const r = node.getBoundingClientRect(); return { x: r.left, width: r.width }; });
    const space = width >= 1080 && Math.min(bounds.x, width - bounds.x - bounds.width) >= 42;
    assert.equal(await controls.count(), space ? 1 : 0, `Control availability at ${width}`);
    const canvases = await page.locator('.ambient-margin').evaluateAll(nodes => nodes.map(c => ({
      hidden: c.hidden, rect: c.getBoundingClientRect().toJSON(), width: c.width, height: c.height,
    })));
    if (space) {
      assert.ok(canvases[0].rect.right <= bounds.x - 18 + 0.05);
      assert.ok(canvases[1].rect.left >= bounds.x + bounds.width + 18 - 0.05);
    } else assert.ok(canvases.every(c => c.hidden && c.width === 1 && c.height === 1));
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Enterprise', exact: true }).click();
  await page.waitForURL('**/enterprise');
  assert.equal(await page.locator('.ambient-margin').count(), 0);
  assert.equal(await page.locator('.motion-toggle,.motion-control').count(), 0, 'No dead controls on other routes');
  await page.getByRole('link', { name: 'branespace home', exact: true }).click();
  await controls.waitFor({ state: 'visible' });
  assert.equal(await page.locator('.ambient-margin').count(), 2, 'One instance after route re-entry');
  assert.deepEqual(errors, []);
  console.log('Real SolidJS margin-animation integration checks passed.');
} finally { await browser.close(); }
