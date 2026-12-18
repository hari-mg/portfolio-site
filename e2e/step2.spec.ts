// UI review of 2026-12-18, step 2 (Hari: "Yes, build step 2"; mockups in review-shots/step2-mock/): with one to
// three samples the home's first screen shows the samples as tiles; sample pages say what the sample does before the
// results and fold the misses. research/2026-12-18-design-critique.md F1 to F4, F8, F9, and the mockup review's fixes.
// Decision each feeds: whether step 2 is built as shown to Hari, before it is released.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PREVIEW = 'http://127.0.0.1:8095';
const ONE = 'http://127.0.0.1:8094';
const EIGHT = 'http://127.0.0.1:8091';
const px = (page: Page, sel: string, prop: string) => page.locator(sel).first().evaluate((e, p) => parseFloat(getComputedStyle(e).getPropertyValue(p)), prop);

test('home, two samples, laptop: the samples are on the first screen, beside the intro (F1, F3)', async ({ page }) => {
  for (const width of [1440, 1280]) {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 720 });
    await page.goto(PREVIEW + '/');
    const head = page.getByRole('heading', { level: 2, name: 'Two samples' });
    await expect(head).toBeVisible();
    expect(await head.evaluate((h) => h.closest('#work') !== null)).toBe(true);
    await expect(page.locator('.vlist')).toHaveCount(0);
    const tiles = page.locator('.tile');
    await expect(tiles).toHaveCount(2);
    const intro = await page.locator('.who').boundingBox();
    for (const t of await tiles.all()) {
      const f = await t.locator('.frame').boundingBox();
      expect(f!.y, `${width}: tile picture starts on the first screen`).toBeLessThan(300);
      expect(f!.x, `${width}: tiles beside the intro`).toBeGreaterThan(intro!.x + intro!.width);
    }
  }
});

test('home tile: number, title linking to the case study, one line, ticked line, demo and case study links; picture links too, out of the Tab order', async ({ page }) => {
  await page.goto(PREVIEW + '/');
  for (const slug of ['doc-qa', 'lead-to-crm']) {
    const t = page.locator(`#sample-${slug}.tile`);
    await expect(t.locator('.no')).toHaveText(/^Sample \d$/);
    await expect(t.getByRole('heading', { level: 3 }).getByRole('link')).toHaveAttribute('href', `/samples/${slug}/`);
    await expect(t.locator('.ln')).not.toBeEmpty();
    await expect(t.locator('.gu')).not.toBeEmpty();
    await expect(t.getByRole('link', { name: 'Try the demo' })).toHaveCount(1);
    await expect(t.getByRole('link', { name: 'Case study' })).toHaveAttribute('href', `/samples/${slug}/`);
    const pic = t.locator('a.fl');
    await expect(pic).toHaveAttribute('href', `/samples/${slug}/`);
    await expect(pic).toHaveAttribute('tabindex', '-1');
    await expect(pic).toHaveAttribute('aria-hidden', 'true');
  }
});

test('home tiles line up: titles, ticked lines and links start at the same height in both tiles (mockup review 7)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PREVIEW + '/');
  for (const sel of ['.no', 'h3 a > span', '.ln', '.gu', '.lk']) {
    const ys = await page.locator(`.tile ${sel}`).evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(ys.length, sel).toBe(2);
    expect(Math.abs(ys[0] - ys[1]), sel).toBeLessThanOrEqual(1);
  }
});

test('home tile pictures are shown whole in both themes, never cropped', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) for (const width of [1440, 1024, 390]) {
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    expect(await page.evaluate(() => document.documentElement.dataset.theme), 'theme in use').toBe(theme);
    await page.evaluate(() => document.querySelectorAll<HTMLImageElement>('img').forEach((i) => { i.loading = 'eager'; }));
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.tile img')].filter((i) => i.offsetParent).every((i) => i.complete && i.naturalWidth));
    const shown = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.tile img')].filter((i) => i.offsetParent).map((i) => {
      const fit = getComputedStyle(i).objectFit, r = i.naturalWidth / i.naturalHeight, b = i.getBoundingClientRect();
      const fr = i.closest('.frame')!.getBoundingClientRect();
      return { src: i.src.split('/').pop(), whole: fit === 'contain' || Math.abs(b.width / b.height - r) / r < 0.02, inside: b.left >= fr.left - 1 && b.right <= fr.right + 1 && b.top >= fr.top - 1 && b.bottom <= fr.bottom + 1 };
    }));
    expect(shown.length, `${theme} ${width}`).toBe(2);
    for (const s of shown) { expect(s.whole, `${theme} ${width} ${s.src}`).toBe(true); expect(s.inside, `${theme} ${width} ${s.src}`).toBe(true); }
  }
});

