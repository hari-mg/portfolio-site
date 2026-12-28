// Pieces every sample adapter shares (SPEC.md section 5, "Adapters"). An adapter reads a sample's committed files
// through `read` and returns the site record plus the pictures to copy. It never writes and never guesses: a fact it
// cannot read becomes a blocker (the sample is then not listed) or an error (the import stops).
import { createHash } from 'node:crypto';
import { longDate } from '../dates.ts';
import { shapeOf } from '../mat.ts';

export type Read = (path: string) => Buffer | undefined;
export type Meta = { repo: string; commit: string; imported: string };
export type Image = { file: string; dark?: string; alt: string; width: number; height: number; tall?: boolean; wide?: boolean; home?: { file: string; dark?: string; alt?: string; width: number; height: number } };
/** asTaken: the pictures are whole app screens with their own margins, so the import does not trim or mat them. */
export type Imported = { record: any; images: { from: string; to: string }[]; asTaken?: true };

/** Width and height from a PNG's header (bytes 16 to 23 of the IHDR chunk). */
export function pngSize(buf: Buffer): { width: number; height: number } {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b) || buf.toString('ascii', 12, 16) !== 'IHDR') throw new Error('not a PNG file');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function readJson(read: Read, path: string): any {
  const buf = read(path);
  if (!buf) throw new Error(`${path} is not committed in the sample's repo`);
  return JSON.parse(buf.toString('utf8'));
}

/** A picture from the sample's repo, with its dark twin when one is committed beside it (`name-dark.png`). */
export function picture(read: Read, path: string, alt: string, images: Imported['images']): Image | undefined {
  const buf = read(path);
  if (!buf) return undefined;
  const base = path.split('/').pop()!;
  const { width, height } = pngSize(buf);
  const img: Image = { file: `img/${base}`, alt, width, height };
  const darkPath = path.replace(/\.png$/, '-dark.png');
  if (darkPath !== path && read(darkPath)) {
    img.dark = `img/${base.replace(/\.png$/, '-dark.png')}`;
    images.push({ from: darkPath, to: img.dark });
  }
  // Order the keys as the record lists them, and mark a phone-shaped picture so it is shown narrow.
  // The PNG is the source; the build makes the AVIF, WebP and JPEG copies at several widths (eleventy.config.js).
  const out: Image = img.dark ? { file: img.file, dark: img.dark, alt, width, height } : { file: img.file, alt, width, height };
  Object.assign(out, shapeOf(width, height));
  images.push({ from: path, to: out.file });
  return out;
}

/** An alt text the site wrote for a picture, with the fingerprint of that picture (and its dark copy) when it was
 * written, so a re-shot picture cannot keep an alt that describes the old one. A plain string is an alt with no
 * fingerprint. Returns the alt and, if the picture changed, a blocker. */
export function writtenAlt(words: any, id: string, read: Read, path: string | undefined): { alt?: string; blocker?: string } {
  const w = words.alts?.[id];
  if (!w) return {};
  if (typeof w === 'string') return { alt: w };
  const now = path && read(path) ? pictureFingerprint(read, path) : undefined;
  if (now && now !== w.picture) return { alt: w.text, blocker: `feature "${id}": its alt text was written for an earlier picture; the picture has changed (now ${now})` };
  return { alt: w.text };
}

/** The pictures a sample made for the site (`use` in its docs/shots/shots.json): the case study's hero, shown by no
 * feature, carrying the 16:10 picture of the home viewer. Undefined when the sample made none. */
export function sitePictures(read: Read, shots: any[], images: Imported['images'], files: string[]): Image | undefined {
  const made = (use: string) => {
    const s = shots.find((x) => x.use === use);
    if (!s) return undefined;
    const img = picture(read, s.file, s.alt, images);
    if (!img) throw new Error(`the ${use} picture ${s.file} is not committed in the sample's repo`);
    files.push(s.file);
    return img;
  };
  const hero = made('hero'), home = made('home');
  if (home) {
    if (!hero) throw new Error('the sample has a home picture but no hero picture');
    if (Math.abs(home.width / home.height - 1.6) > 0.01) throw new Error(`the home picture is ${home.width} by ${home.height}, not 16:10`);
    hero.home = home;
  }
  return hero;
}

