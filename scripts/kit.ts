// The release kit (SPEC.md section 13 row 4): the headers and redirects the host serves, the scan and file list of
// the public copy of the code, and the daily check of every listed sample's demo and code. Each part is a plain
// function here, tested in test/kit.test.ts; the build, scripts/public-copy.ts and scripts/demo-check.ts use them.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PIECE, pieceAt } from '../hosting/pieces.ts';

const BEACON_SCRIPT = 'https://static.cloudflareinsights.com';
/** The footer line a release page carries; Cloudflare then adds its own counter at the edge (automatic setup). */
const COUNTED = 'Visits are counted by Cloudflare Web Analytics';
const YEAR = 'public, max-age=31536000, immutable';
const MONTH = 'public, max-age=2592000';
const PICTURE_CSP = "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'";

/** One CSP hash per distinct inline script in the pages (the theme script in the head keeps the wrong theme from
 *  flashing, so it cannot be a file). */
export function inlineScriptHashes(pages: string[]): string[] {
  const out = new Set<string>();
  for (const html of pages) {
    for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
      if (/\ssrc\s*=/i.test(m[1] ?? '')) continue;
      out.add(`'sha256-${createHash('sha256').update(m[2], 'utf8').digest('base64')}'`);
    }
  }
  return [...out].sort();
}

const countsVisits = (pages: string[]) => pages.some((h) => h.includes(COUNTED));

/** The `_headers` file (Cloudflare static assets): a strict policy for every page. When the pages say visits are
 *  counted, Cloudflare's own counter (added at the edge) may load from static.cloudflareinsights.com; it reports to
 *  the site's own /cdn-cgi/rum, so connect-src stays 'self' (Cloudflare's Web Analytics FAQ; analytics test
 *  2026-12-18, Hari: "Yes, build the fix"). */
export function buildHeaders(pages: string[], films: Film[] = []): string {
  const beacon = countsVisits(pages);
  const csp = [
    "default-src 'none'",
    `script-src 'self' ${inlineScriptHashes(pages).join(' ')}${beacon ? ` ${BEACON_SCRIPT}` : ''}`,
    "style-src 'self'",
    "img-src 'self'",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    "object-src 'none'",
  ].join('; ');
  return [
    '# Made by the build (scripts/kit.ts). Cloudflare applies it to every file it serves from this folder.',
    '/*',
    `  Content-Security-Policy: ${csp}`,
    '  X-Content-Type-Options: nosniff',
    '  X-Frame-Options: DENY',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()',
    '# The workers.dev address and version addresses stay out of search results (Cloudflare\'s own example).',
    'https://:version.:subdomain.workers.dev/*',
    '  X-Robots-Tag: noindex',
    '# Sample pictures: their names carry a hash of their content, so a changed picture gets a new name.',
    '# One splat per pattern at most (Cloudflare), so the sample folder is a placeholder.',
    '/samples/:slug/img/*',
    `  Cache-Control: ${YEAR}`,
    '# A picture opened full size is shown in the browser\'s own viewer, which styles itself inline: its own policy,',
    '# still with no script.',
    '  ! Content-Security-Policy',
    `  Content-Security-Policy: ${PICTURE_CSP}`,
    '# The font keeps its name when it changes, so it is cached for 30 days only.',
    '/assets/fonts/*',
    `  Cache-Control: ${MONTH}`,
    ...(films.length ? ['# Each film\'s size, for hosting/films.ts, which takes the line off again: Cloudflare does not tell a script a file\'s size.'] : []),
    ...films.flatMap((f) => [f.path, `  X-Film-Size: ${f.size}`]),
    '',
  ].join('\n');
}

/** A film as the host serves it: its address and its size in bytes. */
export type Film = { path: string; size: number };

export type Piece = { path: string; bytes: Uint8Array };

/** A film cut into the pieces hosting/films.ts reads when only a part of it is asked for. */
export function filmPieces(path: string, bytes: Uint8Array): Piece[] {
  return Array.from({ length: Math.ceil(bytes.length / PIECE) }, (_, i) => ({ path: pieceAt(path, i), bytes: bytes.subarray(i * PIECE, (i + 1) * PIECE) }));
}

