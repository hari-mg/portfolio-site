// The case-study kind (Agam; Hari, 2026-12-28: "Add it now", listed on home without a demo; "Live product"; "Yes, keep
// it private"). Samples keep every rule they had. Decision these feed: whether Agam's page can be built and listed
// without loosening anything for a sample.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adaptAgam } from '../scripts/adapters/agam.ts';
import { checkFeatures, checkLabel, checkNoDemoOrCode, validateRecord } from '../scripts/checks.ts';
import { demoTargets } from '../scripts/kit.ts';
import { headingOf, inOrder, isLive } from '../scripts/records.ts';
import { goodRecord } from './good-record.ts';

const clone = <T>(x: T): T => structuredClone(x);
const LIVE = '<p class="label">Live product, shown with made-up data<span>My own project, not client work.</span></p>';
const SAMPLE = '<p class="label">Sample project with made-up data. Testwell Ltd is not a real company.</p>';

function png(w: number, h: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'ascii'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}
const words = {
  kind: 'case-study', slug: 'agam', title: 'A made-up product', line: 'One line about it', label: 'Live product, shown with made-up data',
  label_note: 'My own project, not client work.', lede: 'A record used only by the tests.', company: 'The Test family',
  flow: { in: 'Many jobs', build: 'One list', out: 'Next step' }, problem: 'A test problem statement, long enough to pass.',
  why_no_demo: 'The live product is private, so these pictures show it.',
  features: [
    { id: 'tasks', n: 1, featured: true, device: 'laptop', feature: 'The whole list', benefit: 'Read one job in full.', image: { file: '01-tasks.png', dark: '01-tasks-dark.png', alt: 'The list on a laptop' }, tests: ['a test'] },
    { id: 'talk', n: 2, featured: true, device: 'phone', feature: 'Questions on the job', benefit: 'The answer stays with it.', image: { file: '03b.png', alt: 'Comments on a phone' }, image2: { file: '03a.png', alt: 'The top of the job' }, tests: ['a test'] },
    { id: 'board', n: 3, device: 'laptop', feature: 'A board of stages', benefit: 'See where work piles up.', image: { file: '04.png', alt: 'The board on a laptop' }, tests: ['a test'] },
  ],
  choices_title: 'Three choices behind it', choices: [{ name: 'One choice', text: 'And the reason for it.' }],
  made: 'I decided what it does. Claude Code wrote the code.', tested: ['Many automatic checks passed.'],
};
const files = (w: any = words): Record<string, Buffer> => ({
  'words.json': Buffer.from(JSON.stringify(w)), 'pictures/01-tasks.png': png(2880, 1800), 'pictures/01-tasks-dark.png': png(2880, 1800),
  'pictures/03a.png': png(1170, 2532), 'pictures/03b.png': png(1170, 2532), 'pictures/04.png': png(2880, 1800),
});
const agam = (f = files()) => adaptAgam((p: string) => f[p], { slug: 'agam' }, { repo: 'agam-case-study', commit: 'abc1234', imported: '2026-12-28' });

test('the agreed words and pictures come in as they are: nothing reworded, every picture named, both parts of a two-part one', () => {
  const { record, images, asTaken } = agam();
  assert.deepEqual(validateRecord(record), []);
  for (const k of ['kind', 'slug', 'title', 'line', 'label', 'label_note', 'lede', 'company', 'flow', 'problem', 'why_no_demo', 'choices_title', 'choices', 'made', 'tested'] as const) assert.deepEqual(record[k], (words as any)[k], k);
  assert.deepEqual(record.features.map((f: any) => [f.id, f.feature, f.benefit, f.tests]), words.features.map((f) => [f.id, f.feature, f.benefit, f.tests]));
  assert.deepEqual(record.features[1].image2, { file: 'img/03a.png', alt: 'The top of the job', width: 1170, height: 2532, tall: true });
  assert.equal(record.features[0].image.dark, 'img/01-tasks-dark.png');
  assert.deepEqual(images.map((i) => i.to).sort(), ['img/01-tasks-dark.png', 'img/01-tasks.png', 'img/03a.png', 'img/03b.png', 'img/04.png']);
  assert.equal(asTaken, true, 'whole app screens with their own margins are not trimmed');
  assert.deepEqual(record.hero_image.home, { file: 'img/01-tasks.png', dark: 'img/01-tasks-dark.png', width: 2880, height: 1800 });
  assert.ok(!('number' in record) && !('in_demo' in record.features[0]));
});

test('a missing picture, a missing dark copy or a first picture that is not 16:10 stops the import', () => {
  for (const p of ['pictures/04.png', 'pictures/03a.png', 'pictures/01-tasks-dark.png']) { const f = files(); delete f[p]; assert.throws(() => agam(f), new RegExp(p.split('/')[1].replace('.', '\\.'))); }
  assert.throws(() => agam({ ...files(), 'pictures/01-tasks.png': png(1170, 2532) }), /16:10/);
});

