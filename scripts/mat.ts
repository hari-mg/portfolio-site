// Round 3, decision 2 (Hari, 2026-12-19: "All as recommended"): at import each screenshot is trimmed to its content
// and given an even margin in its own edge colour, so text never touches its frame and a lopsided shot sits centred.
// Light screens get a margin of 3.5% of their longer side (at least 24 px), dark ones 2.75% (at least 20 px). The home
// viewer shows a 16:10 crop of the hero, cut in a gap between lines (decision 1). Tried first on the proposal's copy.
import sharp from 'sharp';

export type RGB = [number, number, number];
export type Matted = { png: Buffer; width: number; height: number; bg: RGB };

/** The margin, in px, for content of this size: light screens 3.5% of the longer side (at least 24), dark 2.75% (at least 20). */
export function marginFor(width: number, height: number, dark: boolean): number {
  const long = Math.max(width, height);
  return dark ? Math.max(20, Math.round(long * 0.0275)) : Math.max(24, Math.round(long * 0.035));
}

const lum = ([r, g, b]: RGB) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const fill = ([r, g, b]: RGB) => ({ r, g, b, alpha: 1 });

/** Trims a screenshot to its content and adds the margin, in its top-left pixel's colour unless `edge` names one
 * (a picture whose corner is a dark header on a light page, say). */
export async function mat(png: Buffer, edge?: RGB): Promise<Matted> {
  const corner = await sharp(png).removeAlpha().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  const bg: RGB = edge ?? [corner[0], corner[1], corner[2]];
  let content: { data: Buffer; info: { width: number; height: number } };
  try {
    content = await sharp(png).removeAlpha().trim({ background: fill(bg), threshold: 14 }).png().toBuffer({ resolveWithObject: true });
  } catch {
    content = await sharp(png).removeAlpha().png().toBuffer({ resolveWithObject: true }); // nothing but edge colour
  }
  const { width: w, height: h } = content.info;
  const m = marginFor(w, h, lum(bg) < 0.35);
  const out = await sharp(content.data).extend({ top: m, bottom: m, left: m, right: m, background: fill(bg) })
    .png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
  return { png: out.data, width: out.info.width, height: out.info.height, bg };
}

/** Centres a matted picture on a larger canvas of its own edge colour. */
async function padTo(p: Matted, width: number, height: number): Promise<Matted> {
  if (p.width === width && p.height === height) return p;
  const left = Math.floor((width - p.width) / 2), top = Math.floor((height - p.height) / 2);
  const png = await sharp(p.png).extend({ left, right: width - p.width - left, top, bottom: height - p.height - top, background: fill(p.bg) })
    .png({ compressionLevel: 9 }).toBuffer();
  return { ...p, png, width, height };
}

/** A picture and its dark twin, matted, then brought to one size, so the page keeps one shape for both themes. */
export async function matPair(light: Buffer, dark?: Buffer, edge?: { light?: RGB; dark?: RGB }): Promise<[Matted, Matted | undefined]> {
  const a = await mat(light, edge?.light);
  if (!dark) return [a, undefined];
  const b = await mat(dark, edge?.dark);
  const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  return [await padTo(a, w, h), await padTo(b, w, h)];
}

/** Takes the margin off under a picture of something that carries on below its cut (a page panel, say), so its side
 * lines run to the edge and do not stop in mid-air. Both themes come out the same size. */
