// Batch 3 copy: straight quotes become typographic ones in the text visitors read (ux-copy and Hallmark F1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smartQuotes, plainQuotes } from '../scripts/typography.ts';

test('apostrophes and double quotes in text become typographic', () => {
  assert.equal(smartQuotes('<p>the model&#39;s run says &quot;not in the documents&quot; (&quot;yes&quot;)</p>'),
    '<p>the model’s run says “not in the documents” (“yes”)</p>');
  assert.equal(smartQuotes("<li>'quoted' and it's</li>"), '<li>‘quoted’ and it’s</li>');
});

test('tags, attributes, scripts and styles are left alone', () => {
  const html = `<a href="/x" data-x='y' title="it's">ok</a><script>var a = "b", c = 'd';</script><style>a{content:"x"}</style>`;
  assert.equal(smartQuotes(html), html);
});

test('plainQuotes undoes it, so checks can compare record text with page text', () => {
  assert.equal(plainQuotes('the model’s “run” ‘x’'), `the model's "run" 'x'`);
});

test('audit M2: quotes read across tags; a leading apostrophe in a year; code and pre untouched', () => {
  assert.equal(smartQuotes("<p><b>Brightnook</b>'s page</p>"), '<p><b>Brightnook</b>’s page</p>');
  assert.equal(smartQuotes('<p>"<a href="/x">the run</a>" said</p>'), '<p>“<a href="/x">the run</a>” said</p>');
  assert.equal(smartQuotes("<p>the '90s</p>"), '<p>the ’90s</p>');
  assert.equal(smartQuotes(`<code>a = "b"</code><pre>'c'</pre>`), `<code>a = "b"</code><pre>'c'</pre>`);
});

test('batch 3 recheck N2: a quote that starts a block after a closing tag opens', () => {
  assert.equal(smartQuotes('<h3>Spam filter</h3><p>"Free money" posts</p>'), '<h3>Spam filter</h3><p>“Free money” posts</p>');
  assert.equal(smartQuotes("<td>Scoring</td><td>'hot' lead</td>"), '<td>Scoring</td><td>‘hot’ lead</td>');
  assert.equal(smartQuotes('<p>one</p><br>"two"'), '<p>one</p><br>“two”');
});

test('a quote after an equals sign opens (a typed command in a sample\'s ticket)', () => {
  assert.equal(smartQuotes('<p>items="8 oz cups, case" quantity=12</p>'), '<p>items=“8 oz cups, case” quantity=12</p>');
});
