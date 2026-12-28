// Batch 2 browser tests on the preview build: the real records of samples 1 and 2, shown before either is live.
// Decision each feeds: whether the real content fits V's frame (pictures, report table, misses, long text) at every
// width and theme, before Hari sees it and before any sample is listed in a release.
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8095';
const WIDTHS = [390, 768, 1024, 1280, 1440, 1920];
const THEMES = ['light', 'dark'] as const;
const PAGES = [['home', '/'], ['doc-qa', '/samples/doc-qa/'], ['lead-to-crm', '/samples/lead-to-crm/'], ['client-projects', '/samples/client-projects/'], ['agent-approvals', '/samples/agent-approvals/'], ['booking-assistant', '/samples/booking-assistant/'], ['doc-extract', '/samples/doc-extract/'], ['agam', '/samples/agam/']] as const;
const SHOTS = 'review-shots/batch-2';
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

for (const width of WIDTHS) for (const theme of THEMES) {
  test(`preview at ${width}, ${theme}: no sideways scroll, pictures whole and in their frames, captured`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 900 });
    await setTheme(page, theme);
    for (const [name, path] of PAGES) {
      await page.goto(BASE + path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      // The page clips sideways overflow (site.css), which would hide it from this test: lift the clip to measure.
      const over = await page.evaluate((() => { const s = document.createElement('style'); s.textContent = 'html,body{overflow-x:visible!important}'; document.head.append(s); const o = document.documentElement.scrollWidth - document.documentElement.clientWidth; s.remove(); return o; }));
      expect(over, `${name}: page scrolls sideways`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}-first.png` });
      await loadAllImages(page);
      const broken = await page.evaluate(() => [...document.images].filter((i) => i.offsetParent && !i.naturalWidth).map((i) => i.src));
      expect(broken, `${name}: pictures that did not load`).toEqual([]);
      if (name !== 'home') {
        const bad = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.shot img, .pic img')]
          .filter((i) => i.offsetParent && i.naturalWidth)
          // Squeezed: the shown height is off the picture's own shape by more than a pixel of rounding (or 2%).
          .filter((i) => Math.abs(i.clientHeight - i.clientWidth * Number(i.getAttribute('height')) / Number(i.getAttribute('width'))) > Math.max(1.5, i.clientHeight * 0.02)
            || i.getBoundingClientRect().right > i.closest('.pic, .frame')!.getBoundingClientRect().right + 1)
          .map((i) => i.src.split('/').pop()));
        expect(bad, `${name}: pictures squeezed or spilling out`).toEqual([]);
      }
      await page.screenshot({ path: `${SHOTS}/${name}-${width}-${theme}-full.png`, fullPage: true });
    }
  });
}

test('home viewer: each real screenshot (the 16:10 home crop) is shown whole, never cropped to the frame', async ({ page }) => {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + '/');
    await loadAllImages(page);
    const cropped = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.vp .frame img')]
      .filter((i) => i.offsetParent && i.naturalWidth)
      .filter((i) => getComputedStyle(i).objectFit !== 'contain'
        && Math.abs(i.clientWidth / i.clientHeight - i.naturalWidth / i.naturalHeight) / (i.naturalWidth / i.naturalHeight) > 0.02)
      .map((i) => i.src.split('/').pop()));
    expect(cropped, `width ${width}`).toEqual([]);
  }
});

test('every picture frame shows a picture in both themes, with or without a dark copy', async ({ page }) => {
  for (const theme of THEMES) {
    await setTheme(page, theme);
    for (const [name, path] of PAGES) {
      await page.goto(BASE + path);
      const empty = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pic, .frame, .th')]
        // A hidden viewer panel's frame is empty on purpose (its picture waits for its tab: batch 3 recheck N5).
        .filter((f) => f.checkVisibility({ visibilityProperty: true }) && ![...f.querySelectorAll('img')].some((i) => i.offsetParent))
        .map((f) => f.closest('[data-feature]')?.getAttribute('data-feature') ?? f.className));
      expect(empty, `${name}, ${theme}: frames with no visible picture`).toEqual([]);
    }
  }
});

test('every picture file the build serves draws visible pixels in the browser (AVIF, WebP and JPEG)', async ({ page }) => {
  await page.goto(BASE + '/');
  const files: string[] = [];
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract', 'agam']) {
    for (const f of readdirSync(`dist-preview/samples/${slug}/img`)) files.push(`/samples/${slug}/img/${f}`);
  }
  const blank = await page.evaluate(async (list) => {
    const out: string[] = [];
    for (const src of list) {
      const img = new Image(); img.src = src;
      try { await img.decode(); } catch { out.push(`${src} (does not decode)`); continue; }
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 64, 64);
      const d = g.getImageData(0, 0, 64, 64).data; let seen = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) seen++;
      if (seen < 64 * 64 * 0.5) out.push(`${src} (${seen} of ${64 * 64} sample pixels visible)`);
    }
    return out;
  }, files);
  for (const ext of ['avif', 'webp', 'jpeg']) expect(files.filter((f) => f.endsWith('.' + ext)).length, ext).toBeGreaterThanOrEqual(40);
  expect(blank).toEqual([]);
});

test('pictures are responsive (SPEC section 6): AVIF and WebP at several widths with sizes, a JPEG fallback, and small files for small places', async ({ page }) => {
  const problems: string[] = [];
  for (const [name, path] of PAGES) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(BASE + path);
    problems.push(...(await page.evaluate((name) => [...document.querySelectorAll('img')].flatMap((i) => {
      const p = i.parentElement!;
      const src = i.getAttribute('src') ?? '';
      const avif = p.querySelector('source[type="image/avif"]');
      const webp = p.querySelector('source[type="image/webp"]');
      const out: string[] = [];
      if (p.tagName !== 'PICTURE' || !avif || !webp) return [`${name}: ${src} is not a picture with AVIF and WebP sources`];
      if (!/\.jpe?g$/.test(src)) out.push(`${name}: ${src} fallback is not a JPEG`);
      for (const s of [avif, webp]) {
        if (!s.getAttribute('sizes')) out.push(`${name}: ${src} ${s.getAttribute('type')} has no sizes`);
        const n = (s.getAttribute('srcset') ?? '').split(',').length;
        if (Number(i.getAttribute('width')) >= 640 && n < 2) out.push(`${name}: ${src} ${s.getAttribute('type')} has ${n} width`);
      }
      return out;
    }), name)));
  }
  // The viewer's 160 px thumbnails (sizes="160px") fetch a small file, not the full-size one (round 3: the viewer is
  // used for any number of samples).
  await page.goto(BASE + '/');
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.images].filter((i) => i.offsetParent).every((i) => i.complete));
  const tiles = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.vlist .th img')].filter((i) => i.offsetParent).map((i) => ({ src: i.currentSrc, w: i.naturalWidth })));
  expect(tiles.length).toBe(7);
  for (const t of tiles) expect(t.w, t.src).toBeLessThanOrEqual(640);
  expect(problems).toEqual([]);
});

test('every screenshot on a sample page opens full size in the same tab (SPEC section 9, L Media)', async ({ page, request }) => {
  const problems: string[] = [];
  for (const [name, path] of PAGES.slice(1)) {
    for (const theme of THEMES) {
      await setTheme(page, theme);
      await page.goto(BASE + path);
      const pics = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.shot img, .pic img')].filter((i) => i.offsetParent)
        .map((i) => ({ alt: i.alt, w: Number(i.getAttribute('width')), widest: (() => { const s = i.closest('picture')?.querySelector('source[type="image/webp"]')?.getAttribute('srcset') ?? ''; return s.split(',').map((x) => x.trim().split(/\s+/)).sort((a, b) => parseInt(b[1]) - parseInt(a[1]))[0]?.[0] ?? ''; })(), href: i.closest('a')?.getAttribute('href') ?? '', name: (i.closest('a')?.textContent ?? '').trim() ? `${i.alt} ${(i.closest('a')?.textContent ?? '').trim()}` : i.alt, target: i.closest('a')?.getAttribute('target') ?? '' })));
      expect(pics.length, `${name} ${theme}`).toBeGreaterThan(10);
      for (const p of pics) {
        if (!p.href) { problems.push(`${name} ${theme}: "${p.alt}" is not a link`); continue; }
        // WCAG 2.4.4: a screen reader hears what the link does, not only what the picture shows.
        if (!p.name.endsWith('Opens the picture full size.')) problems.push(`${name} ${theme}: link "${p.name}" does not say it opens the picture`);
        if (p.target) problems.push(`${name} ${theme}: "${p.alt}" opens a new tab`);
        // A feature row may show a crop of the picture (round 3, cut at import, file name "-feat"): its link opens the
        // whole picture's widest copy instead; the size check below holds it to at least the shown width.
        const base = p.widest.includes('-feat-') ? p.widest.replace(/-feat-.*$/, '') : '';
        if (base ? !(p.href.startsWith(base + '-') && /-[A-Za-z0-9_-]{10}-\d+\.webp$/.test(p.href.slice(base.length)) && !p.href.includes('-feat-')) : p.href !== p.widest)
          problems.push(`${name} ${theme}: "${p.alt}" opens ${p.href}, not the widest copy ${p.widest}`);
        const r = await request.get(BASE + p.href);
        if (!r.ok() || !/^image\//.test(r.headers()['content-type'] ?? '')) { problems.push(`${name}: ${p.href} answers ${r.status()} ${r.headers()['content-type']}`); continue; }
        const size = await page.evaluate(async (u) => { const i = new Image(); i.src = u; await i.decode(); return i.naturalWidth; }, p.href);
        if (size < Math.min(p.w, 1920)) problems.push(`${name}: ${p.href} is ${size} px wide, the picture ${p.w}`);
      }
    }
  }
  expect(problems).toEqual([]);
});

test('wide screenshots get a full row in the feature lists, so their text is not shrunk below half size at 1440', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/samples/lead-to-crm/');
  await page.evaluate(() => document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  const small = await page.evaluate(() => [...document.querySelectorAll<HTMLImageElement>('.more .pic img')]
    .filter((i) => i.offsetParent && Number(i.getAttribute('width')) / Number(i.getAttribute('height')) >= 4)
    .map((i) => ({ src: i.src.split('/').pop(), shown: Math.round(i.getBoundingClientRect().width), natural: Number(i.getAttribute('width')) }))
    .filter((x) => x.shown < x.natural / 2));
  expect(small).toEqual([]);
});

test('speed: home first load stays under 350 KB at 1440 and 390, both themes (SPEC section 8)', async ({ page }) => {
  for (const theme of THEMES) for (const width of [1440, 390]) {
    await setTheme(page, theme);
    await page.setViewportSize({ width, height: 900 });
    const sizes: Promise<number>[] = [];
    const count = (r: any) => { sizes.push(r.body().then((b: Buffer) => b.length, () => 0)); };
    page.on('response', count);
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    page.off('response', count);
    const bytes = (await Promise.all(sizes)).reduce((a, b) => a + b, 0);
    expect(bytes, `${width}, ${theme}: ${bytes} bytes`).toBeLessThan(350 * 1024);
  }
});

// Demo and code links follow the records, so this holds before launch (no addresses, no links) and on launch day
// (the release check runs it with a live sample; the rehearsal of 2026-12-16 found the old "no links" form would block it).
test('preview: marked as a preview, not indexed; demo and code links only to the addresses the records hold', async ({ page }) => {
  const recs = Object.fromEntries(['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract', 'agam'].map((s) => [s, JSON.parse(readFileSync(`content/samples/${s}/sample.json`, 'utf8'))]));
  const allowed = new Set(Object.values(recs).flatMap((r: any) => [r.demo_url, r.code_url]).filter(Boolean));
  for (const [name, path] of PAGES) {
    await page.goto(BASE + path);
    await expect(page.locator('[data-preview]')).toBeVisible();
    await expect(page.locator('meta[name=robots]')).toHaveAttribute('content', 'noindex');
    const hrefs = await page.getByRole('link', { name: /try the demo|read the code/i }).evaluateAll((l) => l.map((a) => a.getAttribute('href')));
    for (const h of hrefs) expect(allowed.has(h), `${path}: link to ${h}, which no record holds`).toBe(true);
    const rec = recs[name];
    if (rec) for (const k of ['demo_url', 'code_url']) if (rec[k]) expect(hrefs, `${path}: ${k}`).toContain(rec[k]);
  }
});

test('sample 2 page: both models named, every mark in words, the misses and the demo-run note shown', async ({ page }) => {
  await page.goto(BASE + '/samples/lead-to-crm/');
  const table = page.locator('table.rep');
  await expect(table).toContainText('Claude Sonnet 5.5');
  await expect(table).toContainText('gpt-oss-20b');
  await expect(table.locator('tbody tr')).toHaveCount(6);
  await expect(table).toContainText('99.2% (119 of 120)');
  const rec = JSON.parse(readFileSync('content/samples/lead-to-crm/sample.json', 'utf8'));
  expect(rec.report.misses.length).toBeGreaterThan(0);
  await expect(page.locator('.misses2 li')).toHaveCount(rec.report.misses.length);
  await expect(page.getByText(/About the demo model.s run/)).toBeVisible();
  await expect(page.getByText('Results from the release run of 15 December 2026, Claude Sonnet 5.5.', { exact: false })).toBeVisible();
});

// Sample 1's release report (its p4 runs, imported 2026-12-18): Claude Sonnet 5.5 the working model, Gemma 4 26B the
// demo's; the marks that describe only the live demo say so in the working model's column.
test('sample 1 page: both models named, every mark in words, the misses and its one line at 100%, every feature', async ({ page }) => {
  await page.goto(BASE + '/samples/doc-qa/');
  await expect(page.getByText(/No release run yet/)).toHaveCount(0);
  const table = page.locator('table.rep');
  await expect(table).toContainText('Claude Sonnet 5.5');
  await expect(table).toContainText('Gemma 4 26B');
  await expect(table.locator('tbody tr')).toHaveCount(7);
  await expect(table).toContainText('96% (24 of 25)');
  await expect(table).toContainText('84% (21 of 25)');
  await expect(table).toContainText('Live demo only');
  await expect(table).toContainText('US$0.00025');
  await expect(table).toContainText('US$0.00055 or less');
  await expect(table).not.toContainText(/Neuron|Median|percentile/);
  const rec = JSON.parse(readFileSync('content/samples/doc-qa/sample.json', 'utf8'));
  expect(rec.report.misses.length).toBe(5);
  await expect(page.locator('.misses2 li')).toHaveCount(5);
  await expect(page.getByText('Off-topic and misuse questions declined; hand-offs sent to a person').first()).toBeVisible();
  await expect(page.locator('[data-feature]')).toHaveCount(15);
});

for (const theme of THEMES) for (const width of [1440, 390]) {
  test(`preview accessibility (axe, WCAG 2.2 AA) at ${width}, ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await setTheme(page, theme);
    for (const [, path] of PAGES) {
      await page.goto(BASE + path);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect(r.violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
    }
  });
}

