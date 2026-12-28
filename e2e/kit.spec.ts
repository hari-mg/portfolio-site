// Batch 4, the release kit: the security policy the build writes into _headers, enforced by a real browser on every
// page of the preview, in both themes, through every control. Decision it feeds: whether the policy can ship without
// breaking a page. Cloudflare applies _headers itself; here each response gets the same headers from the built file,
// so the browser enforces exactly what Cloudflare would send. (That headersFor reads the file as Cloudflare does is
// checked against wrangler's local server in e2e/wrangler.spec.ts.)
import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { buildHeaders, headersFor } from '../scripts/kit.ts';

const BASE = 'http://127.0.0.1:8095';
const PAGES = ['/', '/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/', '/no-such-page/'];

/** Serves every response with the headers Cloudflare would send for its address from this _headers file, and records
 *  each policy violation the browser reports. */
async function enforce(page: Page, file: string) {
  await page.route(`${BASE}/**`, async (route) => {
    const r = await route.fetch();
    await route.fulfill({ response: r, headers: { ...r.headers(), ...headersFor(file, new URL(route.request().url()).pathname) } });
  });
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
}

test('the built policy blocks nothing the pages use: both themes, the sample viewer, facts, the folded misses, theme switch, full-size pictures', async ({ page }) => {
  const file = readFileSync('dist-preview/_headers', 'utf8');
  expect(headersFor(file, '/')['content-security-policy']).toContain("default-src 'none'");
  await enforce(page, file);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy|Refused/i.test(m.text())) errors.push(m.text()); });
  for (const theme of ['light', 'dark']) {
    for (const path of PAGES) {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: theme === 'light' ? 'Light' : 'Dark' }).click();
      if (path === '/') {
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.locator('.fx summary').nth(1).click();
      }
      if (path.startsWith('/samples/') && path !== '/samples/agam/') await page.locator('.mx summary').click();
      // Every picture drew and the font loaded: a blocked file would leave a picture empty or the stand-in font.
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForLoadState('networkidle');
      const empty = await page.locator('img:visible').evaluateAll((l) => l.filter((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth === 0).map((i) => (i as HTMLImageElement).src));
      expect(empty, `${theme} ${path}: pictures that did not load`).toEqual([]);
      expect(await page.evaluate(() => document.fonts.check('16px Onest')), `${theme} ${path}: Onest`).toBe(true);
      expect(await page.evaluate(() => document.documentElement.dataset.theme), `${theme} ${path}: theme script ran`).toBe(theme);
      expect(await page.evaluate(() => (window as any).__csp), `${theme} ${path}: policy violations`).toEqual([]);
    }
  }
  // A picture opened full size (the zoom link, same tab) still draws under the policy.
  await page.goto(BASE + '/samples/doc-qa/', { waitUntil: 'networkidle' });
  const full = await page.locator('a.zoom').first().getAttribute('href');
  expect(full).toBeTruthy();
  await page.goto(BASE + full!, { waitUntil: 'load' });
  expect(await page.evaluate(() => { const i = document.querySelector('img'); return !!i && i.naturalWidth > 0; }), full!).toBe(true);
  expect(errors).toEqual([]);
});

test('on a page that counts visits, the policy lets Cloudflare\'s counter load and report to the site, and blocks any other host', async ({ page }) => {
  // A release page says visits are counted; Cloudflare adds its own counter tag at the edge, which reports to the
  // site's own /cdn-cgi/rum (2026-12-18 analytics test). Built here as Cloudflare injects it.
  const counted = '<p class="fine">Visits are counted by Cloudflare Web Analytics, without cookies.</p></footer>';
  const injected = `<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/vtest" data-cf-beacon='{"version":"2024.11.0","token":"test","r":1}' crossorigin="anonymous"></script>`;
  const edit = (html: string) => html.replace('</footer>', counted).replace('</body>', `${injected}</body>`);
  const pages = ['/', '/samples/doc-qa/'].map((p) => edit(readFileSync(`dist-preview${p}index.html`, 'utf8')).replace(injected, ''));
  const file = buildHeaders(pages);
  // The counter and its report are answered here, so nothing leaves this machine.
  const reached: string[] = [];
  await page.route('https://static.cloudflareinsights.com/**', (r) => { reached.push('counter'); return r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: "fetch('/cdn-cgi/rum', { method: 'POST', body: '{}' }).catch(() => {});" }); });
  await page.route('https://elsewhere.example/**', (r) => { reached.push('elsewhere'); return r.fulfill({ contentType: 'text/javascript', body: '' }); });
  await page.route(`${BASE}/**`, async (route) => {
    if (new URL(route.request().url()).pathname === '/cdn-cgi/rum') { reached.push('report'); return route.fulfill({ status: 204, body: '' }); }
    const r = await route.fetch();
    const body = r.headers()['content-type']?.includes('text/html') ? edit(await r.text()) : await r.body();
    await route.fulfill({ response: r, body, headers: { ...r.headers(), ...headersFor(file, new URL(route.request().url()).pathname) } });
  });
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await expect.poll(() => reached.slice().sort()).toEqual(['counter', 'report']);
  expect(await page.evaluate(() => (window as any).__csp)).toEqual([]);
  // Any other outside script is refused.
  await page.evaluate(() => { const s = document.createElement('script'); s.src = 'https://elsewhere.example/x.js'; document.body.append(s); });
  await expect.poll(() => page.evaluate(() => (window as any).__csp.join(' '))).toContain('elsewhere.example');
  expect(reached).not.toContain('elsewhere');
});
