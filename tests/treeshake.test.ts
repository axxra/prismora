/**
 * Tree-shaking: real Vite (Rollup) production builds of one-component apps must contain only what they import.
 * Fixture: playgrounds/treeshake (each entry built on its own).
 */
import { beforeAll, describe, expect, test } from 'bun:test';
import { join } from 'node:path';

type Out = Record<string, { code: string; bytes: number; gzip: number }>;
let out: Out;
beforeAll(async () => {
  const proc = Bun.spawn(['bun', 'build.ts'], { cwd: join(import.meta.dir, '../playgrounds/treeshake'), stdout: 'pipe', stderr: 'pipe', env: { ...process.env, NODE_ENV: 'production' } });
  if ((await proc.exited) !== 0) throw new Error(await new Response(proc.stderr).text());
  out = await Bun.file(join(import.meta.dir, '../playgrounds/treeshake/dist/result.json')).json();
}, 240_000);

/** Strings unique to each component's implementation or CSS. */
const MARK = {
  button: 'pm-button',
  input: '.pm-input',
  dialog: 'pm-dialog-title',
  tabs: 'pm-tablist',
  accordion: 'pm-accordion',
  slider: 'pm-slider',
  switch: '"pm-switch"', // tag in defineElement(); CSS of other controls mentions .pm-switch
  card: 'pm-card-title',
  menu: '"pm-menu"',
  avatar: 'pm-avatar',
  combobox: '.pm-combobox',
  calendar: '.pm-calendar-grid',
  dataTable: '.pm-data-table',
  pagination: '.pm-pagination',
  command: '.pm-command',
  tree: '.pm-tree-row',
  carousel: '.pm-carousel-track',
  fileUpload: '.pm-dropzone',
  rating: '.pm-rating-star',
};
const has = (entry: string, s: string) => out[entry]!.code.includes(s);
const others = (keep: (keyof typeof MARK)[]) => (Object.keys(MARK) as (keyof typeof MARK)[]).filter((k) => !keep.includes(k));

// Budgets were lowered by 0.6 to 1.6 KB in 0.2.0, when source comments stopped shipping inside the stylesheets.
// Later in 0.2.0 every entry rose by 0.3 to 0.6 KB, for what the test of every attribute (tests/props.test.ts) asked of
// every element:
// +0.25 (base class): an attribute that is removed puts its property back to what the element starts with (it was
//   left at null and several elements stopped drawing), and a list attribute that holds no list is ignored;
// +0.1 (button): a second click on a button that opens a popover closes it; (overlays) a swiped sheet follows the
//   element's `motion`; (calendar, tables, command) an unreadable `locale` falls back to the page's language;
// +0.2 (Svelte): props with a name of more than one word reach the element (props.ts).
// The markup of choice groups left the form-control base in the same release (-0.1 for every single control).
const CASES: { entry: string; keep: (keyof typeof MARK)[]; maxGzipKB: number }[] = [
  { entry: 'elements-button', keep: ['button'], maxGzipKB: 11.6 },
  // +0.1 (0.2.0): Enter in the field submits the form (enter-submit.ts).
  // +0.1 (form control): the message of a field waits for the pointer's release so a click is not lost, and a cleared error disappears at once
  { entry: 'elements-input', keep: ['input'], maxGzipKB: 14.2 }, // incl. touch-target + 16px-on-touch rules, masked error icon; +0.6 for input masks and the password strength bar; +0.1 for page-wide state shared between copies of the package (shared.ts)
  // +0.1 (2026-12-11, audit): 12569 to 12744 bytes. A button reads a fieldset that is off apart from `disabled`, and the React wrapper puts a released prop back to the element's default and writes `false` for props that say "off".
  { entry: 'react-button', keep: ['button'], maxGzipKB: 12.5 }, // +0.25: the wrapper writes the element's own attribute names and sets objects and false as properties once the element is defined (first render was losing them)
  { entry: 'vue-input', keep: ['input'], maxGzipKB: 14.8 }, // +0.1 for shared.ts, +0.1 for Enter submission (see elements-input), +0.1 for borders that read --pm-border-width
  { entry: 'svelte-switch', keep: ['switch'], maxGzipKB: 13.2 },
  // Composite components bring exactly the parts they render.
  // Advanced table: search, filters, multi-sort, frozen/resizable/reorderable columns, header groups, pinned rows,
  // merged cells, grouping, detail rows, editing, aggregates, CSV, keyboard grid. Use <pm-table> (below) when you need none of it.
  // +0.1 (2026-12-11, audit): 37016 to 37143 bytes. `selected` reads a missing set as an empty one, a replaced request is given up when its replacement is asked for, and settle() in the base class.
  // +0.4 (2026-12-12, GPT audit B4, B5, B11, B12): 37143 to 37515 bytes. The form-control reset and first connect, the
  // selected rows kept across server pages, positional keys dropped on new rows, and the pm-export event and its note.
  { entry: 'elements-data-table', keep: ['dataTable', 'pagination'], maxGzipKB: 36.7 }, // +0.8 (0.2.1): its filter sheets are swiped down to close and carry their title. +0.1 (0.2.1): popups can be kept over a container (floating.ts `within`). +0.1 (0.2.1, phone audit): a row checkbox's label fills its cell (the tap target). +0.5 (0.2.1): the narrow layout's sort-and-filter button, labelled filters and one-line toolbar. // +3.4 (0.2.1): Prismora's list picker (with the listbox and sheet styles) in place of the native selects of filters, page size and cell choices; +0.1 (0.2.1): the chevron of its selects (styles/chevron.ts); +0.1 for borders that read --pm-border-width; + cell/header templates, formats, server paging/sort/filter (remote.ts)
  // +0.1 (2026-12-11, audit): 21524 to 21660 bytes. The form-control base: a fieldset that is off told apart from `disabled`, and the form value settled before pm-input and pm-change.
  // +0.2 (2026-12-12, GPT audit B4, B5, B9): 21660 to 21874 bytes. The form-control reset and first connect, and the value
  // checked whatever its source (impossible dates, bounds, disabled dates, ranges) with its messages.
  { entry: 'elements-date-picker', keep: ['input', 'calendar'], maxGzipKB: 21.4 }, // +0.1 (0.2.1): the placement's sheet gesture is passed in. +0.1 (0.2.1): popups can be kept over a container (floating.ts `within`). +0.1 (0.2.1): hover only where a pointer hovers; month/year views, presets, footer, mobile bottom sheet + swipe
  // +0.1 (Unreleased): 15606 to 15827 bytes. A command item's description (attribute, `description-key`, search, the
  // second line and its styles) and a chosen link followed as a click on a link.
  { entry: 'elements-command', keep: ['command', 'dialog'], maxGzipKB: 15.5 },
  // +0.1 (form control): the message of a field waits for the pointer's release so a click is not lost, and a cleared error disappears at once
  // +0.2 (2026-12-11, audit): 19319 to 19654 bytes. Chosen values kept as a list (value-list.ts), the form-control base as for the date picker, and the React wrapper as for react-button.
  // +0.1 (2026-12-12, GPT audit B4, B5, B7): 19657 to 19671 bytes. The form-control reset, and `values` that join to the
  // same text updating the control.
  { entry: 'react-combobox', keep: ['combobox', 'input'], maxGzipKB: 19.3 }, // + server search (remote.ts, key mapping, retry); +0.1 for shared.ts (see elements-input); +0.25 for the wrapper's first-render fix (see react-button)
];