/** Problems with the films in a build: each must be where hosting/films.ts runs, with its true size in `_headers` and
 *  its pieces beside it, no more and no fewer, together the same film byte for byte. */
export function checkFilms(headers: string, films: { path: string; bytes: Uint8Array; pieces: Piece[] }[]): string[] {
  return films.flatMap((f) => {
    if (!/^\/samples\/[^/]+\/video\/[^/]+\.mp4$/.test(f.path)) return [`${f.path}: a film outside samples/<slug>/video/, where nobody could skip in it`];
    const size = headersFor(headers, f.path)['x-film-size'];
    const want = filmPieces(f.path, f.bytes);
    const same = want.length === f.pieces.length && want.every((w, i) => w.path === f.pieces[i].path && Buffer.compare(w.bytes, f.pieces[i].bytes) === 0);
    return [
      ...(size === String(f.bytes.length) ? [] : [`${f.path}: _headers says ${size ?? 'no size'}, the film has ${f.bytes.length} bytes`]),
      ...(same ? [] : [`${f.path}: its ${f.pieces.length} pieces are not the film cut into ${want.length}`]),
    ];
  });
}

/** Problems with a `_headers` file against the pages it serves. */
export function checkHeaders(headers: string, pages: string[], addresses: string[] = ['/']): string[] {
  const errors: string[] = [];
  const rules = new Map<string, string[]>();
  let path = '';
  for (const line of headers.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) { path = line.trim(); rules.set(path, []); } else rules.get(path)?.push(line.trim());
  }
  const pic = headersFor(headers, '/samples/x/img/x')['content-security-policy'] ?? '';
  if (/script-src|unsafe-eval/.test(pic) || !/default-src 'none'/.test(pic) || pic.includes(',')) errors.push(`the picture policy is not one policy with no script: ${pic}`);
  // Each page's headers as Cloudflare resolves them (every matching rule, in order), so a later rule cannot strip or
  // loosen them for some pages unseen (recheck, 2026-12-16).
  const seen = new Set<string>();
  for (const a of addresses) {
    const h = headersFor(headers, a);
    const at = addresses.length > 1 || a !== '/' ? `${a}: ` : '';
    const add = (e: string) => { if (!seen.has(at + e)) { seen.add(at + e); errors.push(at + e); } };
    const csp = h['content-security-policy'];
    if (!csp) add('no Content-Security-Policy');
    else if (csp.includes(',')) add(`more than one policy: ${csp}`);
    else {
      const dir = (d: string) => csp.split(';').map((x) => x.trim()).find((x) => x.startsWith(`${d} `))?.split(/\s+/).slice(1) ?? [];
      const scripts = dir('script-src');
      for (const x of inlineScriptHashes(pages)) if (!scripts.includes(x)) add(`an inline script's hash ${x} is not in script-src`);
      if (/unsafe-inline|unsafe-eval/.test(csp)) add('the policy allows unsafe-inline or unsafe-eval');
      if (!dir('default-src').includes("'none'") && !dir('default-src').includes("'self'")) add('default-src is not limited');
      for (const d of ['frame-ancestors', 'object-src', 'base-uri', 'form-action']) if (dir(d).join(' ') !== "'none'") add(`${d} is not 'none'`);
      if (dir('media-src').join(' ') !== "'self'") add("media-src is not 'self' (a sample's video would not play)");
      if (countsVisits(pages) && !scripts.includes(BEACON_SCRIPT)) add(`the pages say visits are counted, but script-src lacks ${BEACON_SCRIPT} (Cloudflare's counter)`);
    }
    if (h['x-content-type-options'] !== 'nosniff') add('X-Content-Type-Options: nosniff is missing');
    if (h['x-frame-options'] !== 'DENY') add('X-Frame-Options: DENY is missing');
    if (!h['referrer-policy']) add('Referrer-Policy is missing');
    if (!h['permissions-policy']) add('Permissions-Policy is missing');
    if (h['x-robots-tag']) add(`the page is marked ${h['x-robots-tag']} on the site's own address`);
  }
  const robots = [...rules].find(([p]) => /^https:\/\/[^/]*\.workers\.dev\//.test(p))?.[1] ?? [];
  if (!robots.includes('X-Robots-Tag: noindex')) errors.push('the workers.dev address is not marked noindex');
  for (const [p, lines] of rules) {
    if ((p.match(/\*/g) ?? []).length > 1) errors.push(`${p}: Cloudflare allows only one * in a pattern`);
    if (p !== '/samples/:slug/img/*' && lines.some((l) => /unsafe-inline/.test(l))) errors.push(`${p}: allows inline code`);
    if (p !== '/samples/:slug/img/*' && lines.some((l) => /immutable|max-age=31536000/.test(l))) errors.push(`${p}: a year-long cache on a file whose name does not change with its content`);
  }
  return errors;
}

