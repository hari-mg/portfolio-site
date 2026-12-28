// Round 3, decision 2 (Hari, 2026-12-19: "All as recommended"): every screenshot is trimmed to its content at import
// and given an even margin in its own edge colour, so text never touches its frame; the home viewer shows a 16:10
// crop of the hero, cut in a gap between lines. Decision each test feeds: whether the import makes the agreed pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { mat, matPair, homeCrop, marginFor, cropAt, matRecord, shapeOf } from '../scripts/mat.ts';

type RGB = [number, number, number];
const png = (w: number, h: number, bg: RGB, boxes: { x: number; y: number; w: number; h: number; c: RGB }[]) =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r: bg[0], g: bg[1], b: bg[2] } } })
    .composite(boxes.map((b) => ({ input: { create: { width: b.w, height: b.h, channels: 3 as const, background: { r: b.c[0], g: b.c[1], b: b.c[2] } } }, left: b.x, top: b.y })))
    .png().toBuffer();

/** The width of the even border on each side: rows or columns whose every pixel is within 6 of the corner colour. */
async function border(buf: Buffer) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const bg = [data[0], data[1], data[2]];
  const same = (x: number, y: number) => { const i = (y * w + x) * 3; return Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) <= 6; };
  const row = (y: number) => { for (let x = 0; x < w; x++) if (!same(x, y)) return false; return true; };
  const col = (x: number) => { for (let y = 0; y < h; y++) if (!same(x, y)) return false; return true; };
  let top = 0; while (top < h && row(top)) top++;
  let bottom = 0; while (bottom < h && row(h - 1 - bottom)) bottom++;
  let left = 0; while (left < w && col(left)) left++;
  let right = 0; while (right < w && col(w - 1 - right)) right++;
  return { top, bottom, left, right, width: w, height: h, bg };
}

test('mat: content touching an edge gets an even margin in the picture\'s own light edge colour', async () => {
  const src = await png(400, 200, [255, 255, 255], [{ x: 300, y: 0, w: 100, h: 40, c: [20, 20, 20] }, { x: 10, y: 150, w: 50, h: 10, c: [20, 20, 20] }]);
  const out = await mat(src);
  const b = await border(out.png);
  assert.deepEqual(b.bg, [255, 255, 255]);
  const m = marginFor(390, 160, false);
  for (const side of ['top', 'bottom', 'left', 'right'] as const) assert.equal(b[side], m, side);
  assert.equal(out.width, b.width);
  assert.equal(out.height, b.height);
});

test('mat: a dark band close to the edge colour is content, not empty margin', async () => {
  // Sample 1's dark standby picture (2026-12-24): its page band, 11 levels from the banner above it, was trimmed off right under the text.
  const src = await png(600, 300, [42, 38, 31], [{ x: 0, y: 60, w: 600, h: 240, c: [47, 40, 20] }, { x: 20, y: 200, w: 200, h: 20, c: [240, 240, 240] }]);
  const out = await mat(src);
  const m = marginFor(600, 240, true);
  assert.equal(out.height, 240 + 2 * m, 'the whole band is kept');
});

test('mat: a dark screenshot keeps its own dark edge colour, with the thinner dark margin', async () => {
  const src = await png(600, 300, [27, 24, 19], [{ x: 0, y: 10, w: 200, h: 30, c: [240, 240, 240] }]);
  const b = await border((await mat(src)).png);
  assert.deepEqual(b.bg, [27, 24, 19]);
  assert.equal(b.top, marginFor(200, 30, true));
  assert.ok(b.top >= 20);
});

test('mat: a named edge colour wins over the corner (a dark header on a light page)', async () => {
  const src = await png(300, 300, [255, 255, 255], [{ x: 0, y: 0, w: 300, h: 40, c: [29, 79, 79] }, { x: 40, y: 100, w: 100, h: 20, c: [0, 0, 0] }]);
  const plain = await border((await mat(src)).png);
  assert.deepEqual(plain.bg, [29, 79, 79]);
  const named = await border((await mat(src, [255, 255, 255])).png);
  assert.deepEqual(named.bg, [255, 255, 255]);
  assert.ok(named.top >= 24 && named.left >= 24);
});