describe('tree-shaking (Vite production builds)', () => {
  for (const c of CASES) {
    test(`${c.entry}: only ${c.keep.join(', ')} (≤ ${c.maxGzipKB} KB gzip)`, () => {
      for (const k of c.keep) expect({ k, present: has(c.entry, MARK[k]) }).toEqual({ k, present: true });
      const leaked = others(c.keep).filter((k) => has(c.entry, MARK[k]));
      expect(leaked).toEqual([]);
      expect(out[c.entry]!.gzip / 1024).toBeLessThanOrEqual(c.maxGzipKB);
    });
  }

  test('basic <pm-table> ships none of the advanced data table', () => {
    expect(has('elements-table', 'pm-table-wrap')).toBe(true);
    expect(has('elements-table', 'pm-dt-')).toBe(false);
    expect(has('elements-table', '.pm-data-table')).toBe(false);
    expect(others([]).filter((k) => has('elements-table', MARK[k]))).toEqual([]);
    // ≈ 2.5 KB on top of Lit + base (incl. templates and Intl formats); +0.1 for the shared :host([hidden]) rule;
    // +0.1 (0.2.0) for phone cards: the one-line sort header and the column option `stack`.
    // +0.2 (0.2.1): the shared scroll helper (row hover paused while the rows or the page scroll, a sliver of
    // overflow shown whole) and GPU scrolling with sticky dividers inside the fill.
    // +0.1 (0.2.1): the outline surface's line on soft pieces (badges and counts in cells) in the shared styles.
    expect(out['elements-table']!.gzip / 1024).toBeLessThanOrEqual(14.3);
  });

  test('toast() alone ships no custom elements and no LitElement', () => {
    expect(has('toast', 'customElements.define')).toBe(false);
    expect(has('toast', 'litElementVersions')).toBe(false);
    expect(out.toast!.gzip / 1024).toBeLessThanOrEqual(5.7); // +0.1 for shared.ts: toasts, ids and phone mode are page-wide across copies
  });

  test('importing one icon ships one icon', () => {
    expect(has('icons', 'data-icon')).toBe(true);
    expect(has('icons', 'M20.985 12.486')).toBe(false); // moon
    expect(has('icons', 'M4 5h16')).toBe(false); // menu
    expect(has('icons', 'M12 .297c-6.63')).toBe(false); // brand marks (github)
    expect(out.icons!.gzip / 1024).toBeLessThanOrEqual(1);
  });
});
