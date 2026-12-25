// How a film is cut, for the build (scripts/kit.ts) and the film script (films.ts). Not in films.ts: Cloudflare starts
// no script whose main file exports anything but functions and handlers (seen 2026-12-25).
/** The build also writes each film cut into pieces of this many bytes, the last one shorter (scripts/kit.ts,
 *  filmPieces). A script cannot start reading a file in the middle, and reading a film up to the point asked for took
 *  up to 19 ms near its end, over the free plan's 10 ms (live, 2026-12-25). */
export const PIECE = 1 << 20;
/** The address of a film's piece, counted from 0. */
export const pieceAt = (film: string, i: number) => `${film}.parts/${String(i).padStart(3, '0')}`;
/** The most one answer sends, unless all of the film is asked for: joining pieces takes computing time too, so an answer
 *  never grows with the film. A shorter part than asked for is allowed, and the browser asks for the next (RFC 9110, 15.3.7). */
export const MOST = 2 * PIECE;
