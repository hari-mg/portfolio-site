// A feature shown only by a video moment (SPEC section 6, L Media): no real sample has one yet, so made-up fixture two
// carries one. Decision it feeds: whether a sample's video can ship as it is, copied by the build, linked at its
// moment, and playable under the policy Cloudflare would send (HANDOFF, batch 4 open: "no fixture has a video").
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { headersFor } from '../scripts/kit.ts';

const BASE = 'http://127.0.0.1:8091';
const PAGE = '/samples/fixture-two/';

test('a video moment: linked at its time, copied byte for byte, and it plays under the built policy', async ({ page, request }) => {
  const file = readFileSync('dist-fixtures/_headers', 'utf8');
  await page.route(`${BASE}/**`, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, headers: { ...r.headers(), ...headersFor(file, new URL(route.request().url()).pathname) } });
  });
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });

  await page.goto(BASE + PAGE, { waitUntil: 'networkidle' });
  const link = page.locator('p.vid a');
  await expect(link).toHaveCount(1);
  await expect(link).toHaveText('Shown in the video at 0:02');
  const href = (await link.getAttribute('href'))!;
  expect(href).toBe(`${PAGE}video/demo.webm#t=2`);
  expect(await page.evaluate(() => (window as any).__csp), 'sample page: policy violations').toEqual([]);

  // The build copied the record's file unchanged, and the host names it as a video.
  const res = await request.get(BASE + href.split('#')[0]);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('video/webm');
  expect(Buffer.compare(await res.body(), readFileSync('fixtures/samples/fixture-two/video/demo.webm'))).toBe(0);

  // Opened from the link, in the same tab, the browser's player loads it at its moment with no policy violation.
  await link.click();
  await page.waitForFunction(() => { const v = document.querySelector('video'); return !!v && v.readyState >= 1; }, null, { timeout: 10_000 });
  const v = await page.evaluate(() => { const el = document.querySelector('video')!; return { duration: el.duration, url: location.href }; });
  expect(v.duration).toBeGreaterThan(2);
  expect(v.url.endsWith('#t=2')).toBe(true);
  // Not asserted: that the player starts at 0:02. Chrome seeks to the #t moment only when the host answers byte-range
  // requests; this test server, wrangler's local server and Cloudflare's live static files (a 17 KB font, 2026-12-16)
  // all answered a range request with the whole file, so Chrome starts at 0:00 and the link's words carry the time.
  // Before a sample lists a video: test seeking and iPhone playback on the real host (RELEASE.md).
  expect(await page.evaluate(() => (window as any).__csp), 'video: policy violations').toEqual([]);
});
