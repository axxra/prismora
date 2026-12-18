import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generatedFiles } from '../scripts/generated-files.ts';

test('a rebuild leaves untouched icons alone and removes only obsolete outputs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'site-assets-'));
  try {
    const active = join(dir, 'active.svg');
    const old = join(dir, 'old.svg');
    const other = join(dir, 'index.json');
    const first = generatedFiles();
    first.write(active, 'one');
    first.write(old, 'two');
    first.write(other, '{}');
    utimesSync(active, 1000, 1000);
    const next = generatedFiles();
    next.write(active, new TextEncoder().encode('one'));
    next.prune(dir, /\.svg$/);
    expect(statSync(active).mtimeMs).toBe(1000000);
    expect(existsSync(old)).toBe(false);
    expect(existsSync(other)).toBe(true);
    next.write(active, 'new');
    expect(readFileSync(active, 'utf8')).toBe('new');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
