import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { windowsSwitchToChocolatey } from '../src/lib/windowsSwitchToChocolatey.ts';

const base = new URL(process.env.BRANESPACE_DOCS_TEST_URL || 'http://127.0.0.1:4178');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BRANESPACE_CHROMIUM_EXECUTABLE ? { executablePath: process.env.BRANESPACE_CHROMIUM_EXECUTABLE } : {}),
});
try {
  const page = await browser.newPage();
  // Exercise the product click without touching the workstation clipboard or starting PowerShell.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      async writeText(text) { window.recoveryClipboard = text; },
    } });
  });
  const anchor = '#windows-update-recovery';
  const finalUrl = new URL('/windows-installation' + anchor, base);
  await page.goto(new URL('/source-installation' + anchor, base).href);
  await page.waitForURL(finalUrl.href);
  const heading = page.locator(anchor);
  const button = page.getByRole('button', { name: 'Copy uninstall command', exact: true });
  const block = page.locator('.code-block').filter({ has: button });
  await button.waitFor();
  const waitForRecoveryInView = () => page.waitForFunction(() => {
    const rect = document.querySelector('.copy-action')?.getBoundingClientRect();
    return rect && rect.top >= 0 && rect.bottom <= innerHeight;
  });
  await waitForRecoveryInView();
  assert.equal(await button.count(), 1);
  assert.equal(await block.locator('code').isVisible(), false);
  await heading.getByRole('link').focus();
  await page.keyboard.press('Tab');
  assert.equal(await button.evaluate(el => document.activeElement === el), true);
  await page.keyboard.press('Enter');
  await block.getByRole('status').getByText('Copied to clipboard.').waitFor({ state: 'attached' });
  assert.equal(await page.evaluate(() => window.recoveryClipboard), windowsSwitchToChocolatey);
  assert.equal(await block.locator('code').isVisible(), false);
  assert.equal(await button.evaluate(el => document.activeElement === el), true);
  assert.equal(await page.getByText('Branespace was removed.', { exact: true }).count(), 0);
  await block.getByText('Inspect the command', { exact: true }).click();
  assert.equal(await block.locator('code').textContent(), windowsSwitchToChocolatey);
  await block.getByText('Inspect the command', { exact: true }).click();

  await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error('Clipboard disabled'); }; });
  await button.click();
  await block.getByRole('status').getByText(/Clipboard unavailable/).waitFor();
  assert.equal(await block.locator('code').isVisible(), true);
  assert.equal(await page.evaluate(() => window.getSelection().toString()), windowsSwitchToChocolatey);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('about:blank');
  await page.goto(finalUrl.href);
  await button.waitFor();
  await waitForRecoveryInView();
  assert.equal(await block.locator('code').isVisible(), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log('Windows recovery direct and old links, keyboard copy, command inspection, clipboard-denied fallback and mobile layout passed.');
} finally {
  await browser.close();
}