/** Built picture files under the year-long cache whose names carry no content hash. */
export function unhashedPictures(files: string[]): string[] {
  return files.filter((f) => /^samples\/[^/]+\/img\//.test(f) && !/-[A-Za-z0-9_-]{10}-\d+\.(avif|webp|jpeg)$/.test(f));
}

/** The `_redirects` file: a shortened /samples/ link still lands (SPEC section 3, routes). */
export function buildRedirects(): string {
  // 302, not 301: browsers keep a 301 for good, and a real /samples/ page may come later.
  return ['# Made by the build (scripts/kit.ts).', '/samples /#work 302', '/samples/ /#work 302', ''].join('\n');
}

export function checkRedirects(text: string): string[] {
  return ['/samples', '/samples/'].filter((p) => !new RegExp(`^${p} /#work 30[27]$`, 'm').test(text)).map((p) => `${p} does not redirect to /#work`);
}

/** What goes into the public copy of the code (SPEC section 6, Public code): the code, its tests, the content and the
 *  look; never the working notes, the spec with its personal facts, the run notes or the daily check. A list of what
 *  may go, so a new file stays private until it is added here. */
const PUBLIC_DIRS = ['src/', 'scripts/', 'schema/', 'test/', 'e2e/', 'content/', 'fixtures/', 'hosting/'];
const PUBLIC_FILES = ['.gitignore', 'DESIGN.md', 'package.json', 'package-lock.json', 'tsconfig.json', 'eleventy.config.js', 'playwright.config.ts', 'wrangler.jsonc'];
export function publicFiles(tracked: string[]): string[] {
  return tracked.filter((f) => PUBLIC_FILES.includes(f) || PUBLIC_DIRS.some((d) => f.startsWith(d)));
}

/** The made-up values the contact-detail tests plant, allowed only in test files and only exactly these. */
// Written in two halves, so this file's own text passes the scan.
const MADE_UP = new Set([
  'x@y' + '.com',
  'someone@e' + 'xample.com',
  'hi@exam' + 'ple.com',
  '+65 91' + '23 4567',
  '98765' + ' 43210',
  '98765' + '.43210',
  '+6512' + '345678',
  '+6591' + '234567',
  '65123' + '45678',
  '65912' + '34567',
  '98765' + '43210',
]);
const SCAN: [string, RegExp][] = [
  ['key or token', /\b(AKIA[0-9A-Z]{16}|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|sk-(ant-)?[A-Za-z0-9_-]{20,}|xox[bpas]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35})\b/],
  ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ['key or token in a request header', /\bBearer\s+[A-Za-z0-9._~+\/-]{20,}/g],
  ['key or token in a setting', /\b[A-Za-z0-9_]*(token|secret|api_?key|password|passwd)["']?\s*[=:]\s*["'`]?[A-Za-z0-9_\-/+]{16,}/gi],
  ['email address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  // Groups split by spaces or hyphens (or dots after a +), never touching other digits; or a bare Indian mobile
  // (ten digits from 6) or Singapore number (eight digits from 6, 8 or 9) standing alone.
  ['phone number', /(?<![\d.])(\+\d{1,3}[\s-]?)?\(?\d{3,5}\)?[\s-]\d{3,5}([\s-]\d{3,5})?(?![\d.])|\+\d{1,3}(\.\d{2,5}){2,3}(?![\d.])|\+\d{8,}|(?<![\w.#+-])(\+?\d{1,3}-|0)?([6-9]\d{9}|[689]\d{7})(?![\w.])/g],
  ['home folder', /\/Users\/[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+|~\/[A-Za-z.]|\$\{?HOME\}?\/|\b[A-Za-z]:\\\\?Users\\/g],
  ['hours-log line', /^\|\s*\d{4}-\d\d-\d\d\s*\|\s*\d{4}-\d\d-\d\d\s*\|[^|\n]*\|\s*\d+(\.\d+)?\s*\|/m],
];
/** Personal or secret details in one file of the public copy (keys, emails, phone numbers, home folders,
 *  hours-log lines), as "<file>: <what>: <text>". */
export function scanText(file: string, text: string): string[] {
  const out: string[] = [];
  const isTest = file.startsWith('test/') || file.startsWith('e2e/');
  // A drawing's numbers are coordinates, so phone numbers are looked for only in its words; everything else in all of it.
  const words = file.endsWith('.svg') ? [...text.matchAll(/<(text|title|desc|tspan)\b[^>]*>([^<]*)</g)].map((m) => m[2]).join('\n') : text;
  for (const [what, re] of SCAN) {
    const src = what === 'phone number' ? words : text;
    const matches = re.global ? [...src.matchAll(re)] : [src.match(re)].filter(Boolean) as RegExpMatchArray[];
    for (const m of matches) {
      const s = m[0].trim();
      if (what === 'phone number') {
        if (s.replace(/\D/g, '').length < 8) continue;
        if (/^(19|20)\d\d\s?[-–]\s?(19|20)\d\d$/.test(s) || /^\d{4}-\d\d-\d\d/.test(s)) continue; // years, dates
      }
      if (isTest && MADE_UP.has(s)) continue;
      out.push(`${file}: ${what}: ${s.slice(0, 60)}`);
    }
  }
  return out;
}

/** Addresses under our domain that one file of the public copy may not name: any that is not a sample's own demo, www or
 *  a made-up one. A private product's address stays out of the public code (2026-12-28). */
export function strayHosts(file: string, text: string, demos: string[]): string[] {
  return [...text.matchAll(/([a-z0-9-]+)\.hariharanmohan\.com/gi)].map((m) => m[1].toLowerCase())
    .filter((h) => !demos.includes(h) && !/^(www|x|live-app|test-sample|fixture-[a-z]+)$/.test(h))
    .map((h) => `${file}: address that is no sample's demo: ${h}`);
}

export type Target = { slug: string; what: 'demo' | 'code'; url: string };
/** Every listed sample's demo and public code (a sample is listed only when live: scripts/records.ts isLive). */
export function demoTargets(records: any[]): Target[] {
  const live = (r: any) => r.kind === 'sample' && !!r.demo_url && !!r.code_url && !!r.report?.run_date && !(r.blockers?.length);
  return records.filter(live).flatMap((r) => [
    { slug: r.slug, what: 'demo' as const, url: r.demo_url },
    { slug: r.slug, what: 'code' as const, url: r.code_url },
  ]);
}

/** Opens each address; a failure is any answer but 2xx after redirects, or no answer. */
export async function checkUrls(targets: Target[], get: (url: string) => Promise<{ status: number }>): Promise<string[]> {
  // All at once, so slow demos cannot add up past the workflow's time limit.
  const results = await Promise.all(targets.map(async (t) => {
    try {
      const r = await get(t.url);
      return r.status < 200 || r.status > 299 ? `${t.slug} ${t.what} ${t.url}: answered ${r.status}` : '';
    } catch (e) {
      return `${t.slug} ${t.what} ${t.url}: ${(e as Error).message}`;
    }
  }));
  return results.filter(Boolean);
}

/** One GET with a 20-second limit, following redirects; a second try after 30 seconds before calling it down. */
export async function fetchWithRetry(url: string): Promise<{ status: number }> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, Number(process.env.DEMO_CHECK_RETRY_MS ?? 30_000)));
    try {
      const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(20_000), headers: { 'user-agent': 'hariharanmohan.com daily link check' } });
      if (r.ok) return { status: r.status };
      last = { status: r.status };
    } catch (e) { last = e; }
  }
  if (last instanceof Error) throw last;
  return last as { status: number };
}

/** A hash of every file in a build folder (paths and bytes), so the deploy can prove it sends what the release
 *  check built (audit, 2026-12-16). */
export function distHash(dir: string): string {
  const walk = (d: string): string[] => readdirSync(d).sort().flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const h = createHash('sha256');
  for (const f of walk(dir)) h.update(`${f.slice(dir.length + 1)}\0${createHash('sha256').update(readFileSync(f)).digest('hex')}\n`);
  return h.digest('hex');
}

/** The daily check's workflow: daily off the hour (GitHub: runs at the start of every hour can be delayed or dropped),
 *  every action pinned to a full commit, read-only, and it runs the daily check. */
export function checkWorkflow(yml: string): string[] {
  const errors: string[] = [];
  const cron = yml.match(/cron:\s*'([^']+)'/)?.[1];
  if (!cron) errors.push('no daily schedule');
  else if (cron.split(/\s+/)[0] === '0' || cron.split(/\s+/)[0] === '*') errors.push(`the schedule "${cron}" runs on the hour`);
  else if (!/^\d+$/.test(cron.split(/\s+/)[1] ?? '') || cron.split(/\s+/).slice(2).join(' ') !== '* * *') errors.push(`the schedule "${cron}" is not once daily`);
  for (const m of yml.matchAll(/uses:\s*(\S+)/g)) if (!/@[0-9a-f]{40}$/.test(m[1])) errors.push(`${m[1]} is not pinned to a full commit`);
  if (!/permissions:\s*\n\s*contents:\s*read\s*\n/.test(yml) || /:\s*write\b/.test(yml)) errors.push('the workflow is not read-only');
  if (!/uses:\s*actions\/checkout@\S+[^\n]*\n\s*with:\s*\n\s*persist-credentials: false/.test(yml)) errors.push('the checkout keeps GitHub\'s token on disk (set persist-credentials: false)');
  if (!/run:\s*node scripts\/demo-check\.ts/.test(yml)) errors.push('the workflow does not run scripts/demo-check.ts');
  return errors;
}