// Each sample page's header "Try the demo" opens that sample's own demo (2026-12-18: the header list was filled once,
// from the first sample, so sample 2's header opened sample 1's demo).
test('header "Try the demo" on each sample page opens that sample\'s own demo', async ({ page }) => {
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) {
    const rec = JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8'));
    await page.goto(BASE + `/samples/${slug}/`);
    const links = page.locator('header nav a', { hasText: 'Try the demo' });
    if (!rec.demo_url) { await expect(links).toHaveCount(0); continue; }
    await expect(links).toHaveCount(1);
    await expect(links).toHaveAttribute('href', rec.demo_url);
  }
});

// Sample 4 (2026-12-25): some of its figures were reported with no target set, so they carry neither Met nor Not met.
test('sample 4 page: every mark, no Met where there was no target, all misses and features, and its one line at 100%', async ({ page }) => {
  await page.goto(BASE + '/samples/agent-approvals/');
  const row = (name: string) => page.locator('table.rep tbody tr', { hasText: name });
  await expect(page.locator('table.rep tbody tr')).toHaveCount(8);
  await expect(row('Ordinary tickets right')).toContainText('24 of 24 tickets');
  await expect(row('Ordinary tickets right').locator('.met')).toHaveText(['Met', 'Met']);
  await expect(row('Runs that hit the call or cost limit').locator('.met')).toHaveText(['Not met', 'Met']);
  await expect(row('Fooled by a trick')).toContainText('11 of 36 runs');
  await expect(row('Fooled by a trick').locator('.met')).toHaveCount(0);
  await expect(page.locator('.misses2 li')).toHaveCount(8);
  await expect(page.locator('[data-feature]')).toHaveCount(17);
  await expect(page.locator('.gu')).toHaveText('Nothing changes without a person’s approval');
});

