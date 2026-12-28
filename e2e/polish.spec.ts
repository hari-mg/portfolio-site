// Batch 3 browser tests (SPEC.md sections 8 and 9) on the preview build: the real pages of samples 1 and 2.
// Decision each feeds: whether the site is finished enough to show Hari for taste and to go into the release kit
// (batch 4): text size, print, back button, pictures that load lazily and keep their space, no script, keyboard.
import { test, expect, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';

const BASE = 'http://127.0.0.1:8095';
const THEMES = ['light', 'dark'] as const;
const PAGES = [['home', '/'], ['doc-qa', '/samples/doc-qa/'], ['lead-to-crm', '/samples/lead-to-crm/'], ['client-projects', '/samples/client-projects/'], ['agent-approvals', '/samples/agent-approvals/'], ['booking-assistant', '/samples/booking-assistant/'], ['doc-extract', '/samples/doc-extract/'], ['agam', '/samples/agam/'], ['404', '/no-such-page/']] as const;
const SHOTS = 'review-shots/batch-3';
mkdirSync(SHOTS, { recursive: true });

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.addInitScript((t) => localStorage.setItem('theme', t), theme);
}

test('text at 200% (the browser text-size setting): no sideways scroll and nothing wider than the screen', async ({ page }) => {
  const problems: string[] = [];
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of PAGES) {
      await page.goto(BASE + path);
      await page.addStyleTag({ content: 'html{font-size:200% !important}' });
      const r = await page.evaluate(() => ({
        // The page clips sideways overflow (site.css), which would hide it from this test: lift the clip to measure.
        over: (() => { const s = document.createElement('style'); s.textContent = 'html,body{overflow-x:visible!important}'; document.head.append(s); const o = document.documentElement.scrollWidth - document.documentElement.clientWidth; s.remove(); return o; })(),
        wide: [...document.querySelectorAll('body *')].filter((e) => (e as HTMLElement).offsetParent && e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .map((e) => `${e.tagName.toLowerCase()}.${e.className}`).slice(0, 5),
      }));
      if (r.over > 0) problems.push(`${name} at ${width}: scrolls sideways by ${r.over} px (${r.wide.join(', ')})`);
      await page.screenshot({ path: `${SHOTS}/text200-${name}-${width}.png`, fullPage: true });
    }
  }
  expect(problems).toEqual([]);
});

test('print: no header, footer, viewer list or buttons; every sample prints; captured (SPEC section 9, B Print)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.emulateMedia({ media: 'print' });
  for (const [name, path] of PAGES.slice(0, 8)) {
    await page.goto(BASE + path);
    for (const sel of ['.skip', '.top', 'body > footer', '.theme', '.vlist', '.acts .btn']) {
      for (const el of await page.locator(sel).all()) await expect(el, `${name}: ${sel}`).toBeHidden();
    }
    if (name === 'home') { await expect(page.locator('.stage .vp')).toHaveCount(7); for (const a of await page.locator('.stage .vp').all()) await expect(a).toBeVisible(); }
    // The misses fold on screen but print in full (step 2 build review).
    if (name !== 'home') for (const li of await page.locator('.misses2 li').all()) await expect(li, `${name}: a miss left off the paper`).toBeVisible();
    // Every sample page says it is a sample, on paper too, in dark ink (the browser drops background colours).
    if (name !== 'home') await expect(page.locator('.label').last()).toHaveCSS('color', 'rgb(12, 27, 42)');
    // The dark theme prints in the light colours: body text in ink.
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
    const dark = await page.evaluate(() => [...document.querySelectorAll('main p, main li')].filter((e) => (e as HTMLElement).offsetParent).map((e) => getComputedStyle(e).color)
      .filter((c) => { const [r, g, b] = c.match(/\d+/g)!.map(Number); return r + g + b > 3 * 128; }));
    expect(dark, `${name}: light text that would print pale on white paper`).toEqual([]);
    await page.evaluate(() => { delete document.documentElement.dataset.theme; });
    await page.screenshot({ path: `${SHOTS}/print-${name}.png`, fullPage: true });
  }
});

