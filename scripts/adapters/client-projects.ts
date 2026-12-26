// Adapter for sample 3, the client portal (SPEC.md section 5). Its repo folder is saas-app; its page has the name of
// its demo's address, client-projects. Reads, committed in that repo: docs/features.json (D-59 list),
// docs/shots/shots.json (pictures with alt text, the hero and home pictures among them) and
// docs/release/release-report.json (its eval/site-report.ts, schema saas-app-site-report/1): one run per model over the
// same cases, each pass mark as a count with its bar, and each case a model got wrong. Display names, the step each miss
// went wrong at and the guarantee lines (each tied to a mark) are the site's words (content/words/client-projects.json);
// a line shows only when its mark held every time (D-63). Three features are in the demo except for one part: that
// part's "Not in this demo" line stays with the feature (D-59).
import { assemble, liveBlockers, readJson, sampleFeatures, sitePictures, wordsPart, type Imported, type Meta, type Read } from './common.ts';
import { NO_TARGET } from '../checks.ts';
import { longDate } from '../dates.ts';

const REPORT = 'docs/release/release-report.json';
const SHOTS = 'docs/shots/shots.json';
const FEATURES = 'docs/features.json';
const WORDS = 'content/words/client-projects.json';
const SCHEMA = 'saas-app-site-report/1';

/** One model's count on one mark, its pass worked out again from its own count and bar. */
function result(m: any, who: string): { value: string; met: boolean } {
  const bar = /^(\d+)%$/.exec(m.bar), what = `${who}, mark "${m.name}"`;
  if (!Number.isInteger(m.got) || !Number.isInteger(m.of) || m.got < 0 || m.of < 1 || m.got > m.of) throw new Error(`${what}: ${m.got} of ${m.of} is not a count`);
  if (!bar) throw new Error(`${what}: cannot read the bar "${m.bar}"`);
  const met = m.got * 100 >= Number(bar[1]) * m.of;
  if (met !== m.pass) throw new Error(`${what}: the report says passed=${m.pass}, but ${m.got} of ${m.of} against ${m.bar} says ${met}`);
  return { value: `${m.got} of ${m.of}`, met };
}

