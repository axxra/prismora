/**
 * A feature and its docs change together. A pull request that adds a line to "Unreleased" in CHANGELOG.md (other
 * than under "Fixes" or "Dependencies") also changes the docs, and a line with a **Migration** note also changes the
 * upgrade guide. Where the docs need no change, the line says why: `<!-- docs: none, <reason> -->`. It is an HTML
 * comment, so neither the site's changelog page nor the GitHub release shows it.
 *
 *   bun tools/feature-docs.ts <base ref>   exits 1 listing the new changelog lines with no docs change
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** One line of the changelog: a top-level "- " item with its wrapped lines, and the "### " heading it is under. */
export interface Entry { heading: string; text: string }

/** Headings whose lines change nothing a reader of the docs would look up. */
const EXEMPT = /^(Fixes|Fixed|Dependencies)$/i;
const NO_DOCS = /<!--\s*docs:\s*none,\s*\S[^>]*-->/;
const UPGRADE_GUIDE = 'apps/site/src/routes/docs/upgrading/';

/** What a reader sees as the docs: the site's pages, llms.txt, the READMEs, and what the element pages are built from. */
export function isDocs(path: string): boolean {
  return path.startsWith('apps/site/src/routes/')
    || path.startsWith('packages/elements/src/patterns/') // the templates, each shown on its own page
    || /^(packages\/[^/]+\/)?README\.md$/.test(path)
    || [
      'apps/site/src/lib/llms.ts',
      'packages/elements/components.json', // the element pages, written from the elements' JSDoc
      'packages/elements/src/catalog.ts', // the demos on the element pages
      'tools/utilities-css.ts', // the table of utility classes
    ].includes(path);
}

/** The lines of the "Unreleased" section. */
export function unreleased(changelog: string): Entry[] {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => /^## Unreleased\b/.test(line));
  if (start < 0) return [];
  const entries: Entry[] = [];
  let heading = '';
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (line.startsWith('### ')) heading = line.slice(4).trim();
    else if (line.startsWith('- ')) entries.push({ heading, text: line.slice(2).trim() });
    else if (/^\s+\S/.test(line)) { const last = entries.at(-1); if (last) last.text += ` ${line.trim()}`; }
  }
  return entries;
}

/** The lines this change adds to "Unreleased" that need a docs change it does not make, as messages. */
export function undocumented(before: string, after: string, changed: string[]): string[] {
  const old = new Set(unreleased(before).map((e) => e.text));
  const docs = changed.some(isDocs);
  const guide = changed.some((path) => path.startsWith(UPGRADE_GUIDE));
  const problems: string[] = [];
  for (const entry of unreleased(after)) {
    if (old.has(entry.text) || NO_DOCS.test(entry.text)) continue;
    const line = `"${entry.text.length > 90 ? `${entry.text.slice(0, 90)}…` : entry.text}"`;
    if (/\bMigration\b/.test(entry.text) && !guide) problems.push(`${line}: has a Migration note, and the upgrade guide (${UPGRADE_GUIDE}) is unchanged`);
    else if (!EXEMPT.test(entry.heading) && !docs) problems.push(`${line} (under "${entry.heading || 'Unreleased'}"): no docs change`);
  }
  return problems;
}

if (import.meta.main) {
  const base = process.argv[2];
  if (!base) {
    console.error('Usage: bun tools/feature-docs.ts <base ref>');
    process.exit(2);
  }
  const git = (...args: string[]) => Bun.spawnSync(['git', ...args]);
  const diff = git('diff', '--name-only', '--no-renames', base, 'HEAD');
  if (diff.exitCode !== 0) {
    console.error(`feature-docs: git diff ${base} failed: ${diff.stderr.toString().trim()}`);
    process.exit(2);
  }
  const shown = git('show', `${base}:CHANGELOG.md`);
  const before = shown.exitCode === 0 ? shown.stdout.toString() : '';
  const after = readFileSync(join(import.meta.dir, '..', 'CHANGELOG.md'), 'utf8');
  const problems = undocumented(before, after, diff.stdout.toString().split('\n').filter(Boolean));
  if (problems.length) {
    console.error(`A feature changes the docs in the same pull request (AGENTS.md). These new lines of CHANGELOG.md have no docs change:\n${problems.map((p) => `  ${p}`).join('\n')}\nUpdate the docs (the site's pages, a README, llms.txt), or say in the line why none is needed: <!-- docs: none, <reason> -->`);
    process.exit(1);
  }
}
