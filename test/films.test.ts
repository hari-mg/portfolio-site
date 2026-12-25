// The film script's decisions (hosting/films.ts). The bytes themselves, sent by Cloudflare's own runtime, are checked in
// e2e/wrangler.spec.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import films, { partOf } from '../hosting/films.ts';

test('films: which part of the file a request asks for', () => {
  const cases: [string | null, ReturnType<typeof partOf>][] = [
    ['bytes=0-', { start: 0, end: 99 }], ['bytes=0-1', { start: 0, end: 1 }], ['bytes=40-', { start: 40, end: 99 }],
    ['bytes=40-49', { start: 40, end: 49 }], ['bytes=99-', { start: 99, end: 99 }], ['bytes=90-5000', { start: 90, end: 99 }],
    ['bytes=-10', { start: 90, end: 99 }], ['bytes=-5000', { start: 0, end: 99 }], [' Bytes=5-6 ', { start: 5, end: 6 }],
    ['bytes=100-', 'none'], ['bytes=-0', 'none'],
    [null, 'all'], ['', 'all'], ['bytes=-', 'all'], ['bytes=9-2', 'all'], ['bytes=0-1,5-6', 'all'], ['pages=1-2', 'all'], ['bytes=a-b', 'all'],
  ];
  for (const [range, want] of cases) assert.deepEqual(partOf(range, 100), want, String(range));
  assert.equal(partOf('bytes=0-', 0), 'none');
  assert.equal(partOf('bytes=-5', 0), 'none');
});

test('films: what is passed on untouched, and what is never read to find out', async () => {
  const seen: Request[] = [];
  const read: string[] = [];
  const env = (status: number, headers: Record<string, string> = {}) => ({ ASSETS: { fetch: async (r: Request) => {
    seen.push(r);
    const body = status === 200 ? new ReadableStream<Uint8Array>({ pull(c) { read.push(r.url); c.enqueue(new Uint8Array(10)); c.close(); } }, { highWaterMark: 0 }) : null;
    return new Response(body, { status, headers: { etag: '"a"', 'x-frame-options': 'DENY', ...headers } });
  } } });
  const ask = (e: ReturnType<typeof env>, headers: Record<string, string>, method = 'GET') => films.fetch(new Request('https://x.test/samples/a/video/f.mp4', { headers, method }), e);
  const sized = env(200, { 'x-film-size': '10' });

  const past = await ask(sized, { range: 'bytes=10-', 'if-none-match': '"b"' });
  assert.equal(past.status, 416);
  assert.equal(past.headers.get('content-range'), 'bytes */10');
  assert.equal(past.headers.get('x-frame-options'), 'DENY', 'the site\'s own headers stay on');
  assert.equal(seen.at(-1)!.headers.get('range'), null, 'the file itself is always asked for whole');
  assert.equal(seen.at(-1)!.headers.get('if-none-match'), '"b"');
  assert.equal(seen.at(-1)!.redirect, 'manual', 'a redirect goes to the browser');
  // Half a film from before a change is never joined to the new one; a weak tag never counts as the same (RFC 9110, 13.1.5).
  for (const tag of ['"old"', 'W/"a"']) assert.equal((await ask(sized, { range: 'bytes=3-', 'if-range': tag })).status, 200, tag);
  const plain = await ask(sized, {});
  assert.deepEqual([plain.status, plain.headers.get('accept-ranges'), plain.headers.get('x-film-size')], [200, 'bytes', null]);
  assert.equal((await ask(sized, { range: 'bytes=0-1' }, 'HEAD')).status, 200);
  // A film whose size the build did not write goes out whole, as before the script, and promises no parts.
  const unsized = await ask(env(200), { range: 'bytes=0-1' });
  assert.deepEqual([unsized.status, unsized.headers.get('accept-ranges')], [200, null]);
  assert.deepEqual(read, [], 'none of these read the film');
  for (const status of [404, 304, 301]) assert.equal((await ask(env(status, { 'x-film-size': '10' }), { range: 'bytes=0-1' })).status, status);
});