// The viewer is used from four samples up (DESIGN.md change 14), so this runs on the eight-sample fixture site.
test('back keeps your place: open sample 2 in the viewer, read its case study, come back to sample 2 (SPEC section 9, C)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:8091/');
  const second = page.locator('.vlist [role=tab]').nth(1);
  await second.click();
  await expect(second).toHaveAttribute('aria-selected', 'true');
  const id = await second.getAttribute('aria-controls');
  await page.locator(`#${id} h3 a`).click();
  await expect(page).toHaveURL(/\/samples\//);
  await page.goBack();
  await expect(page.locator('.vlist [role=tab]').nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(`#${id}`)).toBeVisible();
});

test('pictures: each has its size set; those below the first screen load lazily, those on it at once (SPEC section 8, Speed)', async ({ page }) => {
  const problems: string[] = [];
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    for (const [name, path] of PAGES.slice(0, 8)) {
      await page.goto(BASE + path);
      problems.push(...(await page.evaluate(([name, width]) => [...document.images].flatMap((i) => {
        const out: string[] = [];
        const label = `${name} at ${width}: ${i.getAttribute('src')}`;
        if (!i.getAttribute('width') || !i.getAttribute('height')) out.push(`${label} has no width and height`);
        if (!i.offsetParent) return out;
        const top = i.getBoundingClientRect().top + scrollY;
        if (top > innerHeight * 1.5 && i.loading !== 'lazy') out.push(`${label} is below the first screen but not lazy`);
        if (top + i.getBoundingClientRect().height < innerHeight && i.loading === 'lazy' && i.getAttribute('fetchpriority') !== 'high' && !i.closest('.th')) out.push(`${label} is on the first screen but lazy without high priority`);
        return out;
      }), [name, width] as const)));
    }
  }
  expect(problems).toEqual([]);
});

for (const theme of THEMES) for (const [width, height] of [[1440, 900], [390, 844]]) test(`no layout shift while a page loads on a slow network (pictures and fonts 0.6 s late), ${theme}, ${width} (SPEC section 8, Speed)`, async ({ page }) => {
  const shifts: string[] = [];
  await setTheme(page, theme);
  await page.setViewportSize({ width, height });
  await page.route(/\.(avif|webp|jpe?g|png|svg|woff2)$/, (r) => setTimeout(() => r.continue(), 600));
  for (const [name, path] of PAGES.slice(0, 8)) {
    await page.goto(BASE + path, { waitUntil: 'networkidle' });
    const cls = await page.evaluate(async () => {
      await document.fonts.ready;
      return new Promise<number>((done) => {
        let sum = 0;
        new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) sum += e.value; }).observe({ type: 'layout-shift', buffered: true });
        setTimeout(() => done(sum), 300);
      });
    });
    if (cls > 0.02) shifts.push(`${name}: ${cls.toFixed(3)}`);
  }
  expect(shifts).toEqual([]);
});

test.describe('with script off', () => {
  test.use({ javaScriptEnabled: false });
  test('the real pages read fully: all samples on home, every feature and the report on their pages', async ({ page }) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(BASE + '/');
      await expect(page.locator('.stage .vp')).toHaveCount(7);
      for (const a of await page.locator('.stage .vp').all()) await expect(a).toBeVisible();
      for (const [name, path] of PAGES.slice(1, 8)) {
        await page.goto(BASE + path);
        const hidden = await page.evaluate(() => [...document.querySelectorAll('[data-feature], .report, h2')].filter((e) => !(e as HTMLElement).offsetParent).length);
        expect(hidden, `${name} at ${width}`).toBe(0);
      }
    }
  });
});

