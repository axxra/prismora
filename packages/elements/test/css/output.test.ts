import { expect, test } from 'bun:test';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeCssOutput } from '../../../../tools/css-output';

test('CSS rebuilds leave unchanged imports alone and only remove stale modules after a successful write', () => {
  const dir = mkdtempSync(join(tmpdir(), 'css-output-'));
  try {
    const current = join(dir, 'current.ts');
    const stale = join(dir, 'old.ts');
    const next = join(dir, 'next.css');
    writeFileSync(current, 'stable');
    utimesSync(current, 1, 1);
    writeFileSync(stale, 'previous');
    const files = new Map([[current, 'stable'], [next, 'first']]);
    const failed = new Map(files).set(join(dir, 'missing', 'bad.ts'), 'unwritable');
    expect(() => writeCssOutput(failed, [dir])).toThrow();
    expect(readFileSync(stale, 'utf8')).toBe('previous');
    writeCssOutput(files.set(next, 'second'), [dir]);
    expect(statSync(current).mtimeMs).toBe(1000);
    expect(readFileSync(next, 'utf8')).toBe('second');
    expect(readdirSync(dir).sort()).toEqual(['current.ts', 'next.css']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('only the document stylesheets include the server switch selection', () => {
  const sheet = (path: string) => readFileSync(join(import.meta.dir, '../..', path), 'utf8');
  expect(sheet('css/dist/components/segmented.css')).toContain('data-pm-mode');
  expect(sheet('src/styles/segmented.ts')).not.toContain('data-pm-mode');
});

test('minification keeps scroll timelines separate from animation shorthands', () => {
  for (const name of ['core', 'layout', 'components/scroll-area', 'components/editor', 'components/toolbar', 'components/meter', 'components/block-editor']) {
    const sheet = readFileSync(join(import.meta.dir, '../../css/dist', name + '.css'), 'utf8');
    expect(sheet).not.toMatch(/\banimation:[^;{}]*(?:scroll|view)\(/);
    expect(sheet).toContain('animation-timeline:');
  }
});
