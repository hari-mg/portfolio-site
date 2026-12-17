// Batch 3, iPhone Safari in the iOS Simulator: a hover underline stuck after a tap on a fact. Hover styles apply
// only on devices that can hover.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/** Each rule's selector with the at-rule preludes around it. */
function rules(css: string): { selector: string; within: string[] }[] {
  const out: { selector: string; within: string[] }[] = [];
  const stack: string[] = [];
  let buf = '';
  for (const c of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (c === '{') { const p = buf.trim(); if (p.startsWith('@')) stack.push(p); else { out.push({ selector: p, within: [...stack] }); stack.push(''); } buf = ''; }
    else if (c === '}') { stack.pop(); buf = ''; }
    else if (c === ';' && stack.length === 0) buf = '';
    else buf += c;
  }
  return out;
}

test('every :hover rule in site.css sits inside @media (hover:hover)', () => {
  const loose = rules(readFileSync('src/assets/site.css', 'utf8'))
    .filter((r) => r.selector.includes(':hover') && !r.within.some((w) => /@media[^{]*\(hover:\s*hover\)/.test(w)))
    .map((r) => r.selector);
  assert.deepEqual(loose, []);
});

test('the rule reader sees a hover rule inside the media block', () => {
  assert.deepEqual(rules('a{x:1}@media (hover:hover){a:hover{y:2}}').map((r) => [r.selector, r.within]), [['a', []], ['a:hover', ['@media (hover:hover)']]]);
});