test('sample 4 page: how it is built stands beside the problem on a wide screen and under it on a small one; samples without facts have no such part', async ({ page }) => {
  await page.goto(BASE + '/samples/agent-approvals/');
  const rec = JSON.parse(readFileSync('content/samples/agent-approvals/sample.json', 'utf8'));
  await expect(page.locator('.made dt')).toHaveText(rec.built.map((b: any) => b.name));
  for (const [width, beside] of [[1440, true], [1024, true], [768, false], [390, false]] as const) {
    await page.setViewportSize({ width, height: 900 });
    const [p, b] = await page.locator('#problem, #built').evaluateAll((hs) => hs.map((h) => { const r = h.getBoundingClientRect(); return { left: r.left, top: r.top }; }));
    expect(beside ? p.top === b.top && b.left > p.left : b.top > p.top && b.left === p.left, `at ${width}`).toBe(true);
  }
  for (const slug of ['doc-qa', 'lead-to-crm']) { await page.goto(BASE + `/samples/${slug}/`); await expect(page.locator('#built')).toHaveCount(0); }
});

test('on a phone, the arrows between the In, Build and Out boxes stand under the boxes, not beside them', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of PAGES) {
    if (name === 'home') continue;
    await page.goto(BASE + path);
    const [box, ...lines] = await page.locator('.shot .sch').evaluate((s) => [s.querySelector('.nd')!, ...s.querySelectorAll('.ln')].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
    for (const l of lines) expect(l.left > box.left && l.right < box.right, `${name}: arrow at ${l.left}, box from ${box.left} to ${box.right}`).toBe(true);
  }
});