/** wrangler.jsonc: a Worker that serves the built files, with one script for films (SPEC section 6, Hosting), on one custom domain, the apex
 *  (the move off the placeholder, Hari 2026-12-17: "Yes, start the move"); www is not attached: a Cloudflare rule
 *  redirects it to the apex (RELEASE.md). */
export function checkWrangler(jsonc: string): string[] {
  const c = JSON.parse(jsonc.replace(/^\s*\/\/.*$/gm, ''));
  const errors: string[] = [];
  // One script, for films only (Hari, 2026-12-25: "Add the film fix too"). A wider pattern would send pages through it,
  // and count them toward the account's free script runs a day.
  if (c.main !== 'hosting/films.ts') errors.push('main is not hosting/films.ts, the one script the site runs');
  if (JSON.stringify(c.assets?.run_worker_first) !== '["/samples/*/video/*.mp4"]') errors.push('run_worker_first is not exactly the films, "/samples/*/video/*.mp4"');
  if (c.assets?.binding !== 'ASSETS') errors.push('assets.binding is not "ASSETS", which the film script reads files through');
  if (c.assets?.directory !== './dist-release') errors.push('assets.directory is not ./dist-release (the copy only the release check writes)');
  if (c.assets?.not_found_handling !== '404-page') errors.push('not_found_handling is not "404-page"');
  if (c.assets?.html_handling !== 'auto-trailing-slash') errors.push('html_handling is not "auto-trailing-slash"');
  if (c.route) errors.push('a "route" is set: the domain is attached only through "routes" as a custom domain');
  const r = c.routes;
  if (!Array.isArray(r) || r.length !== 1 || r[0]?.pattern !== 'hariharanmohan.com' || r[0]?.custom_domain !== true || Object.keys(r[0]).length !== 2)
    errors.push('routes is not exactly one custom domain, hariharanmohan.com (www redirects to it by a Cloudflare rule)');
  if (c.send_metrics !== false) errors.push('send_metrics is not false');
  if (c.workers_dev !== false) errors.push('workers_dev is not false: the workers.dev address stays off after the move');
  // Version URLs follow workers_dev only when first set; false here keeps them off after the move (Cloudflare docs).
  if (c.preview_urls !== false) errors.push('preview_urls is not false');
  return errors;
}

