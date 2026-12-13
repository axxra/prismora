/**
 * The CSS an element writes in its source (`css\`…\``) ships as it is written: no minifier reaches a template's text.
 * So it carries no comments (they go above it, as `//` lines), which every page that loads the element would download.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const src = join(import.meta.dir, '../../src');
const files = (readdirSync(src, { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts') && !/^(?:react|vue|svelte|solid|angular|styles)\//.test(f));

describe('inline CSS', () => {
  test('an element\'s css`` templates carry no comments', () => {
    const found: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(src, f), 'utf8');
      for (const m of text.matchAll(/\bcss`((?:[^`\\]|\\.)*)`/g)) if (m[1]?.includes('/*')) found.push(`${f}: ${m[1].slice(m[1].indexOf('/*'), m[1].indexOf('/*') + 60)}`);
    }
    expect(files.length).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });
});