test('home: one filled button, "How I work"; the menu says "Samples" and points at the samples heading (mockup review 1)', async ({ page }) => {
  await page.goto(PREVIEW + '/');
  await expect(page.locator('main .btn')).toHaveCount(1);
  await expect(page.locator('main .btn')).toHaveText('How I work');
  await expect(page.getByRole('link', { name: /^See the samples?$/ })).toHaveCount(0);
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Samples' })).toHaveAttribute('href', '#work');
  await expect(nav.getByRole('link', { name: 'Work', exact: true })).toHaveCount(0);
});

test('home facts: Product, Design and AI study, all closed at every width; no "Builds" row (F8)', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    await expect(page.locator('.fx summary b')).toHaveText(['Product', 'Design', 'AI study']);
    await expect(page.locator('.fx details[open]')).toHaveCount(0);
  }
});

test('home headings go in order, and keyboard order follows the screen on a phone (mockup review 2 and 3)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  const levels = await page.locator('main h1, main h2, main h3').evaluateAll((hs) => hs.map((h) => Number(h.tagName[1])));
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1], `heading ${i}`).toBeLessThanOrEqual(1);
  const ys = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main a, main button, main summary')]
    .filter((e) => e.offsetParent && e.tabIndex >= 0).map((e) => Math.round(e.getBoundingClientRect().top + scrollY)));
  for (let i = 1; i < ys.length; i++) expect(ys[i], `focus stop ${i} sits below stop ${i - 1}`).toBeGreaterThanOrEqual(ys[i - 1] - 60);
});

test('home on a phone: each tile shows its number and title above its picture; tiles come before the facts (mockup review 5)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  const first = page.locator('.tile').first();
  const title = await first.getByRole('heading', { level: 3 }).boundingBox();
  const pic = await first.locator('.frame').boundingBox();
  expect(title!.y + title!.height).toBeLessThanOrEqual(pic!.y);
  expect(title!.y + title!.height, 'first title on the first screen').toBeLessThanOrEqual(844);
  const tilesBottom = await page.locator('.tile').last().boundingBox();
  const facts = await page.locator('.fx').boundingBox();
  expect(facts!.y).toBeGreaterThan(tilesBottom!.y);
});

test('home name is 54 px on a laptop and 40 px on a phone (F4, DESIGN.md name-home)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PREVIEW + '/');
  expect(await px(page, '.view h1', 'font-size')).toBe(54);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  expect(await px(page, '.view h1', 'font-size')).toBe(40);
});

test('an old link to a sample in the viewer still lands on its tile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/#sample-lead-to-crm');
  const t = await page.locator('#sample-lead-to-crm').boundingBox();
  expect(t!.y).toBeLessThan(200);
});

test('one sample: one tile on the first screen, heading "One sample", no list', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ONE + '/');
  await expect(page.getByRole('heading', { level: 2, name: 'One sample' })).toBeVisible();
  await expect(page.locator('.tile')).toHaveCount(1);
  await expect(page.locator('.vlist')).toHaveCount(0);
  expect((await page.locator('.tile .frame').boundingBox())!.y).toBeLessThan(300);
});

