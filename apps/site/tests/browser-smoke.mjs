/**
 * Optional real-runtime smoke test. Run against the actual Vite app, not a layout snapshot.
 * Requires the `playwright` package and an installed Chromium in the developer environment.
 * No production dependency is added. See REDESIGN.md for the outstanding integration gate.
 */
import assert from 'node:assert/strict';
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { throw new Error('This optional smoke test requires Playwright in your developer environment. The source/content tests do not.'); }
const base = process.env.BRANESPACE_SITE_TEST_URL || 'http://127.0.0.1:5177';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base, { waitUntil: 'networkidle' });
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('main').count(), 1);
  assert.equal(await page.locator('.space-label').count(), 8);
  assert.equal(await page.locator('.category-card').count(), 6);
  await page.getByRole('button', { name: 'Computer Resources', exact: true }).click();
  assert.match(await page.locator('#space-description').innerText(), /Execution and compute/);
  assert.equal(await page.locator('.space-tile.is-lifted').count(), 1, 'the selected capability rises out of its socket');
  await page.locator('.category-card').first().click();
  assert.equal(await page.locator('#category-detail').isVisible(), true);
  assert.match(await page.locator('#category-detail').innerText(), /operating-system sandbox/);
  await page.getByRole('button', { name: 'Close category details' }).click();
  assert.equal(await page.locator('#category-detail').isVisible(), false);
  await page.locator('.film-trigger').click();
  assert.equal(await page.locator('dialog').isVisible(), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('dialog').isVisible(), false);
  assert.equal(await page.locator('.film-trigger').evaluate(node => node === document.activeElement), true);
  await page.locator('.site-header .motion-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-motion'), 'paused');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await page.locator('.site-header .motion-toggle').isDisabled(), true);
  const staticMargins = await page.locator('.ambient-margin').evaluateAll(nodes => nodes.map(c => c.toDataURL()));
  await page.waitForTimeout(150);
  assert.deepEqual(await page.locator('.ambient-margin').evaluateAll(nodes => nodes.map(c => c.toDataURL())), staticMargins);

  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    for (const route of ['/', '/enterprise', '/get-started', '/a-page-that-does-not-exist']) {
      await page.goto(base + route, { waitUntil: 'networkidle' });
      assert.equal(await page.locator('h1').count(), 1, `${route} at ${width}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `Overflow: ${route} at ${width}`);
      if (route === '/') {
        const film = await page.locator('.film-frame').boundingBox();
        for (const chapter of await page.locator('.chapter').all()) {
          const box = await chapter.boundingBox();
          const header = await page.locator('header').boundingBox();
          assert.ok(box.height >= (width < 600 ? 844 : 900) - header.height - 2, `Chapter too short at ${width}`);
        }
        assert.ok(film && film.y < 700, `Film not visible on arrival at ${width}`);
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('.mobile-nav summary').click();
  assert.equal(await page.locator('.mobile-nav').evaluate(node => node.open), true);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.mobile-nav').evaluate(node => node.open), false);
  await page.locator('.mobile-nav summary').click();
  await page.locator('.mobile-nav').getByRole('link', { name: 'Enterprise', exact: true }).click();
  await page.waitForURL('**/enterprise');
  assert.equal(await page.locator('.mobile-nav').evaluate(node => node.open), false);
  assert.match(await page.locator('h1').innerText(), /Work directly with its creator/);
  assert.match(await page.title(), /Enterprise Services/);
  assert.deepEqual(errors, [], 'Browser JavaScript errors');
  console.log('Real SolidJS runtime smoke checks passed.');
} finally { await browser.close(); }