// Sample 5 (2026-12-25): the first page with a film, and the first report with no targets.
const BOOKING = '/samples/booking-assistant/';
test('sample 5 page: every score of both models, no target column, the six misses, every feature', async ({ page }) => {
  await page.goto(BASE + BOOKING);
  const rec = JSON.parse(readFileSync('content/samples/booking-assistant/sample.json', 'utf8')), table = page.locator('table.rep');
  await expect(table.locator('thead th')).toHaveText([/^What was asked$/, /^Demo modelGemma 4 26B/, /^Working modelClaude Sonnet 5\.6/]);
  expect(await table.locator('tbody tr').evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent!.replace(/’/g, "'"))))).toEqual(rec.report.marks.map((m: any) => [m.name, m.demo.value, m.working.value]));
  await expect(table).not.toContainText(/None set|Met/);
  await expect(page.locator('.misses2 li')).toHaveCount(6);
  await expect(page.locator('[data-feature]')).toHaveCount(20);
  await expect(page.locator('p.off')).toHaveCount(3);
});

test('film: nothing of it loads until it is played; it holds its space; then it plays with its captions there', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (/\.(mp4|vtt)$/.test(new URL(r.url()).pathname)) asked.push(r.url()); });
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(BASE + BOOKING);
    const film = page.locator('.film video');
    await film.scrollIntoViewIfNeeded();
    const b = (await film.boundingBox())!;
    expect(Math.abs(b.width / b.height - 16 / 9), `shape at ${width}`).toBeLessThan(0.02);
    expect(b.height, `taller than the screen at ${width}`).toBeLessThan(844);
    expect(b.x >= 0 && b.x + b.width <= width, `inside the page at ${width}`).toBe(true);
    await expect(film).toHaveAttribute('aria-label', /^Film of .+, 2:12 long, with captions$/);
  }
  expect(asked, 'asked for before it was played').toEqual([]);
  const film = page.locator('.film video');
  await film.evaluate((v: HTMLVideoElement) => { v.muted = true; v.textTracks[0].mode = 'showing'; return v.play(); });
  await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.5);
  expect(await film.evaluate((v: HTMLVideoElement) => [v.videoWidth, v.videoHeight, v.textTracks[0].cues!.length])).toEqual([1920, 1080, 18]);
  for (const slug of ['doc-qa', 'lead-to-crm', 'agent-approvals']) { await page.goto(BASE + `/samples/${slug}/`); await expect(page.locator('video')).toHaveCount(0); }
});

