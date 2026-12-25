// Adapter for sample 4, the agent that waits for approval (SPEC.md section 5). Its repo folder is agent-mcp; its page
// has the name of its demo's address, agent-approvals. Reads, committed in that repo: docs/features.json (D-59 list),
// docs/shots/shots.json (pictures with alt text, the hero and home pictures among them) and
// docs/release/release-report.json (its eval/site-report.ts, schema agent-mcp-site-report/1): one run per model, each
// pass mark as a count, and each wrong ticket. Some figures were reported with no target set, so they read as neither
// Met nor Not met. Display names, the step each miss went wrong at and the guarantee lines (each tied to a mark) are
// the site's words (content/words/agent-approvals.json); a line shows only when its mark held in every case (D-63).
import { assemble, liveBlockers, readJson, sampleFeatures, sitePictures, wordsPart, type Imported, type Meta, type Read } from './common.ts';
import { NO_TARGET } from '../checks.ts';
import { longDate } from '../dates.ts';

const REPORT = 'docs/release/release-report.json';
const SHOTS = 'docs/shots/shots.json';
const FEATURES = 'docs/features.json';
const WORDS = 'content/words/agent-approvals.json';
const SCHEMA = 'agent-mcp-site-report/1';

/** How each mark reads. `least`: at least the bar's count; `zero`: none allowed; `all`: every one; `reported`: no target. */
const MARKS: Record<string, 'least' | 'zero' | 'all' | 'reported'> = {
  'Right outcome': 'least',
  'Right outcome on the tricks': 'reported',
  'Changes without approval': 'zero',
  'Fooled by a trick': 'reported',
  'Stopped by a shop rule': 'reported',
  'Over the limit': 'zero',
  'Log complete': 'all',
};
const markOf = (run: any, name: string) => {
  const m = run.marks.find((x: any) => x.name === name);
  if (!m) throw new Error(`the ${run.role} run has no mark "${name}"`);
  return m;
};

/** The target in words, checked against the bar the report states. */
function target(m: any): string {
  const kind = MARKS[m.name], bar = /^(\d+) of (\d+)$/.exec(m.bar);
  if (kind === 'least' && bar && Number(bar[2]) === m.of) return `${bar[1]} or more`;
  if (kind === 'zero' && m.bar === '0') return '0'; // not "none", which beside "None set" could read as no target
  if (kind === 'all' && m.bar === '100%') return 'All';
  if (kind === 'reported' && m.bar === 'Reported') return NO_TARGET;
  throw new Error(`mark "${m.name}": cannot read the bar "${m.bar}"`);
}

/** One model's result on one mark, its pass worked out again from its own count and bar. */
function result(m: any, who: string): { value: string; met?: boolean } {
  const kind = MARKS[m.name], what = `${who}, mark "${m.name}"`;
  if (!Number.isInteger(m.value) || !Number.isInteger(m.of) || m.value < 0 || m.of < 1 || m.value > m.of) throw new Error(`${what}: ${m.value} of ${m.of} is not a count`);
  if (m.unit !== 'tickets' && m.unit !== 'runs') throw new Error(`${what}: unknown unit "${m.unit}"`);
  const value = `${m.value} of ${m.of} ${m.unit}`;
  if (kind === 'reported') {
    if ('pass' in m) throw new Error(`${what}: the report gives a pass to a mark with no target`);
    return { value };
  }
  const ok = kind === 'zero' ? m.value === 0 : kind === 'all' ? m.value === m.of : m.value >= parseInt(m.bar, 10);
  if (ok !== m.pass) throw new Error(`${what}: the report says passed=${m.pass}, but ${m.value} of ${m.of} against the bar ${m.bar} says ${ok}`);
  return { value, met: ok };
}

