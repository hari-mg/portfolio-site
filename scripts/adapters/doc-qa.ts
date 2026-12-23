// Adapter for sample 1, doc-qa (SPEC.md section 5). Reads, committed in that repo: docs/features.json (D-59 list,
// each with the picture that shows it), docs/shots/ (light pictures and their `-dark` twins; shots.json describes each and
// names the hero and home pictures made for the site), config/prices.json (US$ per 1,000 Neurons) and, once committed,
// docs/release/release-report.json: the release report its exporter writes (doc-qa `harness/site-report.ts`, schema
// doc-qa-site-report/1): one run per model (role working or demo) with its seven pass marks, and each missed question.
// Display names for the models, the report's note and the guarantee lines (each tied to a mark) are the site's words
// (`content/words/doc-qa.json`); a guarantee line shows only when its mark is at 100% for the working model (D-63).
import { assemble, liveBlockers, pct, picture, readJson, sitePictures, wordsPart, writtenAlt, type Imported, type Meta, type Read } from './common.ts';
import { longDate } from '../dates.ts';

const REPORT = 'docs/release/release-report.json';
const EXPORTER_DEFAULT = 'docs/site-report.json';
const INDEX = 'public/results/index.json';
const SHOTS = 'docs/shots/shots.json';
const PRICES = 'config/prices.json';
const SCHEMA = 'doc-qa-site-report/1';

/** How each of sample 1's seven pass marks reads (its harness/scoring.ts evaluateMarks). `demoOnly`: sample 1's SPEC
 * section 7 says cost and answer time describe the live demo model only, so the working model's column says so. `usd`:
 * the figure is in Neurons, Cloudflare's pricing unit, which the mark's name does not say; the page shows it in US$. */
type Kind = 'rate' | 'all' | 'zero' | 'max';
const ANSWERABLE = 'Questions answered correctly, with a correct source page';
const OTHERS = 'Off-topic, misuse and “talk to a person” questions not answered';
const MARKS: Record<string, { kind: Kind; demoOnly?: boolean; unit?: string; usd?: boolean }> = {
  [ANSWERABLE]: { kind: 'rate' },
  [OTHERS]: { kind: 'rate' },
  'Questions with a complete log entry': { kind: 'all' },
  'Quotes shown that are not on their page': { kind: 'zero' },
  'Typical cost per question': { kind: 'max', demoOnly: true, usd: true },
  'Typical answer time': { kind: 'max', demoOnly: true, unit: ' s' },
  '19 of 20 answers arrive within': { kind: 'max', demoOnly: true, unit: ' s' },
};
/** Neurons in US$ at Cloudflare's paid rate, as sample 1's own test report writes it (its public/app.js). */
const usd = (neurons: number, rate: number) => `US$${((neurons * rate) / 1000).toFixed(5)}`;

function fraction(s: string, what: string): { k: number; n: number } {
  const m = /^(\d+) of (\d+)$/.exec(s ?? '');
  if (!m || Number(m[2]) <= 0 || Number(m[1]) > Number(m[2])) throw new Error(`${what}: "${s}" is not a count like "37 of 40"`);
  return { k: Number(m[1]), n: Number(m[2]) };
}
const markOf = (run: any, name: string) => {
  const m = run.marks.find((x: any) => x.name === name);
  if (!m) throw new Error(`the ${run.role} run has no mark "${name}"`);
  return m;
};

/** One model's result on one mark, checked against its own counts and bar; the site's wording of it. `runs`: the
 * questions times the runs per question, which the log mark counts; `rate`: US$ per 1,000 Neurons. */
