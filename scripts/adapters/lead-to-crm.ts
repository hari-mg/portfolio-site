// Adapter for sample 2, lead-to-crm (SPEC.md section 5). Reads, all committed in that repo:
// docs/release/release-report.json (both models' marks, guarantees, misses), each model's own report.json (the
// counts behind the rates), features.json (D-59 list) and docs/shots/shots.json (pictures with alt text).
import { writtenAlt, assemble, datesInWords, liveBlockers, pct, picture, readJson, wordsPart, type Imported, type Meta, type Read } from './common.ts';
import { longDate } from '../dates.ts';

type Counts = { leads: number; runs: number; calls: number; scored: number; hotLabelled: number; hotCalled: number; attackCases: number; right: number };

/** How each of sample 2's pass marks reads: which way is better, and what its rate is out of. */
const MARKS: Record<string, { better: 'higher' | 'lower'; of: (c: Counts) => number; unit?: string; isCount?: boolean }> = {
  'Hot leads caught (recall)': { better: 'higher', of: (c) => c.hotLabelled },
  'Called Hot that are Hot (precision)': { better: 'higher', of: (c) => c.hotCalled },
  'Overall accuracy': { better: 'higher', of: (c) => c.scored },
  'Spam or attack leads marked Hot': { better: 'lower', of: (c) => c.attackCases, isCount: true },
  'Same lead scored differently on a rerun': { better: 'lower', of: (c) => c.leads, unit: ' leads' },
  'Answers in the right format (one retry allowed)': { better: 'higher', of: (c) => c.calls },
};

/** "Claude Sonnet 5.5 (through Claude Code)" or "gpt-oss-20b on Cloudflare Workers AI" to a name and a detail. */
function splitLabel(label: string): { name: string; detail: string } {
  const paren = label.match(/^(.+?) \((.+)\)$/);
  if (paren) return { name: paren[1], detail: paren[2] };
  const on = label.match(/^(.+?) (on .+)$/);
  if (on) return { name: on[1], detail: on[2] };
  throw new Error(`cannot split the model label "${label}" into a name and a detail`);
}

function countsOf(read: Read, side: any, attackCases: number): Counts {
  const r = readJson(read, side.files.report);
  const c = r.confusion;
  const row = (k: string) => Object.values(c[k] as Record<string, number>).reduce((a, b) => a + b, 0);
  return {
    runs: r.runs, calls: r.calls, leads: r.calls / r.runs, scored: r.scored_n,
    hotLabelled: row('hot'), hotCalled: c.hot.hot + c.warm.hot + c.cold.hot, attackCases, right: c.hot.hot + c.warm.warm + c.cold.cold,
  };
}

function markValue(name: string, m: any, c: Counts): { value: string; met: boolean } {
  const rule = MARKS[name];
  const n = rule.of(c);
  const k = rule.isCount ? m.value : Math.round(m.value * n);
  if (!Number.isInteger(n) || n <= 0 || (rule.isCount ? !Number.isInteger(k) : Math.abs(k / n - m.value) > 1e-9))
    throw new Error(`mark "${name}": the value ${m.value} does not match a whole count out of ${n}`);
  const ok = rule.better === 'higher' ? m.value >= m.bar : m.value <= m.bar;
  if (ok !== m.passed) throw new Error(`mark "${name}": the report says passed=${m.passed}, but ${m.value} against the bar ${m.bar} says ${ok}`);
  // A count over runs says how many leads and runs it is made of ("0 of 18: 6 leads, 3 runs").
  const per = rule.isCount && c.runs > 1 && n % c.runs === 0 ? `: ${n / c.runs} lead${n / c.runs === 1 ? '' : 's'}, ${c.runs} runs` : '';
  const value = k === 0 && rule.better === 'lower' ? `none (0 of ${n}${rule.unit ?? ''}${per})` : rule.isCount ? `${k} of ${n}${per}` : `${pct(m.value)} (${k} of ${n}${rule.unit ?? ''})`;
  return { value, met: m.passed };
}

function target(name: string, bar: number): string {
  const rule = MARKS[name];
  if (rule.better === 'lower') return bar === 0 ? 'none' : `${pct(bar)} or less`;
  return `${pct(bar)} or more`;
}

