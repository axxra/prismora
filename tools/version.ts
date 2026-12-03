/**
 * Sets one version on every public package (they are released together).
 *   bun tools/version.ts 0.2.0
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicPackages } from './pack';

const version = process.argv[2];
if (!version || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) throw new Error('Usage: bun tools/version.ts <major.minor.patch>');
for (const p of publicPackages()) {
  const file = join(import.meta.dir, '../packages', p.dir, 'package.json');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/("version":\s*)"[^"]*"/, `$1"${version}"`));
  console.log(`${p.name} ${version}`);
}
