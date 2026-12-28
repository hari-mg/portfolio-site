// Adapter for sample 6, document extraction (SPEC.md section 5). Reads, committed in that repo: docs/features.json
// (D-59 list), docs/shots/shots.json (pictures with alt text, the hero and home pictures among them) and
// docs/release/release-report.json (schema doc-extract-site-report/1): the same documents read by two pairs of models. The
// working pair made the demo's saved readings and the published figures; the demo pair is the one behind its live reading.
// testset/runs/heldout-demo/figures.json lists every value the demo pair did not have right; the report itself lists only
// the ones it was sure about. Marks and measures get their plain names, and each miss what was read and at which step,
// from content/words/doc-extract.json; a miss of the working pair prints the report's "why".
import { assemble, liveBlockers, pct, readJson, sampleFeatures, sitePictures, wordsPart, type Imported, type Meta, type Read } from './common.ts';
import { NO_TARGET } from '../checks.ts';
import { longDate } from '../dates.ts';

const REPORT = 'docs/release/release-report.json';
const DEMO_FIGURES = 'testset/runs/heldout-demo/figures.json';
const SHOTS = 'docs/shots/shots.json';
const FEATURES = 'docs/features.json';
const WORDS = 'content/words/doc-extract.json';
const SCHEMA = 'doc-extract-site-report/1';
const RIGHT = 'Values right before a person looks';
const WRONG_SURE = 'Wrong values marked Sure';

type Mark = { name: string; target: string; got: number; of: number; met: boolean; held: number; value: string };

/** One mark, its pass worked out again from its own counts and bar. `held` is how often it went as it should: the count
 * itself, or for a bar of zero the rest. */
function readMark(m: any): Mark {
  const what = `pass mark "${m.name}"`, count = /^(\d+) of (\d+)$/.exec(m.counts ?? '');
  if (!count || Number(count[1]) > Number(count[2]) || Number(count[2]) < 1) throw new Error(`${what}: "${m.counts}" is not a count`);
  const got = Number(count[1]), of = Number(count[2]), share = /^(\d+)% or more$/.exec(m.bar);
  const zero = /^0\b(?!%)/.test(m.bar), all = m.bar === 'every planted one';
  if (!share && !zero && !all) throw new Error(`${what}: cannot read the bar "${m.bar}"`);
  const met = share ? got * 100 >= Number(share[1]) * of : zero ? got === 0 : got === of;
  if (met !== m.pass) throw new Error(`${what}: the report says passed=${m.pass}, but ${m.counts} against "${m.bar}" says ${met}`);
  if (parseFloat(m.value) !== (zero ? got : parseFloat(pct(got / of)))) throw new Error(`${what}: the report says ${m.value}, but ${m.counts} says otherwise`);
  return { name: m.name, target: share ? m.bar : zero ? '0' : 'All', got, of, met, held: zero ? of - got : got, value: share ? `${pct(got / of)} (${m.counts})` : m.counts };
}

/** The day in Singapore, as the demo's own report page shows it. */
const day = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Singapore' }).format(new Date(iso));

