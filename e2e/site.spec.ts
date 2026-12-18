// Batch 1 browser tests (SPEC.md sections 4, 8 and 9). Each measures what a visitor would notice.
// Decision each feeds: whether batch 1's frame matches the spec and V's mockup before real content goes in.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync } from 'node:fs';

const WIDTHS = [390, 768, 1024, 1280, 1440, 1920];
const THEMES = ['light', 'dark'] as const;
const SAMPLE = '/samples/fixture-one/';
const SHOTS = 'review-shots/batch-1';
mkdirSync(SHOTS, { recursive: true });

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

async function loadAllImages(page: Page) {
  await page.evaluate(async () => {
    document.querySelectorAll<HTMLImageElement>('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; });
    await Promise.all([...document.images].filter((i) => i.offsetParent).map((i) => i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; })));
  });
}

async function noSidewaysScroll(page: Page) {
  // The page clips sideways overflow (site.css), which would hide it from this test: lift the clip to measure.
  const over = await page.evaluate((() => { const s = document.createElement('style'); s.textContent = 'html,body{overflow-x:visible!important}'; document.head.append(s); const o = document.documentElement.scrollWidth - document.documentElement.clientWidth; s.remove(); return o; }));
  expect(over, 'page scrolls sideways').toBeLessThanOrEqual(0);
}

for (const width of WIDTHS) for (const theme of THEMES) {
  test(`home and sample page at ${width}, ${theme}: no sideways scroll, captured`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await setTheme(page, theme);
    for (const [name, path] of [['home', '/'], ['sample', SAMPLE]] as const) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await noSidewaysScroll(page);
      await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}-first.png` });
      await loadAllImages(page);
      await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}-full.png`, fullPage: true });
    }
  });
}

test('home first screen: the button is above the fold from 768 up, and no sample shows on it at 1440', async ({ page }) => {
  for (const width of [768, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const btn = await page.getByRole('link', { name: /^See the samples$/ }).boundingBox();
    expect(btn && btn.y + btn.height, `button at ${width}`).toBeLessThanOrEqual(900);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const work = await page.locator('#work').boundingBox();
  expect(work!.y).toBeGreaterThanOrEqual(900 - 140);
});

test('every fact sits on one line at 1440 and 390', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const lines = await page.locator('.fx summary span').evaluateAll((els) =>
      els.map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))));
    expect(lines.length).toBe(4);
    for (const n of lines) expect(n, `a fact wraps at ${width}`).toBe(1);
  }
});

test('facts: one open at a time; on a phone all start closed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const facts = page.locator('.fx details');
  await expect(facts.nth(0)).toHaveAttribute('open', '');
  await facts.nth(2).locator('summary').click();
  await expect(facts.nth(2)).toHaveAttribute('open', '');
  await expect(facts.nth(0)).not.toHaveAttribute('open', '');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (let i = 0; i < 4; i++) await expect(facts.nth(i)).not.toHaveAttribute('open', '');
});

test('the counts follow the live samples: eight listed, the one not yet live is left out', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Eight samples' })).toBeVisible();
  await expect(page.locator('.vlist [role=tab]')).toHaveCount(8);
  await expect(page.locator('body')).not.toContainText('Not live yet fixture');
  const res = await page.request.get('/samples/fixture-not-live/');
  expect(res.status()).toBe(404);
});

test('viewer: side by side from 1024, keyboard moves through samples, the address keeps the choice', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/');
  const list = await page.locator('.vlist').boundingBox();
  const stage = await page.locator('.stage').boundingBox();
  expect(list!.x + list!.width).toBeLessThanOrEqual(stage!.x);
  const tabs = page.locator('.vlist [role=tab]');
  await tabs.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(tabs.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(tabs.nth(7)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Home');
  await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
  await tabs.nth(2).click();
  expect(new URL(page.url()).hash).toBe('#sample-fixture-three');
  await page.goto('/#sample-fixture-five');
  await expect(tabs.nth(4)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#sample-fixture-five')).toBeVisible();
  await expect(page.locator('#sample-fixture-one')).toBeHidden();
});

test('viewer: the selected sample is marked by more than colour (a bar on its left edge)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const sel = page.locator('.vlist [aria-selected=true]');
  const bar = await sel.evaluate((e) => [getComputedStyle(e).borderLeftWidth, getComputedStyle(e).borderLeftColor]);
  expect(bar[0]).toBe('4px');
  expect(bar[1]).not.toBe('rgba(0, 0, 0, 0)');
});

test('below 900 every sample shows one under another', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/');
  await expect(page.locator('.vlist')).toBeHidden();
  for (const p of await page.locator('.stage .vp').all()) await expect(p).toBeVisible();
  await expect(page.locator('.stage [role=tabpanel]'), 'no tab panels without visible tabs').toHaveCount(0);
});

