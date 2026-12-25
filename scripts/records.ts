// Loads and checks the sample records the build reads (SPEC.md section 5). A release build reads only
// content/samples; SITE_FIXTURES=1 reads the made-up fixtures instead. Any invalid record stops the build.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateRecord, shownGuarantees, homeGuarantee } from './checks.ts';
import { longDate } from './dates.ts';

export const FIXTURES = process.env.SITE_FIXTURES === '1';
/** Preview: every imported sample is shown, live or not, marked as a preview and never released (scripts/check.ts). */
export const PREVIEW = process.env.SITE_PREVIEW === '1';
export const ROOT = FIXTURES ? 'fixtures/samples' : 'content/samples';
const COUNT_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export { longDate };

function filesOf(r: any): string[] {
  const out: string[] = [];
  const add = (img: any) => { if (img) for (const k of ['file', 'dark']) { if (img[k]) out.push(img[k]); if (img.home?.[k]) out.push(img.home[k]); if (img.crop?.[k]) out.push(img.crop[k]); } };
  add(r.hero_image);
  if (r.film) { add(r.film.poster); out.push(r.film.file, r.film.captions); }
  for (const f of r.features) { add(f.image); if (f.video) out.push(f.video.file); }
  return out;
}

/** A sample is listed only once it is live: a demo, public code, a dated release report and no blocker (batch 1; D-59). */
export function isLive(r: any): boolean {
  return r.kind === 'sample' && !!r.demo_url && !!r.code_url && !!r.report?.run_date && !(r.blockers?.length);
}

export function loadRecords() {
  const errors: string[] = [];
  const all: any[] = [];
  if (existsSync(ROOT)) {
    for (const slug of readdirSync(ROOT).sort()) {
      const file = join(ROOT, slug, 'sample.json');
      if (!existsSync(file)) continue;
      const r = JSON.parse(readFileSync(file, 'utf8'));
      errors.push(...validateRecord(r));
      if (r.slug !== slug) errors.push(`${file}: slug "${r.slug}" does not match its folder`);
      if (!FIXTURES && (r.fixture || r.source?.commit === 'fixture' || r.source?.repo === 'fixture' || String(r.slug).startsWith('fixture-'))) errors.push(`${file}: a fixture record is in the release content`);
      for (const f of filesOf(r)) if (!existsSync(join(ROOT, slug, f))) errors.push(`${slug}: file ${f} is missing`);
      all.push(r);
    }
  }
  if (errors.length) throw new Error(`Sample records failed their checks:\n- ${errors.join('\n- ')}`);
  const limit = Number(process.env.SITE_FIXTURE_LIMIT ?? 0);
  const listed = all
    .filter((r) => r.kind === 'sample' && (PREVIEW || isLive(r)))
    .sort((a, b) => a.number - b.number)
    .slice(0, FIXTURES && limit > 0 ? limit : undefined)
    .map((r) => ({ ...r, shown: shownGuarantees(r), home: homeGuarantee(r), runDate: r.report ? longDate(r.report.run_date) : undefined }));
  const n = listed.length;
  return {
    root: ROOT,
    fixtures: FIXTURES,
    preview: PREVIEW,
    all,
    listed,
    count: n,
    countWord: COUNT_WORDS[n] ?? String(n),
    countLower: (COUNT_WORDS[n] ?? String(n)).toLowerCase(),
    plural: n === 1 ? '' : 's',
  };
}
