// UI review of 2026-12-18, step 1: fixes inside direction V and the site's own words, each kept as a test
// (research/2026-12-18-design-critique.md, research/2026-12-18-copy-review.md). Runs on the preview build.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { isLive } from '../scripts/records.ts';

const BASE = 'http://127.0.0.1:8095';
const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`;
const INK = { light: rgb('#0C1B2A'), dark: rgb('#E5E8EB') };
const SOFT = { light: rgb('#3F5163'), dark: rgb('#A8AFB5') };
async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

test('"agents" in the role line, the page title or the description only while the agent sample is live (D-59)', async ({ page }) => {
  // Sample 4 is the agent sample; if it is ever unlisted, the word has to go from the site's own words too.
  if (isLive(JSON.parse(readFileSync('content/samples/agent-approvals/sample.json', 'utf8')))) return;
  await page.goto(BASE + '/');
  const words = [await page.locator('.view').first().innerText(), await page.title(), await page.locator('meta[name=description]').getAttribute('content')];
  for (const w of words) expect(w ?? '').not.toMatch(/\bagents?\b/i);
});

test('"Not met" is as visible as the result beside it: ink and bold, while "Met" stays quiet', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) {
    await setTheme(page, theme);
    await page.goto(BASE + '/samples/doc-qa/');
    const not = page.locator('.rep .met', { hasText: /^Not met$/ }).first();
    const met = page.locator('.rep .met', { hasText: /^Met$/ }).first();
    const n = await not.evaluate((e) => { const c = getComputedStyle(e); return { color: c.color, weight: Number(c.fontWeight) }; });
    const m = await met.evaluate((e) => Number(getComputedStyle(e).fontWeight));
    expect(n.color, theme).toBe(INK[theme]);
    expect(n.weight, theme).toBeGreaterThanOrEqual(600);
    expect(m, theme).toBeLessThan(600);
  }
});

test('"Not in this demo": the benefit line is in ink, the limit line quieter with a bold lead-in', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) {
    await setTheme(page, theme);
    await page.goto(BASE + '/samples/lead-to-crm/');
    const item = page.locator('.more > li:has(.off)').first();
    const benefit = await item.locator('p:not(.off)').evaluate((e) => getComputedStyle(e).color);
    const off = await item.locator('.off').evaluate((e) => getComputedStyle(e).color);
    expect(benefit, theme).toBe(INK[theme]);
    expect(off, theme).toBe(SOFT[theme]);
    await expect(item.locator('.off strong')).toHaveText('Not in this demo:');
    await expect(item.locator('.off')).not.toContainText('Not in this demo: Not in this demo');
  }
});

test('the sample label band is navy in light and dark sky in dark, never the brightest thing on a dark page', async ({ page }) => {
  // Dark option A (round 3): the band takes the sky tone #21303C.
  for (const [theme, bg] of [['light', rgb('#0C1B2A')], ['dark', rgb('#21303C')]] as const) {
    await setTheme(page, theme);
    await page.goto(BASE + '/samples/doc-qa/');
    expect(await page.locator('.label:not([data-preview])').evaluate((e) => getComputedStyle(e).backgroundColor), theme).toBe(bg);
  }
});

test('the In, Build, Out boxes share one height and one top on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of ['/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/']) {
    await page.goto(BASE + path);
    const boxes = await page.locator('.shot .sch .nd').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height) }; }));
    expect(boxes.length, path).toBe(3);
    expect(new Set(boxes.map((b) => b.top)).size, `${path} tops`).toBe(1);
    expect(new Set(boxes.map((b) => b.h)).size, `${path} heights`).toBe(1);
  }
});

test('two-digit miss numbers do not hang left of the section edge', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + '/samples/lead-to-crm/');
    await page.locator('.mx summary').click();
    const room = await page.evaluate(() => {
      const ol = document.querySelector('.misses2 ol')!, h = document.querySelector('.report > h2')!;
      const li = ol.querySelectorAll('li')[9] as HTMLElement;
      const probe = document.createElement('span'); probe.textContent = '10. '; probe.style.font = getComputedStyle(li).font;
      document.body.append(probe); const w = probe.getBoundingClientRect().width; probe.remove();
      return { gap: li.getBoundingClientRect().left - h.getBoundingClientRect().left, need: w };
    });
    expect(room.gap, `${width}`).toBeGreaterThanOrEqual(room.need);
  }
});

test('plain words: no "harness", "mock" or repeated "Caps"; the table note claims no improvement on every row', async ({ page }) => {
  for (const path of ['/', '/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/']) {
    await page.goto(BASE + path);
    // The site's own words only: sample feature headings come from each sample's repo (step 3 of the review).
    const text = path === '/' || path === '/samples/agam/' ? await page.locator('body').innerText() : (await page.locator('.report').innerText()) + (await page.locator('body > footer').innerText());
    expect(text, path).not.toMatch(/harness/i);
    expect(text, path).not.toMatch(/\bmock\b/i);
    expect(text, path).not.toMatch(/Caps, a cost/);
    expect(text, path).not.toMatch(/score improves/i);
  }
  await page.goto(BASE + '/');
  await expect(page.locator('#work')).not.toContainText('Each ticked line held in every case of its release run');
});

test('the role reads "AI developer" in the role line, page title and description; no "builder" anywhere on home (Hari, 2026-12-18: "Yes, option B")', async ({ page }) => {
  await page.goto(BASE + '/');
  await expect(page.getByText('AI developer: agents, document Q&A, automation and AI apps', { exact: true })).toBeVisible();
  expect(await page.title()).toBe('Hariharan Mohan: AI developer, product and UX design');
  expect(await page.locator('meta[name=description]').getAttribute('content')).toBe('Hariharan Mohan, AI developer: AI samples, each designed, built and tested, with live demos and code.');
  expect(await page.content()).not.toMatch(/builder/i);
});