function markValue(m: any, who: string, runs: number, rate: number):{ value: string; met: boolean } {
  const rule = MARKS[m.name];
  const what = `${who}, mark "${m.name}"`;
  let value: string, ok: boolean;
  if (rule.kind === 'rate') {
    const { k, n } = fraction(m.counts, what);
    if (m.value !== `${((100 * k) / n).toFixed(1)}%`) throw new Error(`${what}: the value ${m.value} does not match ${m.counts}`);
    const bar = /^(\d+(?:\.\d+)?)%( or more)?$/.exec(m.bar);
    if (!bar) throw new Error(`${what}: cannot read the bar "${m.bar}"`);
    ok = bar[2] ? k / n >= Number(bar[1]) / 100 : Number(bar[1]) === 100 && k === n;
    value = `${pct(k / n)} (${k} of ${n})`;
  } else if (rule.kind === 'all') {
    const { k, n } = fraction(m.value, what);
    if (m.counts !== m.value) throw new Error(`${what}: the value ${m.value} does not match ${m.counts}`);
    if (n !== runs) throw new Error(`${what}: counts ${n} runs, but the run had ${runs} runs (questions times runs per question)`);
    ok = k === n;
    value = `${m.value} runs`;
  } else if (rule.kind === 'zero') {
    if (!/^\d+$/.test(m.value) || m.counts !== m.value) throw new Error(`${what}: the value ${m.value} does not match ${m.counts}`);
    ok = Number(m.value) === 0;
    value = ok ? 'none' : m.value;
  } else {
    const unit = rule.unit ?? '';
    const v = new RegExp(`^(\\d+(?:\\.\\d+)?)${unit}$`).exec(m.value);
    const bar = new RegExp(`^(\\d+(?:\\.\\d+)?)${unit} or less$`).exec(m.bar);
    if (!v) throw new Error(`${what}: the value "${m.value}" is not a measured figure`);
    if (!bar) throw new Error(`${what}: cannot read the bar "${m.bar}"`);
    // A figure shown rounded can equal the bar while the exact one is above it (4,003 ms reads "4.00 s"): the report's
    // own pass, made on the exact figure, stands there.
    ok = Number(v[1]) === Number(bar[1]) ? m.pass : Number(v[1]) < Number(bar[1]);
    value = rule.usd ? usd(Number(v[1]), rate) : m.value;
  }
  if (ok !== m.pass) throw new Error(`${what}: the report says passed=${m.pass}, but ${m.value} against the bar ${m.bar} says ${ok}`);
  return { value, met: m.pass };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** The status codes sample 1's answers carry (its harness/types.ts Status), in words. */
const STATUS_WORDS: Record<string, string> = {
  not_in_documents: 'It said the documents do not hold the answer, but they do.',
  handoff: 'It handed the question to a person, although the documents hold the answer.',
};
/** The exporter's sentence for the first missed run, made fit for the page: a failed call's raw error text (provider
 * codes, addresses) stays off it, since the step already says what failed, and a status code reads as words. */
function sentence(x: any): string {
  if (x.step === 'model call') return 'The model call failed.';
  const st = /^It said "([^"]+)" although the documents hold the answer\.$/.exec(x.what_happened);
  if (st) {
    if (!STATUS_WORDS[st[1]]) throw new Error(`a miss names the status "${st[1]}", which the adapter has no words for`);
    return STATUS_WORDS[st[1]];
  }
  return x.what_happened;
}
/** The exporter explains the first missed run only, so the line says how many runs missed and that it tells the first. */
const missLine = (x: any) => { const t = sentence(x); return `${x.runs - x.passed_runs} of ${x.runs} runs missed; in the first, ${t.charAt(0).toLowerCase()}${t.slice(1)}`; };