test('keyboard: the facts open with Enter, and every link and button shows a focus ring', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/');
  const facts = page.locator('.fx summary');
  const last = facts.last();
  await last.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.fx details').last()).toHaveAttribute('open', '');
  const missing: string[] = [];
  for (const [name, path] of PAGES) {
    await page.goto(BASE + path);
    for (let n = 0; n < 80; n++) {
      await page.keyboard.press('Tab');
      const f = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement;
        if (!e || e === document.body) return null;
        // Inside the film's own controls the page sees the film, without focus: the browser draws those rings (looked at, 2026-12-25).
        if (e.tagName === 'VIDEO' && !e.matches(':focus')) return { tag: 'film controls', ring: true };
        const s = getComputedStyle(e);
        const lum = (c: string) => { const m = c.match(/[\d.]+/g)!.map(Number); const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
        let p: HTMLElement | null = e.parentElement, bg = 'rgb(255, 255, 255)';
        while (p) { const c = getComputedStyle(p).backgroundColor; if (!/rgba\(.*, 0\)|transparent/.test(c)) { bg = c; break; } p = p.parentElement; }
        const a = lum(s.outlineColor), b = lum(bg), contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return { tag: `${e.tagName.toLowerCase()} ${e.textContent?.trim().slice(0, 30) || e.getAttribute('href')}`, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 && contrast >= 3 };
      });
      if (!f) break;
      if (!f.ring) missing.push(`${name}: ${f.tag}`);
    }
  }
  expect(missing).toEqual([]);
});

test('every page has the favicon and a title of its own', async ({ page, request }) => {
  const titles = new Set<string>();
  for (const [name, path] of PAGES) {
    await page.goto(BASE + path);
    const icon = await page.locator('link[rel=icon]').getAttribute('href');
    expect(icon, name).toBeTruthy();
    expect((await request.get(BASE + icon!)).ok(), `${name}: ${icon}`).toBe(true);
    const title = await page.title();
    expect(title, `${name}: the tab shows an escape code`).not.toMatch(/&[a-z#0-9]+;/i);
    if (name === 'doc-qa') expect(title).toBe('Document Q&A that shows its page: sample 1');
    titles.add(title);
  }
  expect(titles.size).toBe(PAGES.length);
});

test('touch targets: every link, button and control is at least 44 px tall, except links inside a sentence (SPEC section 9, J)', async ({ page }) => {
  const small: string[] = [];
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of PAGES) {
      await page.goto(BASE + path);
      await page.locator('.skip').focus();
      small.push(...(await page.evaluate(([name, width]) => [...document.querySelectorAll<HTMLElement>('a[href], button, select, summary')]
        .filter((e) => e.offsetParent && !(e.tagName === 'A' && e.closest('p, li') && !e.matches('.link, .btn, .zoom')))
        .filter((e) => { const b = e.getBoundingClientRect(); return b.height < 44 || b.width < 44; })
        .map((e) => `${name} at ${width}: ${e.tagName.toLowerCase()}.${e.className} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`), [name, width] as const)));
    }
  }
  expect([...new Set(small)]).toEqual([]);
});

