// UI review of 2026-12-18, step 2 (Hari: "Yes, build step 2"; mockups in review-shots/step2-mock/): sample pages say
// what the sample does before the results and fold the misses. research/2026-12-18-design-critique.md F1 to F4, F8, F9,
// and the mockup review's fixes. Its home tiles were replaced by the viewer in design round 3 (Hari, 2026-12-19: "All
// as recommended"; e2e/round3.spec.ts); the tests that still hold were moved onto the viewer, and the tile-only ones
// (tiles beside the intro, tiles lining up, tile counts, three tiles in a row, one tile's words beside its picture,
// tablet tile frames) were removed with the tiles.
// Decision each feeds: whether the build matches what Hari agreed, before it is released.
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const PREVIEW = 'http://127.0.0.1:8095';
const EIGHT = 'http://127.0.0.1:8091';
const px = (page: Page, sel: string, prop: string) => page.locator(sel).first().evaluate((e, p) => parseFloat(getComputedStyle(e).getPropertyValue(p)), prop);

test('home sample: number, title linking to the case study, one line, ticked line, demo and case study links', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) {
    const t = page.locator(`#sample-${slug}.vp`);
    await expect(t.locator('.no')).toHaveText(/^Sample \d$/);
    await expect(t.getByRole('heading', { level: 3 }).getByRole('link')).toHaveAttribute('href', `/samples/${slug}/`);
    await expect(t.locator('p.ln')).not.toBeEmpty();
    await expect(t.locator('.gu')).not.toBeEmpty();
    await expect(t.getByRole('link', { name: 'Try the demo' })).toHaveCount(JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8')).demo_url ? 1 : 0);
    await expect(t.getByRole('link', { name: 'Case study' })).toHaveAttribute('href', `/samples/${slug}/`);
  }
});

test('home sample pictures are shown whole in both themes, never cropped beyond the 16:10 home crop', async ({ page }) => {
  for (const theme of ['light', 'dark'] as const) for (const width of [1440, 1024, 390]) {
    await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    expect(await page.evaluate(() => document.documentElement.dataset.theme), 'theme in use').toBe(theme);
    await page.evaluate(() => document.querySelectorAll<HTMLImageElement>('img').forEach((i) => { i.loading = 'eager'; }));
    await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('.vp .frame img')].filter((i) => i.offsetParent && i.closest('.vp')!.checkVisibility({ visibilityProperty: true })).every((i) => i.complete && i.naturalWidth));
    const shown = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.vp .frame img')].filter((i) => i.offsetParent && i.closest('.vp')!.checkVisibility({ visibilityProperty: true })).map((i) => {
      const fit = getComputedStyle(i).objectFit, r = i.naturalWidth / i.naturalHeight, b = i.getBoundingClientRect();
      const fr = i.closest('.frame')!.getBoundingClientRect();
      return { src: i.src.split('/').pop(), whole: fit === 'contain' || Math.abs(b.width / b.height - r) / r < 0.02, inside: b.left >= fr.left - 1 && b.right <= fr.right + 1 && b.top >= fr.top - 1 && b.bottom <= fr.bottom + 1 };
    }));
    // A laptop shows the chosen sample; below 900 px every sample shows, one under another.
    expect(shown.length, `${theme} ${width}`).toBe(width > 900 ? 1 : 7);
    for (const s of shown) { expect(s.whole, `${theme} ${width} ${s.src}`).toBe(true); expect(s.inside, `${theme} ${width} ${s.src}`).toBe(true); }
  }
});

test('home: one filled button, "See the samples", and "How I work" as a link; the menu says "Samples" and points at the samples heading (round 3)', async ({ page }) => {
  await page.goto(PREVIEW + '/');
  await expect(page.locator('main .btn')).toHaveCount(1);
  await expect(page.locator('main .btn')).toHaveText('See the samples');
  await expect(page.locator('main .btn')).toHaveAttribute('href', '#work');
  await expect(page.locator('.hero .acts .link')).toHaveText('How I work');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Samples' })).toHaveAttribute('href', '#work');
  await expect(nav.getByRole('link', { name: 'Work', exact: true })).toHaveCount(0);
});