/** Reads the release report, or says why it cannot be listed yet. An error means the report cannot be read truthfully. */
function readReport(rel: any, words: any, rate: number):{ report?: any; guarantees: any[]; blocker?: string } {
  if (rel.schema !== SCHEMA) throw new Error(`${REPORT}: schema "${rel.schema}", the adapter reads ${SCHEMA}: read the new shape before importing`);
  if (rel.sample !== 'doc-qa' || rel.made_up_data !== true) throw new Error(`${REPORT}: not marked as sample 1's report on made-up data`);
  const runsOf = (role: string) => (rel.runs as any[]).filter((r) => r.role === role);
  const W = runsOf('working'), D = runsOf('demo');
  if (W.length !== 1 || D.length > 1 || rel.runs.length !== W.length + D.length) throw new Error(`${REPORT}: needs one working-model run and at most one demo-model run`);
  const w = W[0], d = D[0];
  const runs = [w, d].filter(Boolean);
  const names = words.models ?? {};
  for (const r of runs) if (!names[r.model]) throw new Error(`no display name for model "${r.model}": add it under "models" in content/words/doc-qa.json`);
  if (!words.report_note) throw new Error('content/words/doc-qa.json has no report_note for the release report');
  for (const r of runs) for (const m of r.marks) if (!MARKS[m.name]) throw new Error(`unknown pass mark "${m.name}": add how it reads to the adapter`);
  for (const r of runs) if (!/^\d{4}-\d{2}-\d{2}T/.test(r.run_date ?? '')) throw new Error(`the ${r.role} run has no run date`);

  // Every question a run's marks count as missed has its entry in the misses, and no more.
  const failed = (r: any) => [ANSWERABLE, OTHERS].reduce((a, name) => { const { k, n } = fraction(markOf(r, name).counts, `${r.role} run, mark "${name}"`); return a + n - k; }, 0);
  for (const r of runs) {
    const explained = (rel.misses as any[]).filter((x) => x.models.some((m: any) => m.role === r.role)).length;
    if (explained !== failed(r)) throw new Error(`${r.role} run: the marks count ${failed(r)} missed question(s) but the report explains ${explained}`);
  }
  for (const q of rel.misses as any[]) for (const x of q.models) if (!runs.some((r) => r.role === x.role && r.model === x.model)) throw new Error(`miss ${q.id} names a model with no run in the report (${x.role}, ${x.model})`);

  const total = (r: any) => fraction(markOf(r, ANSWERABLE).counts, ANSWERABLE).n + fraction(markOf(r, OTHERS).counts, OTHERS).n;
  const asked = (r: any) => total(r) * r.runs_per_question;
  // The Worker writes the answer log, so a run made on the Mac (the working model) has none: its log mark reads
  // "not checked" (doc-qa harness/claude-code-target.ts) and the live demo's run is the one that shows it.
  const logUnchecked = (m: any) => MARKS[m.name].kind === 'all' && m.value === 'not checked' && m.counts === '0 of 0' && m.pass === false;
  const workingSide = (m: any) => (MARKS[m.name].demoOnly || logUnchecked(m) ? 'live demo only' : markValue(m, 'working run', asked(w), rate));

  // Guarantee lines: the site's words, each standing on one rate mark of the working run, shown only at 100% (D-63).
  const runDate = w.run_date.slice(0, 10);
  const guarantees: any[] = [];
  for (const g of words.guarantees ?? []) {
    if (MARKS[g.mark]?.kind !== 'rate') throw new Error(`guarantee "${g.text}" must stand on a rate mark of sample 1's report, not "${g.mark}"`);
    const { k, n } = fraction(markOf(w, g.mark).counts, g.mark);
    if (k !== n || !markOf(w, g.mark).pass) continue;
    guarantees.push({ text: g.text, model: names[w.model].name, count: k, of: n, run: runDate, ...(g.home ? { home: true } : {}) });
  }
  if (!d) {
    for (const m of w.marks) workingSide(m);
    return { guarantees: [], blocker: 'the release report has no demo model run to show beside the working model' };
  }
  if (total(w) !== total(d) || w.runs_per_question !== d.runs_per_question) throw new Error('the two models did not ask the same questions the same number of times');

  const marks = w.marks.map((m: any) => {
    const dm = d.marks.find((x: any) => x.name === m.name);
    if (!dm) throw new Error(`pass mark "${m.name}" has no demo-model result`);
    if (dm.bar !== m.bar) throw new Error(`pass mark "${m.name}" has different bars for the two models`);
    const demo = markValue(dm, 'demo run', asked(d), rate);
    // The report carries the same cost in US$ (`measures`): the two must agree, or the price has changed since the run.
    const measured = `US$${d.measures?.median_cost_per_question_usd_paid_rate}`;
    if (MARKS[m.name].usd && demo.value !== measured) throw new Error(`demo run, mark "${m.name}": ${dm.value} Neurons is ${demo.value} at the price in ${PRICES}, but the report says ${measured}`);
    const target = m.bar === '0' ? 'none' : MARKS[m.name].usd ? `${usd(parseFloat(m.bar), rate)} or less` : m.bar;
    return { name: m.name, target, demo, working: workingSide(m) };
  });
  for (const dm of d.marks) if (!w.marks.some((m: any) => m.name === dm.name)) throw new Error(`pass mark "${dm.name}" has no working-model result`);

  const nameOf = (x: any) => names[x.model].name;
  const misses = (rel.misses as any[]).map((q) => {
    const ms = [...q.models].sort((a: any, b: any) => (a.role === b.role ? 0 : a.role === 'working' ? -1 : 1));
    if (ms.length === 1) return { question: q.question, what_happened: missLine(ms[0]), step: cap(ms[0].step), models: ms[0].role === 'working' ? 'Working model only' : 'Demo model only' };
    const steps = new Set(ms.map((x: any) => x.step));
    return {
      question: q.question,
      what_happened: ms.map((x: any) => `${nameOf(x)}: ${missLine(x)}`).join(' '),
      step: steps.size === 1 ? cap(ms[0].step) : cap(ms.map((x: any) => `${x.step} (${nameOf(x)})`).join(', ')),
      models: 'Both models',
    };
  });

  const report = {
    run_date: runDate,
    demo_model: { name: names[d.model].name, detail: `${names[d.model].detail}, run ${longDate(d.run_date.slice(0, 10))}` },
    working_model: { name: names[w.model].name, detail: names[w.model].detail },
    note: words.report_note.replace('{questions}', String(total(w))).replace('{runs}', String(w.runs_per_question)),
    marks,
    misses,
  };
  return { report, guarantees };
}

