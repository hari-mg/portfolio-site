// Checks on sample records and built pages (SPEC.md sections 5 and 8). Pure functions: each returns a list of
// problems in plain words, empty when all is well. Used by the build (records) and by scripts/check.ts (pages).
import { plainQuotes } from './typography.ts';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Ajv2020 = require('ajv/dist/2020.js');
const AjvClass = Ajv2020.default ?? Ajv2020;
const schema = JSON.parse(readFileSync(new URL('../schema/sample.schema.json', import.meta.url), 'utf8'));
const validate = new AjvClass({ allErrors: true, strict: true, strictRequired: false, allowUnionTypes: true }).compile(schema);

/** The target of a figure that was reported but had no pass mark set; only such a figure is neither Met nor Not met. */
export const NO_TARGET = 'None set';

type Guarantee = { text: string; model: string; count: number; of: number; run: string; home?: boolean };

/** Schema plus the rules a schema cannot say: one home line, guarantees name the working model. */
export function validateRecord(r: any): string[] {
  const errors: string[] = [];
  if (!validate(r)) {
    for (const e of validate.errors ?? []) {
      const extra = e.params?.missingProperty ? ` (${e.params.missingProperty})` : '';
      errors.push(`${r?.slug ?? '?'}${e.instancePath || ''}: ${e.message}${extra}`);
    }
    return errors;
  }
  const guarantees: Guarantee[] = r.guarantees ?? [];
  if (!r.report) {
    if (guarantees.length) errors.push(`${r.slug}: guarantees need a release report to stand on`);
    return errors;
  }
  for (const m of r.report.marks) for (const side of [m.demo, m.working]) {
    if (typeof side === 'string') continue;
    if (m.target !== NO_TARGET && side.met === undefined) errors.push(`${r.slug}: mark "${m.name}" is neither met nor not met`);
    if (m.target === NO_TARGET && side.met !== undefined) errors.push(`${r.slug}: mark "${m.name}" has no target, so it cannot be met or not met`);
  }
  const homes = guarantees.filter((g: Guarantee) => g.home);
  if (guarantees.length > 0 && homes.length !== 1) errors.push(`${r.slug}: exactly one guarantee needs home: true (found ${homes.length})`);
  for (const g of guarantees) {
    if (g.model !== r.report.working_model.name) errors.push(`${r.slug}: guarantee "${g.text}" names model "${g.model}", not the working model "${r.report.working_model.name}"`);
    if (g.count > g.of) errors.push(`${r.slug}: guarantee "${g.text}" counts ${g.count} of ${g.of}`);
    if (g.run !== r.report.run_date) errors.push(`${r.slug}: guarantee "${g.text}" is from run ${g.run}, not the report's run ${r.report.run_date}`);
  }
  return errors;
}

/** D-63: a guarantee line is shown only when it held in every case, on the working model. */
export function shownGuarantees(r: any): Guarantee[] {
  if (!r.report) return [];
  return ((r.guarantees ?? []) as Guarantee[]).filter((g) => g.count === g.of && g.model === r.report.working_model.name);
}

export function homeGuarantee(r: any): Guarantee | undefined {
  return shownGuarantees(r).find((g) => g.home);
}

/** Career facts on the home page that carry a percentage and are not results (SPEC.md section 5). */
const ALLOWED_PERCENT_PHRASES = [/deployment time by 75%/];

/** D-63 on the home page: no percentage or fraction below 99.5% in result text. */
export function checkHomeResults(text: string): string[] {
  const errors: string[] = [];
  const t = text.replace(/\s+/g, ' ');
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s?%/g)) {
    const value = parseFloat(m[1]);
    if (value >= 99.5) continue;
    const around = t.slice(Math.max(0, m.index! - 60), m.index! + m[0].length);
    if (ALLOWED_PERCENT_PHRASES.some((re) => re.test(around))) continue;
    errors.push(`home shows ${m[0]} ("${around.trim()}"); D-63 allows nothing below 99.5%`);
  }
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*per\s?cent\b/gi)) {
    if (parseFloat(m[1]) < 99.5) errors.push(`home shows "${m[0]}"; D-63 allows nothing below 99.5%`);
  }
  for (const m of t.matchAll(/(?<!Sample )\b(\d+)\s*(?:out of the|out of|of the|of all|of|in|\/)\s*(\d+)\b/g)) {
    const a = Number(m[1]), b = Number(m[2]);
    if (b > 0 && a / b < 0.995) errors.push(`home shows "${m[0]}"; D-63 allows nothing below 99.5%`);
  }
  for (const m of t.matchAll(/(?<![\d.])0\.(\d+)\b(?!\.\d)/g)) {
    if (parseFloat(`0.${m[1]}`) < 0.995) errors.push(`home shows "${m[0]}"; D-63 allows nothing below 99.5%`);
  }
  return errors;
}

const ALLOWED_HOSTS = [/^([a-z0-9-]+\.)?hariharanmohan\.com$/];
const ALLOWED_GITHUB = /^https:\/\/github\.com\/hari-mg(\/|$)/;
/** Hiring platforms and profiles never named on the site (the hire line names no platform). Social and chat
 * networks may be named as what a sample works with ("A WhatsApp support bot"); links to them fail the host list. */
