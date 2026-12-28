// Eleventy builds plain HTML into dist/ from the checked sample records (SPEC.md section 6).
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import Image from '@11ty/eleventy-img';
import { loadRecords } from './scripts/records.ts';
import { smartQuotes } from './scripts/typography.ts';
import { buildHeaders, buildRedirects, filmPieces } from './scripts/kit.ts';

const OUT = process.env.SITE_OUT ?? 'dist';
// Responsive pictures (SPEC section 6): each record PNG becomes AVIF and WebP at several widths plus one JPEG
// fallback. Copies are kept in .cache/img between builds (eleventy-img skips a copy that already exists; its file
// name is a hash of the source and the options), and only the copies of listed samples are written to the site.
const CACHE = '.cache/img';
const WIDTHS = [320, 640, 960, 1280, 'auto']; // auto: the picture's own width (the widest source is 1568 px)
const QUALITY = { sharpAvifOptions: { quality: 60 }, sharpWebpOptions: { quality: 82 }, sharpJpegOptions: { quality: 82, mozjpeg: true } };
let served = [];
// File names keep the picture's own name, e.g. citations-<hash>-640.avif.
const named = (id, src, width, format) => `${basename(src).replace(/\.[a-z]+$/, '')}-${id}-${width}.${format}`;

/** Makes the copies of every raster picture of the listed samples; returns their srcsets by "<slug>/<file>". */
async function makePictures() {
  const { root, listed } = loadRecords();
  const out = {};
  served = [];
  for (const r of listed) {
    const images = [r.hero_image, r.film?.poster, ...r.features.flatMap((f) => [f.image, f.image2])].filter(Boolean);
    for (const file of new Set(images.flatMap((i) => [i.file, i.dark, i.home?.file, i.home?.dark, i.crop?.file, i.crop?.dark]).filter((f) => f && /\.(png|jpe?g)$/.test(f)))) {
      const opts = { outputDir: `${CACHE}/${r.slug}`, urlPath: `/samples/${r.slug}/img/`, filenameFormat: named, ...QUALITY };
      const src = `${root}/${r.slug}/${file}`;
      const m = await Image(src, { ...opts, widths: WIDTHS, formats: ['avif', 'webp'] });
      const j = await Image(src, { ...opts, widths: [1280], formats: ['jpeg'] });
      const set = (list) => list.map((x) => x.srcset).join(', ');
      // full: the widest WebP, opened when the picture is clicked (SPEC section 9, L Media).
      out[`${r.slug}/${file}`] = { avif: set(m.avif), webp: set(m.webp), jpeg: j.jpeg[0].url, full: m.webp.at(-1).url };
      for (const x of [...m.avif, ...m.webp, ...j.jpeg]) served.push({ slug: r.slug, from: x.outputPath });
    }
  }
  return out;
}
// Only a release build may write dist/: fixtures go to dist-fixtures or dist-one, the preview to dist-preview.
if (process.env.SITE_PREVIEW === '1' && OUT !== 'dist-preview') throw new Error(`a preview build writes only dist-preview, not ${OUT}`);
if (process.env.SITE_FIXTURES === '1' && !['dist-fixtures', 'dist-one'].includes(OUT)) throw new Error(`a fixture build writes only dist-fixtures or dist-one, not ${OUT}`);

export default function (config) {
  config.addPassthroughCopy({ 'src/assets/fonts': 'assets/fonts', 'src/assets/site.css': 'assets/site.css', 'src/assets/site.js': 'assets/site.js', 'src/assets/favicon.svg': 'favicon.svg' });
  config.addWatchTarget('DESIGN.md');
  config.addWatchTarget('fixtures/');
  config.addWatchTarget('content/');

  config.addGlobalData('pictures', makePictures);
  // A hyphenated word in a heading stays on one line (design review: "Lead-to- / CRM" on a phone). Escapes first.
  config.addFilter('nw', (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/[^\s<>]*[A-Za-z0-9]-[A-Za-z0-9][^\s<>]*/g, (w) => `<span class="nw">${w}</span>`));
  // Typographic quotes in the text visitors read (scripts/typography.ts).
  config.addTransform('quotes', (content, outputPath) => (outputPath?.endsWith('.html') ? smartQuotes(content) : content));
  // Pictures of listed samples only: the made copies of raster pictures, and any other picture (the fixtures' SVGs)
  // copied from its record folder to /samples/<slug>/img/.
  config.on('eleventy.before', () => rmSync(OUT, { recursive: true, force: true }));
  config.on('eleventy.after', () => {
    const { root, listed } = loadRecords();
    for (const r of listed) {
      const dir = `${OUT}/samples/${r.slug}/img`;
      const images = [r.hero_image, r.film?.poster, ...r.features.flatMap((f) => [f.image, f.image2])].filter(Boolean);
      for (const file of images.flatMap((i) => [i.file, i.dark]).filter((f) => f && !/\.(png|jpe?g)$/.test(f))) {
        mkdirSync(dir, { recursive: true });
        cpSync(`${root}/${r.slug}/${file}`, `${dir}/${basename(file)}`);
      }
      for (const file of [...r.features.map((f) => f.video?.file), r.film?.file, r.film?.captions].filter(Boolean)) {
        const to = `${OUT}/samples/${r.slug}/${file}`;
        mkdirSync(dirname(to), { recursive: true });
        cpSync(`${root}/${r.slug}/${file}`, to);
      }
    }
    for (const x of served) {
      mkdirSync(`${OUT}/samples/${x.slug}/img`, { recursive: true });
      cpSync(x.from, `${OUT}/samples/${x.slug}/img/${basename(x.from)}`);
    }
    // The headers and redirects the host serves (batch 4), made from the pages just built, so the policy always
    // carries the hash of the inline theme script and allows Cloudflare's counter only when the pages say visits are counted.
    const html = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? html(join(dir, e.name)) : e.name.endsWith('.html') ? [readFileSync(join(dir, e.name), 'utf8')] : []);
    const films = existsSync(`${OUT}/samples`) ? readdirSync(`${OUT}/samples`, { recursive: true }).map(String).filter((f) => /^[^/]+\/video\/[^/]+\.mp4$/.test(f)).sort() : [];
    for (const f of films) {
      for (const p of filmPieces(`/samples/${f}`, readFileSync(`${OUT}/samples/${f}`))) { mkdirSync(dirname(OUT + p.path), { recursive: true }); writeFileSync(OUT + p.path, p.bytes); }
    }
    writeFileSync(`${OUT}/_headers`, buildHeaders(html(OUT), films.map((f) => ({ path: `/samples/${f}`, size: statSync(`${OUT}/samples/${f}`).size }))));
    writeFileSync(`${OUT}/_redirects`, buildRedirects());
  });

  config.addFilter('mmss', (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

  return {
    dir: { input: 'src', output: OUT, includes: '_includes', data: '_data' },
    templateFormats: ['njk'],
    htmlTemplateEngine: 'njk',
  };
}
