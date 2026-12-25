// The site's one server script, run only for films (run_worker_first in wrangler.jsonc); every other file is served by
// Cloudflare alone. Cloudflare's file serving answers a request for part of a file with all of it, and Chrome then
// jumps back to the start when someone skips in a film. This answers with the part asked for, as Cloudflare's docs
// say to (Workers static assets, "Range requests", read 2026-12-25). Hari, 2026-12-25: "Add the film fix too".
type Assets = { fetch(request: Request): Promise<Response> };
type Reader = { readAtLeast(n: number, into: Uint8Array): Promise<{ done: boolean; value?: Uint8Array }>; releaseLock(): void; cancel(why?: unknown): Promise<void> };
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

/** Sends `count` bytes of `from`, after the first `skip`, to `to`. A megabyte at a time, so the film is never held in
 *  memory whole; what runs to the end of the film is passed on by Cloudflare itself, outside the script's time. */
async function send(from: ReadableStream<Uint8Array>, skip: number, count: number, toEnd: boolean, to: WritableStream<Uint8Array>) {
  const reader = from.getReader({ mode: 'byob' }) as unknown as Reader;
  let room = new ArrayBuffer(Math.min(1 << 20, Math.max(skip, toEnd ? 0 : count)));
  const next = async (left: number) => {
    const n = Math.min(left, room.byteLength);
    const { value } = await reader.readAtLeast(n, new Uint8Array(room, 0, n));
    if (!value?.byteLength) throw new Error('the film ended early');
    room = value.buffer as ArrayBuffer;
    return value;
  };
  let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
  try {
    for (let left = skip; left > 0;) left -= (await next(left)).byteLength;
    if (toEnd) { reader.releaseLock(); return await from.pipeTo(to); }
    writer = to.getWriter();
    for (let left = count; left > 0;) { const bytes = await next(left); left -= bytes.byteLength; await writer.write(bytes.slice()); }
    await writer.close();
    await reader.cancel();
  } catch (e) {
    // A viewer who skips again or leaves ends up here, which is not a fault; both ends are closed either way.
    await Promise.allSettled([writer ? writer.abort(e) : to.abort(e), reader.cancel(e)]);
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
    const { start, end } = part;
    headers.set('content-range', `bytes ${start}-${end}/${size}`);
    // From the start to the end, as Chrome asks first: the file as it comes, with no work here.
    if (!start && end === size - 1) return new Response(whole.body, { status: 206, headers });
    const { readable, writable } = new FixedLengthStream(end - start + 1);
    send(whole.body, start, end - start + 1, end === size - 1, writable).catch(() => {}); // runs while the answer is being sent
    return new Response(readable, { status: 206, headers });
  },
};
