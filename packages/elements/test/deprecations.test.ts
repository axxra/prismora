import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../../..');
/** Versions that were released: a dated section of the changelog. */
const released = new Set([...readFileSync(join(root, 'CHANGELOG.md'), 'utf8').matchAll(/^## (\d+\.\d+\.\d+) \(/gm)].map((m) => m[1]!));
const { version } = JSON.parse(readFileSync(join(root, 'packages/elements/package.json'), 'utf8')) as { version: string };

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === 'styles' ? [] : sources(join(dir, e.name))) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []);

test('a deprecation names the release it came in, never a version that was not released', () => {
  const wrong: string[] = [];
  for (const file of sources(join(root, 'packages/elements/src'))) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\bdeprecated\(\s*'[^']*',\s*'([^']+)'/g)) {
      const since = m[1]!;
      // Released, or the version being released now (its changelog section is still "Unreleased").
      if (!released.has(since) && since !== version) wrong.push(`${file.slice(root.length + 1)}: ${since}`);
    }
  }
  expect(wrong).toEqual([]);
});
