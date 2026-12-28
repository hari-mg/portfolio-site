// Design round 3 (Hari, 2026-12-19: "All as recommended", on the proposal page of that morning, and "it feels like
// there is more gap in the bottom than the top"): the decisions as built. Audits in research/2026-12-19-audit-*.md.
// Decision each test feeds: whether round 3 is built as agreed, before it is shown to Hari and released.
import { test, expect, type Page } from '@playwright/test';

const PREVIEW = 'http://127.0.0.1:8095';
const ONE = 'http://127.0.0.1:8094';
const EIGHT = 'http://127.0.0.1:8091';
const LAPTOPS = [[1440, 790], [1280, 720], [1366, 768], [1536, 864]] as const;
const PAGES = ['/', '/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/', '/no-such-page/'];

async function eager(page: Page) {
  await page.evaluate(() => document.querySelectorAll<HTMLImageElement>('img').forEach((i) => { i.loading = 'eager'; }));
  await page.waitForFunction(() => [...document.querySelectorAll<HTMLImageElement>('img')].filter((i) => i.offsetParent).every((i) => i.complete && i.naturalWidth > 0));
}

// Decision 1: the home page.
test('home: six samples and the live product are shown in the viewer, on their own screen, in a band the full width of the window', async ({ page }) => {
  for (const [width, height] of LAPTOPS) {
    await page.setViewportSize({ width, height });
    await page.goto(PREVIEW + '/');
    await expect(page.locator('.tile')).toHaveCount(0);
    await expect(page.getByRole('tablist', { name: 'Six samples and a live product' }).getByRole('tab')).toHaveCount(7);
    const top = await page.locator('#work').evaluate((w) => w.getBoundingClientRect().top + scrollY);
    expect(top, `${width}x${height}: no sample on the first screen`).toBeGreaterThanOrEqual(height - 1);
    const band = await page.locator('#work').evaluate((w) => {
      const b = getComputedStyle(w, '::before'), probe = document.createElement('div');
      probe.style.background = 'var(--panel)'; document.body.append(probe);
      const panel = getComputedStyle(probe).backgroundColor; probe.remove();
      return { width: parseFloat(b.width), colour: b.backgroundColor, panel, page: document.documentElement.clientWidth };
    });
    expect(Math.abs(band.width - band.page), `${width}: band spans the window`).toBeLessThanOrEqual(16);
    expect(band.colour).toBe(band.panel);
  }
});

test('home: the intro sits in the middle of the first screen as the eye sees it: as much empty space above its ink as below (Hari, 2026-12-19)', async ({ page }) => {
  // Measured in pixels, not boxes: the header's box ends 28 px below its last mark, and the name's box starts above its
  // letters, so box-centring left the intro about 14 px low (227 px of space above, 199 below at 1440 by 790).
  // On the release-like builds: the preview build adds a preview band above the header, which the release never has.
  const sharp = (await import('sharp')).default;
  for (const [site, [width, height]] of [ONE, EIGHT].flatMap((u) => [...LAPTOPS, [1920, 1080] as const].map((v) => [u, v] as const))) {
    await page.setViewportSize({ width, height });
    await page.goto(site + '/');
    const headBox = await page.locator('header').evaluate((h) => Math.round(h.getBoundingClientRect().bottom));
    const { data, info } = await sharp(await page.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width, bg = [data[(5 * w + 5) * 3], data[(5 * w + 5) * 3 + 1], data[(5 * w + 5) * 3 + 2]];
    const ink = (r: number) => { for (let x = 0; x < w; x++) { const i = (r * w + x) * 3; if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 30) return true; } return false; };
    let head = 0; for (let r = 0; r < headBox; r++) if (ink(r)) head = r;
    let top = -1, bottom = -1; for (let r = headBox; r < info.height; r++) if (ink(r)) { if (top < 0) top = r; bottom = r; }
    const above = top - head - 1, below = info.height - 1 - bottom;
    expect(above, `${site} ${width}x${height}: space above`).toBeGreaterThanOrEqual(24);
    expect(Math.abs(above - below), `${site} ${width}x${height}: above ${above}, below ${below}`).toBeLessThanOrEqual(6);
  }
});

