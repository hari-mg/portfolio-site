// A small valid record for the check tests. Made-up data; not a real sample.
export const goodRecord: any = {
  kind: 'sample',
  fixture: true,
  slug: 'test-sample',
  number: 1,
  title: 'A test sample',
  line: 'Answers from documents and shows the page',
  lede: 'A record used only by the tests.',
  company: 'Testwell Ltd',
  flow: { in: 'Some documents', build: 'Search and answer', out: 'One answer' },
  hero_image: { file: 'img/hero.svg', alt: 'Drawn test picture', width: 1600, height: 1000 },
  demo_url: 'https://test-sample.hariharanmohan.com/',
  code_url: 'https://github.com/hari-mg/test-sample',
  guarantees: [
    { text: 'Off-topic questions are never answered', model: 'Claude Sonnet', count: 40, of: 40, run: '2026-12-16', home: true },
    { text: 'Every quote checked against its page', model: 'Claude Sonnet', count: 120, of: 120, run: '2026-12-16' },
  ],
  report: {
    run_date: '2026-12-16',
    demo_model: { name: 'Free model on Workers AI', detail: 'a test model' },
    working_model: { name: 'Claude Sonnet', detail: 'through the Mac adapter' },
    note: 'Two pass marks, set before any code.',
    marks: [
      { name: 'Questions answered right', target: '90% or more', demo: { value: '95% (38 of 40)', met: true }, working: { value: '98% (39 of 40)', met: true } },
      { name: 'Median answer time', target: '4 s or less', demo: { value: '2.9 s', met: true }, working: 'live demo only' },
    ],
    misses: [
      { question: 'A question it missed?', what_happened: 'It answered from the wrong page.', step: 'search', models: 'Demo model only' },
    ],
  },
  problem: 'A test problem statement, long enough to pass.',
  features: [
    { id: 'cites', feature: 'Cites the exact page', benefit: 'Anyone can check an answer.', in_demo: true, featured: true,
      image: { file: 'img/f1.svg', alt: 'Drawn test picture of a citation', width: 1600, height: 1000 }, tests: ['e2e cites'] },
    { id: 'handoff', feature: 'Hands over to a person', benefit: 'Complaints reach a person.', in_demo: false,
      not_in_demo: 'Not in this demo: sending to a real team.', video: { file: 'img/demo.mp4', seconds: 42 }, tests: ['unit handoff'] },
  ],
  try_note: 'The demo answers questions about made-up documents.',
  tested: ['Questions were written before the answering code.'],
  source: { repo: 'fixture', commit: 'fixture', files: [], imported: '2026-12-16' },
};
