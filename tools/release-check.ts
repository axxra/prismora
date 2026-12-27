/**
 * Checks a release tag before anything is published, and prints the release notes.
 *   bun tools/release-check.ts v0.2.0           every public package has that version, and CHANGELOG.md has its section
 *   bun tools/release-check.ts v0.2.0 --notes   print that section (the text of the GitHub Release)
 */
import { objectsOf, readJson, textOf } from './json';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicPackages } from './pack';
import { compareVersions, versionLine } from '../packages/elements/src/version';

const root = join(import.meta.dir, '..');

/** The body of a version's section of the changelog ("## 0.2.0 (date)" up to the next "## "), or undefined. */
export function changelogSection(changelog: string, version: string): string | undefined {
  const lines = changelog.split('\n');
  const start = lines.findIndex((line) => line.startsWith('## ') && line.slice(3).trim().split(/\s/)[0] === version);
  if (start < 0) return undefined;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => line.startsWith('## '));
  return rest.slice(0, end < 0 ? undefined : end).join('\n').trim();
}

/** Problems that must stop a release: a package on another version, or no changelog section. */
export function releaseProblems(tag: string, versions: { name: string; version: string }[], changelog: string): string[] {
  const version = tag.replace(/^v/, '');
  const problems = versions.filter((p) => p.version !== version).map((p) => `${p.name} is ${p.version}, the tag says ${version} (run bun tools/version.ts ${version})`);
  if (!changelogSection(changelog, version)) problems.push(`CHANGELOG.md has no "## ${version} (date)" section (rename "Unreleased" when releasing)`);
  return problems;
}

/* ---- The site of each earlier release line (apps/site/src/lib/versions.json) ---- */

export interface ArchivedLine { line: string; version: string; url: string }
export const VERSIONS_FILE = join(root, 'apps/site/src/lib/versions.json');
/** What versions.json holds: the site's address and its earlier lines. */
export function archivedLines(file = VERSIONS_FILE): { site: string; archived: ArchivedLine[] } {
  const list = readJson(file);
  return { site: textOf(list, 'site'), archived: objectsOf(list.archived).map((v) => ({ line: textOf(v, 'line'), version: textOf(v, 'version'), url: textOf(v, 'url') })) };
}
/** A line's copy is a subdomain of the site's domain: https://www.prismora.design → https://v0-3.prismora.design. */
const archiveUrl = (line: string, site: string) => site.replace(/^https:\/\/(www\.)?/, `https://v${line.replaceAll('.', '-')}.`);

/**
 * The list of earlier lines after a version change from `from` to `to`: a release that starts a new line makes the
 * outgoing line an earlier one, frozen at its last release. A patch of the same line changes nothing.
 */
export function archiveOutgoing(archived: ArchivedLine[], from: string, to: string, site: string): ArchivedLine[] {
  const line = versionLine(from);
  if (compareVersions(versionLine(to), line) <= 0) return archived;
  return [{ line, version: from, url: archiveUrl(line, site) }, ...archived.filter((v) => v.line !== line)];
}

/** Problems with the list for a release: the released line listed as an earlier one, or an earlier line newer than it. */
export function archiveProblems(tag: string, archived: ArchivedLine[]): string[] {
  const line = versionLine(tag);
  return archived.filter((v) => compareVersions(line, v.line) <= 0).map((v) => `apps/site/src/lib/versions.json lists ${v.line} as an earlier version, but the release is ${tag}`);
}

if (import.meta.main) {
  const tag = process.argv[2];
  if (!tag || !/^v\d+\.\d+\.\d+/.test(tag)) throw new Error('Usage: bun tools/release-check.ts v<major.minor.patch> [--notes]');
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  if (process.argv.includes('--notes')) {
    console.log(changelogSection(changelog, tag.slice(1)) ?? `See CHANGELOG.md for ${tag}.`);
  } else {
    const versions = publicPackages().map((p) => ({ name: p.name, version: p.version }));
    const archived = archivedLines().archived;
    const problems = [...releaseProblems(tag, versions, changelog), ...archiveProblems(tag, archived)];
    for (const problem of problems) console.error(problem);
    if (problems.length) process.exit(1);
    console.log(`${versions.length} packages at ${tag.slice(1)}, changelog section found`);
  }
}
