// Release check. The only thing that writes .release-check/passed.json, which the release gate (a local hook kept
// outside this repo) requires before any deploy. Modelled on the samples' own release checks. The proof also holds a
// hash of dist-release/, the copy of the checked build that wrangler sends (wrangler.jsonc); scripts/verify-dist.ts
// checks it just before the deploy. Nothing else writes dist-release/, so a later `npm run all` or build cannot change
// what ships (recheck, 2026-12-16).
// 1. The working tree is clean, so the proof names exactly the commit that passed.
// 2. Every suite: `npm run all` (typecheck, unit tests, fixture, one-sample, release and preview page checks, browser
//    tests), run without the launch settings so the other builds stay as they are tested.
// 3. The launch build into dist/ with SITE_ANALYTICS=1 (the privacy line; Cloudflare adds its counter at the edge) and
//    SITE_CODE_URL (the public repo): the page checks with at least one listed sample, the launch check (privacy line,
//    code link, no counter of our own) and the daily demo check (every listed demo and code answers).
//    Then every page of that build on the Android emulator and the iPhone simulator (scripts/phones.ts, 2026-12-27).
// 4. dist/ is copied to dist-release/, which is what the deploy sends.
// Usage: SITE_CODE_URL=... npm run check:release
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkLaunch, checkUrls, distHash, fetchWithRetry } from './kit.ts';

const out = (cmd: string, args: string[]) => spawnSync(cmd, args, { encoding: 'utf8' }).stdout.trim();
const code = process.env.SITE_CODE_URL ?? '';
const fail = (why: string) => { console.error(`\nRelease check FAILED: ${why}. Nothing may be released.`); process.exit(1); };

rmSync('.release-check', { recursive: true, force: true });
rmSync('dist-release', { recursive: true, force: true });
if (!code) fail('set SITE_CODE_URL: a release carries the code link');
if (!/^https:\/\/github\.com\/hari-mg\/[A-Za-z0-9._-]+$/.test(code)) fail(`SITE_CODE_URL "${code}" is not a github.com/hari-mg repository`);
if (out('git', ['status', '--porcelain'])) fail('commit or stash your changes first; the proof must name a clean commit');
const head = out('git', ['rev-parse', 'HEAD']);

const plain = { ...process.env };
for (const k of ['SITE_ANALYTICS', 'SITE_ANALYTICS_TOKEN', 'SITE_CODE_URL', 'SITE_PREVIEW', 'SITE_FIXTURES', 'SITE_FIXTURE_LIMIT', 'SITE_OUT']) delete plain[k];
const launch = { ...plain, SITE_ANALYTICS: '1', SITE_CODE_URL: code };
const steps: [string, string[], NodeJS.ProcessEnv][] = [
  ['npm', ['run', 'all'], plain],
  ['npx', ['eleventy', '--quiet'], launch],
  ['node', ['scripts/check.ts', 'dist'], launch],
  ['node', ['scripts/demo-check.ts'], plain],
  ['node', ['scripts/phones.ts', 'dist'], { ...plain, PLAYWRIGHT_BROWSERS_PATH: '0' }],
];
for (const [cmd, args, env] of steps) {
  console.log(`\nRelease check: ${cmd} ${args.join(' ')}`);
  if (spawnSync(cmd, args, { stdio: 'inherit', env }).status !== 0) fail(`at ${cmd} ${args.join(' ')}`);
}
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const pages = Object.fromEntries(walk('dist').filter((f) => f.endsWith('.html')).map((f) => [f, readFileSync(f, 'utf8')]));
const launchProblems = checkLaunch(pages, { code });
if (launchProblems.length) fail(`the launch build:\n- ${launchProblems.join('\n- ')}`);
// The site's own public code, which every page links to, must answer too.
const codeProblems = await checkUrls([{ slug: 'site', what: 'code', url: code }], fetchWithRetry);
if (codeProblems.length) fail(codeProblems.join('; '));
if (out('git', ['status', '--porcelain']) || out('git', ['rev-parse', 'HEAD']) !== head) fail('the tree or commit changed while checking; run it again');
// The checked build, copied to the folder only this script writes and wrangler sends.
cpSync('dist', 'dist-release', { recursive: true });
if (distHash('dist-release') !== distHash('dist')) fail('the copy in dist-release/ differs from the checked build');
mkdirSync('.release-check', { recursive: true });
writeFileSync('.release-check/passed.json', JSON.stringify({ head, at: new Date().toISOString(), dist: distHash('dist-release') }, null, 2) + '\n');
console.log(`\nRelease check passed on ${head.slice(0, 7)}. Release commands are open for 12 hours on this commit; dist-release/ is the build to send.`);