test('a case study is listed without a demo or code; a sample still needs both; a blocker keeps either off', () => {
  const { record } = agam();
  assert.equal(isLive(record), true);
  assert.equal(isLive({ ...record, blockers: ['waits for a yes'] }), false);
  assert.equal(isLive(goodRecord), true);
  for (const k of ['demo_url', 'code_url', 'report']) { const s = clone(goodRecord); delete s[k]; assert.equal(isLive(s), false, `a sample with no ${k}`); }
  assert.deepEqual(demoTargets([record]), [], 'the daily check has nothing to open');
});

test('case studies come after every sample, and the heading counts only the samples', () => {
  const s = (number: number) => ({ kind: 'sample', number }), c = { kind: 'case-study' };
  assert.deepEqual([c, s(2), s(1)].sort(inOrder), [s(1), s(2), c]);
  assert.equal(headingOf(5, 1), 'Five samples and a live product');
  assert.equal(headingOf(5, 0), 'Five samples');
  assert.equal(headingOf(1, 0), 'One sample');
});

test('the record: a case study has no number, demo, code, results or in_demo; a sample has none of the case-study fields', () => {
  const { record } = agam();
  for (const extra of [{ number: 7 }, { demo_url: 'https://live-app.hariharanmohan.com/' }, { code_url: 'https://github.com/hari-mg/live-app' }, { guarantees: [] }, { report: goodRecord.report }, { try_note: 'Try it.' }])
    assert.ok(validateRecord({ ...record, ...extra }).length > 0, `a case study with ${Object.keys(extra)[0]}`);
  for (const k of ['label', 'label_note', 'why_no_demo', 'choices_title', 'choices', 'made']) {
    const r: any = clone(record); delete r[k];
    assert.ok(validateRecord(r).length > 0, `a case study without ${k}`);
    assert.ok(validateRecord({ ...goodRecord, [k]: (record as any)[k] }).length > 0, `a sample with ${k}`);
  }
  const inDemo = clone(record); inDemo.features[0].in_demo = true;
  assert.ok(validateRecord(inDemo).length > 0, 'a case-study feature that says it is in a demo');
  const s = clone(goodRecord); delete s.features[0].in_demo;
  assert.ok(validateRecord(s).length > 0, 'a sample feature that does not say whether it is in the demo');
});

test('each kind fails with the other\'s label, and with both', () => {
  assert.deepEqual(checkLabel(SAMPLE, 'sample'), []);
  assert.deepEqual(checkLabel(LIVE, 'case-study'), []);
  assert.ok(checkLabel(LIVE, 'sample').length > 0);
  assert.ok(checkLabel(SAMPLE, 'case-study').length > 0);
  assert.ok(checkLabel(SAMPLE + LIVE, 'sample').length > 0);
  assert.ok(checkLabel(SAMPLE + LIVE, 'case-study').length > 0);
  assert.ok(checkLabel(LIVE.replace('My own project, not client work.', ''), 'case-study').length > 0, 'without the line under it');
});

test('a case-study page promises no demo and no code, and never links to the live app', () => {
  const ok = '<a href="/">Home</a><a href="/samples/agam/img/x.webp">Picture</a><a href="https://github.com/hari-mg/portfolio-site">How this site is built</a><p>Claude Code wrote the code.</p>';
  assert.deepEqual(checkNoDemoOrCode(ok), []);
  for (const bad of ['<a href="/x/">Try the demo</a>', '<a href="/x/">Read the code</a>', '<a href="https://github.com/hari-mg/live-app">Agam</a>', '<a href="https://live-app.hariharanmohan.com/">Agam</a>', '<p>Preview: the demo and the code are not live yet.</p>',
    '<p>See the live demo at live-app.hariharanmohan.com</p>', '<a href="//live-app.hariharanmohan.com/">Agam</a>', "<a href='https://live-app.hariharanmohan.com/'>Agam</a>", '<a href="https://live-app.hariharanmohan.com/">How this site is built</a>', '<p>The code is public</p>', '<p>Sample 7. Demo coming soon</p>', '<p>Source on GitHub</p>'])
    assert.ok(checkNoDemoOrCode(ok + bad).length > 0, bad);
});

test('a case study carries exactly the label Hari agreed ("Live product"), so a sample cannot be listed by calling itself one', () => {
  const { record } = agam();
  assert.ok(validateRecord({ ...record, label: 'Live product' }).length > 0);
  assert.ok(validateRecord({ ...record, label_note: 'A project.' }).length > 0);
});

test('every case-study feature is on the page, with every picture it has', () => {
  const { record } = agam();
  const html = record.features.map((f: any) => `<li data-feature="${f.id}"><img alt="${f.image.alt}">${f.image2 ? `<img alt="${f.image2.alt}">` : ''}</li>`).join('');
  assert.deepEqual(checkFeatures(record, html), []);
  assert.ok(checkFeatures(record, html.replace('The top of the job', '')).length > 0);
});
