/**
 * A download's object URL lives for a minute after its click. Firefox reads the blob after `click()` returns, late on a
 * busy machine, and a URL revoked before then fails the download with an InvalidStateError (the templates suite saw it
 * on CI from the dashboard's export, revoked after 1 s). Preview URLs (file upload) are revoked when the preview goes,
 * which is not a download.
 */
import { expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = join(import.meta.dir, '../../..');
const DIRS = ['packages/elements/src', 'apps/site/src'];
const PREVIEWS = new Set(['packages/elements/src/components/file-upload.ts']);

test('every download URL is revoked a minute or more after its click', () => {
  const early: string[] = [];
  for (const dir of DIRS) {
    for (const file of readdirSync(join(ROOT, dir), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f))) {
      const path = relative(ROOT, join(ROOT, dir, file));
      if (PREVIEWS.has(path) || path.endsWith('patterns/sources.ts')) continue;
      readFileSync(join(ROOT, path), 'utf8').split('\n').forEach((line, i) => {
        if (!line.includes('URL.revokeObjectURL(')) return;
        const delay = /setTimeout\(\(\) => URL\.revokeObjectURL\([^)]*\), ([\d_]+)\)/.exec(line)?.[1];
        if (!delay || Number(delay.replaceAll('_', '')) < 60_000) early.push(`${path}:${i + 1}`);
      });
    }
  }
  expect(early).toEqual([]);
});