async function openEnd(a: Matted, b?: Matted): Promise<[Matted, Matted | undefined]> {
  const last = async (p: Matted) => {
    const { data } = await sharp(p.png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const blank = (y: number) => { for (let x = 0; x < p.width; x++) { const i = (y * p.width + x) * 3; if (Math.abs(data[i] - p.bg[0]) + Math.abs(data[i + 1] - p.bg[1]) + Math.abs(data[i + 2] - p.bg[2]) > 14) return false; } return true; };
    let h = p.height; while (h > 1 && blank(h - 1)) h--;
    return h;
  };
  const h = Math.min(await last(a), b ? await last(b) : Infinity);
  const cut = async (p: Matted): Promise<Matted> => ({ ...p, height: h, png: await sharp(p.png).extract({ left: 0, top: 0, width: p.width, height: h }).png({ compressionLevel: 9 }).toBuffer() });
  return [await cut(a), b && await cut(b)];
}

/** The top 16:10 of a matted screenshot, cut in a gap between lines and filled back to 16:10 with its edge colour.
 * Prefers a wide gap (between blocks) in the lower 40% of the crop, so a heading is not left alone at the bottom. */
export async function homeCrop(png: Buffer): Promise<{ png: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg = [data[0], data[1], data[2]];
  const blank = (y: number) => {
    for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 3; if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 24) return false; }
    return true;
  };
  const target = Math.min(h, Math.round((w * 10) / 16));
  const find = (need: number, floor: number) => {
    let run = 0;
    for (let y = target; y > floor; y--) { run = blank(y) ? run + 1 : 0; if (run >= need) return y + run - 1; }
    return 0;
  };
  const cut = target < h ? (find(24, Math.round(target * 0.6)) || find(4, 0) || target) : target;
  const out = await sharp(png).removeAlpha().extract({ left: 0, top: 0, width: w, height: cut })
    .extend({ bottom: target - cut, background: { r: bg[0], g: bg[1], b: bg[2], alpha: 1 } })
    .png({ compressionLevel: 9 }).toBuffer();
  return { png: out, width: w, height: target };
}

/** Cuts a matted screenshot at a line picked by hand (round 3, decision 3: feature pictures cropped to their key part
 * at import): in the blank gap nearest `y` (within 24 px), at the top of that gap, then gives the cut edge the same
 * margin the other edges have. Throws when no gap is near, so a wrong number in the words file stops the import. */
export async function cropAt(png: Buffer, y: number): Promise<{ png: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg: RGB = [data[0], data[1], data[2]];
  // A gap row: at least 90% page colour, and the same as the rows either side, so a bar down one edge (a card's
  // coloured border) does not hide a gap, while a cut through text or a solid block is still refused.
  const px = (r: number, x: number) => (r * w + x) * 3;
  const near = (i: number, j: number) => Math.abs(data[i] - data[j]) + Math.abs(data[i + 1] - data[j + 1]) + Math.abs(data[i + 2] - data[j + 2]) <= 24;
  const same = (r: number, q: number) => { for (let x = 0; x < w; x++) if (!near(px(r, x), px(q, x))) return false; return true; };
  const blank = (r: number) => {
    if (r <= 1 || r >= h - 1) return false;
    let page = 0;
    for (let x = 0; x < w; x++) { const i = px(r, x); if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) <= 24) page++; }
    return page >= w * 0.9 && same(r, r - 1) && same(r, r + 1);
  };
  let cut = -1;
  for (let d = 0; d <= 24 && cut < 0; d++) cut = blank(y - d) ? y - d : blank(y + d) ? y + d : -1;
  if (cut < 0) throw new Error(`cropAt: no blank row within 24 px of ${y}`);
  while (cut > 1 && same(cut - 1, cut)) cut--;
  // The margin the picture already has on top, so all four sides match.
  let top = 1; while (top < cut && same(top, 0)) top++;
  const m = Math.max(top, marginFor(w, cut, lum(bg) < 0.35));
  const out = await sharp(png).removeAlpha().extract({ left: 0, top: 0, width: w, height: cut })
    .extend({ bottom: m, background: fill(bg) }).png({ compressionLevel: 9 }).toBuffer();
  return { png: out, width: w, height: cut + m };
}

/** Pictures clearly taller than wide (a phone, a list of steps) show narrow and whole; strips four times as wide as tall take a full row (DESIGN.md change 10). */
export function shapeOf(width: number, height: number): { tall?: true; wide?: true } {
  return { ...(height / width > 1.15 ? { tall: true as const } : {}), ...(width / height >= 4 ? { wide: true as const } : {}) };
}

const hex = (s: string): RGB => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s); if (!m) throw new Error(`not a colour: ${s}`); return [1, 2, 3].map((i) => parseInt(m[i], 16)) as RGB; };

