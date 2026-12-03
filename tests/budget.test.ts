/** Performance budgets (gzip). Raise a budget only deliberately, in the same change that needs it. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const gz = (p: string) => Bun.gzipSync(readFileSync(join(import.meta.dir, '..', p))).length / 1024;

// "All" bundles grow with the component count (74 elements); apps that import per component ship
// foundation.css + only what they use (see tests/treeshake.test.ts for per-import budgets).
// Adaptive phone layouts (bottom sheets, stacked tables, tab bar, toast positions) add ~1.5 KB; the advanced data table
// (frozen columns, filters, grouping, merging, editing, export) ~4 KB of CSS and ~10 KB of JS.
const BUDGETS: [file: string, kb: number][] = [
  ['packages/css/dist/foundation.css', 11], // + text-size scale; typography (prose + text utilities ≈ 2.2 KB, font pairings ≈ 0.4 KB)
  ['packages/css/dist/theme.css', 6],
  // + indicator, tab/nav counts, list swipe actions, pull to refresh, server-data loading/error states ≈ 1.1 KB CSS;
  // + remote data (combobox, command, data table, select, tree), indicator, pull to refresh, swipe ≈ 6.7 KB JS.
  ['packages/css/dist/prismora.css', 33],
  ['packages/css/dist/core.css', 27.5],
  ['packages/elements/dist/prismora.standalone.js', 111.5],
];

describe('size budgets (gzip KB)', () => {
  for (const [file, kb] of BUDGETS) {
    test(`${file} ≤ ${kb} KB`, () => {
      const size = +gz(file).toFixed(1);
      expect(size).toBeLessThanOrEqual(kb);
    });
  }
});
