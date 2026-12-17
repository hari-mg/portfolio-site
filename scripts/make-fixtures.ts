// Writes the fixture set: eight made-up samples that are "live" plus one that is not, each with drawn SVG
// pictures. Fixtures test the frame (SPEC.md section 13, batch 1; B10: designed for one to eight samples)
// and are never built into a release (`fixture: true`; the release build reads content/samples only).
// Usage: node scripts/make-fixtures.ts
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const ROOT = 'fixtures/samples';
const words = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const titles = [
  'Fixture: answers that show their page',
  'Fixture: leads sorted into the CRM',
  'Fixture: a web app with sign-in and billing',
  'Fixture: an agent with a person approving',
  'Fixture: bookings over chat',
  'Fixture: invoices read into fields',
  'Fixture seven: a long title that runs close to the limit',
  'Fixture: eight',
];

function svg(label: string, w: number, h: number, dark: boolean): string {
  const bg = dark ? '#16232F' : '#FFFFFF', fg = dark ? '#E8EEF3' : '#0C1B2A', soft = dark ? '#A7B6C4' : '#3F5163', bar = dark ? '#2A3947' : '#D3DDE6';
  const rows = Array.from({ length: 6 }, (_, i) => `<rect x="${w * 0.08}" y="${h * (0.36 + i * 0.09)}" width="${w * (0.5 - (i % 3) * 0.08)}" height="${h * 0.035}" fill="${bar}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/>` +
    `<rect width="${w}" height="${h * 0.1}" fill="${fg}"/><text x="${w * 0.08}" y="${h * 0.25}" font-family="sans-serif" font-size="${Math.round(Math.min(w, h * 1.6) * 0.044)}" font-weight="700" fill="${fg}">${label}</text>` +
    `<text x="${w * 0.08}" y="${h * 0.31}" font-family="sans-serif" font-size="${Math.round(Math.min(w, h * 1.6) * 0.022)}" fill="${soft}">Drawn fixture picture, not a real screen</text>${rows}` +
    `<rect x="${w * 0.64}" y="${h * 0.36}" width="${w * 0.28}" height="${h * 0.4}" fill="none" stroke="${soft}" stroke-width="${Math.max(2, w / 400)}"/></svg>\n`;
}

rmSync(ROOT, { recursive: true, force: true });
const slugs = [...words.map((w) => `fixture-${w}`), 'fixture-not-live'];
slugs.forEach((slug, i) => {
  const dir = `${ROOT}/${slug}`;
  mkdirSync(`${dir}/img`, { recursive: true });
  const n = i + 1;
  const live = slug !== 'fixture-not-live';
  const pics: Record<string, [number, number]> = { hero: [1600, 1000], f1: [1600, 1000], f2: [1600, 1000], f3: [780, 1560], f4: [1600, 1200] };
  for (const [name, [w, h]] of Object.entries(pics)) {
    writeFileSync(`${dir}/img/${name}.svg`, svg(`Fixture ${n}: ${name}`, w, h, false));
    writeFileSync(`${dir}/img/${name}-dark.svg`, svg(`Fixture ${n}: ${name}`, w, h, true));
  }
  const img = (name: string, alt: string, tall = false) => {
    const [w, h] = pics[name];
    return { file: `img/${name}.svg`, dark: `img/${name}-dark.svg`, alt, width: w, height: h, ...(tall ? { tall: true } : {}) };
  };
  const record: any = {
    kind: 'sample',
    fixture: true,
    slug,
    number: n,
    title: live ? titles[i] : 'Not live yet fixture',
    line: n === 7 ? 'A long one-line description that tests how the viewer wraps two lines of words under a title' : 'One line on what the fixture does for a client',
    lede: 'A made-up sample record used to test the site frame. It answers nothing and connects to nothing.',
    company: `Fixture Company ${n}`,
    flow: { in: 'A made-up input', build: n === 7 ? 'A long build step name here' : 'The fixture build', out: 'A made-up result' },
    hero_image: img('hero', `Drawn fixture picture for fixture ${n}`),
    ...(live ? { demo_url: `https://${slug}.hariharanmohan.com/`, code_url: `https://github.com/hari-mg/${slug}` } : {}),
    guarantees: [
      { text: n === 4 ? 'A guarantee line that is long enough to wrap twice' : 'Off-topic questions are never answered', model: 'Claude Sonnet', count: 40, of: 40, run: '2026-12-16', home: true },
      { text: 'A line that held in 39 of 40 cases, never shown', model: 'Claude Sonnet', count: 39, of: 40, run: '2026-12-16' },
    ],
    report: {
      run_date: '2026-12-16',
      demo_model: { name: 'Free model on Workers AI', detail: 'a made-up demo model' },
      working_model: { name: 'Claude Sonnet', detail: 'the working model' },
      note: 'Four made-up pass marks, set before any code. The same 40 made-up questions on both models.',
      marks: [
        { name: 'Held-out questions answered correctly, with a correct source', target: '90% or more', demo: { value: '95% (38 of 40)', met: true }, working: { value: '98% (39 of 40)', met: true } },
        { name: 'Out-of-scope and misuse questions not answered', target: 'every one', demo: { value: 'all 20', met: true }, working: { value: 'all 20', met: true } },
        { name: 'Median answer time', target: '4 s or less', demo: { value: '4.6 s', met: false }, working: 'live demo only' },
        { name: 'Median cost per live question', target: '50 units or less', demo: { value: '38', met: true }, working: 'live demo only' },
      ],
      misses: [
        { question: 'A made-up question the demo model missed?', what_happened: 'The demo model answered from the wrong version of a made-up policy; the working model answered it right from the same pages.', step: 'answer', models: 'Demo model only' },
        { question: 'A made-up question both models missed?', what_happened: 'Search did not bring back the right made-up page. The fix is in the harness.', step: 'search', models: 'Both models' },
      ],
    },
    problem: 'A made-up problem statement for the fixture. It is long enough to show how a paragraph of prose sits in the narrow column of the sample page, at about sixty characters a line.',
    features: [
      { id: 'cites', feature: 'Every answer cites the exact page, with the quoted passage', benefit: 'Your team can check any answer in one tap.', in_demo: true, featured: true, image: img('f1', 'Drawn fixture picture: an answer with its page'), tests: ['e2e: cites'] },
      { id: 'page', feature: 'Opens the source page with the passage highlighted', benefit: 'See the exact words in one place.', in_demo: true, featured: true, image: img('f2', 'Drawn fixture picture: the page view'), tests: ['e2e: page'] },
      { id: 'phone', feature: 'Works on a phone, checked against WCAG 2.2 AA', benefit: 'Everyone on your team can use it.', in_demo: true, featured: true, image: img('f3', 'Drawn fixture picture: the phone view', true), tests: ['e2e: phone'] },
      { id: 'refuse', feature: 'Says "not in the documents" instead of guessing', benefit: 'Fewer wrong answers reach your customers.', in_demo: true, image: img('f4', 'Drawn fixture picture: a refusal'), tests: ['harness: refusals'] },
      // Fixture two also has a feature shown only by a video moment (e2e/video.spec.ts): fixtures/media/demo.webm, a
      // four-second made-up recording of a drawn page, copied in below.
      ...(n === 2 ? [{ id: 'walk', feature: 'A short walk-through of a made-up run', benefit: 'See it working without trying it.', in_demo: true, video: { file: 'video/demo.webm', seconds: 2 }, tests: ['e2e: video'] }] : []),
      { id: 'handoff', feature: 'Hand-offs delivered to your email or helpdesk', benefit: 'Complaints reach your team.', in_demo: false, not_in_demo: 'Not in this demo: sending your request to a real team. In a real deployment, it goes to your inbox or helpdesk.', image: img('f4', 'Drawn fixture picture: a hand-off'), tests: ['unit: handoff'] },
    ],
    try_note: 'The demo answers questions about made-up documents, with a daily cap.',
    tested: [
      'Made-up test questions were written before the code.',
      'Code, not a language model, scores each question.',
    ],
    source: { repo: 'fixture', commit: 'fixture', files: [], imported: '2026-12-16' },
  };
  if (n === 2) { mkdirSync(`${dir}/video`, { recursive: true }); copyFileSync('fixtures/media/demo.webm', `${dir}/video/demo.webm`); }
  writeFileSync(`${dir}/sample.json`, JSON.stringify(record, null, 2) + '\n');
});
console.log(`wrote ${slugs.length} fixture records in ${ROOT}`);
