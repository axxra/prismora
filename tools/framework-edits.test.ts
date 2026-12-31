import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import SUPPORT from '../frameworks.json';
import { type Edit, edited } from './framework-edits';

interface Framework { name: string; example: string; variants: { label: string; files?: Record<string, string | undefined>; edits?: Edit[] }[] }
const frameworks: Framework[] = SUPPORT.frameworks;

// The apps are built with these versions on GitHub only, so a change of an example is noticed here.
for (const { name, example, variants } of frameworks) {
  for (const { label, files, edits = [] } of variants) {
    if (!edits.length) continue;
    test(`the example has every text that ${name} ${label} changes`, () => {
      for (const edit of edits) {
        const text = files?.[edit.file] ?? readFileSync(join(import.meta.dir, '../examples', example, edit.file), 'utf8');
        expect(edited(text, edit, `${name} ${label}`)).not.toBe(text);
      }
    });
  }
}

test('a text that is not there is an error with the name of the file', () => {
  expect(() => edited('a', { file: 'x.ts', from: 'b', to: 'c' }, 'Vue 3')).toThrow('Vue 3: "b" is not in x.ts');
  expect(edited('css: 24.7 }', { file: 'x.ts', pattern: 'css: [\\d.]+ \\}', to: 'css: $& }' }, 'Vue 3')).toBe('css: $& }');
});
