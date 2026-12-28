// Makes the public copy of the site's code (SPEC.md section 6, Public code; Hari, 2026-12-16: "Yes, public at
// launch"): the allowed files (scripts/kit.ts publicFiles) as committed at HEAD, so nothing uncommitted can leak, plus
// a public README, then a scan for keys, emails, phone numbers, home folders and hours-log lines. No history goes.
// Usage: node scripts/public-copy.ts <new or empty folder>. Exits 1 on any scan finding. It never pushes anything:
// the public repo, its name and the first push each wait for Hari's yes (RELEASE.md).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pngMetadata, publicFiles, scanText, strayHosts } from './kit.ts';

const dest = process.argv[2];
if (!dest) { console.error('Usage: node scripts/public-copy.ts <new or empty folder>'); process.exit(1); }
if (existsSync(dest) && readdirSync(dest).length) { console.error(`${dest} is not empty; give a new or empty folder.`); process.exit(1); }
mkdirSync(dest, { recursive: true });

const tracked = execFileSync('git', ['ls-tree', '-r', '--name-only', 'HEAD'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const files = publicFiles(tracked);
// git archive writes the committed bytes of exactly these files.
execFileSync('sh', ['-c', `git archive --format=tar HEAD -- "$@" | tar -x -C "${dest}"`, 'sh', ...files]);
copyFileSync('scripts/public/README.md', join(dest, 'README.md'));

const wordsDir = join(dest, 'content/words');
const demos = readdirSync(wordsDir).map((f) => JSON.parse(readFileSync(join(wordsDir, f), 'utf8')).demo_url).filter(Boolean).map((u: string) => new URL(u).hostname.split('.')[0]);
const BINARY = /\.(png|jpe?g|avif|webp|gif|woff2?|ico|mp4|webm)$/i;
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const findings = walk(dest).flatMap((f) => {
  const rel = f.slice(dest.length + 1);
  if (/\.png$/i.test(f)) return pngMetadata(readFileSync(f)).map((m) => `${rel}: ${m}`);
  if (BINARY.test(f)) return [];
  const text = readFileSync(f, 'utf8');
  return [...scanText(rel, text), ...strayHosts(rel, text, demos)];
});
console.log(`copied ${files.length + 1} files to ${dest}`);
if (findings.length) { console.error(`scan: ${findings.length} problem(s):\n- ${findings.join('\n- ')}`); process.exit(1); }
console.log('scan: no problems');