test('the visible hero picture loads at once in both themes', async ({ page }) => {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    await page.goto(SAMPLE, { waitUntil: 'load' });
    // The hero is lazy with high priority (batch 3), so it is not tied to the load event: it must arrive within
    // 3 seconds without any scrolling (this raced the load event 3 times in 10 before).
    const hero = page.locator(`.shot :is(img.${theme === 'dark' ? 'td' : 'tl'}, .${theme === 'dark' ? 'td' : 'tl'} img)`);
    await expect.poll(() => hero.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { message: theme, timeout: 3000 }).toBe(true);
  }
});

test('pictures keep their own shape on the sample page at every width', async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(SAMPLE);
    await loadAllImages(page);
    const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.shot img, .pic img')]
      .filter((i) => i.offsetParent && i.naturalWidth)
      .map((i) => ({ src: i.src.split('/').pop(), shown: i.clientWidth / i.clientHeight, real: i.naturalWidth / i.naturalHeight,
        fit: getComputedStyle(i).objectFit }))
      .filter((x) => Math.abs(x.shown - x.real) / x.real > 0.02 && x.fit !== 'contain'));
    expect(bad, `width ${width}`).toEqual([]);
    const inside = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.shot img, .pic img')]
      .filter((i) => i.offsetParent).every((i) => i.getBoundingClientRect().right <= i.closest('.pic, .frame')!.getBoundingClientRect().right + 1));
    expect(inside, `width ${width}: picture inside its frame`).toBe(true);
  }
});

test('launch day, one sample: the picture sits beside its words, no list, captured', async ({ page }) => {
  for (const theme of THEMES) for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await setTheme(page, theme);
    await page.goto('http://127.0.0.1:8094/');
    await expect(page.getByRole('heading', { level: 2, name: 'One sample' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'See the sample', exact: true })).toBeVisible();
    await expect(page.locator('.vlist')).toHaveCount(0);
    if (width >= 1024) {
      const pic = await page.locator('.vp .frame').boundingBox();
      const words = await page.locator('.vp .vfoot').boundingBox();
      expect(words!.x, 'words beside the picture').toBeGreaterThan(pic!.x + pic!.width);
    }
    await noSidewaysScroll(page);
    await page.locator('#work').screenshot({ path: `${SHOTS}/one-sample-${width}-${theme}.png` });
  }
});

