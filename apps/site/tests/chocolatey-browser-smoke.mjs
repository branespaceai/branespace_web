/** Run against a local Site Worker serving a staged first-party Chocolatey package. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { basename } from 'node:path';
import { chromium } from 'playwright';

const base = new URL(process.env.BRANESPACE_SITE_TEST_URL || 'http://127.0.0.1:4177');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});

try {
  const page = await browser.newPage({ acceptDownloads: true });
  const start = new URL('/get-started?platform=windows', base).href;
  await page.goto(start);
  const link = page.locator('#bs-start-panel a[download][href$=".nupkg"]');
  await link.waitFor({ state: 'attached' });
  if (!await link.isVisible()) {
    await page.getByText('Other Windows downloads', { exact: true }).click();
  }
  await link.waitFor();
  const url = new URL(await link.getAttribute('href'), base);
  assert.equal(url.origin, base.origin);
  const head = await page.request.head(url.href);
  assert.equal(head.status(), 200);
  const etag = head.headers().etag;
  assert.match(etag, /^"sha256:[0-9a-f]{64}"$/);

  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), link.click()]);
  assert.equal(download.url(), url.href);
  assert.equal(download.suggestedFilename(), basename(url.pathname));
  const stream = await download.createReadStream();
  const hash = createHash('sha256');
  let size = 0;
  for await (const chunk of stream) {
    hash.update(chunk);
    size += chunk.length;
  }
  const sha256 = hash.digest('hex');
  assert.equal(etag, '"sha256:' + sha256 + '"');
  assert.equal(size, Number(head.headers()['content-length']));
  assert.equal(page.url(), start);
  console.log(JSON.stringify({ file: download.suggestedFilename(), size, sha256 }));
} finally {
  await browser.close();
}