test('eight samples: the viewer stays, with the four facts and "See the samples" (DESIGN.md change 14)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(EIGHT + '/');
  await expect(page.locator('.vlist [role=tab]')).toHaveCount(8);
  await expect(page.locator('.tile')).toHaveCount(0);
  await expect(page.locator('.fx summary b')).toHaveText(['Builds', 'Product', 'Design', 'AI study']);
  await expect(page.getByRole('link', { name: 'See the samples' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Samples' })).toHaveAttribute('href', '#work');
});

test('sample page order: the problem, what it does, then the results; the misses folded into one closed row with their count (F2)', async ({ page }) => {
  for (const slug of ['doc-qa', 'lead-to-crm']) {
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    const h2 = await page.locator('main h2').allInnerTexts();
    expect(h2.slice(0, 3), slug).toEqual(['The problem', 'What it does', 'Test results, two models']);
    const n = JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8')).report.misses.length;
    const fold = page.locator('.report details.mx');
    await expect(fold).toHaveCount(1);
    await expect(fold).not.toHaveAttribute('open', '');
    await expect(fold.locator('summary')).toContainText(`The ${n} misses, explained`);
    await expect(fold.locator('summary')).not.toContainText('question');
    await expect(fold.locator('.misses2 li').first()).toBeHidden();
    await fold.locator('summary').click();
    await expect(fold.locator('.misses2 li')).toHaveCount(n);
    await expect(fold.locator('.misses2 li').first()).toBeVisible();
  }
});

test('sample page sections: headings 34 px and 96 px apart on a laptop, 28 px and 56 px on a phone; the title stays the biggest line (F4, F9)', async ({ page }) => {
  for (const [width, size, gap] of [[1440, 34, 96], [390, 28, 56]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/samples/lead-to-crm/');
    expect(await px(page, 'main section.block h2', 'font-size'), `${width}`).toBe(size);
    expect(await px(page, 'main section.block', 'padding-top'), `${width}`).toBe(gap);
    expect(await px(page, 'main h1', 'font-size'), `${width}`).toBeGreaterThan(size);
  }
});

test('home sections stay 120 px apart on a laptop, with 54 px headings', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PREVIEW + '/');
  expect(await px(page, '#how', 'padding-top')).toBe(120);
  expect(await px(page, '#how h2', 'font-size')).toBe(54);
});

// Fresh review of the build (2026-12-18), each finding kept as a test.
test('a sample with no home line shows no lone tick', async ({ page }) => {
  await page.goto(PREVIEW + '/');
  const before = await page.locator('.tile').first().evaluate((t) => {
    const p = document.createElement('p'); p.className = 'gu nogu'; t.append(p);
    return getComputedStyle(p, '::before').content;
  });
  expect(before).toBe('none');
});

test('the tiles carry their count, and three samples sit side by side on a laptop', async ({ page }) => {
  await page.goto(ONE + '/');
  await expect(page.locator('.tiles')).toHaveClass(/\bn1\b/);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(PREVIEW + '/');
  await expect(page.locator('.tiles')).toHaveClass(/\bn2\b/);
  // A third tile, as the template would write it for three samples.
  await page.evaluate(() => { const ts = document.querySelector('.tiles')!; const t = ts.querySelector('.tile')!.cloneNode(true) as HTMLElement; t.id = 'sample-third'; ts.insertBefore(t, ts.querySelector('.tnote')); ts.classList.replace('n2', 'n3'); });
  const tops = await page.locator('.tile .frame').evaluateAll((l) => l.map((f) => Math.round(f.getBoundingClientRect().top)));
  expect(tops.length).toBe(3);
  expect(new Set(tops).size, 'all three tiles start on one line').toBe(1);
});

test('one sample: its words sit beside its picture, so the column is not half empty', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ONE + '/');
  const pic = await page.locator('.tile .frame').boundingBox();
  const title = await page.locator('.tile h3').boundingBox();
  expect(title!.x).toBeGreaterThan(pic!.x + pic!.width);
  expect(title!.y).toBeLessThan(pic!.y + pic!.height);
  // The words keep their own rhythm: the links follow the ticked line, with no gap from the picture's height.
  const gu = await page.locator('.tile .gu').boundingBox();
  const lk = await page.locator('.tile .lk a').first().boundingBox();
  expect(lk!.y - (gu!.y + gu!.height)).toBeLessThanOrEqual(16);
  expect(lk!.height, 'a link stretched by the picture\'s height').toBeLessThanOrEqual(48);
});

test('the name stays on one line from 1101 px up, beside the tiles', async ({ page }) => {
  for (const width of [1101, 1150, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    const lines = await page.locator('.view h1').evaluate((h) => Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)));
    expect(lines, `${width}`).toBe(1);
  }
});

test('on a tablet the tile frames are 4:3, not square', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(PREVIEW + '/');
  const r = await page.locator('.tile .frame').first().evaluate((f) => f.getBoundingClientRect().width / f.getBoundingClientRect().height);
  expect(Math.abs(r - 4 / 3)).toBeLessThan(0.02);
});

test('on a phone the samples heading stands apart from the first tile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  const h = await page.locator('.tiles > h2').boundingBox();
  const no = await page.locator('.tile .no').first().boundingBox();
  expect(no!.y - (h!.y + h!.height)).toBeGreaterThanOrEqual(24);
});

test('the misses row reads as two sentences to a screen reader', async ({ page }) => {
  await page.goto(PREVIEW + '/samples/doc-qa/');
  await expect(page.locator('.mx summary')).toHaveText(/^The 5 misses, explained: each case a model got wrong/);
});