/** The launch build (INTERVIEW batches 4 and 5): every page says visits are counted and links the public code as
 *  "How this site is built". It loads no counter of its own: Cloudflare adds its counter at the edge, and a tag of
 *  ours would be read first and send the visits to Cloudflare's central address, which refuses them (analytics test,
 *  2026-12-18). */
export function checkLaunch(pages: Record<string, string>, env: { code: string }): string[] {
  const errors: string[] = [];
  for (const [file, html] of Object.entries(pages)) {
    if (/data-cf-beacon|cloudflareinsights\.com/i.test(html)) errors.push(`${file}: the page loads its own counter (Cloudflare adds its own; ours would stop visits being counted)`);
    if (!html.includes('Visits are counted by Cloudflare Web Analytics, without cookies.')) errors.push(`${file}: no privacy line in the footer`);
    if (!html.includes(`href="${env.code}">How this site is built</a>`)) errors.push(`${file}: no "How this site is built" link to the public code`);
  }
  return errors;
}

/** Text a PNG carries besides its pixels: text chunks (author, software, XMP) and any readable words in its Exif.
 *  A screenshot's Exif with only its size and colour space passes. */
export function pngMetadata(png: Buffer): string[] {
  const out: string[] = [];
  for (let i = 8; i + 8 <= png.length; ) {
    const n = png.readUInt32BE(i);
    const type = png.toString('latin1', i + 4, i + 8);
    const data = png.subarray(i + 8, i + 8 + n);
    if (['tEXt', 'iTXt', 'zTXt'].includes(type)) out.push(`${type} chunk: ${data.toString('latin1').replace(/\0/g, ' ').slice(0, 60)}`);
    if (type === 'eXIf') for (const m of data.toString('latin1').matchAll(/[ -~]{4,}/g)) out.push(`Exif text: ${m[0].slice(0, 60)}`);
    i += 12 + n;
  }
  return out;
}

/** The headers Cloudflare sends for one address from a `_headers` file (Workers static assets docs, read
 *  2026-12-16): every matching rule applies in file order; a header set twice is joined with ", "; "! Name" removes
 *  what earlier rules added. Patterns: ":name" is one path part, "*" anything. Names come back in lower case. */
export function headersFor(file: string, address: string): Record<string, string> {
  const out: Record<string, string> = {};
  let on = false;
  for (const line of file.split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      const p = line.trim();
      const re = new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/:[A-Za-z]\w*/g, '[^/.]+').replace(/\*/g, '.*')}$`);
      on = p.startsWith('/') ? re.test(address.replace(/^https?:\/\/[^/]+/, '')) : re.test(address);
      continue;
    }
    if (!on) continue;
    const t = line.trim();
    if (t.startsWith('! ')) { delete out[t.slice(2).trim().toLowerCase()]; continue; }
    const i = t.indexOf(':');
    const name = t.slice(0, i).trim().toLowerCase();
    const value = t.slice(i + 1).trim();
    out[name] = out[name] ? `${out[name]}, ${value}` : value;
  }
  return out;
}