test('theme switch: three words, Auto, Light and Dark; follows the device, then Dark and Light are remembered after reload', async ({ page }) => {
  // Option B (Hari, 2026-12-18: "Yes, option B"): three words in the header, the current one marked, no box.
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const group = page.getByRole('group', { name: 'Theme' });
  await expect(group.getByRole('button')).toHaveText(['Auto', 'Light', 'Dark']);
  await expect(page.locator('select')).toHaveCount(0);
  const pressed = () => group.locator('button[aria-pressed="true"]');
  await expect(pressed()).toHaveText(['Auto']);
  await group.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(pressed()).toHaveText(['Light']);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(pressed()).toHaveText(['Light']);
  await group.getByRole('button', { name: 'Auto' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(pressed()).toHaveText(['Auto']);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  // Keyboard: Tab reaches each word, Enter picks it.
  await group.getByRole('button', { name: 'Dark' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('theme switch looks like the menu, not a form field: no box, the current word in ink and underlined, on the name\'s line on a phone', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    const group = page.getByRole('group', { name: 'Theme' });
    for (const b of await group.getByRole('button').all()) {
      const st = await b.evaluate((e) => { const c = getComputedStyle(e); return { top: c.borderTopWidth, left: c.borderLeftWidth, bg: c.backgroundColor }; });
      expect(st, `${width}: no box around a theme word`).toEqual({ top: '0px', left: '0px', bg: 'rgba(0, 0, 0, 0)' });
      const box = (await b.boundingBox())!;
      expect(box.height, `${width}: touch height`).toBeGreaterThanOrEqual(44);
      expect(box.width, `${width}: touch width`).toBeGreaterThanOrEqual(44);
    }
    const on = await group.locator('[aria-pressed="true"]').evaluate((e) => { const c = getComputedStyle(e); return { line: c.textDecorationLine, weight: Number(c.fontWeight) }; });
    expect(on.line).toBe('underline');
    expect(on.weight).toBeGreaterThanOrEqual(600);
    const off = await group.locator('[aria-pressed="false"]').first().evaluate((e) => getComputedStyle(e).textDecorationLine);
    expect(off).toBe('none');
    const nav = await page.locator('header nav a').first().evaluate((e) => getComputedStyle(e).fontSize);
    expect(await group.getByRole('button').first().evaluate((e) => getComputedStyle(e).fontSize), 'same size as the menu').toBe(nav);
    if (width === 390) {
      const name = (await page.locator('header .mark').boundingBox())!;
      const sw = (await group.boundingBox())!;
      expect(Math.abs((sw.y + sw.height / 2) - (name.y + name.height / 2)), 'on the name\'s line').toBeLessThan(12);
      expect(sw.x + sw.width, 'inside the screen').toBeLessThanOrEqual(390 - 16);
    }
  }
});

test('the theme is set before the page paints (no flash of the wrong theme)', async ({ page }) => {
  await setTheme(page, 'dark');
  await page.goto('/', { waitUntil: 'commit' });
  const early = await page.evaluate(() => new Promise<string | undefined>((resolve) => {
    if (document.readyState !== 'loading') return resolve(document.documentElement.dataset.theme);
    document.addEventListener('readystatechange', () => resolve(document.documentElement.dataset.theme), { once: true });
  }));
  expect(early).toBe('dark');
});

test.describe('with script off', () => {
  test.use({ javaScriptEnabled: false });
  test('every sample is readable and the page follows the device theme', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.locator('.vlist')).toBeHidden();
    await expect(page.locator('.stage .vp')).toHaveCount(8);
    for (const p of await page.locator('.stage .vp').all()) await expect(p).toBeVisible();
    const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(bg).toBe('rgb(15, 25, 34)');
  });
});

test('sample page: label, two-model report with words, misses, every feature, demo and code links', async ({ page }) => {
  await page.goto(SAMPLE);
  await expect(page.locator('.label')).toContainText('Sample project with made-up data.');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const head = page.locator('.rep thead');
  await expect(head).toContainText('Demo model');
  await expect(head).toContainText('Working model');
  await expect(page.locator('.rep tbody')).toContainText('Met');
  await expect(page.locator('.rep')).toContainText('The score improves with a better model and harness');
  await expect(page.locator('.report')).toContainText('Results from the release run of');
  await expect(page.getByRole('heading', { name: 'The misses, explained' })).toBeVisible();
  await expect(page.locator('[data-feature]')).toHaveCount(5);
  await expect(page.locator('.off')).toContainText('Not in this demo:');
  await expect(page.getByRole('link', { name: 'Try the demo' }).first()).toHaveAttribute('href', /^https:\/\/fixture-one\.hariharanmohan\.com/);
  await expect(page.getByRole('link', { name: 'Read the code' }).first()).toHaveAttribute('href', /^https:\/\/github\.com\/hari-mg\//);
  await expect(page.locator('.btn')).toHaveCount(2); // the hero's and the closing one: one per screen
  await expect(page.locator('body')).toContainText('To work with me, send a message on the platform where you found me.');
});

test('not found: a missing page shows the 404 page with a way home', async ({ page }) => {
  const res = await page.goto('/no-such-page/');
  expect(res!.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1, name: 'This page does not exist.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Hariharan Mohan' })).toBeVisible();
});

for (const theme of THEMES) for (const width of [1440, 390]) {
  test(`accessibility (axe, WCAG 2.2 AA): home, sample and 404 at ${width}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await setTheme(page, theme);
    for (const path of ['/', SAMPLE, '/no-such-page/']) {
      await page.goto(path);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect(r.violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
    }
  });
}
