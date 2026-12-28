// Batch 3: the preview pages in WebKit (Safari's engine) on Playwright's iPhone 15 profile. Decision it feeds: whether
// the site works on iPhone Safari before launch (SPEC section 9, M); the iOS Simulator itself needs a full Xcode.
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8095';
const PAGES = [['home', '/'], ['doc-qa', '/samples/doc-qa/'], ['lead-to-crm', '/samples/lead-to-crm/'], ['client-projects', '/samples/client-projects/'], ['agent-approvals', '/samples/agent-approvals/'], ['booking-assistant', '/samples/booking-assistant/'], ['doc-extract', '/samples/doc-extract/'], ['agam', '/samples/agam/'], ['404', '/no-such-page/']] as const;
const SHOTS = 'review-shots/batch-3/webkit-iphone';
mkdirSync(SHOTS, { recursive: true });

async function setTheme(page: Page, theme: string) {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

for (const theme of ['light', 'dark']) {
  test(`iPhone WebKit, ${theme}: no sideways scroll, every picture loads, captured`, async ({ page }) => {
    await setTheme(page, theme);
    for (const [name, path] of PAGES) {
      await page.goto(BASE + path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const over = await page.evaluate(() => { const s = document.createElement('style'); s.textContent = 'html,body{overflow-x:visible!important}'; document.head.append(s); const o = document.documentElement.scrollWidth - document.documentElement.clientWidth; s.remove(); return o; });
      expect(over, `${name} scrolls sideways`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/${name}-${theme}-first.png` });
      await page.evaluate(async () => {
        document.querySelectorAll<HTMLImageElement>('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
        await Promise.all([...document.images].filter((i) => i.offsetParent).map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })));
      });
      const bad = await page.evaluate(() => [...document.images].filter((i) => i.offsetParent && (!i.naturalWidth || !/\.(avif|webp)$/.test(i.currentSrc))).map((i) => i.currentSrc || i.src));
      expect(bad, `${name}: pictures that did not load as AVIF or WebP`).toEqual([]);
      await page.screenshot({ path: `${SHOTS}/${name}-${theme}-full.png`, fullPage: true });
    }
  });
}

test('iPhone WebKit: facts open by tap, one at a time; every sample shows; the theme switch works', async ({ page }) => {
  await page.goto(BASE + '/');
  const facts = page.locator('.fx details');
  await facts.nth(1).locator('summary').tap();
  await expect(facts.nth(1)).toHaveAttribute('open', '');
  await facts.nth(2).locator('summary').tap();
  await expect(facts.nth(2)).toHaveAttribute('open', '');
  await expect(facts.nth(1)).not.toHaveAttribute('open', '');
  for (const v of await page.locator('.stage .vp').all()) await expect(v).toBeVisible();
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' }).tap();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('what a screen reader is given: the accessibility tree of each page, saved for reading', async ({ page }) => {
  for (const [name, path] of PAGES) {
    await page.goto(BASE + path);
    const tree = await page.locator('body').ariaSnapshot();
    writeFileSync(`${SHOTS}/${name}-a11y-tree.txt`, tree);
    expect(tree.length).toBeGreaterThan(200);
  }
});