function readReport(rel: any, figures: any, words: any) {
  if (rel.schema !== SCHEMA) throw new Error(`${REPORT}: schema "${rel.schema}", the adapter reads ${SCHEMA}: read the new shape before importing`);
  if (rel.sample !== 'doc-extract' || rel.made_up_data !== true) throw new Error(`${REPORT}: not marked as sample 6's report on made-up data`);
  const [w, d] = rel.runs as any[];
  if (rel.runs.length !== 2 || w.role !== 'working' || d.role !== 'demo') throw new Error(`${REPORT}: needs one working run and one demo run, in that order`);
  if (rel.not_measured?.length) throw new Error(`${REPORT}: lists models that were not measured, and the page has no words for them`);
  if (w.documents !== d.documents || w.files !== d.files || w.dataset_version !== d.dataset_version) throw new Error('the two runs did not read the same documents');
  const named = (r: any) => {
    const model = words.models?.[`${r.model} + ${r.second_model}`];
    if (!model) throw new Error(`no display name for "${r.model} + ${r.second_model}": add it under "models" in ${WORDS}`);
    if (!/^\d{4}-\d{2}-\d{2}T/.test(r.run_date ?? '')) throw new Error(`the ${r.role} run has no run date`);
    return model;
  };
  const model = named(w), demo = named(d), run_date = day(w.run_date);
  for (const key of ['report_note', 'demo_note', 'table_note', 'misses_note']) if (!words[key]) throw new Error(`${WORDS} needs ${key}`);
  // Numbers the words file writes out by hand: a new run must not leave them behind. "demo." names the demo run's, "demo_figures." its figures file's.
  for (const [key, used] of Object.entries(words.numbers_used ?? {})) {
    const now = key.split('.').reduce((o: any, k) => o?.[k], { ...w, demo: d, demo_figures: figures });
    if (now !== used) throw new Error(`${WORDS} writes out ${key} as "${used}", but the report says "${now}": change the words and numbers_used`);
  }
  for (const used of words.notes_used ?? []) if (!(rel.notes ?? []).some((n: string) => n.includes(used))) throw new Error(`${WORDS} writes out "${used}", but no note in the report says it: change the words and notes_used`);

  const read = (w.marks as any[]).map(readMark), demoRead = (d.marks as any[]).map(readMark);
  // A renamed or dropped mark would leave a gap nobody sees.
  for (const name of Object.keys(words.mark_names ?? {})) if (!read.some((m) => m.name === name)) throw new Error(`pass mark "${name}" is in ${WORDS} but not in the report`);
  if (demoRead.length > read.length) throw new Error('the demo run has a pass mark the working run does not');
  const marks: any[] = read.map((m) => {
    if (!words.mark_names?.[m.name]) throw new Error(`no words for pass mark "${m.name}": add it under "mark_names" in ${WORDS}`);
    const other = demoRead.find((x) => x.name === m.name);
    if (!other || other.target !== m.target) throw new Error(`pass mark "${m.name}" is not in the demo run with the same target`);
    return { name: words.mark_names[m.name], target: m.target, demo: { value: other.value, met: other.met }, working: { value: m.value, met: m.met } };
  });
  const measured = (r: any, key: string) => {
    const v = r.measures?.[key];
    if (v === undefined) throw new Error(`the ${r.role} run has no measure "${key}", which ${WORDS} names`);
    if (v === null && !(key.startsWith('usd_') && words.no_cost)) throw new Error(`the ${r.role} run gives no value for "${key}"`);
    return { value: v === null ? words.no_cost : key.startsWith('usd_') ? `US$${Number(v).toFixed(2)}` : key === 'seconds_per_100_documents' ? `About ${Math.round(Number(v) / 100)} seconds` : String(v).replace(/\d{4,}/g, (n) => Number(n).toLocaleString('en-US')) };
  };
  for (const [key, name] of Object.entries(words.measure_names ?? {})) marks.push({ name, target: NO_TARGET, demo: measured(d, key), working: measured(w, key) });

  // The demo pair: every value not right is in its figures; the ones it was sure about are in the report.
  if (figures.read_at !== d.run_date || figures.readers?.join() !== [d.model, d.second_model].join()) throw new Error(`${DEMO_FIGURES} is not of the same run as the demo run in ${REPORT}`);
  const alsoMissed = new Set((figures.not_right as any[]).map((x) => `${x.id} ${x.column}`));
  const surely = d.wrong_values_marked_sure as any[], count = (rs: Mark[], name: string) => {
    const m = rs.find((x) => x.name === name);
    if (!m) throw new Error(`${REPORT}: "${name}" is missing`);
    return m;
  };
  const demoRight = count(demoRead, RIGHT), notRight = demoRight.of - demoRight.got;
  if (alsoMissed.size !== notRight) throw new Error(`the demo pair: ${notRight} values were not right, but ${DEMO_FIGURES} lists ${alsoMissed.size}`);
  if (surely?.length !== count(demoRead, WRONG_SURE).got) throw new Error(`the demo pair: ${surely?.length} wrong values are listed as marked sure, but the mark counts ${count(demoRead, WRONG_SURE).got}`);
  const sureSingles = surely.filter((x) => alsoMissed.has(`${x.id} ${x.place}`)).length;
  // The report counts every wrong value over the single values alone; the row says which were in a table.
  const inTables = surely.length - sureSingles;
  if (inTables) marks.find((m) => m.name === words.mark_names[WRONG_SURE]).demo.value = `${sureSingles} of ${count(demoRead, WRONG_SURE).of}, and ${inTables} in a table`;

  const misses = (rel.misses as any[]).map((x) => {
    const told = words.misses?.[x.id];
    if (!told?.question || !told.step) throw new Error(`miss ${x.id}: ${WORDS} needs what was read and its step (misses)`);
    if (!x.why) throw new Error(`miss ${x.id} has no "why" in the report`);
    const first = x.marked_sure ? 'Marked sure, so no person was asked. ' : x.result === 'left empty' ? 'Left empty and sent to a person. ' : '';
    const both = alsoMissed.has(`${x.id} ${x.column}`);
    if (both && surely.some((s) => s.id === x.id && s.place === x.column)) throw new Error(`miss ${x.id}: the demo pair was sure about it, and the page has no words for that`);
    return { question: told.question, what_happened: first + x.why + (both ? ' With the demo models it went to a person too.' : ''), step: told.step, models: both ? 'Both models' : 'Working model only' };
  });
  const right = count(read, RIGHT), sure = count(read, WRONG_SURE);
  if (right.of - right.got !== misses.length) throw new Error(`${right.of - right.got} values were not right, but the report explains ${misses.length}`);
  const wrongSure = (rel.misses as any[]).filter((x) => x.marked_sure).length;
  if (wrongSure !== sure.got) throw new Error(`${wrongSure} misses were marked sure, but the mark counts ${sure.got}`);

  for (const x of surely) {
    const told = words.demo_misses?.[`${x.id} ${x.place}`];
    if (!told?.question || !told.what?.includes('{read}') || !told.step) throw new Error(`"${x.id} ${x.place}": ${WORDS} needs its question, what happened (with {read}) and step (demo_misses)`);
    misses.push({ question: told.question, what_happened: told.what.replace('{read}', /^\d{4}-\d{2}-\d{2}$/.test(x.read) ? longDate(x.read) : x.read), step: told.step, models: 'Demo model only' });
  }

  const guarantees = (words.guarantees ?? []).flatMap((g: any) => {
    const m = read.find((x) => x.name === g.mark);
    if (!m) throw new Error(`guarantee "${g.text}" stands on "${g.mark}", which the report does not have`);
    return m.held === m.of ? [{ text: g.text, model: model.name, count: m.held, of: m.of, run: run_date, ...(g.home ? { home: true } : {}) }] : [];
  });
  return {
    guarantees,
    report: {
      run_date,
      demo_model: { name: demo.name, detail: `${demo.detail}, run ${longDate(day(d.run_date))}` },
      working_model: { name: model.name, detail: model.detail },
      note: words.report_note.replace('{documents}', String(w.documents)).replace('{runs}', String(w.runs_per_document)),
      marks,
      misses,
      demo_note: words.demo_note.replace('{not_right}', String(notRight)).replace('{sent}', String(notRight - sureSingles)).replace('{sure}', String(sureSingles)),
      table_note: words.table_note,
      misses_note: words.misses_note,
    },
  };
}

