// Typographic quotes in the text visitors read (batch 3, ux-copy and Hallmark F1): the records and the site's words
// keep straight quotes; the build curls them in text only, never inside tags, attributes, scripts, styles, code,
// pre or textarea. Whether a quote opens or closes depends on the character before it, read across tags
// (audit M2: "<b>Brightnook</b>'s" and a quote just after "</a>").

const OPENS_AFTER = /[\s([=—–-]/;
const RAW = /^<(script|style|code|pre|textarea)\b/i;
// Batch 3 recheck N2: a block tag (opening or closing) or a line break starts a new run, so a quote after it opens.
const BLOCK = /^<\/?(p|li|td|th|h[1-6]|div|figcaption|dt|dd|blockquote|section|article|header|footer|main|nav|ul|ol|table|tr|br)\b/i;

/** Curls straight quotes in the text of an HTML page. */
export function smartQuotes(html: string): string {
  let prev = '';
  let out = '';
  const parts = html.match(/<(script|style|code|pre|textarea)\b[\s\S]*?<\/\1>|<[^>]*>|[^<]+/gi) ?? [];
  for (const part of parts) {
    if (part.startsWith('<')) {
      out += part;
      if (RAW.test(part)) prev = 'x';
      else if (BLOCK.test(part)) prev = '';
      continue;
    }
    const t = part.replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (c === "'" || c === '"') {
        const opens = prev === '' || OPENS_AFTER.test(prev);
        const year = c === "'" && /^\d\ds\b/.test(t.slice(i + 1));
        out += c === "'" ? (opens && !year ? '‘' : '’') : opens ? '“' : '”';
      } else out += c;
      prev = c;
    }
  }
  return out;
}

/** Straightens typographic quotes, so a check can compare record text with page text. */
export function plainQuotes(s: string): string {
  return s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
}
