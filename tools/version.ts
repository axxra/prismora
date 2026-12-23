/**
 * Sets one version on every public package (they are released together).
 *   bun tools/version.ts 0.4.0
 *   bun tools/version.ts 0.4.0 --keep-docs   also keep the outgoing line's docs as a frozen copy (only when people use it)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { noFlashScript } from '../packages/elements/src/theme/runtime';
import { publicPackages } from './pack';
import { type ArchivedLine, archiveOutgoing } from './release-check';
import { scriptHash } from './script-hash';

const version = process.argv[2];
const keepDocs = process.argv.includes('--keep-docs');
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Usage: bun tools/version.ts <major.minor.patch>');
// The outgoing line's docs are kept as a frozen copy (branch `v<line>`, docs/RELEASING.md) only when asked: a copy is
// for people who use that version and cannot move yet, and it costs a branch and a domain on every release.
const first = publicPackages()[0]!;
const from = (JSON.parse(readFileSync(join(import.meta.dir, '../packages', first.dir, 'package.json'), 'utf8')) as { version: string }).version;
const listFile = join(import.meta.dir, '../apps/site/src/lib/versions.json');
const list = JSON.parse(readFileSync(listFile, 'utf8')) as { site: string; archived: ArchivedLine[] };
const archived = keepDocs ? archiveOutgoing(list.archived, from, version, list.site) : list.archived;
if (archived !== list.archived) {
  writeFileSync(listFile, `${JSON.stringify({ ...list, archived }, null, 2).replace(/\{\n\s+"line": ("[^"]*"),\n\s+"version": ("[^"]*"),\n\s+"url": ("[^"]*")\n\s+\}/g, '{ "line": $1, "version": $2, "url": $3 }')}\n`);
  const line = archived[0]!.line;
  console.log(`versions.json: ${line} is now an earlier version (${from}). Freeze its site: git branch v${line} v${from} && git push origin v${line}`);
}
for (const p of publicPackages()) {
  const file = join(import.meta.dir, '../packages', p.dir, 'package.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/("version":\s*)"[^"]*"/, `$1"${version}"`));
  // The runtime constant each package exports as VERSION.
  const constant = join(import.meta.dir, '../packages', p.dir, 'src/version.ts');
  if (existsSync(constant)) writeFileSync(constant, readFileSync(constant, 'utf8').replace(/(VERSION = )'[^']*'/, `$1'${version}'`));
  console.log(`${p.name} ${version}`);
}
// The changelog's "Unreleased" section becomes this version's section (the release workflow needs it for the notes).
const changelogFile = join(import.meta.dir, '../CHANGELOG.md');
const changelog = readFileSync(changelogFile, 'utf8');
const dated = changelog.replace(/^## Unreleased.*$/m, `## ${version} (${new Date().toISOString().slice(0, 10)})`);
if (dated !== changelog) { writeFileSync(changelogFile, dated); console.log(`CHANGELOG.md: "Unreleased" is now ${version}`); }
// What an app may have written down of this version. The upgrade guide has to say when the next one changes it (docs-coverage.test.ts).
writeFileSync(join(import.meta.dir, 'released.json'), `{ "version": "${version}", "noFlash": "${scriptHash(noFlashScript)}" }\n`);
// bun.lock records workspace versions; refresh it so CI's `bun install --frozen-lockfile` passes.
const r = Bun.spawnSync(['bun', 'install'], { cwd: join(import.meta.dir, '..'), stdout: 'inherit', stderr: 'inherit' });
if (r.exitCode !== 0) process.exit(r.exitCode ?? 1);
