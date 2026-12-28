// Checks on records and built pages (SPEC.md sections 5 and 8). Each case has a side that must pass
// and a side that must fail, so a check that never fires is caught too (lesson test-a-skill-before-trusting-it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRecord, shownGuarantees, homeGuarantee,
  checkHomeResults, checkContact, checkDemoLinks, checkTokens, checkLabel, checkFeatures,
  linkTargets, idsOf,
} from '../scripts/checks.ts';
import { goodRecord } from './good-record.ts';

const clone = <T>(x: T): T => structuredClone(x);

test('a good record validates', () => {
  assert.deepEqual(validateRecord(goodRecord), []);
});

test('schema: a title over 60 characters fails', () => {
  const r = clone(goodRecord); r.title = 'x'.repeat(61);
  assert.ok(validateRecord(r).length > 0);
});

test('schema: an off-demo feature without its "Not in this demo" line fails', () => {
  const r = clone(goodRecord); r.features[0].in_demo = false;
  assert.ok(validateRecord(r).some((e) => e.includes('not_in_demo')));
});

// One other opening is allowed: sample 5's agreed line about its stand-in phone (Hari, 2026-12-27).
test('a demo line may open with the stand-in phone, and with nothing else new', () => {
  const says = (line: string) => { const r: any = clone(goodRecord); r.features.find((f: any) => !f.in_demo).not_in_demo = line; return validateRecord(r).filter((e) => e.includes('not_in_demo')); };
  assert.deepEqual(says('In the demo, the phone is a stand-in. Your own number needs its own set-up.'), []);
  assert.ok(says('In the demo, it all works.').length > 0);
  assert.ok(says('The phone is a stand-in.').length > 0);
});

test('schema: a feature with no picture and no video moment fails (D-59)', () => {
  const r = clone(goodRecord); delete r.features[0].image;
  assert.ok(validateRecord(r).length > 0);
});

test('schema: a feature with no test fails (D-59)', () => {
  const r = clone(goodRecord); r.features[0].tests = [];
  assert.ok(validateRecord(r).length > 0);
});

test('schema: a demo link outside hariharanmohan.com fails', () => {
  const r = clone(goodRecord); r.demo_url = 'https://example.com/demo';
  assert.ok(validateRecord(r).length > 0);
});

test('rules: two home guarantees fail', () => {
  const r = clone(goodRecord); r.guarantees.forEach((g: any) => { g.home = true; });
  assert.ok(validateRecord(r).some((e) => e.includes('home')));
});

test('rules: a guarantee naming a model other than the working model fails', () => {
  const r = clone(goodRecord); r.guarantees[0].model = 'Some other model';
  assert.ok(validateRecord(r).some((e) => e.includes('model')));
});

test('D-63: a guarantee below 100% is never shown', () => {
  const r = clone(goodRecord); r.guarantees[0].count = 39; r.guarantees[0].of = 40;
  assert.equal(shownGuarantees(r).some((g) => g.text === r.guarantees[0].text), false);
  assert.equal(homeGuarantee(r), undefined);
});

test('D-63: the home guarantee at 100% is shown', () => {
  assert.equal(homeGuarantee(goodRecord)?.text, goodRecord.guarantees.find((g: any) => g.home)?.text);
});

test('D-63 home text: 97% fails, 99.5% and 100% pass, the 75% Design fact passes by name', () => {
  assert.ok(checkHomeResults('Held in 97% of cases').length > 0);
  assert.ok(checkHomeResults('38 of 40 answered').length > 0);
  assert.deepEqual(checkHomeResults('Held in 99.5% of cases, all 40 of 40'), []);
  assert.deepEqual(checkHomeResults('a low-code configurator that cut client deployment time by 75%'), []);
  assert.ok(checkHomeResults('cut errors by 75%').length > 0);
});

test('contact details: mailto, tel, wa.me, an email and a phone number all fail', () => {
  for (const bad of [
    '<a href="mailto:x@y.com">mail</a>', '<a href="tel:+6512345678">call</a>', '<a href="https://wa.me/6512345678">chat</a>',
    '<p>write to someone@example.com</p>', '<p>call +65 9123 4567</p>', '<p>call 98765 43210</p>',
  ]) assert.ok(checkContact(bad).length > 0, bad);
});

test('contact details: platform and social links fail; allowed hosts pass', () => {
  for (const bad of ['https://www.upwork.com/freelancers/x', 'https://contra.com/x', 'https://www.linkedin.com/in/x', 'https://github.com/someone-else/x'])
    assert.ok(checkContact(`<a href="${bad}">x</a>`).length > 0, bad);
  assert.deepEqual(checkContact('<a href="https://doc-qa.hariharanmohan.com/">demo</a> <a href="https://github.com/hari-mg/doc-qa">code</a> <a href="/samples/doc-qa/">case</a>'), []);
});

test('contact details: the site loads no outside script, Cloudflare\'s counter included (Cloudflare adds that one at the edge)', () => {
  assert.ok(checkContact(`<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "abc"}'></script>`).length > 0);
  assert.ok(checkContact('<a href="https://static.cloudflareinsights.com/beacon.min.js">x</a>').length > 0);
  assert.ok(checkContact('<img src="https://static.cloudflareinsights.com/beacon.min.js">').length > 0);
});