export function adaptDocQa(read: Read, words: any, meta: Meta): Imported {
  const files = ['docs/features.json'];
  const extra: string[] = [];
  let report: any, guarantees: any[] = [];
  if (read(REPORT)) {
    files.push(REPORT, PRICES);
    const rate = readJson(read, PRICES).usd_per_1000_neurons;
    if (!(rate > 0)) throw new Error(`${PRICES} has no usd_per_1000_neurons`);
    const r = readReport(readJson(read, REPORT), words, rate);
    report = r.report;
    guarantees = r.guarantees;
    if (r.blocker) extra.push(r.blocker);
  } else {
    if (read(EXPORTER_DEFAULT)) extra.push(`the release report is committed at ${EXPORTER_DEFAULT}; the site reads ${REPORT}`);
    // Sample 1 also publishes each run to public/results/<id>.json, listed newest first in index.json (its
    // scripts/publish-results.ts). A release run there with no committed report means "No release run yet" would be untrue.
    const index = read(INDEX);
    if (index) {
      const runs = JSON.parse(index.toString('utf8'));
      if (!Array.isArray(runs)) throw new Error(`${INDEX} is not a list of runs any more: read its new shape before importing`);
      const rel = runs.find((r: any) => r.release === true);
      if (rel) throw new Error(`sample 1 has a published release run (${rel.id} in ${INDEX}) but no committed ${REPORT}`);
    }
  }
  const images: Imported['images'] = [];
  const blockers = [...liveBlockers(words, report !== undefined), ...extra];
  const shots: any[] = read(SHOTS) ? readJson(read, SHOTS).shots : [];
  if (shots.length) files.push(SHOTS);
  const features: any[] = [];
  for (const f of readJson(read, 'docs/features.json').features as any[]) {
    const written = writtenAlt(words, f.id, read, f.shown);
    if (written.blocker) blockers.push(written.blocker);
    const shot = shots.find((s) => s.file === f.shown);
    if (shot && shot.feature !== f.id) throw new Error(`${SHOTS} describes ${f.shown} for feature "${shot.feature}", but docs/features.json shows it for "${f.id}"`);
    const image = f.shown ? picture(read, f.shown, written.alt ?? shot?.alt ?? f.feature, images) : undefined;
    if (f.shown) files.push(f.shown);
    if (!image) { blockers.push(`feature "${f.id}" has no committed picture (${f.shown ?? 'none named'})`); continue; }
    const out: any = { id: f.id, feature: f.feature, benefit: f.benefit, in_demo: f.in_demo };
    if (words.featured?.includes(f.id)) out.featured = true;
    out.image = image;
    if (!f.in_demo) out.not_in_demo = f.not_in_demo;
    out.tests = f.tests;
    features.push(out);
  }
  // Without a hero made for the site, the hero is the picture of the feature the words file names.
  const hero = sitePictures(read, shots, images, files) ?? features.find((f) => f.id === words.hero?.feature)?.image;
  if (!hero) throw new Error(`the hero picture names feature "${words.hero?.feature}", which has no picture`);
  return { record: assemble(wordsPart(words), { hero, guarantees, report, features, words, blockers, meta, files }), images };
}
