// Colour tokens from DESIGN.md's front matter, so the CSS never holds a colour of its own (token test).
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export default function () {
  const text = readFileSync(new URL('../../DESIGN.md', import.meta.url), 'utf8');
  const front = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!front) throw new Error('DESIGN.md has no front matter');
  const design = parse(front[1]);
  const toCss = (set) => Object.entries(set).map(([k, v]) => `--${k}:${v}`).join(';');
  // The stand-in font faces shown before Onest arrives, sized to Onest's measurements (DESIGN.md, change 11).
  const fallback = design.typography.family.fallback.map((fb) => `@font-face{font-family:"Onest fallback";font-weight:${fb.weight};src:local("${fb.local}");size-adjust:${fb.sizeAdjust};ascent-override:${fb.ascentOverride};descent-override:${fb.descentOverride};line-gap-override:${fb.lineGapOverride}}`).join('\n');
  return { light: toCss(design.colors.light), dark: toCss(design.colors.dark), font: design.typography.family.fontFamily, fallback };
}
