// The site's one server script, run only for films (run_worker_first in wrangler.jsonc); every other file is served by
// Cloudflare alone. Cloudflare's file serving answers a request for part of a file with all of it, and Chrome then
// jumps back to the start when someone skips in a film. This answers with the part asked for, as Cloudflare's docs
// say to (Workers static assets, "Range requests", read 2026-12-25). Hari, 2026-12-25: "Add the film fix too".
import { MOST, PIECE, pieceAt } from './pieces.ts';

type Assets = { fetch(request: Request): Promise<Response> };
const SIZE = 'x-film-size';
declare const FixedLengthStream: new (length: number) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };

/** The bytes a Range header asks for; "all" when there is no single readable range, which gets the whole file (RFC 9110,
 *  14.2); "none" when the file has no such bytes. */
export function partOf(range: string | null, size: number): { start: number; end: number } | 'all' | 'none' {
  const m = /^bytes=(\d*)-(\d*)$/i.exec(range?.trim() ?? '');
  if (!m || (!m[1] && !m[2])) return 'all';
  if (!m[1]) return Number(m[2]) > 0 && size > 0 ? { start: Math.max(0, size - Number(m[2])), end: size - 1 } : 'none';
  const start = Number(m[1]);
  if (m[2] && Number(m[2]) < start) return 'all';
  return start < size ? { start, end: Math.min(m[2] ? Number(m[2]) : size - 1, size - 1) } : 'none';
}

/** Sends bytes `start` to `end` of a film of `size` bytes to `to`, from the pieces they lie in, one after the other. A
 *  piece sent whole is passed on by Cloudflare itself; only the first and the last can need cutting here. */
async function send(piece: (i: number) => Promise<Response>, start: number, end: number, size: number, to: WritableStream<Uint8Array>) {
  try {
    for (let i = Math.floor(start / PIECE); i * PIECE <= end; i++) {
      const r = await piece(i);
      if (r.status !== 200 || !r.body) throw new Error(`piece ${i} of the film is missing`);
      const from = Math.max(start - i * PIECE, 0);
      const until = Math.min(end + 1 - i * PIECE, PIECE);
      if (!from && until === Math.min(PIECE, size - i * PIECE)) { await r.body.pipeTo(to, { preventClose: true }); continue; }
      const bytes = new Uint8Array(await r.arrayBuffer(), from, until - from);
      const writer = to.getWriter();
      await writer.write(bytes);
      writer.releaseLock();
    }
    await to.close();
  } catch (e) {
    // A viewer who skips again or leaves ends up here, which is not a fault.
    await to.abort(e).catch(() => {});
  }
}

export default {
  async fetch(request: Request, env: { ASSETS: Assets }): Promise<Response> {
    const asked = request.headers.get('range');
    const plain = new Headers(request.headers);
    for (const h of ['range', 'if-range']) plain.delete(h);
    // "manual": a redirect in _redirects goes to the browser, not to this script.
    const whole = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: plain, redirect: 'manual' }));
    // The film's size, which the build writes into _headers (scripts/kit.ts): Cloudflare hides Content-Length from a
    // script (seen 2026-12-25), and reading a film to measure it would hold all of it in memory for every viewer.
    const size = Number(whole.headers.get(SIZE));
    if (whole.status !== 200 || !size) return whole;
    const headers = new Headers(whole.headers);
    headers.delete(SIZE);
    headers.set('accept-ranges', 'bytes');
    const all = () => new Response(whole.body, { status: 200, headers });
    // "If-Range": the browser holds part of an older film; it gets the part only if the film is still the same one.
    const had = request.headers.get('if-range');
    if (request.method !== 'GET' || !whole.body || (had && (had.startsWith('W/') || had !== headers.get('etag')))) return all();
    const part = partOf(asked, size);
    if (part === 'all') return all();
    if (part === 'none') {
      await whole.body.cancel();
      headers.set('content-range', `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    // From the start to the end, as Chrome asks first: the file as it comes, with no work here.
    const every = !part.start && part.end === size - 1;
    const start = part.start;
    const end = every ? part.end : Math.min(part.end, start + MOST - 1);
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
    if (every) return new Response(whole.body, { status: 206, headers });
    await whole.body.cancel(); // only its headers were needed
    const { readable, writable } = new FixedLengthStream(end - start + 1);
    const at = new URL(request.url);
    const piece = (i: number) => env.ASSETS.fetch(new Request(new URL(pieceAt(at.pathname, i), at.origin), { redirect: 'manual' }));
    void send(piece, start, end, size, writable); // runs while the answer is being sent
    return new Response(readable, { status: 206, headers });
  },
};