const PLATFORMS = /\b(upwork|contra|fiverr|toptal|freelancer\.com|linkedin|braintrust|a\.team|wellfound|peopleperhour|guru\.com)\b/i;
/** Attributes whose words a visitor or a screen reader meets. */
const READ_ATTRS = /\b(alt|title|aria-label|aria-description|placeholder|content|value)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;

export function textOf(html: string): string {
  return unescapeHtml(html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' '));
}

export function unescapeHtml(s: string): string {
  return s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&rsquo;/g, '’').replace(/&lsquo;/g, '‘').replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”')
    .replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&amp;/g, '&');
}

/** No contact details of any kind, and links only to this site, its demos and Hari's public code (freelance platform rule). */
export function checkContact(html: string): string[] {
  const errors: string[] = [];
  if (/<form\b/i.test(html)) errors.push('a form on the page');
  for (const m of html.matchAll(/\b(?:href|src|action|formaction|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    let href = unescapeHtml(m[1] ?? m[2] ?? m[3] ?? '').trim();
    if (/^(mailto|tel|sms|callto|skype|whatsapp):/i.test(href)) { errors.push(`contact link: ${href}`); continue; }
    if (href.startsWith('//')) href = `https:${href}`;
    if (!/^https?:\/\//i.test(href)) continue;
    const url = new URL(href);
    if (url.hostname === 'github.com' ? !ALLOWED_GITHUB.test(href) : !ALLOWED_HOSTS.some((re) => re.test(url.hostname)))
      errors.push(`link outside the allowed list: ${href}`);
  }
  const attrs = [...html.matchAll(READ_ATTRS)].map((m) => unescapeHtml(m[2] ?? m[3] ?? '')).join(' \n ');
  const text = `${textOf(html)} \n ${attrs}`;
  for (const m of text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)) errors.push(`email address in text: ${m[0]}`);
  for (const m of text.matchAll(/(\+\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]\d{3,5}([\s.-]\d{3,5})?|\+?\d{8,}/g)) {
    const s = m[0].trim();
    if (/^(19|20)\d\d\s?[-–]\s?(19|20)\d\d$/.test(s) || /^(19|20)\d\d[01]\d[0-3]\d$/.test(s)) continue; // a span of years, or a date
    if (s.replace(/\D/g, '').length >= 8) errors.push(`phone-like number in text: ${s}`);
  }
  const named = PLATFORMS.exec(text);
  if (named) errors.push(`platform named on the page: ${named[0]}`);
  return errors;
}

/** D-59: "Try the demo" only with a live demo address. */
export function checkDemoLinks(html: string): string[] {
  const errors: string[] = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    if (!/\btry\b[\s\S]*\bdemo\b/i.test(textOf(m[2]))) continue;
    const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(m[1])?.slice(1).find((x) => x !== undefined) ?? '';
    if (!/^https:\/\/[a-z0-9-]+\.hariharanmohan\.com(\/|$)/.test(href)) errors.push(`"Try the demo" without a live demo address (href "${href}")`);
  }
  return errors;
}

const COLOR_PROPS = /(color|background|border|outline|fill|stroke|shadow|decoration|caret|accent|column-rule|scrollbar|filter|^--)/;
const COLOR_WORDS_OK = new Set(['solid', 'dashed', 'dotted', 'double', 'transparent', 'currentcolor', 'inherit', 'none', 'initial', 'unset', 'inset', 'auto', 'underline', 'line-through', 'overline', 'wavy', 'from-font', 'important']);

/** Token test: colours, fonts and radii in the site's CSS come only from DESIGN.md (through tokens.css). */
export function checkTokens(css: string): string[] {
  const errors: string[] = [];
  const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of body.matchAll(/#[0-9a-fA-F]{3,8}\b|\b(rgba?|hsla?|oklch|lab|lch|color-mix)\(/g)) errors.push(`raw colour outside the tokens: ${m[0]}`);
  for (const m of body.matchAll(/\b[a-z-]*gradient\(|\b(circle|ellipse)\(/g)) errors.push(`gradient or round shape: ${m[0]}`);
  // Declarations live inside the innermost braces of each rule; split them there, so selectors never mix in.
  // Text after each brace up to the next brace holds declarations (also before a nested rule); selectors end at "{".
  const decls = body.split('}').flatMap((chunk) => chunk.split('{').slice(1)).flatMap((seg) => seg.split(';'));
  for (const d of decls) {
    const i = d.indexOf(':');
    if (i < 0) continue;
    const prop = d.slice(0, i).trim().toLowerCase(), value = d.slice(i + 1).trim();
    if (!prop || !value) continue;
    if (prop === 'font-family' && !/^(var\(--font\)|inherit)$/.test(value)) errors.push(`font-family other than the token: ${value}`);
    if (prop === 'font' && !/var\(--font\)|^inherit$/.test(value)) errors.push(`font shorthand without the token: ${value}`);
    if (prop.includes('radius') && !/^0(px)?$/.test(value)) errors.push(`rounded corner: ${prop}: ${value}`);
    if (COLOR_PROPS.test(prop) && !/-(collapse|spacing|width|style|size|position|repeat|attachment|origin|clip|offset|thickness|image-slice)$/.test(prop)) {
      if (prop.startsWith('--') && !/^-?[\d.]+[a-z%]*$/i.test(value)) errors.push(`custom property outside tokens.css: ${prop}`);
      const words = value.replace(/var\(--[a-z0-9-]+\)/gi, ' ').replace(/!important/gi, ' ').replace(/[\d.]+[a-z%]*/gi, ' ').match(/[a-z][a-z-]*/gi) ?? [];
      for (const w of words) if (!COLOR_WORDS_OK.has(w.toLowerCase())) errors.push(`named colour or unknown word in ${prop}: ${w}`);
    }
  }
  return errors;
}

/** What each kind of page must say about itself, and never what the other kind says. A case study's two lines are
 * Hari's (2026-12-28: "Live product"). */
const LABELS: Record<string, string[]> = {
  sample: ['Sample project with made-up data.'],
  'case-study': ['Live product, shown with made-up data', 'My own project, not client work.'],
};
export function checkLabel(html: string, kind: string): string[] {
  const text = textOf(html);
  return Object.entries(LABELS).flatMap(([k, lines]) => lines.flatMap((l) => (text.includes(l) === (k === kind) ? [] : [`${kind} page ${k === kind ? 'without' : 'with'} the "${l}" label`])));
}

/** A case study has no demo and its code is private (Hari, 2026-12-28: "Yes, keep it private"): nothing on its page
 * offers either, and nothing links to the live app. */
export function checkNoDemoOrCode(html: string): string[] {
  const errors: string[] = [];
  const said = /\bdemo\b|read the code|code is (?:public|open)|open source|github|\bsample \d/i.exec(textOf(html));
  if (said) errors.push(`case study says "${said[0]}", but it has no demo or public code and is not a sample`);
  // Any address of ours but the site's own: the live app is private, and this file is public.
  if (/[a-z0-9-]\.hariharanmohan\.com/i.test(html)) errors.push('case study names the live app\'s address');
  // The one way out is the site's own code, in the footer.
  for (const m of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]*)/gi))
    if (m[1] !== 'https://github.com/hari-mg/portfolio-site') errors.push(`case study links out to ${m[1]}`);
  return errors;
}

/** D-59 on the built page: every feature appears; each off-demo feature shows its "Not in this demo" line. */
export function checkFeatures(r: any, html: string): string[] {
  const errors: string[] = [];
  const text = textOf(html);
  for (const f of r.features) {
    if (!html.includes(`data-feature="${f.id}"`)) errors.push(`${r.slug}: feature "${f.id}" is not on the page`);
    if (f.image2 && !plainQuotes(unescapeHtml(html)).includes(plainQuotes(f.image2.alt))) errors.push(`${r.slug}: feature "${f.id}" is missing its second picture`);
    // Spaces collapsed: a tag inside the line (the bold "Not in this demo:") becomes a space in textOf.
    if (f.not_in_demo && !plainQuotes(text).replace(/\s+/g, ' ').includes(plainQuotes(f.not_in_demo).replace(/\s+/g, ' '))) errors.push(`${r.slug}: feature "${f.id}" has something the demo leaves out, but its "Not in this demo" line is missing`);
  }
  return errors;
}

/** Internal targets a page points at (batch 3 link test): paths from href, src and every srcset entry, and
 *  anchors with the page they are on ('' for the same page). External links are checked at release. */
export function linkTargets(html: string): { paths: string[]; anchors: { page: string; id: string }[] } {
  const paths: string[] = [];
  const anchors: { page: string; id: string }[] = [];
  for (const m of html.matchAll(/\b(href|src)="([^"]*)"/g)) {
    const v = unescapeHtml(m[2]);
    const hash = v.indexOf('#');
    const path = hash < 0 ? v : v.slice(0, hash);
    if (path.startsWith('/') && !path.startsWith('//')) paths.push(path.split('?')[0]);
    // A fragment is a page anchor only on a page; on a video or file it means something else (#t=12, audit S3).
    const page = path === '' || (path.startsWith('/') && !path.startsWith('//') && (path.endsWith('/') || path.endsWith('.html')));
    if (m[1] === 'href' && hash >= 0 && page) anchors.push({ page: path, id: v.slice(hash + 1) });
  }
  for (const m of html.matchAll(/\bsrcset="([^"]*)"/g))
    for (const part of m[1].split(',')) { const url = part.trim().split(/\s+/)[0]; if (url.startsWith('/')) paths.push(url); }
  return { paths, anchors };
}

/** The ids a page defines. */
export function idsOf(html: string): string[] {
  const ids: string[] = [];
  for (const tag of html.matchAll(/<[a-zA-Z][^>]*>/g))
    for (const m of tag[0].matchAll(/\sid=(?:"([^"]*)"|'([^']*)')/g)) ids.push(m[1] ?? m[2]);
  return ids;
}
