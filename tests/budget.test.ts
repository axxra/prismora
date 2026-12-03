/** Performance budgets (gzip). Raise a budget only deliberately, in the same change that needs it. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const gz = (p: string) => Bun.gzipSync(readFileSync(join(import.meta.dir, '..', p))).length / 1024;

// "All" bundles grow with the component count (see TAGS in registry.ts); apps that import per component ship
// foundation.css + only what they use (see tests/treeshake.test.ts for per-import budgets).
// Adaptive phone layouts (bottom sheets, stacked tables, tab bar, toast positions) add ~1.5 KB; the advanced data table
// (frozen columns, filters, grouping, merging, editing, export) ~4 KB of CSS and ~10 KB of JS.
const BUDGETS: [file: string, kb: number][] = [
  // + page layout for templates (split, switcher, scroll lanes, app shell; layout.css, page-only) ≈ 0.8 KB.
  // + app-shell drawer for phones in responsive web (popover sidebar + menu button) ≈ 0.2 KB.
  ['packages/css/dist/foundation.css', 12.3], // + text-size scale; typography (prose + text utilities ≈ 2.2 KB, font pairings ≈ 0.4 KB)
  ['packages/css/dist/theme.css', 6],
  // + indicator, tab/nav counts, list swipe actions, pull to refresh, server-data loading/error states ≈ 1.1 KB CSS;
  // + remote data (combobox, command, data table, select, tree), indicator, pull to refresh, swipe ≈ 6.7 KB JS.
  // +4.5 KB (2026-12): chart, sparkline, meter, description list, banner, image, chat, form summary, choice cards and page helpers.
  // +3.6 KB (2026-12): scheduler, editor, transfer, cascader, tree select, menubar, submenus, tour, code block, signature.
  ['packages/css/dist/prismora.css', 43.5],
  ['packages/css/dist/core.css', 38.2],
  // + onMobileChange (nav and dialogs follow a runtime `mobile` switch), nav list role, drawer close ≈ 0.2 KB.
  // +17 KB (2026-12): 17 new elements (chart is the largest). Per-element imports are unchanged: see treeshake.test.ts.
  // +24 KB (2026-12): 13 more elements (editor, scheduler, QR encoder, tree select, cascader, transfer, tour, menubar,
  // virtual list, signature, code block with its highlighter). Still only loaded by pages that take everything.
  // +1.1 KB (2026-12): inline edit, share button, back to top in a scrolling panel, `hidden` on every element.
  ['packages/elements/dist/prismora.standalone.js', 157.5],
];

describe('size budgets (gzip KB)', () => {
  for (const [file, kb] of BUDGETS) {
    test(`${file} ≤ ${kb} KB`, () => {
      const size = +gz(file).toFixed(1);
      expect(size).toBeLessThanOrEqual(kb);
    });
  }
});