test('a sample page fetches no picture of the hidden theme on its first screen (audit M1)', async ({ page }) => {
  for (const [theme, other] of [['light', '-dark-'], ['dark', null]] as const) {
    const got: string[] = [];
    page.on('request', (r) => { if (/\/img\//.test(r.url())) got.push(r.url()); });
    await setTheme(page, theme);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(BASE + '/samples/doc-qa/', { waitUntil: 'networkidle' });
    }
    if (other) expect(got.filter((u) => u.includes(other)), theme).toEqual([]);
    else expect(got.some((u) => u.includes('-dark-')), 'dark theme loads its own hero').toBe(true);
    page.removeAllListeners('request');
  }
});

test('a list with its bullets hidden still says it is a list (Safari drops list semantics then: WebKit bug 226918)', async ({ page }) => {
  for (const [name, path] of PAGES) {
    await page.goto(BASE + path);
    const loose = await page.evaluate(() => [...document.querySelectorAll('ul, ol')]
      .filter((l) => getComputedStyle(l).listStyleType === 'none' && l.getAttribute('role') !== 'list')
      .map((l) => l.className || l.tagName));
    expect(loose, `${name}: lists without bullets and without role="list"`).toEqual([]);
  }
});

test('batch 3 recheck N1: the space beside a kept-whole hyphenated word shows (titles, viewer, boxes)', async ({ page }) => {
  for (const [name, path] of PAGES.slice(0, 8)) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(BASE + path);
      // Inside a flex box, text after a .nw span becomes its own item and its leading space collapses to 0 px.
      const lost = await page.evaluate(() => [...document.querySelectorAll('.nw')]
        .filter((w) => w.checkVisibility({ visibilityProperty: true }))
        .flatMap((w) => {
          const out: string[] = [];
          for (const [node, at] of [[w.nextSibling, 0], [w.previousSibling, -1]] as const) {
            if (!node || node.nodeType !== 3) continue;
            const t = node.textContent || '';
            const k = at === 0 ? 0 : t.length - 1;
            if (t[k] !== ' ') continue;
            const r = document.createRange(); r.setStart(node, k); r.setEnd(node, k + 1);
            if (r.getBoundingClientRect().width > 0) continue;
            // A space where the line wraps is drawn 0 px wide on purpose: the word on each side sits on its own line.
            const near = at === 0 ? w.getBoundingClientRect() : null;
            const side = document.createRange();
            if (at === 0) { side.setStart(node, Math.min(1, t.length)); side.setEnd(node, Math.min(2, t.length)); }
            else { side.setStart(node, Math.max(0, k - 1)); side.setEnd(node, k); }
            const a = side.getBoundingClientRect(), b = near ?? w.getBoundingClientRect();
            if (Math.abs(a.bottom - b.bottom) < 2) out.push((w.parentElement?.textContent || '').trim());
          }
          return out;
        }));
      expect(lost, `${name} at ${width}: spaces drawn 0 px wide`).toEqual([]);
    }
  }
});

test('batch 3 recheck N3: the dark theme prints its pictures in their light copies', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await setTheme(page, 'dark');
  await page.emulateMedia({ media: 'print' });
  for (const [name, path] of PAGES.slice(0, 8)) {
    await page.goto(BASE + path);
    const dark = await page.locator('img.td').evaluateAll((l) => l.filter((e) => getComputedStyle(e).display !== 'none').length);
    expect(dark, `${name}: dark pictures on paper`).toBe(0);
  }
});

// The viewer is used from four samples up (DESIGN.md change 14), so this runs on the eight-sample fixture site.
test('batch 3 recheck N5: on a wide screen, home fetches no picture of a sample the viewer hides', async ({ page }) => {
  const EIGHT = 'http://127.0.0.1:8091';
  const got: string[] = [];
  page.on('request', (r) => { if (/\/samples\/fixture-two\/img\//.test(r.url())) got.push(r.url()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(EIGHT + '/', { waitUntil: 'networkidle' });
  // The tab's own small thumbnail of sample 2 shows, so it loads; the panel's large picture does not.
  const thumbs = await page.locator('#tab-fixture-two img:visible').evaluateAll((l) => l.map((i) => (i as HTMLImageElement).currentSrc));
  expect(thumbs.length).toBeGreaterThan(0);
  expect(got.filter((u) => !thumbs.includes(u)), 'pictures of the hidden sample 2').toEqual([]);
  // Choosing its tab shows its picture.
  await page.locator('#tab-fixture-two').click();
  await expect.poll(() => page.locator('#sample-fixture-two .frame img:visible').first().evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // On a phone every sample shows, so its picture loads once scrolled to.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(EIGHT + '/');
  await page.locator('#sample-fixture-two .frame img').first().scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator('#sample-fixture-two .frame img:visible').first().evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
});