test('home facts: Builds, Product, Design and AI study; Builds open on a laptop, all closed on a phone (round 3)', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    await expect(page.locator('.fx summary b')).toHaveText(['Builds', 'Product', 'Design', 'AI study']);
    await expect(page.locator('.fx details[open]')).toHaveCount(width > 560 ? 1 : 0);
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

test('home on a phone: each sample shows its number and title above its picture (mockup review 5)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  for (const v of await page.locator('.vp').all()) {
    const title = await v.getByRole('heading', { level: 3 }).boundingBox();
    const pic = await v.locator('.frame').boundingBox();
    expect(title!.y + title!.height).toBeLessThanOrEqual(pic!.y);
  }
});

test('a link to a sample in the viewer lands on it', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/#sample-lead-to-crm');
  const t = await page.locator('#sample-lead-to-crm').boundingBox();
  expect(t!.y).toBeLessThan(200);
});

test('eight samples: the viewer stays, with the four facts and "See the samples" (DESIGN.md change 14)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(EIGHT + '/');
  await expect(page.locator('.vlist [role=tab]')).toHaveCount(8);
  await expect(page.locator('.fx summary b')).toHaveText(['Builds', 'Product', 'Design', 'AI study']);
  await expect(page.getByRole('link', { name: 'See the samples' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Samples' })).toHaveAttribute('href', '#work');
});

test('sample page order: the problem, what it does, then the results; the misses folded into one closed row with their count (F2)', async ({ page }) => {
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) {
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    const h2 = await page.locator('main h2').allInnerTexts();
    const rec = JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8')), built = rec.built ? ['How it’s built'] : [], film = rec.film ? ['Watch it work'] : [];
    expect(h2.slice(0, 3 + built.length + film.length), slug).toEqual([...film, 'The problem', ...built, 'What it does', 'Test results, two models']);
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

test('sample page sections: headings 24 px and 96 px apart on a laptop, 22 px and 64 px on a phone; the title stays the biggest line (F4, F9, round 3)', async ({ page }) => {
  for (const [width, size, gap] of [[1440, 24, 96], [390, 22, 64]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/samples/lead-to-crm/');
    expect(await px(page, 'main section.block h2', 'font-size'), `${width}`).toBe(size);
    expect(await px(page, 'main section.block', 'padding-top'), `${width}`).toBe(gap);
    expect(await px(page, 'main h1', 'font-size'), `${width}`).toBeGreaterThan(size);
  }
});

test('home sections stay 96 px apart on a laptop, with 32 px headings (round 3)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PREVIEW + '/');
  expect(await px(page, '#how', 'padding-top')).toBe(96);
  expect(await px(page, '#how h2', 'font-size')).toBe(32);
});

// Fresh review of the build (2026-12-18), each finding kept as a test.
test('a sample with no home line shows no lone tick', async ({ page }) => {
  await page.goto(PREVIEW + '/');
  const before = await page.locator('.vp').first().evaluate((t) => {
    const p = document.createElement('p'); p.className = 'gu nogu'; t.append(p);
    return getComputedStyle(p, '::before').content;
  });
  expect(before).toBe('none');
});

test('the name stays on one line from 1101 px up', async ({ page }) => {
  for (const width of [1101, 1150, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    const lines = await page.locator('.view h1').evaluate((h) => Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)));
    expect(lines, `${width}`).toBe(1);
  }
});

test('on a phone the samples heading stands apart from the first sample', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PREVIEW + '/');
  const h = await page.locator('#work .wh h2').boundingBox();
  const no = await page.locator('.vp .no').first().boundingBox();
  expect(no!.y - (h!.y + h!.height)).toBeGreaterThanOrEqual(24);
});

test('the misses row reads as two sentences to a screen reader', async ({ page }) => {
  await page.goto(PREVIEW + '/samples/doc-qa/');
  await expect(page.locator('.mx summary')).toHaveText(/^The 5 misses, explained: each case a model got wrong/);
});