test('contact details: dates, versions and counts are not phone numbers', () => {
  assert.deepEqual(checkContact('<p>April 2025 to November 2026; 2026-12-16; 1.66.0; 60 pages; 120 of 120</p>'), []);
});

test('"Try the demo" must link to a live demo address', () => {
  assert.ok(checkDemoLinks('<a class="btn" href="#">Try the demo</a>').length > 0);
  assert.ok(checkDemoLinks('<a href="/samples/x/">Try the demo</a>').length > 0);
  assert.deepEqual(checkDemoLinks('<a class="btn" href="https://doc-qa.hariharanmohan.com/">Try the demo</a>'), []);
});

test('token test: a raw colour, a second font or a rounded corner fails', () => {
  assert.ok(checkTokens('.a{color:#ff0000}').length > 0);
  assert.ok(checkTokens('.a{background:rgb(1,2,3)}').length > 0);
  assert.ok(checkTokens('.a{font-family:Arial}').length > 0);
  assert.ok(checkTokens('.a{border-radius:8px}').length > 0);
  assert.ok(checkTokens('.a{color:red}').length > 0);
  assert.deepEqual(checkTokens('.a{color:var(--ink);font-family:var(--font);border-radius:0;background:transparent;border-color:currentColor}'), []);
});

test('every sample page carries the made-up-data label', () => {
  assert.ok(checkLabel('<main>no label</main>', 'sample').length > 0);
  assert.deepEqual(checkLabel('<p class="label">Sample project with made-up data. Brightnook is not a real company.</p>', 'sample'), []);
});

test('D-59 on the page: each feature appears, and each off-demo one with its "Not in this demo" line', () => {
  const r = clone(goodRecord);
  const html = r.features.map((f: any) => `<li data-feature="${f.id}"><h3>${f.feature}</h3><p>${f.not_in_demo ?? f.benefit}</p></li>`).join('');
  assert.deepEqual(checkFeatures(r, html), []);
  const off = r.features.find((f: any) => !f.in_demo);
  assert.ok(checkFeatures(r, html.replace(off.not_in_demo, 'nothing')).length > 0);
  assert.ok(checkFeatures(r, html.replace('data-feature="cites"', 'data-feature="gone"')).length > 0);
});

test('D-59 on the page: an off-demo line split by its bold lead-in still counts; a changed line still fails (UI review 2026-12-18)', () => {
  const r = clone(goodRecord);
  const off = r.features.find((f: any) => !f.in_demo);
  assert.ok(off.not_in_demo.startsWith('Not in this demo:'));
  const split = (t: string) => `<strong>Not in this demo:</strong>${t.slice(17)}`;
  const html = r.features.map((f: any) => `<li data-feature="${f.id}"><h3>${f.feature}</h3><p>${f.in_demo ? f.benefit : split(f.not_in_demo)}</p></li>`).join('');
  assert.deepEqual(checkFeatures(r, html), []);
  assert.ok(checkFeatures(r, html.replace(off.not_in_demo.slice(17), ' something else')).length > 0);
});

// Audit of batch 1 (2026-12-16): inputs that slipped past the first version of the checks.
test('audit: token test reads every declaration, including after a pseudo-class, and blocks gradients and shapes', () => {
  for (const bad of ['a:hover{color:red}', '.a{background-image:linear-gradient(red,blue)}', '.a{border-inline-start:2px solid red}',
    '.a{scrollbar-color:red blue}', '.a{-webkit-border-radius:8px}', '.a{clip-path:circle(50%)}', '@media (max-width:1px){.a:focus{outline-color:blue}}'])
    assert.ok(checkTokens(bad).length > 0, bad);
  assert.deepEqual(checkTokens('a:hover{text-decoration:underline;color:var(--soft)}@media (max-width:1px){.a{border-left:4px solid var(--ink)}}'), []);
});

test('audit: contact check catches protocol-relative, single-quoted and unquoted links, long digit runs, platform names and forms', () => {
  for (const bad of [
    '<a href="//www.upwork.com/x">u</a>', "<a href='https://contra.com/x'>c</a>", '<a href=https://www.linkedin.com/in/x>l</a>',
    '<p>+6591234567</p>', '<p>9876543210</p>', '<p>98765.43210</p>', '<p>Hire me on Upwork</p>', '<p>find me on LinkedIn</p>',
    '<form action="/x"><input></form>',
  ]) assert.ok(checkContact(bad).length > 0, bad);
  assert.deepEqual(checkContact('<p>Write a contract; send a message on the platform where you found me.</p>'), []);
});

test('audit: D-63 home check catches other ways of writing a fraction or percentage', () => {
  for (const bad of ['39/40 held', '39 out of 40', '39 of the 40', '97 percent of cases', 'a score of 0.97'])
    assert.ok(checkHomeResults(bad).length > 0, bad);
  assert.deepEqual(checkHomeResults('40/40 held, 40 out of 40, 100 percent'), []);
});

