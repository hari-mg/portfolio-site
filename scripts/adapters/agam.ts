// Agam's case study (D-69; Hari, 2026-12-28: "Yes, use them", "Add it now"): the words and pictures agreed in
// the agam-case-study folder come in exactly as they are. No demo, no code link, no model results.
import { picture, readJson, type Image, type Imported, type Meta, type Read } from './common.ts';

export function adaptAgam(read: Read, words: any, meta: Meta): Imported {
  const w = readJson(read, 'words.json');
  if (w.kind !== 'case-study' || w.slug !== words.slug) throw new Error(`words.json is a ${w.kind} called "${w.slug}", not the case study "${words.slug}"`);
  const images: Imported['images'] = [];
  const files = ['words.json'];
  const bring = (p: { file: string; dark?: string; alt: string }): Image => {
    for (const f of [p.file, p.dark]) if (f) { if (!read(`pictures/${f}`)) throw new Error(`pictures/${f} is named in words.json but not committed`); files.push(`pictures/${f}`); }
    const img = picture(read, `pictures/${p.file}`, p.alt, images)!;
    if (img.dark !== (p.dark && `img/${p.dark}`)) throw new Error(`pictures/${p.file}: words.json and the folder disagree on its dark copy`);
    return img;
  };
  const features = w.features.map((f: any) => ({
    id: f.id, feature: f.feature, benefit: f.benefit, ...(f.featured ? { featured: true } : {}),
    image: bring(f.image), ...(f.image2 ? { image2: bring(f.image2) } : {}), tests: f.tests,
  }));
  // The first picture leads the page and stands in the home viewer, whole: it is a 16:10 app screen already.
  const first: Image = features[0].image;
  if (Math.abs(first.width / first.height - 1.6) > 0.01) throw new Error(`the first picture is ${first.width} by ${first.height}, not 16:10`);
  const hero: Image = { ...first, home: { file: first.file, ...(first.dark ? { dark: first.dark } : {}), width: first.width, height: first.height } };
  const record = {
    kind: w.kind, slug: w.slug, title: w.title, line: w.line, label: w.label, label_note: w.label_note, lede: w.lede, company: w.company,
    flow: w.flow, hero_image: hero, problem: w.problem, why_no_demo: w.why_no_demo, features, choices_title: w.choices_title,
    choices: w.choices, made: w.made, tested: w.tested, blockers: words.hold ? [words.hold] : [],
    source: { repo: meta.repo, commit: meta.commit, files: [...new Set(files)].sort(), imported: meta.imported },
  };
  return { record, images, asTaken: true };
}
