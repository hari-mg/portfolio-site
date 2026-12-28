// Batch 4, the release kit (SPEC.md section 13 row 4, section 6 Headers and Public code, section 9 rows I and N).
// Decision each feeds: whether the kit is ready for the first release once sample 1 is live and Hari says yes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHeaders, buildRedirects, checkHeaders, checkRedirects, inlineScriptHashes, publicFiles, scanText, strayHosts, demoTargets, checkUrls, unhashedPictures, checkWorkflow, checkWrangler, checkFilms, filmPieces, checkLaunch, distHash, pngMetadata, headersFor } from '../scripts/kit.ts';
import { readFileSync } from 'node:fs';
import { PIECE, pieceAt } from '../hosting/pieces.ts';

const THEME = '<script>(function(){document.documentElement.dataset.theme="light"})()</script>';
const page = (extra = '') => `<!DOCTYPE html><html><head>${THEME}<script src="/assets/site.js" defer></script></head><body>x${extra}</body></html>`;
// A release page says visits are counted; Cloudflare adds its own counter at the edge (2026-12-18 analytics test).
const COUNTED = '<footer><p class="fine">Visits are counted by Cloudflare Web Analytics, without cookies.</p></footer>';

test('inline script hashes: one sha256 per distinct inline script, none for external scripts', () => {
  const h = inlineScriptHashes([page(), page()]);
  assert.equal(h.length, 1);
  assert.match(h[0], /^'sha256-[A-Za-z0-9+/]+=*'$/);
  assert.deepEqual(inlineScriptHashes(['<script src="/x.js"></script>']), []);
});

test('headers: the policy built from the pages passes its own check, with and without counted visits', () => {
  for (const pages of [[page()], [page(COUNTED)]]) {
    assert.deepEqual(checkHeaders(buildHeaders(pages), pages), []);
  }
});

test('headers: pages that count visits allow Cloudflare\'s counter script, which reports to the site itself', () => {
  const csp = (pages: string[]) => buildHeaders(pages).match(/Content-Security-Policy: ([^\n]*)/)![1];
  assert.match(csp([page(COUNTED)]), /script-src [^;]* https:\/\/static\.cloudflareinsights\.com/);
  assert.match(csp([page(COUNTED)]), /connect-src 'self';/);
  assert.doesNotMatch(csp([page()]), /cloudflareinsights/);
});

