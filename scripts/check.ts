// Runs the page checks (SPEC.md section 8) over a built site. Usage: node scripts/check.ts [dist]
// Reads the same records the build read (SITE_FIXTURES=1 for the fixture build). Exits 1 on any problem.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
import { checkContact, checkDemoLinks, checkFeatures, checkHomeResults, checkLabel, checkNoDemoOrCode, checkTokens, idsOf, linkTargets, textOf } from './checks.ts';
import { FIXTURES, loadRecords, PREVIEW } from './records.ts';
import { checkFilms, checkHeaders, checkRedirects, unhashedPictures } from './kit.ts';

const dist = process.argv[2] ?? 'dist';
// Each folder is checked only as what it is, so a setting left in the shell cannot pass a preview or fixture build
// as the release: dist/ is the release, dist-preview/ the preview, dist-fixtures/ and dist-one/ the fixtures.
const kind = basename(dist);
const wanted = kind === 'dist-preview' ? 'preview' : kind === 'dist-fixtures' || kind === 'dist-one' ? 'fixtures' : 'release';
const have = PREVIEW ? 'preview' : FIXTURES ? 'fixtures' : 'release';
if (wanted !== have) { console.error(`${dist} is checked as ${wanted}, but the settings say ${have} (SITE_PREVIEW or SITE_FIXTURES)`); process.exit(1); }
const allowEmpty = process.argv.includes('--allow-empty');
const problems: string[] = [];
const add = (where: string, list: string[]) => list.forEach((p) => problems.push(`${where}: ${p}`));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(dist);
/** The built file a site path is served from. */
const fileOf = (p: string) => (p.endsWith('/') ? join(dist, p, 'index.html') : join(dist, p));
const pages = files.filter((f) => f.endsWith('.html'));
const { listed } = loadRecords();

// Token test: the site's CSS holds no colour, font or radius of its own; tokens.css holds only DESIGN.md's.
add('assets/site.css', checkTokens(readFileSync(join(dist, 'assets/site.css'), 'utf8')));
const design = readFileSync('DESIGN.md', 'utf8').split('\n---')[0];
for (const m of readFileSync(join(dist, 'assets/tokens.css'), 'utf8').matchAll(/#[0-9A-Fa-f]{6}\b|rgba\([^)]*\)/g))
  if (!design.includes(m[0])) problems.push(`assets/tokens.css: ${m[0]} is not in DESIGN.md`);

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const rel = page.slice(dist.length + 1);
  add(rel, checkContact(html));
  // A preview build shows samples that are not live; it must never be what is released.
  if (wanted !== 'preview' && html.includes('data-preview')) problems.push(`${rel}: carries the preview band, so this is a preview build`);
  add(rel, checkDemoLinks(html));
  // Internal links, assets and every srcset file resolve to a built file; every anchor to an id on its page.
  const { paths, anchors } = linkTargets(html);
  for (const p of paths) if (!existsSync(fileOf(p))) problems.push(`${rel}: broken link ${p}`);
  for (const a of anchors) {
    const target = a.page === '' ? page : fileOf(a.page);
    if (existsSync(target) && !idsOf(readFileSync(target, 'utf8')).includes(a.id)) problems.push(`${rel}: anchor #${a.id} is not on ${a.page || 'this page'}`);
  }
}

// D-63 on the home page.
add('index.html', checkHomeResults(textOf(readFileSync(join(dist, 'index.html'), 'utf8'))));

// Every listed sample has a page with the label and every feature; nothing else is built.
for (const r of listed) {
  const page = join(dist, 'samples', r.slug, 'index.html');
  if (!existsSync(page)) { problems.push(`samples/${r.slug}: no page`); continue; }
  const html = readFileSync(page, 'utf8');
  add(`samples/${r.slug}`, checkLabel(html, r.kind));
  if (r.kind === 'case-study') add(`samples/${r.slug}`, checkNoDemoOrCode(html));
  add(`samples/${r.slug}`, checkFeatures(r, html));
}
const built = existsSync(join(dist, 'samples')) ? readdirSync(join(dist, 'samples')) : [];
for (const slug of built) if (!listed.some((r: any) => r.slug === slug)) problems.push(`samples/${slug}: built but not listed`);

// The release kit (batch 4): the headers and redirects the host serves, made by the build from these pages.
const htmls = pages.map((p) => readFileSync(p, 'utf8'));
// Every page's address, as Cloudflare resolves the rules for it (the 404 page answers any missing address).
const addresses = pages.map((p) => { const r = relative(dist, p).split(sep).join('/'); return r === '404.html' ? '/no-such-page/' : `/${r.replace(/index\.html$/, '')}`; });
if (!existsSync(join(dist, '_headers'))) problems.push('_headers is missing');
else {
  const headers = readFileSync(join(dist, '_headers'), 'utf8');
  add('_headers', checkHeaders(headers, htmls, addresses));
  // The made-up fixtures keep a stand-in for a film beside their pictures.
  if (wanted !== 'fixtures') {
    const at = (f: string) => ({ path: `/${relative(dist, f).split(sep).join('/')}`, bytes: readFileSync(f) });
    add('films', checkFilms(headers, files.filter((f) => f.endsWith('.mp4')).map((f) => ({ ...at(f), pieces: files.filter((p) => p.startsWith(`${f}.parts${sep}`)).sort().map(at) }))));
  }
}
if (!existsSync(join(dist, '_redirects'))) problems.push('_redirects is missing');
else add('_redirects', checkRedirects(readFileSync(join(dist, '_redirects'), 'utf8')));
// Pictures under the year-long cache must change name when they change (fixtures use plain SVG names).
if (wanted !== 'fixtures') add('pictures', unhashedPictures(files.map((f) => f.slice(dist.length + 1))).map((f) => `${f} has no content hash in its name`));

// The one script stays small.
const js = statSync(join(dist, 'assets/site.js')).size;
if (js > 3072) problems.push(`assets/site.js is ${js} bytes; the budget is 3 KB`);

if (listed.length === 0 && !allowEmpty) problems.push('no sample is listed: the site launches with at least one live sample (batch 1)');

if (problems.length) {
  console.error(`${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`checked ${pages.length} pages, ${listed.length} listed pages: no problems`);