test('home: on a laptop the chosen sample fits its screen, in reading order: title, links, picture, steps, line, ticked line', async ({ page }) => {
  for (const [width, height] of LAPTOPS) {
    await page.setViewportSize({ width, height });
    await page.goto(PREVIEW + '/');
    await expect(page.getByRole('tab')).toHaveCount(7);
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      const parts = await page.evaluate(() => {
        const w = document.getElementById('work')!.getBoundingClientRect().top;
        const p = document.querySelector('.vp.on')!;
        // The live product has no ticked line: no model results.
        const els = ['h3', '.lk', '.frame', '.sch', '.ln', ...(p.id === 'sample-agam' ? [] : ['.gu'])].map((s) => p.querySelector(s)!);
        const inDom = els.every((e, i) => i === 0 || (els[i - 1].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING));
        return { inDom, tops: els.map((e) => e.getBoundingClientRect().top - w), bottom: Math.max(...els.map((e) => e.getBoundingClientRect().bottom)) - w, list: document.querySelector('.vlist')!.getBoundingClientRect().bottom - w };
      });
      expect(parts.inDom, `${width}: page order`).toBe(true);
      for (let i = 1; i < parts.tops.length; i++) expect(parts.tops[i], `${width}: part ${i} below part ${i - 1}`).toBeGreaterThan(parts.tops[i - 1]);
      expect(parts.bottom, `${width}x${height}: whole sample on one screen`).toBeLessThanOrEqual(height);
      expect(parts.list, `${width}x${height}: the list too`).toBeLessThanOrEqual(height);
    }
  }
});

// Five samples (Hari, 2026-12-26: "A, titles only"): with every ticked line in it the list ran 55 px past a 1280 by 720 screen.
test('home: from five samples on, the list shows picture, number and title only; the ticked line stays with the chosen sample', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const [site, count] of [[PREVIEW, 7], [EIGHT, 8]] as const) {
    await page.goto(site + '/');
    const tabs = page.getByRole('tab');
    await expect(tabs).toHaveCount(count);
    for (const tab of await tabs.all()) {
      await tab.click();
      await expect(tab.locator('.th')).toBeVisible();
      await expect(tab.locator('.no')).toBeVisible();
      await expect(tab.locator('.nm')).toBeVisible();
      await expect(tab.locator('.tg')).toBeHidden();
      expect((await tab.locator('.th').boundingBox())!.width, 'six and more need 72 px pictures to fit').toBeCloseTo(72, 0);
      await expect(page.locator('.vp.on .gu')).toHaveCount((await tab.getAttribute('id')) === 'tab-agam' ? 0 : 1);
    }
  }
  await page.goto(ONE + '/');
  await expect(page.locator('.vlist .tg'), 'a short list keeps its ticked line').toBeVisible();
});

// Found 2026-12-26: a word kept whole is its own box, so the hover underline skipped it ("Lead-to-CRM automation").
test('a hovered title is underlined from end to end, hyphenated words too', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const hovered = async (sel: string) => {
    const el = page.locator(sel).filter({ hasText: 'Lead-to-CRM' }).filter({ visible: true }).first();
    await el.hover();
    return el.locator('.nw').first().evaluate((n) => { const a = getComputedStyle(n), b = getComputedStyle(n.closest('.nm, a')!); return { line: a.textDecorationLine, same: a.textUnderlineOffset === b.textUnderlineOffset && a.fontSize === b.fontSize }; });
  };
  await page.goto(PREVIEW + '/');
  expect(await hovered('.vlist button'), 'the list').toEqual({ line: 'underline', same: true });
  await page.goto(PREVIEW + '/#sample-lead-to-crm');
  expect(await hovered('.vp h3 a'), 'the title link').toEqual({ line: 'underline', same: true });
  await page.goto(PREVIEW + '/samples/doc-qa/');
  expect(await hovered('.nxa'), 'next sample').toEqual({ line: 'underline', same: true });
});