/** The sample's film (`film` in the words file): the film itself, its captions and its cover picture, copied as they are. */
export function film(read: Read, words: any, images: Imported['images'], files: string[]): any {
  const f = words.film;
  if (!f) return undefined;
  for (const path of [f.file, f.captions, f.poster]) if (!path || !read(path)) throw new Error(`the film needs ${path ?? 'its film, captions and poster named'}, which is not committed in the sample's repo`);
  const to = (path: string) => `video/${path.split('/').pop()}`;
  const poster = picture(read, f.poster, f.alt, images)!;
  images.push({ from: f.file, to: to(f.file) }, { from: f.captions, to: to(f.captions) });
  files.push(f.file, f.captions, f.poster);
  return { file: to(f.file), captions: to(f.captions), poster, seconds: f.seconds, note: f.note };
}

/** sha256 over the picture and, if committed, its `-dark` copy; first 16 hex characters. */
export function pictureFingerprint(read: Read, path: string): string {
  const h = createHash('sha256').update(read(path)!);
  const dark = read(path.replace(/\.png$/, '-dark.png'));
  if (dark) h.update(dark);
  return h.digest('hex').slice(0, 16);
}

/** The features a sample lists in docs/features.json (samples 1 and 4 write the same shape), each with the picture that
 * shows it. One without a committed picture becomes a blocker. */
export function sampleFeatures(read: Read, words: any, list: any[], shots: any[], shotsFile: string, images: Imported['images'], files: string[], blockers: string[]): any[] {
  const features: any[] = [];
  for (const f of list) {
    const written = writtenAlt(words, f.id, read, f.shown);
    if (written.blocker) blockers.push(written.blocker);
    const shot = shots.find((s) => s.file === f.shown);
    if (shot && shot.feature !== f.id) throw new Error(`${shotsFile} describes ${f.shown} for feature "${shot.feature}", but docs/features.json shows it for "${f.id}"`);
    const image = f.shown ? picture(read, f.shown, written.alt ?? shot?.alt ?? f.feature, images) : undefined;
    if (f.shown) files.push(f.shown);
    if (!image) { blockers.push(`feature "${f.id}" has no committed picture (${f.shown ?? 'none named'})`); continue; }
    const out: any = { id: f.id, feature: f.feature, benefit: f.benefit, in_demo: f.in_demo };
    if (words.featured?.includes(f.id)) out.featured = true;
    out.image = image;
    if (!f.in_demo) out.not_in_demo = f.not_in_demo;
    out.tests = f.tests;
    features.push(out);
  }
  return features;
}

/** The words the site keeps for each sample (`content/words/<slug>.json`): identity, flow, problem, testing. */
export function wordsPart(words: any) {
  const out: any = {
    kind: 'sample', slug: words.slug, number: words.number, title: words.title, line: words.line, lede: words.lede,
    company: words.company, flow: words.flow,
  };
  if (words.demo_url) out.demo_url = words.demo_url;
  if (words.code_url) out.code_url = words.code_url;
  return out;
}

/** Blockers every sample shares until it is live (batch 1: listed only with a demo, public code and a report). */
export function liveBlockers(words: any, hasReport: boolean): string[] {
  const b: string[] = [];
  if (!words.demo_url) b.push('no live demo yet');
  if (!words.code_url) b.push('no public code yet');
  if (!hasReport) b.push('no committed release report yet');
  if (words.hold) b.push(words.hold); // everything is there, but Hari has not said yes to listing it
  return b;
}

/** Dates inside sample text read as the site writes them ("15 December 2026"). */
export function datesInWords(text: string): string {
  return text.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (iso) => longDate(iso));
}

export function pct(v: number): string {
  const s = (Math.round(v * 1000) / 10).toFixed(1).replace(/\.0$/, '');
  return `${s}%`;
}

/** Assemble the record in the schema's key order. */
export function assemble(base: any, parts: { hero: Image; film?: any; guarantees: any[]; report?: any; features: any[]; words: any; blockers: string[]; meta: Meta; files: string[] }) {
  const r: any = { ...base, hero_image: parts.hero, guarantees: parts.guarantees };
  if (parts.film) r.film = parts.film;
  if (parts.report) r.report = parts.report;
  r.problem = parts.words.problem;
  r.features = parts.features;
  if (parts.words.try_note) r.try_note = parts.words.try_note;
  if (parts.words.built) r.built = parts.words.built;
  r.tested = parts.words.tested;
  r.blockers = parts.blockers;
  r.source = { repo: parts.meta.repo, commit: parts.meta.commit, files: [...new Set(parts.files)].sort(), imported: parts.meta.imported };
  return r;
}