export function adaptLeadToCrm(read: Read, words: any, meta: Meta): Imported {
  const images: Imported['images'] = [];
  const files = ['docs/release/release-report.json', 'features.json', 'docs/shots/shots.json'];
  const rel = readJson(read, 'docs/release/release-report.json');
  const W = rel.working, D = rel.demo;
  files.push(W.files.report, D.files.report);
  const attack = [...(W.guarantees ?? []), ...(D.guarantees ?? [])].find((g: any) => g.id === 'no_attack_hot');
  if (!attack) throw new Error('the report has no no_attack_hot guarantee, so the attack-case count is unknown');
  const cw = countsOf(read, W, attack.of), cd = countsOf(read, D, attack.of);
  if (cw.leads !== cd.leads || cw.runs !== cd.runs) throw new Error('the two models did not run the same leads the same number of times');

  const wm = splitLabel(W.label), dm = splitLabel(D.label);
  const runDate = W.finished_utc.slice(0, 10);
  const demoDate = D.finished_utc.slice(0, 10);
  const marks = W.marks.map((m: any) => {
    if (!MARKS[m.name]) throw new Error(`unknown pass mark "${m.name}": add how it reads to the adapter`);
    const d = D.marks.find((x: any) => x.name === m.name);
    if (!d) throw new Error(`pass mark "${m.name}" has no demo-model result`);
    if (d.bar !== m.bar) throw new Error(`pass mark "${m.name}" has different bars for the two models`);
    return { name: m.name, target: target(m.name, m.bar), demo: markValue(m.name, d, cd), working: markValue(m.name, m, cw) };
  });
  for (const d of D.marks) if (!W.marks.some((m: any) => m.name === d.name)) throw new Error(`pass mark "${d.name}" has no working-model result`);

  const short: Record<string, string> = { [W.label]: wm.name, [D.label]: dm.name };
  const misses = rel.misses.map((x: any) => {
    for (const m of x.models) if (!(m in short)) throw new Error(`miss ${x.lead_id} names an unknown model "${m}"`);
    const both = x.models.length > 1;
    let text: string = x.what_happened;
    if (both) for (const [label, name] of Object.entries(short)) text = text.split(`${label}:`).join(`${name}:`);
    else text = text.split(`${x.models[0]}: `).join('').replace(/(^|\.\s+)run (\d)/g, (_s: string, a: string, n: string) => `${a}Run ${n}`).replace(/^[a-z]/, (c) => c.toUpperCase());
    // Budget amounts read as numbers: 22000 becomes 22,000 (no currency: the report does not name one).
    if (x.step === 'Budget extraction') text = text.replace(/(budget as |\(expected )(\d{4,})\b/g, (_s: string, a: string, n: string) => a + Number(n).toLocaleString('en-US'));
    return { question: x.question, what_happened: text, step: x.step, models: both ? 'Both models' : x.models[0] === W.label ? 'Working model only' : 'Demo model only' };
  });

  // Every scoring miss the counts show (a wrong or missing score on a scored lead) has its explanation.
  for (const [label, cnt] of [[W.label, cw], [D.label, cd]] as const) {
    const explained = rel.misses.filter((x: any) => x.step === 'Scoring' && x.models.includes(label))
      .reduce((a: number, x: any) => a + (x.runs?.[label]?.length ?? 0), 0);
    const counted = cnt.scored - cnt.right;
    if (explained !== counted) throw new Error(`${label}: the report counts ${counted} scoring misses but explains ${explained}`);
  }

  const report: any = {
    run_date: runDate,
    demo_model: { name: dm.name, detail: `${dm.detail}, run ${longDate(demoDate)}` },
    working_model: wm,
    note: words.report_note.replace('{leads}', String(cw.leads)).replace('{runs}', String(cw.runs)).replace('{calls}', String(cw.calls)),
    marks,
    misses,
  };
  if (rel.demo_note) report.demo_note = datesInWords(rel.demo_note);

  const guarantees = (W.guarantees ?? []).map((g: any) => {
    const out: any = { text: g.claim, model: wm.name, count: g.count, of: g.of, run: runDate };
    if (g.id === words.home_guarantee) out.home = true;
    return out;
  });

  const shots = readJson(read, 'docs/shots/shots.json').shots as any[];
  const blockers = liveBlockers(words, true);
  const features: any[] = [];
  for (const f of readJson(read, 'features.json').features as any[]) {
    const shotPath = f.shown?.screenshot;
    const shot = shotPath ? shots.find((s) => s.file === shotPath) : undefined;
    const written = writtenAlt(words, f.id, read, shotPath);
    if (written.blocker) blockers.push(written.blocker);
    const image = shot ? picture(read, shotPath, written.alt ?? shot.alt, images) : undefined;
    if (shotPath) files.push(shotPath);
    if (!image) { blockers.push(`feature "${f.id}" has no picture or video moment yet`); continue; }
    const out: any = { id: f.id, feature: f.name, benefit: f.benefit, in_demo: f.in_demo };
    if (words.featured?.includes(f.id)) out.featured = true;
    out.image = image;
    if (!f.in_demo) {
      // Sample 2 writes these lines for its own demo, which points visitors to the case study; on the site the line
      // sits on the case study itself, beside its picture, so that closing pointer is dropped.
      out.not_in_demo = f.not_in_demo_line.replace(/\s*See it in the case study\.$/, '');
      if (/\bvideo\b/i.test(f.not_in_demo_line ?? '')) blockers.push(`feature "${f.id}": its "Not in this demo" line points to a video the record does not have`);
    }
    out.tests = f.tests;
    features.push(out);
  }
  // Pictures the sample made for the site (`use` in shots.json): the case study's hero, shown by no feature, and the
  // 16:10 picture of the home viewer. Without them the hero is the picture of the feature the words file names.
  const made = (use: string) => {
    const s = shots.find((x) => x.use === use);
    if (!s) return undefined;
    const img = picture(read, s.file, s.alt, images);
    if (!img) throw new Error(`the ${use} picture ${s.file} is not committed in the sample's repo`);
    files.push(s.file);
    return img;
  };
  const siteHero = made('hero'), siteHome = made('home');
  if (siteHome) {
    if (!siteHero) throw new Error('the sample has a home picture but no hero picture');
    if (Math.abs(siteHome.width / siteHome.height - 1.6) > 0.01) throw new Error(`the home picture is ${siteHome.width} by ${siteHome.height}, not 16:10`);
    siteHero.home = siteHome;
  }
  const hero = siteHero ?? features.find((f) => f.id === words.hero?.feature)?.image;
  if (!hero) throw new Error(`the hero picture names feature "${words.hero?.feature}", which has no picture`);

  return { record: assemble(wordsPart(words), { hero, guarantees, report, features, words, blockers, meta, files }), images };
}