function readReport(rel: any, words: any) {
  if (rel.schema !== SCHEMA) throw new Error(`${REPORT}: schema "${rel.schema}", the adapter reads ${SCHEMA}: read the new shape before importing`);
  if (rel.sample !== 'saas-app' || rel.made_up_data !== true) throw new Error(`${REPORT}: not marked as sample 3's report on made-up data`);
  const byRole = (role: string) => (rel.runs as any[]).filter((r) => r.role === role);
  const [w] = byRole('working'), [d] = byRole('demo');
  if (rel.runs.length !== 2 || !w || !d) throw new Error(`${REPORT}: needs one working-model run and one demo-model run`);
  for (const key of ['report_note', 'cost_name']) if (!words[key]) throw new Error(`${WORDS} needs ${key}`);
  for (const r of [w, d]) {
    if (!words.models?.[r.model]) throw new Error(`no display name for model "${r.model}": add it under "models" in ${WORDS}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.run_date ?? '')) throw new Error(`the ${r.role} run has no run date`);
    if (!(r.draft_usd > 0)) throw new Error(`the ${r.role} run has no cost for a draft`);
    if (r.cases !== w.cases || r.runs_per_case !== w.runs_per_case) throw new Error('the two models did not run the same cases the same number of times');
  }
  for (const m of d.marks) if (!w.marks.some((x: any) => x.name === m.name)) throw new Error(`pass mark "${m.name}" has no working-model result`);

  const named = (name: string) => { const said = words.mark_names?.[name]; if (!said) throw new Error(`no words for pass mark "${name}": add it under "mark_names" in ${WORDS}`); return said; };
  // A renamed or dropped mark would leave a gap nobody sees.
  for (const name of Object.keys(words.mark_names ?? {})) if (!w.marks.some((x: any) => x.name === name)) throw new Error(`pass mark "${name}" is in ${WORDS} but not in the report`);
  const marks: any[] = w.marks.map((m: any) => {
    const dm = d.marks.find((x: any) => x.name === m.name);
    if (!dm) throw new Error(`pass mark "${m.name}" has no demo-model result`);
    if (dm.bar !== m.bar) throw new Error(`pass mark "${m.name}" has different bars for the two models`);
    return { name: named(m.name), target: m.bar === '100%' ? 'All' : `${m.bar} or more`, demo: result(dm, 'demo run'), working: result(m, 'working run') };
  });
  const usd = (n: number) => ({ value: `US$${n.toFixed(4)}` });
  marks.push({ name: words.cost_name, target: NO_TARGET, demo: usd(d.draft_usd), working: usd(w.draft_usd) });

  const misses = (rel.misses as any[]).map((q) => {
    for (const x of q.models) {
      if (![w, d].some((r) => r.role === x.role && r.model === x.model)) throw new Error(`miss ${q.id} names a model with no run in the report (${x.role}, ${x.model})`);
      if (x.runs !== w.runs_per_case || !(x.right_runs < x.runs)) throw new Error(`miss ${q.id}: ${x.right_runs} of ${x.runs} right is not a miss`);
    }
    const told = words.misses?.[q.id];
    if (!told?.step || !(told.question ?? q.about)) throw new Error(`miss ${q.id}: ${WORDS} needs its step, and what was asked (misses)`);
    const wrong = (x: any) => `rong in ${x.runs - x.right_runs} of ${x.runs} runs. ${x.what_happened}`;
    const both = q.models.length > 1;
    return {
      question: told.question ?? q.about,
      what_happened: both ? q.models.map((x: any) => `${words.models[x.model].name}: w${wrong(x)}`).join(' ') : `W${wrong(q.models[0])}`,
      step: told.step,
      models: both ? 'Both models' : q.models[0].role === 'working' ? 'Working model only' : 'Demo model only',
    };
  });

  for (const x of [w, d]) if (x.marks.some((m: any) => m.got < m.of) && !(rel.misses as any[]).some((q) => q.models.some((y: any) => y.role === x.role))) throw new Error(`${x.model} got something wrong, but no miss explains it`);

  const guarantees = (words.guarantees ?? []).flatMap((g: any) => {
    const m = w.marks.find((x: any) => x.name === g.mark);
    if (!m) throw new Error(`guarantee "${g.text}" stands on "${g.mark}", which the report does not have`);
    return m.got === m.of ? [{ text: g.text, model: words.models[w.model].name, count: m.got, of: m.of, run: w.run_date, ...(g.home ? { home: true } : {}) }] : [];
  });

  const W = words.models[w.model], D = words.models[d.model];
  return {
    guarantees,
    report: {
      run_date: w.run_date,
      demo_model: { name: D.name, detail: `${D.detail}, run ${longDate(d.run_date)}` },
      working_model: { name: W.name, detail: W.detail },
      note: words.report_note.replace('{cases}', String(w.cases)).replace('{runs}', String(w.runs_per_case)),
      marks,
      misses,
    },
  };
}

export function adaptClientProjects(read: Read, words: any, meta: Meta): Imported {
  const files = [FEATURES, REPORT, SHOTS];
  const { report, guarantees } = readReport(readJson(read, REPORT), words);
  const shots = readJson(read, SHOTS).shots as any[], list = readJson(read, FEATURES).features as any[];
  const images: Imported['images'] = [];
  const blockers = liveBlockers(words, true);
  const features = sampleFeatures(read, words, list, shots, SHOTS, images, files, blockers)
    .map((f) => { const part = list.find((x) => x.id === f.id).not_in_demo; return part && f.in_demo ? { ...f, not_in_demo: part } : f; });
  const hero = sitePictures(read, shots, images, files);
  if (!hero) throw new Error(`${SHOTS} names no hero picture`);
  return { record: assemble(wordsPart(words), { hero, guarantees, report, features, words, blockers, meta, files }), images };
}