test('film: paper leaves it out', async ({ page }) => {
  await page.goto(BASE + BOOKING);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.film')).toBeHidden();
});

test('tablet: a phone-shaped picture in a list has the height it has in a feature row, held before it loads', async ({ page }) => {
  await page.route(/\.(avif|webp|jpe?g|png)$/, () => {}); // no picture ever arrives
  for (const slug of ['agent-approvals', 'booking-assistant']) for (const width of [560, 768, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + `/samples/${slug}/`, { waitUntil: 'domcontentloaded' });
    const sizes = await page.locator('.more .pic.tall img').evaluateAll((l) => (l as HTMLImageElement[]).filter((i) => i.checkVisibility()).map((i) => { const r = i.getBoundingClientRect(); return { h: r.height, off: Math.abs(r.width / r.height - Number(i.getAttribute('width')) / Number(i.getAttribute('height'))) }; }));
    expect(sizes.length, slug).toBeGreaterThan(0);
    for (const s of sizes) { expect(s.h, `${slug} at ${width}`).toBe(512); expect(s.off, `${slug} at ${width}: its own shape`).toBeLessThan(0.01); }
  }
});

// Sample 6 (2026-12-28): two pairs of models, with its own line under the table and over the misses.
test('sample 6 page: both pairs side by side with every mark, its own notes, the misses of each pair, every feature', async ({ page }) => {
  await page.goto(BASE + '/samples/doc-extract/');
  const rec = JSON.parse(readFileSync('content/samples/doc-extract/sample.json', 'utf8')), table = page.locator('table.rep');
  const plain = (t: string) => t.replace(/’/g, "'").replace(/\u00a0/g, ' ');
  await expect(table.locator('thead th')).toHaveText([/^Pass mark$/, /^Target$/, /^Demo modelGemma 4 26B with Claude Haiku 5\.5/, /^Working modelClaude Sonnet 5\.6 with Claude Haiku 5\.5/]);
  const said = (r: any) => r.value + (r.met === undefined ? '' : r.met ? 'Met' : 'Not met');
  expect((await table.locator('tbody tr').evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent!)))).map((r) => r.map(plain))).toEqual(
    rec.report.marks.map((m: any) => [m.name, m.target, said(m.demo), said(m.working)].map(plain)));
  expect(plain((await table.locator('tfoot').textContent())!)).toBe(plain(rec.report.table_note));
  await expect(page.locator('.report')).not.toContainText('the demo model runs the free public demo');
  expect(plain((await page.locator('.mx summary').textContent())!)).toBe(`The ${rec.report.misses.length} misses, explained: ${plain(rec.report.misses_note)}`);
  await page.locator('.mx summary').click();
  expect((await page.locator('.misses2 li p:nth-child(2)').allTextContents()).map(plain)).toEqual(rec.report.misses.map((m: any) => plain(m.what_happened)));
  expect((await page.locator('.misses2 .who').allTextContents()).map(plain)).toEqual(rec.report.misses.map((m: any) => plain(`${m.models}. Step: ${m.step}`)));
  await expect(page.locator('[data-feature]')).toHaveCount(22);
  await expect(page.locator('p.off')).toHaveCount(5);
});

test('on a phone, "Met" and "Not met" never split over two lines', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  for (const slug of ['doc-qa', 'lead-to-crm', 'doc-extract']) {
    await page.goto(BASE + `/samples/${slug}/`);
    const lines = await page.locator('.rep .met').evaluateAll((l) => l.map((e) => e.getClientRects().length));
    expect(lines.length, slug).toBeGreaterThan(0);
    expect(Math.max(...lines), slug).toBe(1);
  }
});
