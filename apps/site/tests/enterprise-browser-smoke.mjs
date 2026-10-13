/** Run against the actual SolidJS/Vite app after merging into the monorepo.
 * Requires the optional Playwright developer tool and an installed Chromium.
 * It deliberately does not open a mail handler or send an enquiry.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const base = process.env.BRANESPACE_SITE_TEST_URL || 'http://127.0.0.1:5177';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 390, 520, 640, 768, 900, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    await page.goto(`${base}/enterprise`, { waitUntil: 'networkidle' });
    const region = page.locator('.bs-enterprise');
    assert.equal(await region.locator('h1').count(), 1);
    assert.equal(await region.locator('figcaption, table').count(), 0);
    assert.equal(await region.locator('.bs-enterprise-journey, .bs-enterprise-faq, details').count(), 0);
    assert.match(await region.locator('.bs-enterprise-vision h2').innerText(), /product around it/);
    assert.doesNotMatch(await region.innerText(), /[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    const portrait = region.locator('.bs-enterprise-founder__image img');
    await portrait.scrollIntoViewIfNeeded();
    await portrait.evaluate(image => image.decode());
    const box = await portrait.boundingBox();
    assert.ok(box && box.width <= 421 && box.height <= 526, `Portrait too large at ${width}`);
    const founderRow = await region.locator('.bs-enterprise-founder').boundingBox();
    const servicesRow = await region.locator('.bs-enterprise-services').boundingBox();
    assert.ok(Math.abs(founderRow.x - servicesRow.x) < 1 && Math.abs(founderRow.width - servicesRow.width) < 1, `Founder grid misaligned at ${width}`);
    assert.ok(Math.abs(box.width / box.height - 1122 / 1402) < .006);
    for (const name of ['start', 'licensing']) {
      const row = await region.locator(`.bs-enterprise-${name}`).boundingBox();
      assert.ok(row.x >= 18 && Math.abs(row.x - servicesRow.x) < 1 && Math.abs(row.width - servicesRow.width) < 1, `${name} gutters at ${width}`);
    }
    const map = await region.locator('.bs-enterprise-map').evaluate(node => {
      const box = node.getBoundingClientRect();
      const inside = [...node.querySelectorAll('.bs-enterprise-map__core, .bs-enterprise-map__node')].every(el => {
        const r = el.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1;
      });
      return { inside, nodes: node.querySelectorAll('.bs-enterprise-map__node').length };
    });
    assert.ok(map.inside && map.nodes === 6, `Deployment map overflows at ${width}`);
    assert.match(await region.locator('.bs-enterprise-founder__byline').innerText(), /\S+ · Founder/);
    for (const [selector, ratio] of [['.bs-enterprise-start .bs-enterprise-photo', 1672 / 941], ['.bs-enterprise-licensing .bs-enterprise-photo', 1000 / 666]]) {
      const photo = region.locator(selector);
      await photo.scrollIntoViewIfNeeded();
      await photo.evaluate(image => image.decode());
      // Measure the content box: the 1px frame is outside the image's own ratio.
      const shown = await photo.evaluate(image => image.clientWidth / image.clientHeight);
      assert.ok(Math.abs(shown - ratio) < .006, `${selector} ratio at ${width}`);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/enterprise`, { waitUntil: 'networkidle' });
  await page.getByRole('link', { name: 'Discuss your project', exact: true }).click();
  await page.waitForURL('**/enterprise#contact');
  assert.ok(await page.locator('#contact').isVisible());
  const form = page.getByRole('form', { name: 'Prepare a project enquiry' });
  assert.equal(await form.evaluate(node => node.checkValidity()), false);
  await page.getByLabel('Your name', { exact: true }).fill('Alex');
  await page.getByLabel('Email', { exact: true }).fill('invalid');
  await page.getByLabel('What is your aim?', { exact: true }).fill('Evaluate a plugin integration.');
  assert.equal(await form.evaluate(node => node.checkValidity()), false);
  await page.getByLabel('Email', { exact: true }).fill('alex@example.com');
  assert.equal(await form.evaluate(node => node.checkValidity()), true);
  assert.match(await form.innerText(), /Opens your email app/);
  await page.keyboard.press('Tab');
  assert.deepEqual(errors, [], 'Browser JavaScript errors');
  console.log('Enterprise SolidJS runtime smoke passed at 10 viewport widths. No enquiry sent.');
} finally {
  await browser.close();
}
