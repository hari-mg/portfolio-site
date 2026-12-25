// Adapter for sample 5, the booking assistant (SPEC.md section 5). Reads, committed in that repo: docs/features.json
// (D-59 list), docs/shots/shots.json (pictures with alt text, the hero and home pictures among them), docs/video/ (the
// film, its captions and cover) and docs/release/release-report.json (its eval/site-report.ts, schema
// booking-assistant-site-report/1): one run per model over the same conversations, counted by what was asked and by
// language, and each miss. No targets were set, so no score reads as Met or Not met. Its three guarantees are held by
// code: a line shows only when every test behind it passed and every run of the working model ended right (D-63).
import { assemble, film, liveBlockers, readJson, sampleFeatures, sitePictures, wordsPart, type Imported, type Meta, type Read } from './common.ts';
import { NO_TARGET } from '../checks.ts';
import { longDate } from '../dates.ts';

const REPORT = 'docs/release/release-report.json';
const SHOTS = 'docs/shots/shots.json';
const FEATURES = 'docs/features.json';
const WORDS = 'content/words/booking-assistant.json';
const SCHEMA = 'booking-assistant-site-report/1';

type Count = [number, number];
const said = ([right, of]: Count) => `${right} of ${of}`;
const isCount = (c: any): c is Count => Array.isArray(c) && c.length === 2 && c.every(Number.isInteger) && c[0] >= 0 && c[1] >= 1 && c[0] <= c[1];
const inWords = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`);

function readReport(rel: any, words: any) {
  if (rel.schema !== SCHEMA) throw new Error(`${REPORT}: schema "${rel.schema}", the adapter reads ${SCHEMA}: read the new shape before importing`);
  if (rel.sample !== 'booking-assistant' || rel.made_up_data !== true) throw new Error(`${REPORT}: not marked as sample 5's report on made-up data`);
  if (rel.targets !== 'None were set before the run') throw new Error(`${REPORT}: it now has targets ("${rel.targets}"): the adapter shows none`);
  const byRole = (role: string) => (rel.runs as any[]).filter((r) => r.role === role);
  const [w] = byRole('working'), [d] = byRole('demo');
  if (rel.runs.length !== 2 || !w || !d) throw new Error(`${REPORT}: needs one working-model run and one demo-model run`);
  for (const key of ['all_name', 'report_note', 'home_guarantee']) if (!words[key]) throw new Error(`${WORDS} needs ${key}`);

  for (const r of [w, d]) {
    if (!words.models?.[r.model]) throw new Error(`no display name for model "${r.model}": add it under "models" in ${WORDS}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.run_date ?? '')) throw new Error(`the ${r.role} run has no run date`);
    const counts = [r.all, r.runs_right, ...Object.values(r.kinds), ...Object.values(r.languages)];
    if (!counts.every(isCount)) throw new Error(`the ${r.role} run has a figure that is not a count`);
    if (r.all[1] !== w.all[1] || r.runs_per_conversation !== w.runs_per_conversation || r.runs_right[1] !== r.all[1] * r.runs_per_conversation) throw new Error('the two models did not run the same conversations the same number of times');
    for (const [name, group] of [['kinds', r.kinds], ['languages', r.languages]] as const) {
      const sum = (Object.values(group) as Count[]).reduce<Count>((a, c) => [a[0] + c[0], a[1] + c[1]], [0, 0]);
      if (sum[0] !== r.all[0] || sum[1] !== r.all[1]) throw new Error(`the ${r.role} run's ${name} do not add up to ${said(r.all)}`);
    }
    if (r.misses.length !== r.all[1] - r.all[0]) throw new Error(`the ${r.role} run counts ${r.all[1] - r.all[0]} missed conversation(s) but the report explains ${r.misses.length}`);
    for (const m of r.misses) if (m.runs !== r.runs_per_conversation || !(m.right_runs < m.runs)) throw new Error(`${m.id}: ${m.right_runs} of ${m.runs} right is not a miss`);
  }

  const mark = (name: string, demo: Count, working: Count) => ({ name, target: NO_TARGET, demo: { value: said(demo) }, working: { value: said(working) } });
  const marks = [mark(words.all_name, d.all, w.all), ...Object.keys(w.kinds).map((k) => {
    if (!d.kinds[k] || d.kinds[k][1] !== w.kinds[k][1]) throw new Error(`"${k}": the two models did not run the same conversations`);
    return mark(words.mark_names?.[k] ?? k, d.kinds[k], w.kinds[k]);
  })];

  const ids = [...new Set([...w.misses, ...d.misses].map((m: any) => m.id as string))];
  const misses = ids.map((id) => {
    const on = [w, d].flatMap((r) => r.misses.filter((m: any) => m.id === id).map((m: any) => ({ ...m, model: words.models[r.model].name, role: r.role })));
    const step = words.miss_steps?.[id], m = on[0];
    if (!step) throw new Error(`miss ${id}: ${WORDS} has no step for it (miss_steps)`);
    // The count comes first here, so the report's own closing sentence about it would say it twice.
    const wrong = (x: any) => `rong in ${x.runs - x.right_runs} of ${x.runs} runs. ${x.what_happened.replace(/ (One|Two) of the three runs (was|were) right\.$/, '')}${x.fixed_since ? ' Fixed since; the score is from before.' : ''}`;
    return {
      question: `“${m.asked}” (in ${m.language}${m.english_letters ? ', typed in English letters' : ''})`,
      what_happened: on.length > 1 ? on.map((x) => `${x.model}: w${wrong(x)}`).join(' ') : `W${wrong(m)}`,
      step,
      models: on.length > 1 ? 'Both models' : m.role === 'working' ? 'Working model only' : 'Demo model only',
    };
  });

  // The line's count is the working model's runs, as the home page's note says; the tests behind it must all pass too.
  const [right, runs] = w.runs_right as Count;
  const guarantees = right === runs ? (rel.guarantees as any[]).filter((g) => g.of > 0 && g.passed === g.of).map((g) => ({
    text: g.name, model: words.models[w.model].name, count: right, of: runs, run: w.run_date, ...(g.name === words.home_guarantee ? { home: true } : {}),
  })) : [];
  if (guarantees.length && !guarantees.some((g) => 'home' in g)) throw new Error(`the home line "${words.home_guarantee}" is not a guarantee that held`);

  const W = words.models[w.model], D = words.models[d.model];
  const fill = (s: string) => s.replace('{conversations}', String(w.all[1])).replace('{runs}', String(w.runs_per_conversation))
    .replace('{languages}', inWords(Object.entries(d.languages).map(([l, c]) => `${said(c as Count)} in ${l}`)));
  const report = {
    run_date: w.run_date,
    demo_model: { name: D.name, detail: `${D.detail}, run ${longDate(d.run_date)}` },
    working_model: { name: W.name, detail: W.detail },
    note: fill(words.report_note),
    marks,
    misses,
    ...(words.demo_note ? { demo_note: fill(words.demo_note) } : {}),
  };
  return { report, guarantees };
}

export function adaptBookingAssistant(read: Read, words: any, meta: Meta): Imported {
  const files = [FEATURES, REPORT, SHOTS];
  const { report, guarantees } = readReport(readJson(read, REPORT), words);
  // A feature is shown by its close picture where the sample made one: a whole chat window is too small to read in a list.
  const made = readJson(read, SHOTS).shots as any[];
  const shots = made.map((s) => (s.close ? { ...s, file: s.close, alt: s.closeAlt ?? s.alt } : s));
  const list = readJson(read, FEATURES).features.map((f: any) => ({ ...f, shown: made.find((s) => s.file === f.shown)?.close ?? f.shown }));
  const images: Imported['images'] = [];
  const blockers = liveBlockers(words, true);
  const features = sampleFeatures(read, words, list, shots, SHOTS, images, files, blockers);
  const hero = sitePictures(read, shots, images, files);
  if (!hero) throw new Error(`${SHOTS} names no hero picture`);
  return { record: assemble(wordsPart(words), { hero, film: film(read, words, images, files), guarantees, report, features, words, blockers, meta, files }), images };
}
