// Batch 3: findings of the fresh design review against DESIGN.md (2026-12-16), each kept as a test.
// Runs on the preview build (the two real samples).
import { test, expect, type Page } from '@playwright/test';

const BASE = 'http://127.0.0.1:8095';
const SAMPLES = ['/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/agent-approvals/'];

/** Characters on each line of an element's text, from where the browser put each character. */
async function lineLengths(page: Page, selector: string): Promise<{ text: string; chars: number }[]> {
  return page.evaluate((sel) => {
    const out: { text: string; chars: number }[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (!el.offsetParent) continue;
      const lines = new Map<number, string>();
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const r = document.createRange();
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const t = n.textContent ?? '';
        for (let i = 0; i < t.length; i++) {
          r.setStart(n, i); r.setEnd(n, i + 1);
          const b = r.getClientRects()[0];
          if (!b) continue;
          const top = Math.round(b.top / 4);
          lines.set(top, (lines.get(top) ?? '') + t[i]);
        }
      }
      for (const l of lines.values()) out.push({ text: l.trim(), chars: l.trim().length });
    }
    return out;
  }, selector);
}

test('prose lines hold to about 80 characters at laptop widths (DESIGN.md measure)', async ({ page }) => {
  const long: string[] = [];
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/', ...SAMPLES]) {
      await page.goto(BASE + path);
      for (const sel of ['.about p', '.narrow p', '.narrow li', '.misses2 li p', '.try p', '.note', '.report .dn', '.more p', '.feat p'])
        for (const l of await lineLengths(page, sel)) if (l.chars > 82) long.push(`${path} ${width} ${sel}: ${l.chars} "${l.text.slice(0, 40)}..."`);
    }
  }
  expect(long).toEqual([]);
});

test('a page title is larger than the section headings below it at every width (DESIGN.md type roles)', async ({ page }) => {
  const wrong: string[] = [];
  for (const width of [390, 561, 768, 900, 1024, 1125, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of [...SAMPLES, '/no-such-page/']) {
      await page.goto(BASE + path);
      const [h1, h2] = await page.evaluate(() => [parseFloat(getComputedStyle(document.querySelector('h1')!).fontSize),
        Math.max(...[...document.querySelectorAll('main h2')].map((h) => parseFloat(getComputedStyle(h).fontSize)))]);
      if (!(h1 > h2)) wrong.push(`${path} at ${width}: h1 ${h1} px, h2 ${h2} px`);
    }
  }
  expect(wrong).toEqual([]);
});

test('sections on a sample page are evenly spaced: 96 px on a laptop, 64 px on a phone (DESIGN.md layout, round 3)', async ({ page }) => {
  const off: string[] = [];
  for (const [width, gap] of [[1440, 96], [390, 64]]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of SAMPLES) {
      await page.goto(BASE + path);
      const gaps = await page.evaluate(() => {
        const secs = [...document.querySelectorAll<HTMLElement>('main > section')];
        const bottom = (s: HTMLElement) => Math.max(...[...s.querySelectorAll<HTMLElement>('*')].filter((e) => e.offsetParent && e.checkVisibility()).map((e) => { // the folded misses take no room
          const r = e.getBoundingClientRect(); return r.bottom;
        }));
        // Measured from whatever shows just above the section ("On this page" under the hero, round 3).
        const above = (s: HTMLElement) => { let e = s.previousElementSibling as HTMLElement | null; while (e && !e.checkVisibility()) e = e.previousElementSibling as HTMLElement | null; return e!; };
        return secs.slice(1).map((s) => Math.round(s.querySelector('h2')!.getBoundingClientRect().top - bottom(above(s))));
      });
      for (const g of gaps) if (Math.abs(g - gap) > 2) off.push(`${path} at ${width}: gaps ${gaps.join(', ')}`);
    }
  }
  expect([...new Set(off)]).toEqual([]);
});

// The viewer is used from four samples up (DESIGN.md change 14): its tests run on the eight-sample fixture site.
test('home viewer: choosing another sample does not move the page below it (DESIGN.md change 9)', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:8091/');
  await expect(page.locator('.vlist [role=tab]')).toHaveCount(8);
  const where = async () => page.evaluate(() => Math.round(document.querySelector('#how')!.getBoundingClientRect().top + scrollY));
  const first = await where();
  for (const tab of await page.locator('.vlist [role=tab]').all()) {
    await tab.click();
    expect(await where()).toBe(first);
  }
});

test('home viewer at exactly 900 px: panels are tab panels only while the tabs show', async ({ page }) => {
  for (const width of [899, 900, 901]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('http://127.0.0.1:8091/');
    const [tabs, panels] = await page.evaluate(() => [!!document.querySelector<HTMLElement>('.vlist')?.offsetParent, document.querySelectorAll('[role=tabpanel]').length]);
    expect(panels > 0, `at ${width}: tabs ${tabs ? 'shown' : 'hidden'}, ${panels} tab panels`).toBe(tabs);
  }
});

test('feature lists: titles in one row line up, and a wide strip fills its row (DESIGN.md changes 7 and 10)', async ({ page }) => {
  const off: string[] = [];
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of SAMPLES) {
      await page.goto(BASE + path);
      off.push(...(await page.evaluate(([path, width]) => {
        const bad: string[] = [];
        for (const ul of document.querySelectorAll<HTMLElement>('.more')) {
          const rows = new Map<number, number[]>();
          for (const li of ul.querySelectorAll<HTMLElement>(':scope > li:not(.wide)')) {
            const top = Math.round(li.getBoundingClientRect().top);
            rows.set(top, [...(rows.get(top) ?? []), Math.round(li.querySelector('h3')!.getBoundingClientRect().top)]);
          }
          for (const tops of rows.values()) if (Math.max(...tops) - Math.min(...tops) > 1) bad.push(`${path} at ${width}: titles at ${tops.join(', ')}`);
          for (const w of ul.querySelectorAll<HTMLElement>(':scope > li.wide .pic')) {
            const a = w.getBoundingClientRect(), b = ul.getBoundingClientRect();
            if (Math.abs(a.left - b.left) > 1 || Math.abs(a.right - b.right) > 1) bad.push(`${path} at ${width}: a wide strip runs ${Math.round(a.left)} to ${Math.round(a.right)}, its row ${Math.round(b.left)} to ${Math.round(b.right)}`);
          }
        }
        return bad;
      }, [path, width] as const)));
    }
  }
  expect(off).toEqual([]);
});

test('no heading or In, Build, Out box breaks a line at a hyphen (Lead-to-CRM, web-form), phone and laptop', async ({ page }) => {
  const broken: string[] = [];
  for (const [width, path] of [390, 1440].flatMap((w) => ['/', ...SAMPLES].map((p) => [w, p] as const))) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(BASE + path);
    for (const l of await lineLengths(page, 'h1, h2, h3, .nd')) if (/[A-Za-z]-$/.test(l.text)) broken.push(`${path}: "${l.text}"`);
  }
  expect(broken).toEqual([]);
});
