// Run just before the deploy, in the same command (RELEASE.md): stops unless dist-release/ (what wrangler sends) is
// exactly the build the release check made and checked, on the commit it names.
// Usage: node scripts/verify-dist.ts [proof file, default .release-check/passed.json] [build folder, default dist-release]
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { distHash } from './kit.ts';

const proofFile = process.argv[2] ?? '.release-check/passed.json';
const dir = process.argv[3] ?? 'dist-release';
const stop = (why: string) => { console.error(`Not deploying: ${why}`); process.exit(1); };
if (!existsSync(proofFile)) stop('no release check proof; run npm run check:release');
const proof = JSON.parse(readFileSync(proofFile, 'utf8'));
if (!proof.dist) stop('the proof has no build hash; run npm run check:release again');
if (!existsSync(dir) || distHash(dir) !== proof.dist) stop(`${dir}/ is not the build the release check made; run npm run check:release again`);
if (process.argv[2] === undefined) {
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  if (head !== proof.head) stop('the commit changed since the release check');
}
console.log(`${dir}/ matches the release check on ${String(proof.head).slice(0, 7)}`);
