// Batch 4: how Cloudflare itself reads the _headers and _redirects the build writes, checked with wrangler's local
// server (wrangler 4.173.1, pinned; it runs Cloudflare's asset handling locally) serving the preview build on 8096.
// Decision it feeds: whether those files do on Cloudflare what kit.ts's model of them (headersFor, which
// e2e/kit.spec.ts uses to enforce the policy per address) says they do, so the release can rely on both.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { headersFor } from '../scripts/kit.ts';
import { MOST } from '../hosting/pieces.ts';

const W = 'http://127.0.0.1:8096';
const DIR = 'dist-preview';
const SET = ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'permissions-policy', 'cache-control', 'x-robots-tag'];
const jsonc = (f: string) => JSON.parse(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, ''));

/** Every address the preview serves: pages by their address with a trailing slash, other files by their path. */
function addresses(): string[] {
  const out: string[] = [];
  for (const f of readdirSync(DIR, { recursive: true, withFileTypes: true })) {
    if (!f.isFile()) continue;
    const rel = join(f.parentPath, f.name).slice(DIR.length + 1);
    if (rel === '_headers' || rel === '_redirects' || rel === '404.html') continue;
    out.push(rel.endsWith('index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}`);
  }
  return out;
}

test('the test server runs the site\'s own wrangler settings, only its files folder and the domain differ', () => {
  const site = jsonc('wrangler.jsonc');
  const local = jsonc('e2e/wrangler.preview.jsonc');
  expect(local.assets.directory).toBe('../dist-preview');
  // The site's custom domain (the move off the placeholder, 2026-12-17) belongs to the deployed Worker only; the local
  // server answers on 127.0.0.1 and attaches no domain.
  expect(local.main).toBe(`../${site.main}`);
  expect(local.routes).toBeUndefined();
  expect(site.routes).toEqual([{ pattern: 'hariharanmohan.com', custom_domain: true }]);
  for (const c of [site, local]) { delete c.$schema; delete c.assets.directory; delete c.routes; delete c.main; }
  expect(local).toEqual(site);
});

test('every file gets from wrangler exactly the headers the model of _headers gives it', async ({ request }) => {
  const file = readFileSync(`${DIR}/_headers`, 'utf8');
  const list = addresses();
  expect(list.length).toBeGreaterThan(50);
  expect(list).toContain('/samples/doc-qa/');
  const wrong: string[] = [];
  for (let i = 0; i < list.length; i += 25) {
    await Promise.all(list.slice(i, i + 25).map(async (a) => {
      const r = await request.get(W + a, { maxRedirects: 0 });
      if (r.status() !== 200) { wrong.push(`${a}: status ${r.status()}`); return; }
      const want = headersFor(file, a);
      const got = r.headers();
      for (const name of SET) {
        if (want[name] !== undefined && got[name] !== want[name]) wrong.push(`${a}: ${name} is ${got[name]}, model says ${want[name]}`);
        if (want[name] === undefined && name !== 'cache-control' && got[name] !== undefined) wrong.push(`${a}: ${name} is ${got[name]}, model says none`);
        if (want[name] === undefined && name === 'cache-control' && /immutable|max-age=[1-9]/.test(got[name] ?? '')) wrong.push(`${a}: cached as ${got[name]}`);
      }
    }));
  }
  expect(wrong).toEqual([]);
  // The rules the model covers are really in play: a hashed picture is cached for a year under its own policy.
  const pic = list.find((a) => /^\/samples\/[^/]+\/img\/.+\.webp$/.test(a))!;
  const r = await request.get(W + pic);
  expect(r.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  expect(r.headers()['content-security-policy']).not.toContain('script-src');
});

test('redirects, the 404 page, hidden rule files and noindex on the workers.dev address', async ({ request }) => {
  for (const a of ['/samples', '/samples/']) {
    const r = await request.get(W + a, { maxRedirects: 0 });
    expect(r.status(), a).toBe(302);
    expect(r.headers().location, a).toBe('/#work');
  }
  const missing = await request.get(`${W}/no-such-page/`);
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toBe(readFileSync(`${DIR}/404.html`, 'utf8'));
  // The 404 page gets the same headers as any page (recheck, 2026-12-16: never compared before). Cloudflare's docs do
  // not say either way, so RELEASE.md checks it again on the live address.
  const model = headersFor(readFileSync(`${DIR}/_headers`, 'utf8'), '/no-such-page/');
  for (const name of SET.filter((n) => n !== 'cache-control')) expect(missing.headers()[name], name).toBe(model[name]);
  expect(model['content-security-policy']).toContain("default-src 'none'");
  for (const a of ['/_headers', '/_redirects']) expect((await request.get(W + a)).status(), a).toBe(404);
  const dev = await request.get(`${W}/`, { headers: { host: 'abc.hari.workers.dev' } });
  expect(dev.headers()['x-robots-tag']).toBe('noindex');
  expect((await request.get(`${W}/`)).headers()['x-robots-tag']).toBeUndefined();
});

test('served by wrangler, every page and a full-size picture load with no policy error', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error' && /Content Security Policy|Refused/i.test(m.text())) errors.push(m.text()); });
  for (const path of ['/', '/samples/doc-qa/', '/samples/lead-to-crm/', '/samples/client-projects/', '/samples/agent-approvals/', '/samples/booking-assistant/', '/samples/doc-extract/', '/samples/agam/', '/no-such-page/']) {
    await page.goto(W + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForLoadState('networkidle');
    const empty = await page.locator('img:visible').evaluateAll((l) => l.filter((i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth === 0).map((i) => (i as HTMLImageElement).src));
    expect(empty, path).toEqual([]);
    expect(await page.evaluate(() => document.fonts.check('16px Onest')), path).toBe(true);
    expect(await page.evaluate(() => (window as any).__csp), path).toEqual([]);
  }
  await page.goto(`${W}/samples/doc-qa/`, { waitUntil: 'networkidle' });
  const full = await page.locator('a.zoom').first().getAttribute('href');
  await page.goto(W + full!, { waitUntil: 'load' });
  expect(await page.evaluate(() => { const i = document.querySelector('img'); return !!i && i.naturalWidth > 0; }), full!).toBe(true);
  expect(errors).toEqual([]);
});

// The film script (hosting/films.ts) on Cloudflare's own runtime: skipping in Chrome needs the part asked for.
test('a film is sent in the parts asked for, byte for byte, with the site\'s own headers', async ({ request }) => {
  const at = '/samples/booking-assistant/video/walkthrough.mp4';
  const film = readFileSync(`${DIR}${at}`);
  const size = film.length;
  const want = headersFor(readFileSync(`${DIR}/_headers`, 'utf8'), at);
  const mb = 1 << 20;
  const parts: [string, number, number][] = [
    ['bytes=0-', 0, size - 1], ['bytes=0-1', 0, 1], [`bytes=${size - 1}-`, size - 1, size - 1], ['bytes=-5000', size - 5000, size - 1],
    [`bytes=${mb}-${2 * mb - 1}`, mb, 2 * mb - 1], ['bytes=123-9999999', 123, 9999999], [`bytes=${size - 3 * mb - 7}-`, size - 3 * mb - 7, size - 1], ['bytes=9000000-99999999', 9000000, size - 1],
    [`bytes=${mb - 1}-${mb}`, mb - 1, mb], [`bytes=${mb + 5}-${3 * mb + 7}`, mb + 5, 3 * mb + 7], ['bytes=1-', 1, size - 1], [`bytes=0-${size - 2}`, 0, size - 2], [`bytes=${3 * mb}-`, 3 * mb, size - 1],
  ];
  for (const [range, start, asked] of parts) {
    const end = !start && asked === size - 1 ? asked : Math.min(asked, start + MOST - 1);
    const r = await request.get(W + at, { headers: { range } });
    expect(r.status(), range).toBe(206);
    expect(r.headers()['content-range'], range).toBe(`bytes ${start}-${end}/${size}`);
    expect(r.headers()['content-length'], range).toBe(String(end - start + 1));
    expect(film.subarray(start, end + 1).equals(await r.body()), range).toBe(true);
    for (const name of SET.filter((n) => want[n] !== undefined)) expect(r.headers()[name], `${range} ${name}`).toBe(want[name]);
    expect(r.headers()['content-type'], range).toBe('video/mp4');
  }
  const whole = await request.get(W + at);
  expect(whole.status()).toBe(200);
  expect(whole.headers()['accept-ranges']).toBe('bytes');
  expect(whole.headers()['x-film-size'], 'the size is for the script alone').toBeUndefined();
  expect(film.equals(await whole.body())).toBe(true);
  const past = await request.get(W + at, { headers: { range: `bytes=${size}-` } });
  expect([past.status(), past.headers()['content-range']]).toEqual([416, `bytes */${size}`]);
  // The same film again costs nothing, a changed one is sent whole, and an address with no film gets the 404 page.
  const etag = whole.headers().etag;
  expect((await request.get(W + at, { headers: { 'if-none-match': etag } })).status()).toBe(304);
  expect((await request.get(W + at, { headers: { range: 'bytes=5-9', 'if-range': etag } })).status()).toBe(206);
  expect((await request.get(W + at, { headers: { range: 'bytes=5-9', 'if-range': '"older"' } })).status()).toBe(200);
  const none = await request.get(`${W}/samples/booking-assistant/video/none.mp4`, { headers: { range: 'bytes=0-1' } });
  expect(none.status()).toBe(404);
  expect(await none.text()).toBe(readFileSync(`${DIR}/404.html`, 'utf8'));
  const head = await request.head(W + at);
  // No length there: Cloudflare leaves it off a HEAD answer for every file, with or without the script (2026-12-25).
  expect([head.status(), head.headers()['content-type'], head.headers()['accept-ranges']]).toEqual([200, 'video/mp4', 'bytes']);
  // Only films go through the script, which marks what it answers: pages, pictures, the captions, the 404 page and the
  // redirects are answered without it, and ask for no part of the free script runs.
  const pic = addresses().find((a) => /\.webp$/.test(a))!;
  for (const a of ['/', '/samples/booking-assistant/', pic, at.replace('.mp4', '.vtt'), '/no-such-page/', '/samples/', '/assets/site.js'])
    expect((await request.get(W + a, { maxRedirects: 0, headers: { range: 'bytes=0-1' } })).headers()['accept-ranges'], a).toBeUndefined();
});

// What the script is for. Without it (the plain test server on 8095, which sends the whole file as Cloudflare does by
// itself) Chrome lands back at the start; if that line ever fails, browsers no longer need the script.
test('skipping in the film: ahead, near the end and back, the film goes on from there', async ({ page }) => {
  const skip = async (base: string, to: number) => {
    const film = page.locator('.film video');
    if (!page.url().startsWith(base)) {
      await page.goto(`${base}/samples/booking-assistant/`);
      await film.evaluate((v: HTMLVideoElement) => { v.muted = true; return v.play(); });
      await expect.poll(() => film.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0.2);
    }
    return film.evaluate((v: HTMLVideoElement, t) => new Promise<number>((done) => {
      v.addEventListener('seeked', () => setTimeout(() => done(v.currentTime), 700), { once: true });
      v.currentTime = t;
    }), to);
  };
  expect(await skip('http://127.0.0.1:8095', 100), 'without the script').toBeLessThan(10);
  for (const to of [100, 125, 20, 60]) {
    const at = await skip(W, to);
    expect(at, `skipped to ${to}`).toBeGreaterThan(to);
    expect(at, `skipped to ${to}`).toBeLessThan(to + 3);
  }
});

// After a skip the film comes in answers of at most MOST bytes: it must run on across them, to its end.
test('after a skip the film plays on to its end, never jumping back', async ({ page }) => {
  let answers = 0;
  page.on('response', (r) => { if (r.url().endsWith('.mp4') && r.status() === 206) answers++; });
  await page.goto(`${W}/samples/booking-assistant/`);
  const back = await page.locator('.film video').evaluate(async (v: HTMLVideoElement) => {
    const jumps: string[] = [];
    v.muted = true;
    await v.play();
    v.currentTime = 40;
    await new Promise((r) => v.addEventListener('seeked', r, { once: true }));
    let last = v.currentTime;
    v.addEventListener('timeupdate', () => { if (v.currentTime < last) jumps.push(`${last} to ${v.currentTime}`); last = v.currentTime; });
    v.playbackRate = 12;
    await new Promise((r) => v.addEventListener('ended', r, { once: true }));
    return { jumps, error: v.error?.message ?? null };
  });
  expect(back).toEqual({ jumps: [], error: null });
  expect(answers, 'the film came in more than one answer').toBeGreaterThan(3);
});
