// Round 3, decision 2 (Hari, 2026-12-19: "All as recommended"): every screenshot is trimmed to its content at import
// and given an even margin in its own edge colour, so text never touches its frame; the home viewer shows a 16:10
// crop of the hero, cut in a gap between lines. Decision each test feeds: whether the import makes the agreed pictures.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import sharp from 'sharp';
import { mat, matPair, homeCrop, marginFor, cropAt, matRecord } from '../scripts/mat.ts';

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

test('the imported screenshots all sit on an even margin of at least 20 px on every side', async () => {
  const thin: string[] = [];
  for (const slug of readdirSync('content/samples')) {
    for (const f of readdirSync(`content/samples/${slug}/img`).filter((f) => f.endsWith('.png'))) {
      const b = await border((await sharp(`content/samples/${slug}/img/${f}`).toBuffer()));
      const sides = f.includes('-home') ? [b.top, b.left, b.right] : [b.top, b.bottom, b.left, b.right]; // a -feat crop gets its bottom margin back
      if (Math.min(...sides) < 20) thin.push(`${slug}/${f}: ${sides.join(', ')}`);
    }
  }
  assert.deepEqual(thin, []);
});