test('home picture: a 16:10 crop of the screenshot, so its words show large; tabs keep the whole picture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 790 });
  await page.goto(PREVIEW + '/');
  await expect(page.getByRole('tab')).toHaveCount(7);
  for (const tab of await page.getByRole('tab').all()) {
    await tab.click();
    const img = page.locator('.vp.on .frame img:visible');
    await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    const r = await img.evaluate((i: HTMLImageElement) => ({ ratio: i.naturalWidth / i.naturalHeight, src: i.currentSrc }));
    expect(Math.abs(r.ratio - 1.6), r.src).toBeLessThanOrEqual(0.01);
    // The import's own crop, or the 16:10 picture the sample made; Agam's first picture is 16:10 already, so it is used whole.
    expect(r.src).toMatch(r.src.includes('/samples/agam/') ? /\/01-tasks-/ : /[-/]home-/);
  }
  const thumbs = await page.locator('.vlist img:visible').evaluateAll((is) => is.map((i) => (i as HTMLImageElement).currentSrc || (i as HTMLImageElement).src));
  for (const t of thumbs) expect(t).not.toMatch(/-home-/);
});

// Build review (2026-12-19): a frame sized by the screen left sky bars beside a picture sized by its own shape; each
// frame now hugs its picture, and holds that size before the picture arrives (no jump as it loads).
async function hug(page: Page, frame: string, nth = 0) {
  return page.locator(frame).nth(nth).evaluate((f) => {
    const i = f.querySelector('img')!, cs = getComputedStyle(f), fr = f.getBoundingClientRect(), ir = i.getBoundingClientRect();
    const r = i.naturalWidth ? i.naturalWidth / i.naturalHeight : +i.getAttribute('width')! / +i.getAttribute('height')!;
    const drawn = Math.min(ir.width, ir.height * r), tall = Math.min(ir.height, ir.width / r);
    const inner = fr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth);
    return { side: inner - drawn, below: ir.height - tall, frame: [Math.round(fr.width), Math.round(fr.height)] };
  });
}

async function held(page: Page, url: string, frame: string) {
  // The frame's size while its picture is still on the way, then once it has drawn.
  let release!: () => void; const gate = new Promise<void>((r) => { release = r; });
  await page.route(/\.(avif|webp|jpe?g|png)$/, async (route) => { await gate; await route.continue(); });
  await page.goto(url);
  const before = await page.locator(frame).evaluate((f) => [f.getBoundingClientRect().width, f.getBoundingClientRect().height]);
  release();
  await eager(page);
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  const after = await page.locator(frame).evaluate((f) => [f.getBoundingClientRect().width, f.getBoundingClientRect().height]);
  return { before, after };
}

