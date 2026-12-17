// The daily check (SPEC.md section 9, rows F and I): opens every listed sample's demo and public code and fails if one
// does not answer, so GitHub emails Hari about the failed run. It reads the committed records only and needs no
// installed packages. Usage: node scripts/demo-check.ts [records folder, default content/samples].
// Also run before each release (RELEASE.md), as SPEC section 8 asks of external links.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkUrls, demoTargets, fetchWithRetry } from './kit.ts';

const root = process.argv[2] ?? 'content/samples';
const records = existsSync(root)
  ? readdirSync(root).map((d) => join(root, d, 'sample.json')).filter(existsSync).map((f) => JSON.parse(readFileSync(f, 'utf8')))
  : [];
const targets = demoTargets(records);
if (!targets.length) { console.log('no listed sample: nothing to open'); process.exit(0); }

const failed = await checkUrls(targets, fetchWithRetry);
if (failed.length) {
  console.error(`${failed.length} of ${targets.length} did not answer:\n- ${failed.join('\n- ')}\nFix it with the sample's session, or unlist the sample until it works.`);
  process.exit(1);
}
console.log(`${targets.length} of ${targets.length} answered`);
