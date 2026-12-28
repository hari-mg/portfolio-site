// The phone's own text-size setting (SPEC section 9, H and M). Found 2026-12-27 on the Android emulator: the site
// ignored it, because `text-size-adjust:100%` switches Chrome's scaling off. The 200% test in polish.spec.ts sets the
// page's own font size, so it could not see this. Chrome's switch below stands in for Android's font-size slider
// (named in the CSS working group's env-preferred-text-scale explainer).
// Decision it feeds: whether a release may go out for readers who set large text on their phone.
import { test, expect, chromium } from '@playwright/test';

const BASE = 'http://127.0.0.1:8095';
const PAGES = ['/', '/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/', '/no-such-page/'];

async function sizes(scale: number) {
  const browser = await chromium.launch({ args: [`--blink-settings=accessibilityFontScaleFactor=${scale}`] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })).newPage();
    const out: Record<string, { text: number; menu: number; button: number; over: number }> = {};
    for (const path of PAGES) {
      await page.goto(BASE + path);
      out[path] = await page.evaluate(() => {
        const px = (s: string) => { const e = [...document.querySelectorAll<HTMLElement>(s)].find((x) => x.offsetParent); return e ? parseFloat(getComputedStyle(e).fontSize) : 0; };
        const s = document.createElement('style'); s.textContent = 'html,body{overflow-x:visible!important}'; document.head.append(s);
        const over = document.documentElement.scrollWidth - document.documentElement.clientWidth; s.remove();
        return { text: px('main p'), menu: px('header nav a'), button: px('main a.btn, main a'), over };
      });
    }
    return out;
  } finally { await browser.close(); }
}

test("the phone's text-size setting makes all the text larger, evenly, with no sideways scroll", async () => {
  const [normal, larger, largest] = await Promise.all([sizes(1), sizes(1.3), sizes(2)]);
  const problems: string[] = [];
  for (const path of PAGES) for (const [scale, now] of [[1.3, larger[path]!], [2, largest[path]!]] as const) {
    const was = normal[path]!;
    for (const what of ['text', 'menu', 'button'] as const) {
      const grew = now[what] / was[what];
      if (!(Math.abs(grew - scale) < 0.06)) problems.push(`${path}: ${what} grew ${grew.toFixed(2)} times at ${scale}`);
    }
    if (now.over > 0) problems.push(`${path}: scrolls sideways by ${now.over} px at ${scale}`);
  }
  expect(problems).toEqual([]);
});

test('older Chrome on Android may still scale the text; only iPhones get the fixed setting', async ({ page }) => {
  await page.goto(BASE + '/');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('text-size-adjust'))).toBe('auto');
});
