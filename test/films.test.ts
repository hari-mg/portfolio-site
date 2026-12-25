// The film script's decisions (hosting/films.ts). The bytes themselves, sent by Cloudflare's own runtime, are checked in
// e2e/wrangler.spec.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import films, { partOf } from '../hosting/films.ts';
import { MOST, PIECE, pieceAt } from '../hosting/pieces.ts';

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

// Reading the film up to the point asked for took over the free plan's 10 ms near its end (live, 2026-12-25), so the
// script reads only the pieces the part lies in, and the whole film only when all of it is asked for.
test('films: only the pieces a part lies in are read, and joined right; the film itself never is', async () => {
  (globalThis as any).FixedLengthStream = class extends TransformStream<Uint8Array, Uint8Array> { constructor() { super(); } };
  const size = 3 * PIECE + 500;
  const film = Uint8Array.from({ length: size }, (_, i) => (i * 7 + (i >> 11)) % 251);
  let read: string[] = [];
  let missing = '';
  const at = '/samples/a/video/f.mp4';
  const env = { ASSETS: { fetch: async (r: Request) => {
    const p = new URL(r.url).pathname;
    if (p === at) return new Response(new ReadableStream<Uint8Array>({ pull(c) { read.push('film'); c.enqueue(film); c.close(); } }, { highWaterMark: 0 }), { headers: { 'x-film-size': String(size) } });
    read.push(p.slice(at.length));
    const i = [0, 1, 2, 3].find((n) => pieceAt(at, n) === p);
    return i === undefined || p === missing ? new Response('no such page', { status: 404 }) : new Response(film.slice(i * PIECE, (i + 1) * PIECE));
  } } };
  const ask = (range: string) => films.fetch(new Request(`https://x.test${at}?v=1#t=5`, { headers: { range } }), env);
  const cases: [string, number, number, number[]][] = [
    [`bytes=${3 * PIECE + 100}-`, 3 * PIECE + 100, size - 1, [3]], [`bytes=${size - 1}-`, size - 1, size - 1, [3]], ['bytes=0-1', 0, 1, [0]],
    [`bytes=${PIECE - 1}-${PIECE}`, PIECE - 1, PIECE, [0, 1]], [`bytes=${PIECE}-${2 * PIECE - 1}`, PIECE, 2 * PIECE - 1, [1]],
    // A longer part comes in answers of at most MOST bytes; the browser asks for the next.
    ['bytes=5-', 5, MOST + 4, [0, 1, 2]], [`bytes=${PIECE + 9}-${3 * PIECE + 200}`, PIECE + 9, 3 * PIECE + 8, [1, 2, 3]], [`bytes=0-${size - 2}`, 0, MOST - 1, [0, 1]],
  ];
  for (const [range, start, end, pieces] of cases) {
    read = [];
    const r = await ask(range);
    assert.deepEqual([r.status, r.headers.get('content-range')], [206, `bytes ${start}-${end}/${size}`], range);
    assert.ok(Buffer.from(await r.arrayBuffer()).equals(Buffer.from(film.slice(start, end + 1))), range);
    assert.deepEqual(read, pieces.map((i) => pieceAt('', i)), range);
  }
  // A piece that is not there ends the answer with an error, never with another page's bytes in the film.
  missing = pieceAt(at, 1);
  await assert.rejects(async () => (await ask(`bytes=9-`)).arrayBuffer());
});