/** Mats every PNG of an imported record in place: `files` maps each record path (img/name.png) to its bytes. Sets each
 * picture's new width and height, and gives the hero a 16:10 home crop. `edges` names an edge colour for a
 * picture whose corner is not its page (content/words/<slug>.json, "mat_edge"); `open` lists pictures that keep no margin
 * at the bottom, because what they show carries on below ("open_end"). A hero that comes with its own home
 * picture was made for the site by the sample (a whole app page, margins included), so both stay as they are. */
export async function matRecord(record: any, files: Map<string, Buffer>, edges: Record<string, string> = {}, crops: Record<string, number> = {}, cuts: Record<string, number> = {}, open: string[] = []): Promise<void> {
  for (const f of open) if (!files.has(f)) throw new Error(`open_end names ${f}, which the record does not have`);
  const own = !!record.hero_image?.home;
  const images = [own ? undefined : record.hero_image, ...record.features.map((f: any) => f.image)].filter((i: any) => i && /\.png$/.test(i.file));
  const done = new Set<string>();
  for (const img of images) {
    if (done.has(img.file)) continue;
    done.add(img.file);
    const edge = { light: edges[img.file] ? hex(edges[img.file]) : undefined, dark: img.dark && edges[img.dark] ? hex(edges[img.dark]) : undefined };
    let [a, b] = await matPair(files.get(img.file)!, img.dark ? files.get(img.dark) : undefined, edge);
    if (open.includes(img.file)) [a, b] = await openEnd(a, b);
    files.set(img.file, a.png);
    if (b) files.set(img.dark, b.png);
    // A source screenshot that ends part-way through a line or card ("picture_cut", a row of the matted light picture;
    // the dark twin has the same layout and size) is shortened everywhere it is used (build review, 2026-12-19).
    if (cuts[img.file] !== undefined) {
      let l: Matted = { ...(await cropAt(a.png, cuts[img.file])), bg: a.bg };
      if (b) {
        let d: Matted = { ...(await cropAt(b.png, cuts[img.file])), bg: b.bg };
        const w = Math.max(l.width, d.width), h = Math.max(l.height, d.height);
        [l, d] = [await padTo(l, w, h), await padTo(d, w, h)];
        files.set(img.dark, d.png);
      }
      files.set(img.file, l.png); a.width = l.width; a.height = l.height;
    }
    // The shape (tall, wide) stays the screenshot's own: the margin does not make a strip less of a strip.
    for (const same of images.filter((i: any) => i.file === img.file)) { same.width = a.width; same.height = a.height; }
  }
  // A feature picture cut by hand ("feature_crop" in the words file, a row of the matted light picture; the dark twin
  // has the same layout and size) gets its crop on the feature's own copy; the hero keeps the whole picture.
  for (const f of record.features) {
    const img = f.image;
    if (!img || crops[img.file] === undefined) continue;
    const name = (x: string) => x.replace(/\.png$/, '-feat.png');
    const l = await cropAt(files.get(img.file)!, crops[img.file]);
    files.set(name(img.file), l.png);
    const crop: any = { file: name(img.file), width: l.width, height: l.height };
    if (img.dark) {
      const d = await cropAt(files.get(img.dark)!, crops[img.file]);
      files.set(name(img.dark), d.png);
      crop.dark = name(img.dark);
    }
    f.image = { ...img, crop };
  }
  if (own) return;
  // The hero may be the same picture object as a feature's: the home crop goes on the hero's own copy.
  const hero = record.hero_image = record.hero_image && { ...record.hero_image };
  if (hero && /\.png$/.test(hero.file)) {
    const name = (f: string) => f.replace(/\.png$/, '-home.png');
    const l = await homeCrop(files.get(hero.file)!);
    files.set(name(hero.file), l.png);
    hero.home = { file: name(hero.file), width: l.width, height: l.height };
    if (hero.dark) {
      const d = await homeCrop(files.get(hero.dark)!);
      files.set(name(hero.dark), d.png);
      hero.home = { file: hero.home.file, dark: name(hero.dark), width: l.width, height: l.height };
    }
  }
}
