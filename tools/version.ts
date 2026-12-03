/**
 * Sets one version on every public package (they are released together).
 *   bun tools/version.ts 0.2.0
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicPackages } from './pack';

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Usage: bun tools/version.ts <major.minor.patch>');
for (const p of publicPackages()) {
  const file = join(import.meta.dir, '../packages', p.dir, 'package.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/("version":\s*)"[^"]*"/, `$1"${version}"`));
  // The runtime constant each package exports as VERSION.
  const constant = join(import.meta.dir, '../packages', p.dir, 'src/version.ts');
  if (existsSync(constant)) writeFileSync(constant, readFileSync(constant, 'utf8').replace(/(VERSION = )'[^']*'/, `$1'${version}'`));
  console.log(`${p.name} ${version}`);
}
// bun.lock records workspace versions; refresh it so CI's `bun install --frozen-lockfile` passes.
const r = Bun.spawnSync(['bun', 'install'], { cwd: join(import.meta.dir, '..'), stdout: 'inherit', stderr: 'inherit' });
if (r.exitCode !== 0) process.exit(r.exitCode ?? 1);
