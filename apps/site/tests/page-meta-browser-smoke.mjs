import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = new URL(process.env.BRANESPACE_SITE_TEST_URL || 'http://127.0.0.1:5177');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});

async function descriptions(page) {
  return {
    page: await page.locator('meta[name="description"]').getAttribute('content'),
    social: await page.locator('meta[property="og:description"]').getAttribute('content'),
  };
}

try {
  const raw = await browser.newPage({ javaScriptEnabled: false });
  await raw.goto(base.href);
  const authored = await descriptions(raw);
  assert.ok(authored.page && authored.social);
  assert.notEqual(authored.page, authored.social);
  await raw.close();

  const page = await browser.newPage();
  await page.goto(base.href);
  await page.getByRole('heading', { level: 1 }).waitFor();
  assert.deepEqual(await descriptions(page), authored, 'initial homepage render');

  const homeLink = page.getByRole('link', { name: 'branespace home' });
  const getStarted = new URL('/get-started', base);
  await page.getByRole('link', { name: 'Get Started', exact: true }).click();
  await page.waitForURL(getStarted.href);
  const away = await descriptions(page);
  assert.match(away.page, /^Install Branespace/);
  assert.equal(away.social, away.page);
  await page.goBack();
  await page.waitForURL(base.href);
  assert.deepEqual(await descriptions(page), authored, 'browser Back to the homepage');

  await page.goto(getStarted.href);
  await homeLink.waitFor();
  assert.deepEqual(await descriptions(page), away, 'direct entry on a different route');
  await homeLink.click();
  await page.waitForURL(base.href);
  assert.deepEqual(await descriptions(page), authored, 'home link after direct entry');
  console.log('The homepage preserves its authored descriptions on first render and return navigation.');
} finally {
  await browser.close();
}
