// Agam's page and its place on home (D-69; Hari, 2026-12-28: "Add it now", "Live product", "Yes, keep it private").
// Decision it feeds: whether the page says and shows what Hari agreed, before he is asked for the release.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8095';
const PAGE = BASE + '/samples/agam/';
const rec = JSON.parse(readFileSync('content/samples/agam/sample.json', 'utf8'));
const curly = (s: string) => s.replace(/'/g, '’');

test('Agam: the agreed label with its line under it, the agreed order, every agreed word', async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(PAGE);
    const band = page.locator('.label:not([data-preview])');
    expect((await band.innerText()).split('\n')).toEqual(['Live product, shown with made-up data', 'My own project, not client work.']);
    expect(await page.locator('main h2').allInnerTexts()).toEqual(['The problem', 'What it does', 'Three choices behind it', 'How it was made', 'How it was tested', 'Working with me']);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    for (const line of [rec.title, rec.lede, rec.problem, rec.why_no_demo, rec.made, ...rec.tested, ...rec.features.flatMap((f: any) => [f.feature, f.benefit]), ...rec.choices.flatMap((c: any) => [c.name, c.text])])
      expect(text, `${width}`).toContain(curly(line).replace(/\s+/g, ' '));
  }
  await expect(page).toHaveTitle('Agam: every job on a house build, in one place: live product');
});

test('Agam: nothing offers a demo, code or results, or calls it a sample; the live app is not linked', async ({ page }) => {
  await page.goto(PAGE);
  await expect(page.getByRole('link', { name: /demo|read the code/i })).toHaveCount(0);
  await expect(page.locator('main .btn, .rep, .gu')).toHaveCount(0);
  await expect(page.locator('a[href*=".hariharanmohan.com"], main a[href^="http"]')).toHaveCount(0);
  // Who wrote the code is said once, under "How it was made"; the samples' byline would contradict it.
  await expect(page.locator('main')).not.toContainText('Designed, built and tested by');
  await expect(page.locator('main .hero')).not.toContainText(/sample/i);
  await expect(page.locator('footer')).not.toContainText(/sample/i);
  // The three client readers of 2026-12-28 took "Next sample" and "All samples" here to mean Agam is one.
  await expect(page.getByText(/next sample|all samples/i)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'All projects' })).toHaveCount(2);
  await expect(page.locator('.nxa .no')).toHaveText('First sample');
});

test('Agam: the two-part picture stands side by side on a laptop, top of the job first, and one under the other on a phone', async ({ page }) => {
  for (const [width, beside] of [[1440, true], [1024, true], [390, false]] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(PAGE);
    const pics = page.locator('[data-feature=talk] .pic');
    await expect(pics).toHaveCount(2);
    await expect(pics.first().locator('img')).toHaveAttribute('alt', /^The top of the same job/);
    const [a, b] = [(await pics.nth(0).boundingBox())!, (await pics.nth(1).boundingBox())!];
    if (beside) { expect(Math.abs(a.y - b.y), `${width}`).toBeLessThan(1); expect(b.x).toBeGreaterThan(a.x + a.width); }
    else { expect(b.y, `${width}`).toBeGreaterThan(a.y + a.height); expect(b.x + b.width).toBeLessThanOrEqual(width); }
  }
});

test('home: Agam comes last, called a live product, with its case study as the only link; the samples keep theirs', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  await expect(page.getByRole('heading', { level: 2, name: 'Six samples and a live product' })).toBeVisible();
  await expect(page.locator('#work .note')).toContainText('Agam is my own live product: private, so shown in pictures with made-up data.');
  await expect(page.locator('.vlist [role=tab]').last()).toHaveText(/^Live product\s*Agam: every job on a house build, in one place$/);
  await expect(page.locator('.vlist .no', { hasText: /^Sample \d$/ })).toHaveCount(6);
  const v = page.locator('#sample-agam');
  await expect(v.locator('.no')).toHaveText('Live product');
  expect(await v.locator('a').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(['/samples/agam/', '/samples/agam/']);
  await page.goto(BASE + '/no-such-page/');
  await expect(page.locator('.nf li').last()).toHaveText('Live product: Agam: every job on a house build, in one place');
});