test('home picture: its frame hugs it at every laptop size and on a tablet, and keeps that size while it loads', async ({ page }) => {
  for (const [width, height] of [...LAPTOPS, [1920, 1080], [768, 1024]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(PREVIEW + '/');
    await eager(page);
    for (const tab of await page.getByRole('tab').all()) {
      await tab.click();
      const h = await hug(page, '.vp.on .frame');
      expect(h.side, `${width}x${height}: sky beside the picture, frame ${h.frame}`).toBeLessThanOrEqual(2);
      expect(h.below, `${width}x${height}: sky below the picture`).toBeLessThanOrEqual(2);
    }
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  const { before, after } = await held(page, PREVIEW + '/', '.vp.on .frame');
  expect(before).toEqual(after);
});

test('sample hero picture: its frame hugs it on short laptop screens, and keeps that size while it loads', async ({ page }) => {
  for (const [slug, width, height] of [['doc-qa', 1280, 720], ['doc-qa', 1440, 790], ['lead-to-crm', 1024, 768], ['lead-to-crm', 1366, 768]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    await eager(page);
    const h = await hug(page, '.hero.s .frame');
    expect(h.side, `${slug} ${width}x${height}: sky beside the picture, frame ${h.frame}`).toBeLessThanOrEqual(2);
    expect(h.below, `${slug} ${width}x${height}: sky below the picture`).toBeLessThanOrEqual(2);
    const { before, after } = await held(page, `${PREVIEW}/samples/${slug}/`, '.hero.s .frame');
    for (const k of [0, 1]) expect(Math.abs(before[k] - after[k]), `${slug} ${width}x${height}: frame ${before} before, ${after} after`).toBeLessThanOrEqual(1);
  }
});

test('case study lists on one column (tablet, phone): each picture takes the column width, its frame hugging it', async ({ page }) => {
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) for (const [width, height] of [[768, 1024], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    await eager(page);
    const n = await page.locator('.more>li>.pic').count();
    expect(n).toBeGreaterThan(1);
    for (let k = 0; k < n; k++) {
      const h = await hug(page, '.more>li>.pic', k);
      expect(h.side, `${slug} ${width}: list picture ${k + 1} has sky beside it, frame ${h.frame}`).toBeLessThanOrEqual(2);
      expect(h.below, `${slug} ${width}: list picture ${k + 1} has sky below it, frame ${h.frame}`).toBeLessThanOrEqual(2);
    }
  }
});

test('titles keep a hyphenated word whole: "Lead-to-CRM" never breaks after "Lead-to-" (build review, 2026-12-19)', async ({ page }) => {
  for (const [path, width] of [['/', 1024], ['/', 1440], ['/samples/doc-qa/', 1440], ['/samples/doc-qa/', 390]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(PREVIEW + path);
    const words = await page.locator('.nm, .vp h3, h1').evaluateAll((es) => es.filter((e) => e.textContent!.includes('Lead-to-CRM'))
      .map((e) => { const w = e.querySelector('.nw'); return w ? w.getClientRects().length : -1; }));
    expect(words.length, `${path} ${width}: a title naming sample 2`).toBeGreaterThan(0);
    for (const n of words) expect(n, `${path} ${width}: "Lead-to-CRM" kept on one line (-1: not wrapped as one word)`).toBe(1);
  }
});

test('home with one sample: the same viewer, one tab', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 790 });
  await page.goto(ONE + '/');
  await expect(page.getByRole('tablist').getByRole('tab')).toHaveCount(1);
  await expect(page.locator('.tile')).toHaveCount(0);
  expect(await page.locator('#work').evaluate((w) => w.getBoundingClientRect().top + scrollY)).toBeGreaterThanOrEqual(789);
});

// Decision 3: the case studies.
for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) {
  test(`${slug} lists: two columns on a laptop, each picture centred in a 16:10 frame and filling it, full-row strips last`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    await eager(page);
    const lists = await page.locator('ul.more').evaluateAll((uls) => uls.map((ul) => {
      const lis = [...ul.children] as HTMLElement[];
      const firstWide = lis.findIndex((l) => l.classList.contains('wide'));
      const wideLast = firstWide < 0 || lis.slice(firstWide).every((l) => l.classList.contains('wide'));
      const cols = new Set(lis.filter((l) => !l.classList.contains('wide')).map((l) => Math.round(l.getBoundingClientRect().left))).size;
      const frames = lis.filter((l) => !l.classList.contains('wide')).map((l) => {
        const f = l.querySelector<HTMLElement>('.pic')!, i = f.querySelector('img:not([style*="none"])') as HTMLImageElement;
        const fr = f.getBoundingClientRect(), ir = [...f.querySelectorAll('img')].map((x) => x.getBoundingClientRect()).find((x) => x.width > 0)!;
        const pad = parseFloat(getComputedStyle(f).paddingLeft);
        // Fills the frame: as wide or as tall as the frame's inside, whichever comes first (build review, 2026-12-19).
        const fill = Math.max(ir.width / (fr.width - 2 * pad), ir.height / (fr.height - 2 * pad));
        return { fill, ratio: fr.width / fr.height, dx: Math.abs((ir.left + ir.right) / 2 - (fr.left + fr.right) / 2), dy: Math.abs((ir.top + ir.bottom) / 2 - (fr.top + fr.bottom) / 2), name: i?.alt.slice(0, 30) };
      });
      return { wideLast, cols, n: lis.filter((l) => !l.classList.contains('wide')).length, frames };
    }));
    expect(lists.length).toBeGreaterThan(0);
    for (const l of lists) {
      expect(l.wideLast, 'full-row strips after the others').toBe(true);
      expect(l.cols).toBe(Math.min(2, l.n));
      for (const f of l.frames) {
        expect(Math.abs(f.ratio - 1.6), `${f.name}: 16:10`).toBeLessThanOrEqual(0.03);
        expect(f.dx, `${f.name}: centred across`).toBeLessThanOrEqual(1.5);
        expect(f.dy, `${f.name}: centred down`).toBeLessThanOrEqual(1.5);
        expect(f.fill, `${f.name}: fills its frame`).toBeGreaterThan(0.99);
      }
    }
  });
}

