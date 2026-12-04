/**
 * Checks a release tag before anything is published, and prints the release notes.
 *   bun tools/release-check.ts v0.2.0           every public package has that version, and CHANGELOG.md has its section
 *   bun tools/release-check.ts v0.2.0 --notes   print that section (the text of the GitHub Release)
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicPackages } from './pack';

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

if (import.meta.main) {
  const tag = process.argv[2];
  if (!tag || !/^v\d+\.\d+\.\d+/.test(tag)) throw new Error('Usage: bun tools/release-check.ts v<major.minor.patch> [--notes]');
  const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
  if (process.argv.includes('--notes')) {
    console.log(changelogSection(changelog, tag.slice(1)) ?? `See CHANGELOG.md for ${tag}.`);
  } else {
    const versions = publicPackages().map((p) => ({ name: p.name, version: (JSON.parse(readFileSync(join(root, 'packages', p.dir, 'package.json'), 'utf8')) as { version: string }).version }));
    const problems = releaseProblems(tag, versions, changelog);
    for (const problem of problems) console.error(problem);
    if (problems.length) process.exit(1);
    console.log(`${versions.length} packages at ${tag.slice(1)}, changelog section found`);
  }
}