test('audit: a guarantee from another run than the report is refused', () => {
  const r = clone(goodRecord); r.guarantees[0].run = '2026-11-01';
  assert.ok(validateRecord(r).some((e) => e.includes('run')));
});

test('audit: "Try the demo" with markup inside the link is still checked', () => {
  assert.ok(checkDemoLinks('<a class="btn" href="#"><span>Try the demo</span></a>').length > 0);
  assert.ok(checkDemoLinks('<a href="/x/">Try the demo now</a>').length > 0);
});

// Recheck of batch 1 (2026-12-16): inputs that slipped past, and legitimate text that was refused.
test('recheck: contact check reads attributes and numeric entities', () => {
  for (const bad of ['<img alt="Hire me on Upwork" src="/a.png">', '<a title="hi@example.com" href="/">x</a>', '<p>x&#64;example.com</p>',
    '<meta name="x" content="call +65 9123 4567">', '<button aria-label="Contra profile">c</button>', '<iframe src="https://calendly.com/x"></iframe>'])
    assert.ok(checkContact(bad).length > 0, bad);
});

test('recheck: product channels and years are not contact details', () => {
  for (const ok of ['<h2>A WhatsApp support bot</h2>', '<p>Replies on Telegram in the demo.</p>', '<p>From 2019-2024 in product.</p>', '<p>Run 20261216.</p>', '<p>2019–2024</p>'])
    assert.deepEqual(checkContact(ok), [], ok);
  assert.ok(checkContact('<a href="https://wa.me/6591234567">chat</a>').length > 0);
});

test('recheck: D-63 home check reads more fraction forms, and leaves sample numbers and versions alone', () => {
  for (const bad of ['39 out of the 40', '39 in 40', '39 of all 40']) assert.ok(checkHomeResults(bad).length > 0, bad);
  for (const ok of ['Sample 3 of 8', 'version 0.1.0', '40 in 40']) assert.deepEqual(checkHomeResults(ok), [], ok);
});

test('recheck: token test reads custom properties, fallbacks, filters and nested rules; allows !important and line-through', () => {
  for (const bad of [':root{--brand:red}', '.a{color:var(--ink, red)}', '.a{filter:drop-shadow(0 0 2px red)}', '.a{color:red; &:hover{color:var(--ink)}}'])
    assert.ok(checkTokens(bad).length > 0, bad);
  assert.deepEqual(checkTokens('.a{color:var(--ink) !important;text-decoration:line-through}'), []);
});

test('recheck: "Try the demo" check reads spacing and other wording', () => {
  for (const bad of ['<a href="/x">Try  the\n demo</a>', '<a href="/x">Try the live demo</a>', '<a href="/x">Try our demo</a>'])
    assert.ok(checkDemoLinks(bad).length > 0, bad);
});

test('batch 3 links: paths come from href, src and every srcset entry; anchors name their page', () => {
  const html = '<a href="#work">w</a><a href="/samples/a/#top">t</a><a href="/samples/a/">a</a>'
    + '<picture><source srcset="/s/x-320.avif 320w, /s/x-640.avif 640w" sizes="1px"><img src="/s/x.jpeg"></picture><a href="https://x.hariharanmohan.com/">d</a>';
  const t = linkTargets(html);
  assert.deepEqual(t.paths.sort(), ['/s/x-320.avif', '/s/x-640.avif', '/s/x.jpeg', '/samples/a/', '/samples/a/'].sort());
  assert.deepEqual(t.anchors, [{ page: '', id: 'work' }, { page: '/samples/a/', id: 'top' }]);
});

test('batch 3 links: ids are read from id attributes only', () => {
  assert.deepEqual(idsOf('<section id="work"><p data-id="x">id="not"</p><h2 id=\'how\'></h2>'), ['work', 'how']);
});

test('audit S3: a fragment on a video or file is not a page anchor; ids are read only from tags', () => {
  const t = linkTargets('<a href="/samples/x/video/demo.mp4#t=12">v</a><a href="/samples/x/#what">w</a><a href="#top">t</a>');
  assert.deepEqual(t.anchors, [{ page: '/samples/x/', id: 'what' }, { page: '', id: 'top' }]);
  assert.ok(t.paths.includes('/samples/x/video/demo.mp4'));
  assert.deepEqual(idsOf('<p id="a">write id="x" in text</p>'), ['a']);
});

test('rules: a result with neither Met nor Not met is allowed only on a mark with no target (sample 4)', () => {
  const mark = (target: string) => ({ ...goodRecord, report: { ...goodRecord.report, marks: [{ name: 'Tricks that fooled it', target, demo: { value: '11 of 36 runs' }, working: { value: '1 of 36 runs' } }] } });
  assert.deepEqual(validateRecord(mark('None set')), []);
  assert.match(validateRecord(mark('none')).join(), /neither met nor not met/);
  const both = mark('None set'); (both.report.marks[0].working as any).met = true;
  assert.match(validateRecord(both).join(), /has no target/);
});