/** Once the demo is open, the words say whether its live reading is too, and no line may still call it closed. */
function checkLiveReading(words: any, features: any[]) {
  if (!words.demo_url) return;
  if (!['open', 'closed'].includes(words.live_reading)) throw new Error(`${WORDS}: with a demo_url, set live_reading to "open" or "closed"`);
  if (words.live_reading === 'closed') return;
  const shut = /not (yet )?open|n't open/i, { _note, ...said } = words;
  const lines = [...Object.entries(said).map(([k, v]) => [`${k} in ${WORDS}`, v]), ...features.map((f) => [`feature "${f.id}" in ${FEATURES}`, f])];
  const wrong = lines.filter(([, v]) => shut.test(JSON.stringify(v))).map(([k]) => k);
  if (wrong.length) throw new Error(`live reading is open, but these still say it is not: ${wrong.join(', ')}`);
}

export function adaptDocExtract(read: Read, words: any, meta: Meta): Imported {
  const files = [FEATURES, REPORT, DEMO_FIGURES, SHOTS];
  const { report, guarantees } = readReport(readJson(read, REPORT), readJson(read, DEMO_FIGURES), words);
  const shots = readJson(read, SHOTS).shots as any[];
  const images: Imported['images'] = [];
  const blockers = liveBlockers(words, true);
  const listed = readJson(read, FEATURES).features;
  checkLiveReading(words, listed);
  const features = sampleFeatures(read, words, listed, shots, SHOTS, images, files, blockers);
  const hero = sitePictures(read, shots, images, files);
  if (!hero) throw new Error(`${SHOTS} names no hero picture`);
  return { record: assemble(wordsPart(words), { hero, guarantees, report, features, words, blockers, meta, files }), images };
}