test('matPair: a light picture and its dark twin come out the same size, each with its own margin', async () => {
  const light = await png(500, 300, [255, 255, 255], [{ x: 0, y: 0, w: 500, h: 300 - 10, c: [200, 0, 0] }]);
  const dark = await png(500, 300, [27, 24, 19], [{ x: 50, y: 50, w: 300, h: 100, c: [200, 200, 0] }]);
  const [a, b] = await matPair(light, dark);
  assert.equal(a.width, b!.width);
  assert.equal(a.height, b!.height);
  const bb = await border(b!.png);
  assert.deepEqual(bb.bg, [27, 24, 19]);
  assert.ok(Math.min(bb.top, bb.bottom, bb.left, bb.right) >= 20);
});

test('homeCrop: 16:10 from the top, cut in a gap between lines, never through one', async () => {
  // Lines of "text" 14 px tall, 10 px apart, on a white page; the 16:10 height (250) falls inside a line.
  const lines = Array.from({ length: 20 }, (_, i) => ({ x: 30, y: 30 + i * 24, w: 340, h: 14, c: [10, 10, 10] as RGB }));
  const out = await homeCrop(await png(400, 600, [255, 255, 255], lines));
  assert.equal(out.width, 400);
  assert.equal(out.height, 250);
  const { data } = await sharp(out.png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dark = (y: number) => { for (let x = 0; x < 400; x++) if (data[(y * 400 + x) * 3] < 128) return true; return false; };
  for (const l of lines) {
    if (l.y >= 250) continue;
    const rows = Array.from({ length: l.h }, (_, k) => l.y + k).filter((y) => y < 250);
    const shown = rows.filter(dark).length;
    assert.ok(shown === 0 || shown === l.h, `line at ${l.y} is cut: ${shown} of ${l.h} rows shown`);
  }
});

test('homeCrop: a picture already wider than 16:10 is kept whole', async () => {
  const out = await homeCrop(await png(400, 200, [255, 255, 255], [{ x: 10, y: 10, w: 50, h: 50, c: [0, 0, 0] }]));
  assert.deepEqual([out.width, out.height], [400, 200]);
});

// Round 3, decision 3: a feature picture taller than its row allows is cut by hand at import, at a line named in
// content/words/<slug>.json ("feature_crop"), so the row shows its key part; the full-size link keeps the whole picture.
test('cropAt: cuts in the blank gap nearest the named line, never through a line, and gives the cut edge its margin', async () => {
  const lines = Array.from({ length: 10 }, (_, i) => ({ x: 30, y: 30 + i * 40, w: 340, h: 20, c: [10, 10, 10] as RGB }));
  const src = (await mat(await png(400, 460, [255, 255, 255], lines))).png;
  // A line named inside a line of text (the 5th line runs 30 + 4 * 40 = 190 to 210 before the margin).
  const out = await cropAt(src, 200 + marginFor(340, 400, false) - 30);
  const b = await border(out.png);
  assert.equal(b.bottom, marginFor(out.width, out.height - b.bottom, false));
  const { data } = await sharp(out.png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dark = (y: number) => { for (let x = 0; x < out.width; x++) if (data[(y * out.width + x) * 3] < 128) return true; return false; };
  let run = 0, cut = false;
  for (let y = 0; y < out.height; y++) { if (dark(y)) run++; else { if (run && run !== 20) cut = true; run = 0; } }
  assert.equal(cut, false, 'a line of text was cut');
  assert.ok(out.height < 460);
});

test('cropAt: refuses a line with no gap near it, so a bad number in the words file stops the import', async () => {
  const src = await png(300, 300, [255, 255, 255], [{ x: 0, y: 50, w: 300, h: 200, c: [0, 0, 0] }]);
  await assert.rejects(() => cropAt(src, 150), /no blank row/);
});

test('matRecord: a named feature crop goes on the feature\'s own copy; the hero and the whole picture stay as they were', async () => {
  const lines = Array.from({ length: 12 }, (_, i) => ({ x: 30, y: 30 + i * 40, w: 340, h: 20, c: [10, 10, 10] as RGB }));
  const pic = await png(400, 520, [255, 255, 255], lines);
  const image = { file: 'img/a.png', alt: 'A', width: 400, height: 520 };
  const record: any = { hero_image: image, features: [{ id: 'f', image }] };
  const files = new Map([['img/a.png', pic]]);
  await matRecord(record, files, {}, { 'img/a.png': 250 });
  const f = record.features[0].image;
  assert.equal(f.file, 'img/a.png');
  assert.equal(f.crop.file, 'img/a-feat.png');
  assert.ok(f.crop.height < f.height && f.crop.width === f.width);
  assert.ok(files.has('img/a-feat.png'));
  assert.equal(record.hero_image.crop, undefined);
  assert.equal(record.hero_image.file, 'img/a.png');
});

// Build review (2026-12-19): two source screenshots end part-way through a line or a card; a named cut row
// ("picture_cut" in the words file) shortens the whole picture, everywhere it is used, before any crop is made.
test('matRecord: a named cut shortens the whole picture for the hero and every feature, and its dark twin too', async () => {
  const lines = Array.from({ length: 12 }, (_, i) => ({ x: 30, y: 30 + i * 40, w: 340, h: 20, c: [10, 10, 10] as RGB }));
  const light = await png(400, 520, [255, 255, 255], lines);
  const dark = await png(400, 520, [20, 20, 20], lines.map((l) => ({ ...l, c: [230, 230, 230] as RGB })));
  const image = { file: 'img/a.png', dark: 'img/a-dark.png', alt: 'A', width: 400, height: 520 };
  const record: any = { hero_image: image, features: [{ id: 'f', image }] };
  const files = new Map([['img/a.png', light], ['img/a-dark.png', dark]]);
  await matRecord(record, files, {}, {}, { 'img/a.png': 300 });
  const [l, d] = await Promise.all([sharp(files.get('img/a.png')!).metadata(), sharp(files.get('img/a-dark.png')!).metadata()]);
  assert.ok(l.height! < 400, `light still ${l.height} tall`);
  assert.equal(d.height, l.height, 'the dark twin keeps the light one\'s size');
  assert.equal(d.width, l.width);
  assert.equal(record.features[0].image.height, l.height);
  assert.equal(record.hero_image.height, l.height);
  const b = await border(files.get('img/a.png')!);
  assert.ok(b.bottom >= 20, 'the cut edge gets its margin');
});

// Sample 2's own hero and home pictures (2026-12-22): a whole app page and a 16:10 crop, made for the site with their margins.
test('matRecord: a hero that comes with its own home picture is left as the sample made it; the features are still matted', async () => {
  const hero = await png(400, 340, [20, 80, 80], [{ x: 0, y: 40, w: 400, h: 300, c: [240, 240, 240] }]);
  const home = await png(320, 200, [255, 255, 255], [{ x: 4, y: 4, w: 100, h: 20, c: [0, 0, 0] }]);
  const shot = await png(300, 200, [255, 255, 255], [{ x: 2, y: 2, w: 200, h: 100, c: [0, 0, 0] }]);
  const record: any = { hero_image: { file: 'img/hero.png', alt: 'H', width: 400, height: 340, home: { file: 'img/home.png', alt: 'O', width: 320, height: 200 } }, features: [{ id: 'f', image: { file: 'img/f.png', alt: 'F', width: 300, height: 200 } }] };
  const before = structuredClone(record.hero_image);
  const files = new Map([['img/hero.png', hero], ['img/home.png', home], ['img/f.png', shot]]);
  await matRecord(record, files);
  assert.deepEqual(record.hero_image, before);
  assert.ok(files.get('img/hero.png')!.equals(hero) && files.get('img/home.png')!.equals(home));
  assert.equal(files.has('img/hero-home.png'), false);
  assert.ok((await border(files.get('img/f.png')!)).left >= 20);
});

// Sample 2's retaken step list (540 by 633): in the wide rule the browser cut its last steps (2026-12-22).
test('shapeOf: a picture clearly taller than wide is shown whole at its own width; a near-square one is not', () => {
  assert.deepEqual(shapeOf(540, 633), { tall: true });
  assert.deepEqual(shapeOf(540, 541), {});
  assert.deepEqual(shapeOf(467, 494), {});
});

test('featured pictures: none is taller than its row allows without a crop made at import', () => {
  const cut: string[] = [];
  for (const slug of readdirSync('content/samples')) for (const f of JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8')).features) {
    const i = f.featured && f.image && !f.image.tall ? f.image.crop ?? f.image : undefined;
    if (i && (540 * i.height) / i.width > 480) cut.push(`${slug}/${f.id}: ${i.width} by ${i.height}`);
  }
  assert.deepEqual(cut, []);
});

test('the imported screenshots all sit on an even margin of at least 20 px on every side', async () => {
  const thin: string[] = [];
  for (const slug of readdirSync('content/samples')) {
    const { kind, hero_image: h, film } = JSON.parse(readFileSync(`content/samples/${slug}/sample.json`, 'utf8'));
    if (kind === 'case-study') continue; // whole app screens with their own margins, agreed by Hari as they are (2026-12-28)
    // A hero with its own home picture was made for the site by the sample, whole page and margins included.
    const own = h.home && !/-home\.png$/.test(h.home.file) ? [h.file, h.dark, h.home.file, h.home.dark] : [];
    if (film) own.push(film.poster.file); // a frame of the film, shown in the player from edge to edge
    const open: string[] = (JSON.parse(readFileSync(`content/words/${slug}.json`, 'utf8')).open_end ?? []).flatMap((f: string) => [f, f.replace(/\.png$/, '-dark.png')]);
    for (const f of readdirSync(`content/samples/${slug}/img`).filter((f) => f.endsWith('.png') && !own.includes(`img/${f}`))) {
      const b = await border((await sharp(`content/samples/${slug}/img/${f}`).toBuffer()));
      const sides = f.includes('-home') || open.includes(`img/${f}`) ? [b.top, b.left, b.right] : [b.top, b.bottom, b.left, b.right]; // a -feat crop gets its bottom margin back
      if (Math.min(...sides) < 20) thin.push(`${slug}/${f}: ${sides.join(', ')}`);
    }
  }
  assert.deepEqual(thin, []);
});

test('matRecord: a picture of something that carries on below ("open_end") runs to the bottom edge, in both themes at one size', async () => {
  // A page panel cut part-way down: two side lines that reach the bottom of the screenshot.
  const panel = (bg: RGB, line: RGB) => png(400, 460, bg, [{ x: 0, y: 0, w: 400, h: 4, c: line }, { x: 0, y: 0, w: 4, h: 460, c: line }, { x: 396, y: 0, w: 4, h: 460, c: line }]);
  const make = async () => ({
    record: { hero_image: undefined, features: [{ id: 'page', image: { file: 'img/p.png', dark: 'img/p-dark.png', alt: 'x', width: 400, height: 460 } }] } as any,
    files: new Map<string, Buffer>([['img/p.png', await panel([255, 255, 255], [0, 0, 0])], ['img/p-dark.png', await panel([27, 24, 19], [200, 200, 200])]]),
  });
  const { record, files } = await make();
  await matRecord(record, files, {}, {}, {}, ['img/p.png']);
  const i = record.features[0].image;
  for (const f of ['img/p.png', 'img/p-dark.png']) {
    const b = await border(files.get(f)!);
    assert.equal(b.bottom, 0, `${f}: no margin under a panel that carries on`);
    assert.ok(Math.min(b.top, b.left, b.right) >= 20, `${f}: margin on the other three sides`);
    assert.deepEqual([b.width, b.height], [i.width, i.height], `${f}: the size the record gives`);
  }
  const other = await make();
  await assert.rejects(matRecord(other.record, other.files, {}, {}, {}, ['img/gone.png']), /open_end.*img\/gone\.png/);
});
