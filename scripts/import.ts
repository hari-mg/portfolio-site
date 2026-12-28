// Imports one sample into content/samples/<slug>/ (SPEC.md sections 3 and 5).
// Usage: node scripts/import.ts <slug> [--repo <path>] [--ref <git ref>]
// Reads only files committed at the ref (default HEAD) in the sample's repo (default: ../samples/<slug>, beside this folder), so
// work in progress there never reaches the site. Writes nothing unless the record passes every check.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { adaptAgam } from './adapters/agam.ts';
import { adaptAgentApprovals } from './adapters/agent-approvals.ts';
import { adaptBookingAssistant } from './adapters/booking-assistant.ts';
import { adaptClientProjects } from './adapters/client-projects.ts';
import { adaptDocExtract } from './adapters/doc-extract.ts';
import { adaptDocQa } from './adapters/doc-qa.ts';
import { adaptLeadToCrm } from './adapters/lead-to-crm.ts';
import type { Read } from './adapters/common.ts';
import { validateRecord } from './checks.ts';
import { matRecord } from './mat.ts';

const ADAPTERS: Record<string, typeof adaptDocQa> = { 'doc-qa': adaptDocQa, 'lead-to-crm': adaptLeadToCrm, 'agent-approvals': adaptAgentApprovals, 'booking-assistant': adaptBookingAssistant, 'client-projects': adaptClientProjects, 'doc-extract': adaptDocExtract, agam: adaptAgam };
// A page is named after its demo's address (SPEC.md section 3); a repo folder with another name is given here.
const FOLDER: Record<string, string> = { 'agent-approvals': 'agent-mcp', 'client-projects': 'saas-app', agam: 'agam-case-study' };
// The private working repo each import reads from, recorded as the record's source (the public copies carry no history,
// so the imported commit exists only here).
const SOURCE_REPO: Record<string, string> = { 'doc-qa': 'hari-mg/doc-qa', 'lead-to-crm': 'hari-mg/lead-to-crm', 'agent-approvals': 'hari-mg/agent-mcp', 'booking-assistant': 'hari-mg/booking-assistant', 'client-projects': 'hari-mg/saas-app', 'doc-extract': 'hari-mg/doc-extract' };
// Agam's pages folder is on this Mac only, so its record names the folder.
const repoName = (s: string) => (SOURCE_REPO[s] ? `https://github.com/${SOURCE_REPO[s]}` : `${FOLDER[s] ?? s} (local folder)`);

const args = process.argv.slice(2);
const slug = args[0];
const opt = (name: string) => { const i = args.indexOf(name); return i > 0 ? args[i + 1] : undefined; };
if (!slug || !ADAPTERS[slug]) {
  console.error(`Usage: node scripts/import.ts <${Object.keys(ADAPTERS).join('|')}> [--repo <path>] [--ref <ref>]`);
  process.exit(2);
}
const repo = opt('--repo') ?? join('..', 'samples', FOLDER[slug] ?? slug);
const ref = opt('--ref') ?? 'HEAD';
const wordsFile = join('content', 'words', `${slug}.json`);
if (!existsSync(join(repo, '.git'))) { console.error(`${repo} is not a git repository`); process.exit(1); }
if (!existsSync(wordsFile)) { console.error(`${wordsFile} is missing: the site's words for this sample`); process.exit(1); }

const git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a], { maxBuffer: 64 * 1024 * 1024 });
const commit = git('rev-parse', '--short=7', `${ref}^{commit}`).toString().trim();
const read: Read = (path) => {
  try { execFileSync('git', ['-C', repo, 'cat-file', '-e', `${commit}:${path}`], { stdio: 'ignore' }); } catch { return undefined; }
  return git('show', `${commit}:${path}`);
};

const words = JSON.parse(readFileSync(wordsFile, 'utf8'));
if (words.slug !== slug) { console.error(`${wordsFile}: slug "${words.slug}" is not "${slug}"`); process.exit(1); }
const imported = new Date().toISOString().slice(0, 10);
const { record, images, asTaken } = ADAPTERS[slug](read, words, { repo: repoName(slug), commit, imported });
// Round 3, decision 2: every screenshot trimmed and given an even margin in its own edge colour; the hero's 16:10 home crop.
const files = new Map(images.map(({ from, to }) => [to, read(from)!] as [string, Buffer]));
// A feature picture taller than its row allows is cut by hand at a row named in the words file ("feature_crop").
// A source screenshot that ends part-way through a line is cut at a row named in the words file ("picture_cut").
// A picture of something that carries on below its cut keeps no margin at the bottom ("open_end").
if (!asTaken) await matRecord(record, files, words.mat_edge ?? {}, words.feature_crop ?? {}, words.picture_cut ?? {}, words.open_end ?? []);

const errors = validateRecord(record);
if (errors.length) { console.error(`Not imported; the record fails its checks:\n- ${errors.join('\n- ')}`); process.exit(1); }

const out = join('content', 'samples', slug);
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, 'img'), { recursive: true });
for (const [to, buf] of files) { mkdirSync(dirname(join(out, to)), { recursive: true }); writeFileSync(join(out, to), buf); }
writeFileSync(join(out, 'sample.json'), JSON.stringify(record, null, 2) + '\n');

const dirty = git('status', '--porcelain').toString().trim();
console.log(`${slug}: imported from ${repo} at ${commit} (${record.features.length} features, ${files.size} files, ${record.report ? `report of ${record.report.run_date}` : 'no report'})`);
if (dirty) console.log('note: the sample repo has uncommitted changes; only committed files were read');
console.log(record.blockers.length ? `not ready to list:\n- ${record.blockers.join('\n- ')}` : 'ready to list');