test('case study: a rule over each section heading, "On this page" links to every section, then the next sample and all samples', async ({ page }) => {
  for (const [slug, next] of [['doc-qa', 'lead-to-crm'], ['lead-to-crm', 'client-projects'], ['client-projects', 'agent-approvals'], ['agent-approvals', 'booking-assistant'], ['booking-assistant', 'doc-extract'], ['doc-extract', 'agam'], ['agam', 'doc-qa']]) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    const h2 = await page.locator('main h2').evaluateAll((hs) => hs.map((h) => ({ id: h.id, rule: getComputedStyle(h).borderTopWidth, text: (h as HTMLElement).innerText })));
    for (const h of h2) { expect(h.id, h.text).not.toBe(''); expect(h.rule, h.text).toBe('2px'); }
    const otp = page.getByRole('navigation', { name: 'On this page' });
    expect(await otp.getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')))).toEqual(h2.map((h) => '#' + h.id));
    const more = page.getByRole('navigation', { name: slug === 'agam' ? 'More projects' : 'More samples' });
    await expect(more.getByRole('link', { name: next === 'agam' ? /Next: live product/ : slug === 'agam' ? /First sample/ : /Next sample/ })).toHaveAttribute('href', `/samples/${next}/`);
    await expect(more.getByRole('link', { name: slug === 'agam' ? 'All projects' : 'All samples' })).toHaveAttribute('href', '/#work');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(otp).toBeHidden();
  }
});

test('case study: one sample has no "Next sample", only the way back to all samples', async ({ page }) => {
  await page.goto(ONE + '/');
  const href = await page.locator('.vp .lk a', { hasText: 'Case study' }).first().getAttribute('href');
  await page.goto(ONE + href!);
  const more = page.getByRole('navigation', { name: 'More samples' });
  await expect(more.getByRole('link', { name: /Next sample/ })).toHaveCount(0);
  await expect(more.getByRole('link', { name: 'All samples' })).toHaveAttribute('href', '/#work');
});

test('case study: feature pictures are capped, wide ones at 480 px tall and phone-shaped ones at 512', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const slug of ['doc-qa', 'lead-to-crm', 'client-projects', 'agent-approvals', 'booking-assistant', 'doc-extract']) {
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    await eager(page);
    const hs = await page.locator('.feat .pic').evaluateAll((ps) => ps.map((p) => ({ tall: p.classList.contains('tall'), h: Math.max(...[...p.querySelectorAll('img')].map((i) => i.getBoundingClientRect().height)) })));
    expect(hs.length, slug).toBeGreaterThan(0);
    for (const x of hs) expect(x.h, `${slug} ${x.tall ? 'tall' : 'wide'}`).toBeLessThanOrEqual(x.tall ? 512.5 : 480.5);
  }
});

test('case study: a tall feature picture shows its key part, cut by hand at import between lines, not cut by the browser; its link opens the whole picture', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  // Sample 1's retaken pictures fit their rows whole (2026-12-22), so only sample 2 has a cut picture.
  for (const [slug, id] of [['lead-to-crm', 'extraction']]) {
    await page.goto(`${PREVIEW}/samples/${slug}/`);
    await eager(page);
    const row = page.locator(`.feat[data-feature="${id}"]`);
    const img = row.locator('.pic img').first();
    await expect(img).toHaveAttribute('src', /-feat-/);
    expect(await img.evaluate((i: HTMLImageElement) => getComputedStyle(i).objectFit === 'cover' && Math.abs(i.clientHeight - i.clientWidth * i.naturalHeight / i.naturalWidth) > 1.5), `${slug}: the browser crops the picture`).toBe(false);
    const href = await row.locator('a.zoom').first().getAttribute('href');
    expect(href, `${slug}: full-size link`).not.toMatch(/-feat/);
  }
});