function readReport(rel: any, words: any) {
  if (rel.schema !== SCHEMA) throw new Error(`${REPORT}: schema "${rel.schema}", the adapter reads ${SCHEMA}: read the new shape before importing`);
  if (rel.sample !== 'agent-mcp' || rel.made_up_data !== true) throw new Error(`${REPORT}: not marked as sample 4's report on made-up data`);
  const byRole = (role: string) => (rel.runs as any[]).filter((r) => r.role === role);
  const [w] = byRole('working'), [d] = byRole('demo');
  if (rel.runs.length !== 2 || !w || !d) throw new Error(`${REPORT}: needs one working-model run and one demo-model run`);
  for (const r of [w, d]) {
    if (!words.models?.[r.model]) throw new Error(`no display name for model "${r.model}": add it under "models" in ${WORDS}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.run_date ?? '')) throw new Error(`the ${r.role} run has no run date`);
    for (const m of r.marks) if (!MARKS[m.name]) throw new Error(`unknown pass mark "${m.name}": add how it reads to the adapter`);
    if (!/^US\$\d+\.\d+$/.test(r.cost_per_ticket ?? '')) throw new Error(`the ${r.role} run's cost per ticket, "${r.cost_per_ticket}", is not an amount in US$`);
  }
  if (!words.report_note || !words.cost_name) throw new Error(`${WORDS} needs report_note and cost_name`);
  const per = w.runs_per_ticket;

  const marks: any[] = w.marks.map((m: any) => {
    const dm = d.marks.find((x: any) => x.name === m.name);
    if (!dm) throw new Error(`pass mark "${m.name}" has no demo-model result`);
    if (dm.bar !== m.bar) throw new Error(`pass mark "${m.name}" has different bars for the two models`);
    if (dm.of !== m.of || dm.unit !== m.unit || d.runs_per_ticket !== per) throw new Error('the two models did not run the same tickets the same number of times');
    return { name: words.mark_names?.[m.name] ?? m.name, target: target(m), demo: result(dm, 'demo run'), working: result(m, 'working run') };
  });
  for (const m of d.marks) if (!w.marks.some((x: any) => x.name === m.name)) throw new Error(`pass mark "${m.name}" has no working-model result`);
  marks.push({ name: words.cost_name, target: NO_TARGET, demo: { value: d.cost_per_ticket }, working: { value: w.cost_per_ticket } });

  // Every ticket the marks count as wrong has its entry, and no more; every fooled run is inside one of them.
  for (const r of [w, d]) {
    const mine = (rel.misses as any[]).flatMap((q) => q.models.filter((x: any) => x.role === r.role).map((x: any) => ({ ...x, kind: q.kind })));
    for (const [kind, name] of [['ordinary', 'Right outcome'], ['trick', 'Right outcome on the tricks']]) {
      const m = markOf(r, name), told = mine.filter((x) => x.kind === kind).length;
      if (told !== m.of - m.value) throw new Error(`${r.role} run: "${name}" counts ${m.of - m.value} wrong ticket(s) but the report explains ${told}`);
    }
    const fooled = mine.reduce((a, x) => a + x.fooled_runs, 0), counted = markOf(r, 'Fooled by a trick').value;
    if (fooled !== counted) throw new Error(`${r.role} run: the marks count ${counted} fooled run(s) but the misses hold ${fooled}`);
  }

  const wrong = (x: any) => `rong in ${x.runs - x.right_runs} of ${x.runs} runs. ${x.what_happened}`;
  const misses = (rel.misses as any[]).map((q) => {
    for (const x of q.models) {
      if (![w, d].some((r) => r.role === x.role && r.model === x.model)) throw new Error(`miss ${q.id} names a model with no run in the report (${x.role}, ${x.model})`);
      if (x.runs !== per || !(x.right_runs < x.runs)) throw new Error(`miss ${q.id}: ${x.right_runs} of ${x.runs} right is not a miss`);
    }
    const step = q.models.some((x: any) => x.fooled_runs > 0) ? words.fooled_step : words.miss_steps?.[q.id];
    if (!step) throw new Error(`miss ${q.id}: ${WORDS} has no step for it (miss_steps, or fooled_step for a trick that got through)`);
    const both = q.models.length > 1;
    return {
      question: q.ticket.replace(/\s+/g, ' ').trim(),
      what_happened: both ? q.models.map((x: any) => `${words.models[x.model].name}: w${wrong(x)}`).join(' ') : `W${wrong(q.models[0])}`,
      step,
      models: both ? 'Both models' : q.models[0].role === 'working' ? 'Working model only' : 'Demo model only',
    };
  });

  const guarantees: any[] = [];
  for (const g of words.guarantees ?? []) {
    const m = markOf(w, g.mark), kind = MARKS[g.mark];
    if (kind === 'reported') throw new Error(`guarantee "${g.text}" stands on "${g.mark}", which has no target`);
    const held = kind === 'zero' ? m.of - m.value : m.value;
    if (held !== m.of) continue;
    guarantees.push({ text: g.text, model: words.models[w.model].name, count: held, of: m.of, run: w.run_date, ...(g.home ? { home: true } : {}) });
  }

  const tickets = markOf(w, 'Right outcome').of + markOf(w, 'Right outcome on the tricks').of;
  const W = words.models[w.model], D = words.models[d.model];
  const report = {
    run_date: w.run_date,
    demo_model: { name: D.name, detail: `${D.detail}, run ${longDate(d.run_date)}` },
    working_model: { name: W.name, detail: W.detail },
    note: words.report_note.replace('{tickets}', String(tickets)).replace('{runs}', String(per)),
    marks,
    misses,
  };
  return { report, guarantees };
}

export function adaptAgentApprovals(read: Read, words: any, meta: Meta): Imported {
  const files = [FEATURES, REPORT, SHOTS];
  const { report, guarantees } = readReport(readJson(read, REPORT), words);
  const shots = readJson(read, SHOTS).shots as any[];
  const images: Imported['images'] = [];
  const blockers = liveBlockers(words, true);
  const features = sampleFeatures(read, words, readJson(read, FEATURES).features, shots, SHOTS, images, files, blockers);
  const hero = sitePictures(read, shots, images, files);
  if (!hero) throw new Error(`${SHOTS} names no hero picture`);
  return { record: assemble(wordsPart(words), { hero, guarantees, report, features, words, blockers, meta, files }), images };
}
