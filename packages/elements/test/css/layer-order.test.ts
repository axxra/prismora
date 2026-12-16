/**
 * The order of Prismora's layers is set once where the sheets of an element meet: the foundation, first in every
 * shadow root (every element's styles start from PmElement's), and layers.ts, first of what register.ts adopts into
 * the document. An element's own sheets do not repeat it.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const styles = join(import.meta.dir, '../../src/styles');
const components = join(import.meta.dir, '../../src/components');

describe('layer order', () => {
  test('the foundation and layers.ts declare it, and no other element sheet does', () => {
    const declares = (n: string) => /^@layer pm\.reset[,;]/.test(JSON.parse(/unsafeCSS\(("(?:[^"\\]|\\.)*")\)/.exec(readFileSync(join(styles, `${n}.ts`), 'utf8'))?.[1] ?? '""'));
    const sheets = readdirSync(styles).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3));
    expect(sheets.filter(declares).sort()).toEqual(['foundation', 'layers']);
  });

  test('every element\'s styles start from those of PmElement (the foundation first)', () => {
    const own = readdirSync(components).filter((f) => f.endsWith('.ts')).flatMap((f) =>
      [...readFileSync(join(components, f), 'utf8').matchAll(/static override styles = \[(?!\.\.\.Pm[A-Za-z]+\.styles)/g)].map(() => f));
    expect(own).toEqual([]);
  });

  test('the document gets the order before a light-DOM element\'s sheets', () => {
    expect(readFileSync(join(import.meta.dir, '../../src/register.ts'), 'utf8')).toContain('[layersCss, ...styles]');
  });
});