test('results table: no shaded columns, and the figures line up in columns', async ({ page }) => {
  await page.goto(PREVIEW + '/samples/lead-to-crm/');
  const t = await page.locator('.rep').evaluate((r) => ({ bg: getComputedStyle(r).backgroundColor, num: getComputedStyle(r).fontVariantNumeric, cells: [...r.querySelectorAll('td')].map((c) => getComputedStyle(c).backgroundColor) }));
  expect(t.bg).toBe('rgba(0, 0, 0, 0)');
  expect(t.num).toContain('tabular-nums');
  for (const c of t.cells) expect(c).toBe('rgba(0, 0, 0, 0)');
});

// Decision 6: the type scale.
test('text sizes: 48, 32, 24, 18, 16 and 14 px on a laptop; 36, 28, 22, 18, 16 and 14 on a phone; no weight above 650', async ({ page }) => {
  for (const [width, sizes] of [[1440, [48, 32, 24, 18, 16, 14]], [390, [36, 28, 22, 18, 16, 14]]] as const) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of PAGES) {
      await page.goto(PREVIEW + path);
      const used = await page.evaluate(() => {
        const out: { size: number; weight: number; text: string }[] = [];
        for (const e of document.querySelectorAll<HTMLElement>('body *')) {
          if (e.closest('.vh, .skip, svg') || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
          const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
          if (!own) continue;
          const s = getComputedStyle(e);
          out.push({ size: parseFloat(s.fontSize), weight: Number(s.fontWeight), text: e.textContent!.trim().slice(0, 40) });
        }
        return out;
      });
      for (const u of used) {
        expect(sizes as readonly number[], `${width} ${path} "${u.text}" ${u.size}px`).toContain(u.size);
        expect(u.weight, `${width} ${path} "${u.text}"`).toBeLessThanOrEqual(650);
      }
    }
  }
});

test('the name is 48 px on a laptop and 36 on a phone', async ({ page }) => {
  for (const [width, size] of [[1440, 48], [390, 36]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PREVIEW + '/');
    expect(await page.locator('.view h1').evaluate((h) => parseFloat(getComputedStyle(h).fontSize))).toBe(size);
  }
});

// Decision 4: dark colours, option A "graphite and sky".
test('dark: a graphite page, and the Build box outlined so the filled button stays the brightest thing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
  await page.goto(PREVIEW + '/samples/doc-qa/');
  const c = await page.evaluate(() => {
    const v = (x: string) => { const p = document.createElement('div'); p.style.background = `var(${x})`; document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return c; };
    const b = getComputedStyle(document.querySelector('.nd.core')!);
    return { ground: getComputedStyle(document.body).backgroundColor, box: b.backgroundColor, border: b.borderTopColor, sky: v('--sky'), ink: getComputedStyle(document.body).color };
  });
  expect(c.ground).toBe('rgb(18, 21, 25)');
  expect(c.box).toBe(c.sky);
  expect(c.border).toBe(c.ink);
});

// Decision 7: the browser icon.
test('browser icon: an ink H drawn on a sky square, with no text that depends on a font', async ({ request }) => {
  const svg = await (await request.get(PREVIEW + '/favicon.svg')).text();
  expect(svg).not.toContain('<text');
  expect(svg).toMatch(/<rect width="32" height="32" fill="#BBD5E9"\/>/);
  expect(svg).toMatch(/<path fill="#0C1B2A"/);
});

test('header: the theme switch is set apart from the menu by a thin rule on a laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PREVIEW + '/');
  const t = await page.locator('.theme').evaluate((e) => ({ w: getComputedStyle(e).borderLeftWidth, s: getComputedStyle(e).borderLeftStyle }));
  expect(t).toEqual({ w: '1px', s: 'solid' });
});