test('headers: the check fails a policy that misses the theme script, the beacon, a header, or allows inline scripts', () => {
  const pages = [page(COUNTED)];
  const good = buildHeaders(pages);
  const cases: [string, RegExp][] = [
    [good.replace(/'sha256-[^']+'/, "'sha256-AAAA'"), /inline script/],
    [good.replace(/ https:\/\/static\.cloudflareinsights\.com/, ''), /static\.cloudflareinsights\.com/],
    [good.replace(/\n\s*X-Content-Type-Options: nosniff/, ''), /X-Content-Type-Options/],
    [good.replace(/\n\s*Referrer-Policy: [^\n]*/, ''), /Referrer-Policy/],
    [good.replace(/\n\s*Permissions-Policy: [^\n]*/, ''), /Permissions-Policy/],
    [good.replace("frame-ancestors 'none'", "frame-ancestors *"), /frame-ancestors/],
    [good.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'"), /unsafe-inline/],
    [good.replace(/Content-Security-Policy: [^\n]*/, ''), /Content-Security-Policy/],
    // Audit, 2026-12-16: each of these passed the check before.
    [good.replace(/\n\s*X-Frame-Options: DENY/, ''), /X-Frame-Options/],
    [good.replace("object-src 'none'", "object-src *"), /object-src/],
    [good.replace("base-uri 'none'", "base-uri *"), /base-uri/],
    [good.replace("form-action 'none'", "form-action *"), /form-action/],
    [good.replace("; media-src 'self'", ''), /media-src/],
    [good.replace(/X-Robots-Tag: noindex/, 'X-Robots-Tag: all'), /noindex/],
    [`${good}\n/a/*/b/*\n  X-Test: 1\n`, /one \*/],
  ];
  for (const [bad, why] of cases) assert.match(checkHeaders(bad, pages).join('\n'), why, bad);
  // Recheck, 2026-12-16: a later rule could strip the policy from some pages and pass, since only /* was read.
  const stripped = `${good}\n/samples/:slug/\n  ! Content-Security-Policy\n  ! X-Frame-Options\n`;
  assert.deepEqual(checkHeaders(good, pages, ['/', '/samples/x/']), []);
  assert.match(checkHeaders(stripped, pages, ['/', '/samples/x/']).join('\n'), /\/samples\/x\/: no Content-Security-Policy/);
  assert.match(checkHeaders(stripped, pages, ['/', '/samples/x/']).join('\n'), /\/samples\/x\/: X-Frame-Options/);
  assert.match(checkHeaders(`${good}\n/samples/:slug/\n  Content-Security-Policy: default-src *\n`, pages, ['/samples/x/']).join('\n'), /more than one policy/);
});

test('headers: a year-long cache only on sample pictures, whose names change with their content; fonts 30 days', () => {
  const h = buildHeaders([page()]);
  assert.match(h, /\/samples\/:slug\/img\/\*\n\s*Cache-Control: public, max-age=31536000, immutable/);
  assert.match(h, /\/assets\/fonts\/\*\n\s*Cache-Control: public, max-age=2592000\n/);
  assert.deepEqual(unhashedPictures(['samples/doc-qa/img/citations-BH-Y1CWzXm-640.avif', 'samples/doc-qa/index.html']), []);
  assert.deepEqual(unhashedPictures(['samples/fixture-one/img/hero.svg']), ['samples/fixture-one/img/hero.svg']);
  const bad = `${h}\n/assets/site.css\n  Cache-Control: public, max-age=31536000, immutable\n`;
  assert.match(checkHeaders(bad, [page()]).join('\n'), /site\.css/);
});

test('redirects: /samples/ goes to the samples section; the check notices a missing line', () => {
  const r = buildRedirects();
  assert.deepEqual(checkRedirects(r), []);
  // 302: browsers keep a 301 for good, and a real /samples/ page may come later.
  assert.match(r, /^\/samples\/ \/#work 302$/m);
  assert.match(r, /^\/samples \/#work 302$/m);
  assert.match(checkRedirects('').join('\n'), /\/samples\//);
  assert.match(checkRedirects(r.replace(/^\/samples \/#work 302\n/m, '')).join('\n'), /\/samples does not/);
});

test('public copy: code, content and tests go; working notes, the daily check and anything untracked stay out', () => {
  const tracked = ['BRIEF.md', 'CLAUDE.md', 'HANDOFF.md', 'HANDOFF-history.md', 'INTERVIEW.md', 'SPEC.md', 'RELEASE.md',
    'research/2026-12-16-hosting.md', '.github/workflows/demo-check.yml', 'DESIGN.md', 'package.json', 'package-lock.json',
    'tsconfig.json', 'eleventy.config.js', 'playwright.config.ts', 'wrangler.jsonc', '.gitignore', 'src/index.njk',
    'scripts/kit.ts', 'schema/sample.schema.json', 'test/kit.test.ts', 'e2e/site.spec.ts', 'content/samples/doc-qa/sample.json',
    'fixtures/samples/fixture-one/sample.json', 'hosting/films.ts', 'notes.txt'];
  assert.deepEqual(publicFiles(tracked).sort(), ['.gitignore', 'DESIGN.md', 'content/samples/doc-qa/sample.json', 'e2e/site.spec.ts',
    'eleventy.config.js', 'fixtures/samples/fixture-one/sample.json', 'hosting/films.ts', 'package-lock.json', 'package.json', 'playwright.config.ts',
    'schema/sample.schema.json', 'scripts/kit.ts', 'src/index.njk', 'test/kit.test.ts', 'tsconfig.json', 'wrangler.jsonc']);
});

test('scan: finds keys, emails, phone numbers, home folders and hours-log lines; passes the made-up test values', () => {
  // The planted values are put together at run time, so this file's own text passes the scan of the public copy.
  const j = (...p: string[]) => p.join('');
  const bad: [string, RegExp][] = [
    [`const k = "${j('AK', 'IAABCDEFGHIJKLMNOP')}";`, /key/i],
    [`token: ${j('gh', 'p_abcdefghijklmnopqrstuvwxyz0123456789')}`, /key/i],
    [`x = "${j('sk', '-ant-api03-abcdefghijklmnopqrstuvwx')}"`, /key/i],
    [j('-----BEGIN OPENSSH ', 'PRIVATE KEY-----'), /key/i],
    [j('CLOUDFLARE_API_TOKEN=', 'abcdef0123456789abcdef'), /key/i],
    [`write to ${j('someone.real', '@', 'gmail.com')}`, /email/],
    [`call ${j('+91 98765', ' 43210')}`, /phone/],
    [`see ${j('/Users', '/someone/notes.md')}`, /home folder/],
    [j('| 2027-01-12 | 2027-01-11 | Client A |', ' 3 | Build |'), /hours/],
  ];
  for (const [text, why] of bad) assert.match(scanText('src/x.ts', text).join('\n'), why, text);
  assert.deepEqual(scanText('test/checks.test.ts', "'<p>write to someone@example.com</p>', '<p>call +65 9123 4567</p>'"), []);
  assert.deepEqual(scanText('src/x.ts', 'demo at https://doc-qa.hariharanmohan.com, run 2026-12-15, 432 of 432'), []);
  // Drawing coordinates and decimals are not phone numbers; a number written as text in a drawing still is.
  assert.deepEqual(scanText('fixtures/x/hero.svg', `<svg viewBox="0 0 ${j('1600', ' 1000')}"><rect x="448.00000" width="809.99999"/><text>Sample</text></svg>`), []);
  assert.deepEqual(scanText('src/x.ts', 'const r = 449.99999 + 1600 * 1000;'), []);
  assert.match(scanText('fixtures/x/hero.svg', `<svg><text>call ${j('+91 98765', ' 43210')}</text></svg>`).join('\n'), /phone/);
  // The made-up values pass only in the test files, not in the site's own code.
  assert.match(scanText('src/x.ts', 'call +65 9123 4567').join('\n'), /phone/);
  // Audit, 2026-12-16: each of these was missed before.
  const missed: [string, string, RegExp][] = [
    ['src/x.ts', `mobile ${j('98765', '43210')}`, /phone/],
    ['src/x.ts', `mobile ${j('9123', '4567')}`, /phone/],
    ['src/x.ts', `call ${j('+91.98765', '.43210')}`, /phone/],
    ['test/other.test.ts', `call ${j('+65 8765', ' 4321')}`, /phone/],
    ['fixtures/x/a.svg', `<svg><image href="${j('/Users', '/someone/a.png')}"/></svg>`, /home folder/],
    ['fixtures/x/a.svg', `<svg><!-- ${j('someone.real', '@', 'gmail.com')} --></svg>`, /email/],
    ['src/x.ts', `const apiKey = "${j('abcdefghij', 'klmnopqrstuvwxyz0123456789ABCD')}";`, /key/],
    ['src/x.ts', `see ${j('~', '/Personal plan/HANDOFF.md')}`, /home folder/],
    // Recheck, 2026-12-16: each of these was missed before.
    ['src/x.ts', `call ${j('+91-98765', '43210')}`, /phone/],
    ['src/x.ts', `call ${j('91-98765', '43210')}`, /phone/],
    ['src/x.ts', `call ${j('098765', '43210')}`, /phone/],
    ['src/x.ts', `Authorization: ${j('Bearer abcdefghij', 'klmnopqrstuvwxyz0123456789ABCD')}`, /key/],
    ['src/x.ts', `see ${j('$HO', 'ME/notes')}`, /home folder/],
    ['src/x.ts', `see ${j('C:', '\\Users\\someone\\x')}`, /home folder/],
  ];
  for (const [file, text, why] of missed) assert.match(scanText(file, text).join('\n'), why, text);
  // Still passing: numbers in code, a lock file's hashes, a short token in a test.
  assert.deepEqual(scanText('src/x.ts', 'const ms = 1765432100123; const w = 1600; version 4.173.1'), []);
  assert.deepEqual(scanText('test/x.test.ts', "const token = 'tok123';"), []);
});

test('public copy: the only addresses of ours it names are the samples\' demos, www and made-up ones', () => {
  const at = (h: string) => `see https://${h}.hariharan` + 'mohan.com/';
  assert.deepEqual(strayHosts('src/x.ts', [at('doc-qa'), at('www'), at('fixture-one'), 'https://hariharanmohan.com/#work'].join(' '), ['doc-qa']), []);
  assert.match(strayHosts('test/x.test.ts', at('house-app'), ['doc-qa']).join('\n'), /test\/x\.test\.ts: .*house-app/);
  assert.equal(strayHosts('src/x.ts', at('Doc-QA') + at('lead-to-crm'), ['doc-qa']).length, 1);
});

test('daily check: only listed samples, both their demo and their code; failures named', async () => {
  const live = { kind: 'sample', slug: 'doc-qa', demo_url: 'https://doc-qa.example/', code_url: 'https://github.com/x/doc-qa', report: { run_date: '2026-12-15' } };
  const notLive = { kind: 'sample', slug: 'lead-to-crm', report: { run_date: '2026-12-15' } };
  assert.deepEqual(demoTargets([live, notLive]), [
    { slug: 'doc-qa', what: 'demo', url: 'https://doc-qa.example/' },
    { slug: 'doc-qa', what: 'code', url: 'https://github.com/x/doc-qa' },
  ]);
  const ok = async () => ({ status: 200 });
  assert.deepEqual(await checkUrls(demoTargets([live]), ok), []);
  const down = async (u: string) => (u.includes('github') ? { status: 200 } : { status: 503 });
  assert.match((await checkUrls(demoTargets([live]), down)).join('\n'), /doc-qa demo .*503/);
  const err = async () => { throw new Error('timeout'); };
  assert.match((await checkUrls(demoTargets([live]), err)).join('\n'), /timeout/);
  // All at once, so a few slow demos cannot outlast the workflow's time limit (audit, 2026-12-16).
  const slow = async () => { await new Promise((r) => setTimeout(r, 100)); return { status: 200 }; };
  const many = Array.from({ length: 8 }, (_, i) => ({ slug: `s${i}`, what: 'demo' as const, url: `https://s${i}.example/` }));
  const t0 = Date.now();
  assert.deepEqual(await checkUrls(many, slow), []);
  assert.ok(Date.now() - t0 < 400, `took ${Date.now() - t0} ms`);
});

// Skipped in the public copy, which has no history and no workflow file (audit, 2026-12-16).
const inRepo = (await import('node:fs')).existsSync('.git');
const hasWorkflow = (await import('node:fs')).existsSync('.github/workflows/demo-check.yml');

test('public copy, run for real: only the allowed files from the last commit, a README, and the scan finds nothing', { skip: !inRepo && 'no git history here' }, async () => {
  const { mkdtempSync, existsSync, readdirSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const dest = join(mkdtempSync(join(tmpdir(), 'site-public-')), 'copy');
  const out = execFileSync('node', ['scripts/public-copy.ts', dest], { encoding: 'utf8' });
  assert.match(out, /scan: no problems/);
  for (const f of ['package.json', 'README.md', 'src/index.njk', 'scripts/check.ts', 'DESIGN.md']) assert.ok(existsSync(join(dest, f)), f);
  for (const f of ['BRIEF.md', 'CLAUDE.md', 'HANDOFF.md', 'INTERVIEW.md', 'SPEC.md', 'research', '.github', 'node_modules', '.git']) assert.ok(!existsSync(join(dest, f)), f);
  // A folder that is not empty is refused, so a copy never mixes with older files.
  assert.throws(() => execFileSync('node', ['scripts/public-copy.ts', dest], { stdio: 'pipe' }));
  assert.ok(readdirSync(dest).length > 5);
});

test('daily check, run for real: exit 0 when every listed demo and code answers, 1 naming the one that does not', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const { createServer } = await import('node:http');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const server = createServer((req, res) => { res.statusCode = req.url?.startsWith('/down') ? 503 : 200; res.end('x'); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as any).port;
  const root = mkdtempSync(join(tmpdir(), 'site-demo-check-'));
  const write = (slug: string, demo: string) => {
    mkdirSync(join(root, slug), { recursive: true });
    writeFileSync(join(root, slug, 'sample.json'), JSON.stringify({ kind: 'sample', slug, demo_url: `http://127.0.0.1:${port}${demo}`, code_url: `http://127.0.0.1:${port}/code`, report: { run_date: '2026-12-15' } }));
  };
  const exec = promisify(execFile);
  // The second try waits 30 seconds in real runs; 10 ms here.
  const run = (cmd: string, args: string[]) => exec(cmd, args, { env: { ...process.env, DEMO_CHECK_RETRY_MS: '10' } });
  try {
    write('one', '/ok');
    const good = await run('node', ['scripts/demo-check.ts', root]);
    assert.match(good.stdout, /2 of 2 answered/);
    write('two', '/down');
    await assert.rejects(run('node', ['scripts/demo-check.ts', root]), (e: any) => e.code === 1 && /two demo .*503/.test(e.stderr));
    const empty = mkdtempSync(join(tmpdir(), 'site-demo-none-'));
    assert.match((await run('node', ['scripts/demo-check.ts', empty])).stdout, /no listed sample/);
  } finally {
    server.close();
  }
});

test('workflow: daily, off the hour, actions pinned to a commit, read-only, runs the daily check; the check notices each slip', { skip: !hasWorkflow && 'no workflow file here' }, async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync('.github/workflows/demo-check.yml', 'utf8');
  assert.deepEqual(checkWorkflow(text), []);
  assert.match(checkWorkflow(text.replace("'37 3 * * *'", "'0 3 * * *'")).join('\n'), /hour/);
  assert.match(checkWorkflow(text.replace("'37 3 * * *'", "'37 * * * *'")).join('\n'), /daily/);
  // Recheck, 2026-12-16: weekly and yearly passed as daily; the checkout kept GitHub's token on disk.
  assert.match(checkWorkflow(text.replace("'37 3 * * *'", "'37 3 * * 1'")).join('\n'), /daily/);
  assert.match(checkWorkflow(text.replace("'37 3 * * *'", "'37 3 1 1 *'")).join('\n'), /daily/);
  assert.match(checkWorkflow(text.replace(/\n\s*with:\s*\n\s*persist-credentials: false/, '')).join('\n'), /persist-credentials/);
  assert.match(checkWorkflow(text.replace(/@3d3c42e5aac5ba805825da76410c181273ba90b1/, '@v7')).join('\n'), /pinned/);
  assert.match(checkWorkflow(text.replace('contents: read', 'contents: write')).join('\n'), /read/);
  assert.match(checkWorkflow(text.replace('node scripts/demo-check.ts', 'echo ok')).join('\n'), /demo-check/);
});

test('wrangler.jsonc: static files from dist-release only (the copy the release check made),  the 404 page, trailing slashes as built, the apex as its one custom domain', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync('wrangler.jsonc', 'utf8');
  assert.deepEqual(checkWrangler(text), []);
  assert.match(checkWrangler(text.replace('"404-page"', '"none"')).join('\n'), /404/);
  // Recheck, 2026-12-16: deploying dist/ let a rebuild after the check go out; only the release check writes dist-release/.
  assert.match(checkWrangler(text.replace('"./dist-release"', '"./dist"')).join('\n'), /dist-release/);
  assert.match(checkWrangler(text.replace('"preview_urls": false', '"preview_urls": true')).join('\n'), /preview_urls/);
  // One script, for films only (Hari, 2026-12-25: "Add the film fix too"): never another one, never for the pages.
  assert.match(checkWrangler(text.replace('"hosting/films.ts"', '"src/index.ts"')).join('\n'), /script/);
  assert.match(checkWrangler(text.replace('"main": "hosting/films.ts",', '')).join('\n'), /script/);
  for (const wide of ['true', '["/*"]', '["/samples/*"]', '["/samples/*/video/*.mp4", "/"]'])
    assert.match(checkWrangler(text.replace('["/samples/*/video/*.mp4"]', wide)).join('\n'), /run_worker_first/, wide);
  assert.match(checkWrangler(text.replace('"binding": "ASSETS",', '')).join('\n'), /binding/);
  // The move off the placeholder (Hari, 2026-12-17: "Yes, start the move"): the apex only, as a custom domain; www is
  // not attached, a Cloudflare rule redirects it to the apex (RELEASE.md, the first release, step 5).
  const routes = '"routes": [{ "pattern": "hariharanmohan.com", "custom_domain": true }]';
  assert.ok(text.includes(routes), 'the apex is attached as the one custom domain');
  assert.match(checkWrangler(text.replace(routes + ',', '')).join('\n'), /domain/);
  assert.match(checkWrangler(text.replace('"custom_domain": true', '"custom_domain": false')).join('\n'), /domain/);
  assert.match(checkWrangler(text.replace('"custom_domain": true }', '"custom_domain": true }, { "pattern": "www.hariharanmohan.com", "custom_domain": true }')).join('\n'), /domain/);
  assert.match(checkWrangler(text.replace('"hariharanmohan.com"', '"hariharanmohan.com/*"')).join('\n'), /domain/);
  assert.match(checkWrangler(text.replace('{', '{ "route": "hariharanmohan.com/*",')).join('\n'), /domain/);
  // After the move the workers.dev address is off (Hari, 2026-12-18: "Yes, switch it off"; RELEASE.md, the first release, step 7).
  assert.ok(text.includes('"workers_dev": false'), 'the workers.dev address is off');
  assert.match(checkWrangler(text.replace('"workers_dev": false', '"workers_dev": true')).join('\n'), /workers_dev/);
  assert.match(checkWrangler(text.replace('"workers_dev": false,', '')).join('\n'), /workers_dev/);
});

test('launch build: every page says visits are counted and links the code, and loads no counter of its own', () => {
  const code = 'https://github.com/hari-mg/hariharanmohan.com';
  const foot = (extra = '') =>
    `<footer><p class="fine">Visits are counted by Cloudflare Web Analytics, without cookies.</p><p class="fine"><a class="link" href="${code}">How this site is built</a></p></footer>${extra}`;
  const env = { code };
  assert.deepEqual(checkLaunch({ 'index.html': foot() }, env), []);
  assert.match(checkLaunch({ 'index.html': foot().replace('Visits are counted', 'Visits') }, env).join('\n'), /privacy/);
  assert.match(checkLaunch({ 'index.html': foot().replace(code, 'https://github.com/x/y') }, env).join('\n'), /code/);
  // Our own tag would be read first and steer Cloudflare's counter to its central address, which refuses the visits.
  for (const own of [`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "abc"}'></script>`, `<div data-cf-beacon='{"token": "abc"}'></div>`])
    assert.match(checkLaunch({ 'index.html': foot(own) }, env).join('\n'), /own counter/, own);
});

test('the deploy sends what the release check built: a hash of the build folder, changed by any file', async () => {
  const { mkdtempSync, mkdirSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const d = mkdtempSync(join(tmpdir(), 'site-dist-'));
  mkdirSync(join(d, 'a'));
  writeFileSync(join(d, 'index.html'), 'x');
  writeFileSync(join(d, 'a', 'b.txt'), 'y');
  const h = distHash(d);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(distHash(d), h);
  writeFileSync(join(d, 'a', 'b.txt'), 'z');
  assert.notEqual(distHash(d), h);
  writeFileSync(join(d, 'a', 'b.txt'), 'y');
  writeFileSync(join(d, 'new.txt'), '');
  assert.notEqual(distHash(d), h);
  // The check run just before the deploy: passes on the same build, stops on a changed one or a proof without a hash.
  const { execFileSync } = await import('node:child_process');
  const proof = join(mkdtempSync(join(tmpdir(), 'site-proof-')), 'proof.json');
  writeFileSync(proof, JSON.stringify({ head: 'abc', at: '', dist: distHash(d) }));
  assert.match(execFileSync('node', ['scripts/verify-dist.ts', proof, d], { encoding: 'utf8' }), /matches/);
  writeFileSync(join(d, 'index.html'), 'rebuilt');
  assert.throws(() => execFileSync('node', ['scripts/verify-dist.ts', proof, d], { stdio: 'pipe' }));
  writeFileSync(proof, JSON.stringify({ head: 'abc', at: '' }));
  assert.throws(() => execFileSync('node', ['scripts/verify-dist.ts', proof, d], { stdio: 'pipe' }));
});

test('pictures: a PNG with text metadata (author, software, a path) fails the copy; size and colour Exif pass', () => {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);
  };
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = (...c: Buffer[]) => Buffer.concat([sig, chunk('IHDR', Buffer.alloc(13)), ...c, chunk('IEND', Buffer.alloc(0))]);
  assert.deepEqual(pngMetadata(png()), []);
  assert.deepEqual(pngMetadata(png(chunk('eXIf', Buffer.from([0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1])))), []);
  assert.match(pngMetadata(png(chunk('tEXt', Buffer.from('Author\0Someone')))).join('\n'), /tEXt/);
  assert.match(pngMetadata(png(chunk('iTXt', Buffer.from('XML:com.adobe.xmp\0\0\0\0\0<x/>')))).join('\n'), /iTXt/);
  assert.match(pngMetadata(png(chunk('eXIf', Buffer.from('MM\0*\0\0\0\x08 Owner Name Here')))).join('\n'), /Owner Name/);
});

test('headers per address, read the way Cloudflare reads _headers: every matching rule in order, joined, "!" removes', () => {
  const file = ['/*', '  A: 1', '  B: x', '/samples/:slug/img/*', '  ! A', '  A: 2', '  B: y', 'https://:v.:s.workers.dev/*', '  R: noindex'].join('\n');
  assert.deepEqual(headersFor(file, '/'), { a: '1', b: 'x' });
  assert.deepEqual(headersFor(file, '/samples/doc-qa/img/x-640.avif'), { a: '2', b: 'x, y' });
  assert.deepEqual(headersFor(file, '/samples/doc-qa/'), { a: '1', b: 'x' });
  assert.deepEqual(headersFor(file, 'https://site.acct.workers.dev/'), { a: '1', b: 'x', r: 'noindex' });
});

test('pictures opened full size: their own policy lets the browser style its picture viewer and still allows no script', () => {
  const h = buildHeaders([page()]);
  const pic = headersFor(h, '/samples/doc-qa/img/x-BH-Y1CWzXm-640.avif')['content-security-policy'];
  assert.match(pic, /style-src 'unsafe-inline'/);
  assert.doesNotMatch(pic, /script-src/);
  assert.match(pic, /default-src 'none'/);
  assert.equal(pic.split(',').length, 1, 'one policy, not the page policy joined to it');
  assert.doesNotMatch(headersFor(h, '/')['content-security-policy'], /unsafe-inline/);
  const scripted = h.replace(/(\/samples\/:slug\/img\/\*\n(?:.*\n)*?\s*Content-Security-Policy: )/, "$1script-src 'self'; ");
  assert.match(checkHeaders(scripted, [page()]).join('\n'), /picture/);
});

test('the daily check lists the same samples the site lists (its own copy of the live rule, so it needs no packages); a case study has no demo or code to open', async () => {
  const { isLive } = await import('../scripts/records.ts');
  const { readdirSync, readFileSync, existsSync } = await import('node:fs');
  const { join } = await import('node:path');
  const records = ['fixtures/samples', 'content/samples'].flatMap((root) => readdirSync(root)
    .map((d) => join(root, d, 'sample.json')).filter((f) => existsSync(f)).map((f) => JSON.parse(readFileSync(f, 'utf8'))));
  const variants = records.flatMap((r) => [r, { ...r, blockers: ['x'] }, { ...r, demo_url: '' }, { ...r, report: undefined }, { ...r, kind: 'case' }]);
  for (const r of variants) assert.equal(demoTargets([r]).length > 0, r.kind === 'sample' && isLive(r), `${r.slug} ${JSON.stringify({ b: r.blockers, d: r.demo_url, k: r.kind })}`);
  assert.ok(variants.some((r) => isLive(r)) && variants.some((r) => !isLive(r)));
});

test('public README: its browser install command puts the browsers where the tests look for them', async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const readme = readFileSync(existsSync('scripts/public/README.md') ? 'scripts/public/README.md' : 'README.md', 'utf8');
  const e2e: string = JSON.parse(readFileSync('package.json', 'utf8')).scripts['test:e2e'];
  const where = e2e.match(/PLAYWRIGHT_BROWSERS_PATH=(\S+)/)?.[1];
  const install = readme.split('\n').find((l) => /npx playwright install/.test(l));
  assert.ok(install, 'README gives no browser install command');
  if (where) assert.match(install!, new RegExp(`^PLAYWRIGHT_BROWSERS_PATH=${where} npx playwright install`), `README must install with PLAYWRIGHT_BROWSERS_PATH=${where}`);
  else assert.doesNotMatch(install!, /PLAYWRIGHT_BROWSERS_PATH/);
});

test('public files name no freelance platform and not the Freelance folder (Hari, 2026-12-16: "Yes, reword")', { skip: !inRepo && 'no git history here' }, async () => {
  const { readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const tracked = execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  const BINARY = /\.(png|jpe?g|avif|webp|gif|woff2?|ico|mp4|webm)$/i;
  const found: string[] = [];
  for (const f of publicFiles(tracked)) {
    // Tests plant these names as text the site must refuse; package-lock.json holds only package data.
    if (f.startsWith('test/') || f === 'package-lock.json' || BINARY.test(f)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (/^const PLATFORMS = /.test(line)) return; // the list of names the site must never show
      if (/\b(upwork|contra|fiverr|toptal)\b/i.test(line) || /\bFreelance\b(?! website)/.test(line) || /'Freelance'/.test(line)) found.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(found, []);
});

test('licence: none granted (Hari, 2026-12-16: "No licence"); the README says so and what readers may do; the font keeps its own', { skip: !inRepo && 'no git history here' }, async () => {
  const { existsSync, readFileSync } = await import('node:fs');
  const { execFileSync } = await import('node:child_process');
  const readme = readFileSync('scripts/public/README.md', 'utf8');
  assert.match(readme, /All rights reserved/);
  assert.match(readme, /read the code and run it/);
  assert.match(readme, /SIL Open Font License \(`src\/assets\/fonts\/OFL\.txt`\)/);
  const pub = publicFiles(execFileSync('git', ['ls-files'], { encoding: 'utf8' }).split('\n').filter(Boolean));
  assert.deepEqual(pub.filter((f) => /^(LICEN[CS]E|COPYING)/i.test(f)), []);
  assert.ok(pub.includes('src/assets/fonts/OFL.txt') && pub.includes('src/assets/fonts/onest-latin-var.woff2'));
  assert.match(readFileSync('src/assets/fonts/OFL.txt', 'utf8'), /SIL OPEN FONT LICENSE Version 1\.1/i);
  assert.equal(JSON.parse(readFileSync('package.json', 'utf8')).license, 'UNLICENSED');
  assert.equal(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages[''].license, 'UNLICENSED');
  assert.ok(existsSync('scripts/public/README.md'));
});

test('films: the build writes each film\'s size and pieces where hosting/films.ts reads them; the check notices a wrong or missing one', () => {
  const bytes = Buffer.alloc(2 * PIECE + 34, 'film ');
  const cut = filmPieces('/samples/a/video/f.mp4', bytes);
  assert.deepEqual(cut.map((p) => [p.path, p.bytes.length]), [[pieceAt('/samples/a/video/f.mp4', 0), PIECE], [pieceAt('/samples/a/video/f.mp4', 1), PIECE], [pieceAt('/samples/a/video/f.mp4', 2), 34]]);
  assert.equal(filmPieces('/f.mp4', bytes.subarray(0, 2 * PIECE)).length, 2, 'no empty piece after an even cut');
  const film = { path: '/samples/a/video/f.mp4', bytes, pieces: cut };
  const h = buildHeaders([page()], [{ path: film.path, size: bytes.length }]);
  assert.equal(headersFor(h, film.path)['x-film-size'], String(bytes.length));
  assert.equal(headersFor(h, '/samples/a/video/f.vtt')['x-film-size'], undefined);
  assert.equal(headersFor(h, cut[0].path)['x-film-size'], undefined);
  assert.deepEqual(checkHeaders(h, [page()]), []);
  assert.deepEqual(checkFilms(h, [film]), []);
  assert.match(checkFilms(h, [{ ...film, bytes: bytes.subarray(1) }]).join(), /_headers says/);
  assert.match(checkFilms(buildHeaders([page()]), [film]).join(), /no size/);
  assert.match(checkFilms(h, [{ ...film, path: '/samples/a/img/f.mp4' }]).join(), /outside/);
  const changed = Buffer.from(cut[1].bytes); changed[7] ^= 1;
  for (const pieces of [[], cut.slice(0, 2), [...cut, { path: pieceAt(film.path, 3), bytes: Buffer.from('x') }], [cut[0], { ...cut[1], bytes: changed }, cut[2]], [cut[1], cut[0], cut[2]]])
    assert.match(checkFilms(h, [{ ...film, pieces }]).join(), /pieces/);
});

test('release check: the new build is opened on both phones before it is copied for release', () => {
  const s = readFileSync('scripts/release-check.ts', 'utf8');
  const phones = s.indexOf("['scripts/phones.ts', 'dist']");
  assert.ok(phones > 0, 'the phone check is a step of the release check');
  assert.ok(phones < s.indexOf("cpSync('dist'"), 'and runs before the build is copied');
});
