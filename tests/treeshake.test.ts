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
  button: '.pm-button', // The input can find a submitter by tag without importing its implementation or stylesheet.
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
// 0.17.0, every entry +0.9 to +4: what tests/budget.test.ts names. A button in minified bytes, 30,872 to 34,568: the
// shared sheet +1,009, the base class +668, its own sheet +619, parameters in `style` +405, its own code +284, the style
// work of many elements done together +187, sheets that are also in the page's stylesheet +185, the rest +339.
// +0.45 (Unreleased, every element): theme defaults reflected to data-<prop> (PmElement.themed), the input modality
//   behind the ring of a script's focus (input-modality.ts), the quiet tone and current-item colours of a written tone
//   in the shadow foundation, and the element sheets on the theme's tokens (calc() of tokens where literals were).
//   Measured with them: button 11.34, input 14.12, react-button 12.2, vue-input 14.68, svelte-switch 13.12, data table
//   39.0, date picker 22.56, command 18.04, react-combobox 21.75, table 14.32, toast() 7.05.
// Shared live theme support costs 0.3–0.4 KB gzip once per app. Measured with the Vite
// fixtures below at 11.75 KB for an element button and 14.52 KB for an input.
// +0.9 (Unreleased, the five entries with a form field): what a native field does for its form and its page. The text
// that is kept for Back, and none of a password (kept-state.ts), +0.3; what a script sets counts at once
// (counts-now.ts), +0.2; how long an `error` counts (field-error.ts), +0.4. Measured in bytes: elements-input 14499 to
// 15444, vue-input 15211 to 16149, svelte-switch 13658 to 14621, elements-date-picker 23403 to 24404, react-combobox
// 22584 to 23520. Shorter forms were tried (closures for classes, a pattern for a list): 30 bytes.
// +0.09 (Unreleased, every entry with an icon): an arrow turns with the line on a page that reads from right to left
// (components/icon.ts). Measured: elements-button 12.88 to 12.97, react-button 14.25 to 14.35. A framework that checks
// the form itself hears of each check (field-error.ts), +0.01 for a field. The data table +0.04 more
// for a toolbar slot that can be filled later. The wrappers of Vue and Svelte +0.11 and +0.17: a handler is for the events of
// its own element, a prop that every element has goes when the app drops it, and Svelte hands out the element. React's
// button is no larger with all that: what only a field or only a heavy element needs is loaded with those (react-combobox
// +0.17: a field shows the value the app holds, and can start with `defaultValue`).
// An element that draws in the page itself brings its styles into the shadow root it is put in (register.ts): +0.04 for
// the native menu. The key, the field, the switch, the calendar and the table draw in a shadow root of their own, and no
// longer carry the part that adopts styles for a page: -0.2 for each.
// +0.08 (Unreleased, the entries with a button): a label keeps its words on one line where there is room, and goes on in a
// second one where the button is as wide as what holds it (button.css, and a second box in components/button.ts). An
// element that draws in the page itself starts in a frame, too (register.ts), and React writes the states of ARIA as
// words: +0.01 each. Measured in bytes: elements-button 13266 to 13350, react-button 14655 to 14751, elements-command
// 21431 to 21452, react-combobox 26497 to 26547, toast() 8167 to 8209.
// Unreleased, what opens a list under a field: no higher than the room there (floating.ts), +0.1. The date picker +0.8: a year
// of the country's own calendar is read, a day in a setting has every form that `new Date()` takes (local-date.ts), and a
// setting that cannot be used is said (warn.ts). The combobox +0.35: the answer of its server belongs to what was typed. The
// data table +0.25, the command palette and the table +0.04 with parts of it. A button and a field are no larger. Measured in
// bytes: elements-date-picker 27140 to 27983, react-combobox 26497 to 26869, elements-data-table 47263 to 47515,
// elements-command 21431 to 21466, elements-table 17094 to 17135.
// Unreleased: the combobox +0.14, what is entered waits for its own answer, and "Create" is taken by Enter. The date picker
// +0.03, a month in a setting is its first day in every time zone, and a calendar without numbers is left as it is. Measured
// in bytes: react-combobox 26869 to 27014, elements-date-picker 27983 to 28012, elements-data-table 47515 to 47526.
// Unreleased, the layers and the navigation. +0.45 for a button: the control in its shadow root says what it opens,
// whether that is open, and what names or describes it (host-aria.ts). +1.0 for the palette with its dialog: an app is
// asked before each close, and both close when the address becomes another page's (top-layer.ts, address.ts). +0.4 for a
// table: it says that it loads, that it has no rows and how many came (announce.ts); +0.9 for the data table, which says
// what is chosen and exported, too, and whose pages keep the focus. +0.2 for toast(): a message is in the dialog on top
// wherever the focus is. +0.07 for the native menu: it opens in its place each time and gives the focus back in a card.
// From the records before to what is measured: elements-button 12.97 to 13.45, react-button 14.35 to 14.80,
// elements-command 20.93 to 21.90, elements-table 16.70 to 17.10, elements-data-table 46.16 to 47.03,
// elements-date-picker 26.51 to 26.52, react-combobox 25.88 to 25.93, toast() 7.98 to 8.18.
// 0.19.0: +0.2 for every element with a shadow root: a number setting that gets no number has its start value, and the
// console says which (base.ts, warn.ts). The palette and the data table also have the sheets of tests/budget.test.ts, one
// press for a double click, and what the app puts back in an event; the basic table long words and safe cell templates.
// Measured: elements-button 13.73, react-button 15.09, vue-input 19.56, elements-command 22.65, react-combobox 27.71,
// elements-data-table 51.5, elements-table 18.37, toast() 8.42; in bytes the native menu 11,258 and elements-kbd 10,754.
// Enter or Space that is held acts once, and only in the layer it was pressed in: about 0.1 KB each, measured: elements-button 13.81,
// react-button 15.17, svelte-switch 17.31, elements-table 18.46, elements-input 18.68, vue-input 19.65, elements-command 22.72,
// react-combobox 27.89, elements-date-picker 28.74, elements-data-table 51.68, toast() 8.54; the native menu 11,332 bytes and elements-kbd 10,834.
// +0.57 to +1.13 (Unreleased, the five entries with a form field): a field is called what the page calls it
// (page-label.ts), a form that only asks shows nothing (quiet-check.ts), what was typed is told before the form is sent, a
// message waits for the release of a press, and the app's own value is allowed off the steps. A text field has the most:
// a caret that keeps its place in a mask, and the digits of every script. Measured: elements-input 16.62 to 17.75,
// vue-input 17.63 to 18.72, svelte-switch 16 to 16.7, elements-date-picker 26.51 to 27.08, react-combobox 25.88 to 26.45.
// +0.16 to +0.23 for all five: a name from `aria-labelledby`, `pm-change` only for another value, and a check of the app's
// own on the form. A text field +0.43: a mask keeps the part of a longer text that counts.
// Vite 8.4.6 (Rolldown 1.6) writes the same code in 0.04 to 0.27 KB more: nothing else is in a bundle.
// +0.07 to +0.09 for every entry (Unreleased): the rest of a press of Enter or Space goes nowhere when the focus has moved
// (input-modality.ts). Measured: elements-button 14.16, elements-input 19.00, react-button 15.54, vue-input 19.98,
// svelte-switch 18.00, elements-data-table 53.06, elements-date-picker 29.11, elements-command 23.29, react-combobox 28.33, elements-table 19.28; the native menu 11,538 bytes and
// elements-kbd 11,004.
// The limits below are those of all these parts in one tree. (Each part was measured without the others.)
const CASES: { entry: string; keep: (keyof typeof MARK)[]; maxGzipKB: number }[] = [
  // Unreleased: the parameters and the motion vocabulary are read from the document, never declared in an element's sheets; the search trigger left the button's sheet. Measured: 11.60 KB before, 11.13 after.
  { entry: 'elements-button', keep: ['button'], maxGzipKB: 14.17 }, // +0.12 (0.23.0): a press counts to the last pixel, and it stays pressed while its menu is open. +0.08: one that is on answers the mouse and a press too, and one that looks like a link answers the mouse and a press as a link does
  // +0.1 (0.2.0): Enter in the field submits the form (enter-submit.ts).
  // +0.1 (form control): the message of a field waits for the pointer's release so a click is not lost, and a cleared error disappears at once
  // Unreleased: as elements-button. Measured: 14.20 KB before, 13.83 after.
  { entry: 'elements-input', keep: ['input'], maxGzipKB: 19.05 }, // +0.03 (0.24.4): what is typed into a mail, web or phone field keeps its order on a page from right to left. +0.01: one line under the mouse for every box. +0.02 (Unreleased): a form is read whatever its fields are called (form-fields.ts). Measured: 18.71 KB before, 18.73 after. +0.02 (Unreleased): a field's line has the height of its script; incl. touch-target + 16px-on-touch rules, masked error icon; +0.6 for input masks and the password strength bar; +0.1 for page-wide state shared between copies of the package (shared.ts) +0.15 (Unreleased): one look for the labels of all fields that draw together.
  // +0.1 (2026-12-11, audit): 12569 to 12744 bytes. A button reads a fieldset that is off apart from `disabled`, and the React wrapper puts a released prop back to the element's default and writes `false` for props that say "off".
  // Unreleased: as elements-button. Measured: 12.47 KB before, 12.00 after.
  // With live theme updates CI measured 12929 bytes gzip (12.63 KB rounded up).
  // +0.04 (Unreleased): 12905 to 12966 bytes. A button that is loading ends every press before it reaches the app.
  // +0.2 (Unreleased): after a form reset the wrapper shows what the app gives (form-reset.ts), and only a render that is on the screen counts. Measured: 12.60 KB before, 12.80 after.
  { entry: 'react-button', keep: ['button'], maxGzipKB: 15.55 }, // +0.11 (0.23.0): as elements-button. +0.07: as elements-button. +0.25: the wrapper writes the element's own attribute names and sets objects and false as properties once the element is defined (first render was losing them)
  // Unreleased: as elements-button. Measured: 14.76 KB before, 14.38 after.
  // +0.03 (Unreleased): after a form reset `:value` is shown again and `v-model` follows the field. Measured: 14.85 KB before, 15.08 after.
  { entry: 'vue-input', keep: ['input'], maxGzipKB: 20.03 }, // +0.04 (0.24.4): as elements-input. +0.01 (Unreleased): as elements-input. Measured: 19.68 KB before, 19.70 after. +0.1 for shared.ts, +0.1 for Enter submission (see elements-input), +0.1 for borders that read --pm-border-width +0.14 (Unreleased): labels (see elements-input).
  // Unreleased: as elements-button. Measured: 13.21 KB before, 12.84 after.
  // +0.02 (Unreleased): a switch's size scales the app's --pm-switch-width and -height. Measured: 13.167 KB.
  // 0.11.1: the switch's knob corner is never under the chip corner. Measured: 13.175 KB.
  // +0.18 (Unreleased): a boolean that is `false` is off, also in server HTML, and a bound variable follows a form reset. Measured: 13.34 KB before, 13.73 after.
  { entry: 'svelte-switch', keep: ['switch'], maxGzipKB: 18.02 }, // +0.07 (0.23.0): pressed it goes in, in the dark too. +0.28: it answers the mouse and a press, off and on, and its line goes with its fill. +0.14 (Unreleased): labels (see elements-input).
  // Composite components bring exactly the parts they render.
  // Advanced table: search, filters, multi-sort, frozen/resizable/reorderable columns, header groups, pinned rows,
  // merged cells, grouping, detail rows, editing, aggregates, CSV, keyboard grid. Use <pm-table> (below) when you need none of it.
  // +0.1 (2026-12-11, audit): 37016 to 37143 bytes. `selected` reads a missing set as an empty one, a replaced request is given up when its replacement is asked for, and settle() in the base class.
  // +0.4 (2026-12-12, GPT audit B4, B5, B11, B12): 37143 to 37515 bytes. The form-control reset and first connect, the
  // selected rows kept across server pages, positional keys dropped on new rows, and the pm-export event and its note.
  // +2.2 (Unreleased): its popups' transitions and lifecycle events (src/transition.ts and the transition sheet, shared by every element that opens and closes). Measured: 36.67 KB before, 38.86 after.
  // Unreleased: element sheets that leave the layer order to the foundation and carry no comments, the transition part loaded with the element (a lazy import() made Bun write a preload table into every app entry that reached it, which cost more than it saved). Measured with everything counted: 38.73 KB before, 38.49 after.
  // +0.15 (Unreleased): 40381 to 40536 bytes. Escape closes what is open in a cell (a row's menu) before the focus goes from there to the cell.
  // +2.4 (Unreleased): rows drawn by key (lit's `repeat`, 1.0 of it), so that an edit, the focus and an open list stay
  // with their row; the selection kept while rows are away; a server's totals; rows opened with the keyboard.
  // Measured: 39.42 KB before, 41.84 after.
  // +0.05 (Unreleased): a control tells its framework wrapper of a form reset (register.ts). Measured: 39.43 KB before, 39.48 after.
  // +2.3 (Unreleased): number filters read as the cells show their numbers (language, currency, percent, units), text sorted
  // by the number or the day it holds, a saved view restored in every framework, an edit kept open while its field cannot be
  // read, widths changed from the column menu, a server asked only when the question changed, rows and columns named and a
  // search's result told to screen readers. Measured: 46.17 KB before, 48.44 after.
  // +0.9 (Unreleased): a number filter that reads the currency, the prefix and suffix of its own column and the decimal sign
  // of other languages, the filters of views that an older version saved, one test for all rows of a column, the end of a
  // list that grows at its top, and which rows a tick can leave out. Measured: 48.44 KB before, 49.31 after.
  // +0.45 (Unreleased): a page in a template's `srcdoc` is read before it is filled, a value stays one value in a style
  // (css-value.ts), and form-fields.ts. Measured: 51.68 KB before, 52.19 after.
  { entry: 'elements-data-table', keep: ['dataTable', 'pagination'], maxGzipKB: 53.07 }, // +0.11 (0.23.0): the menu of a column is as high as there is room, what is pressed goes in, in the dark too, and its selects answer a press. +0.02: the head of a row looks as the cells beside it do.  +0.35: a box to tick looks pressed, and its rows and the handle of a column glide, and a button in a row is seen under the mouse.  +0.8 (0.2.1): its filter sheets are swiped down to close and carry their title. +0.1 (0.2.1): popups can be kept over a container (floating.ts `within`). +0.1 (0.2.1, phone audit): a row checkbox's label fills its cell (the tap target). +0.5 (0.2.1): the narrow layout's sort-and-filter button, labelled filters and one-line toolbar. // +3.4 (0.2.1): Prismora's list picker (with the listbox and sheet styles) in place of the native selects of filters, page size and cell choices; +0.1 (0.2.1): the chevron of its selects (styles/chevron.ts); +0.1 for borders that read --pm-border-width; + cell/header templates, formats, server paging/sort/filter (remote.ts) +0.29 (Unreleased): a column is fitted by its longest cells alone, and a number filter writes out only the numbers near its own.
  // +0.1 (2026-12-11, audit): 21524 to 21660 bytes. The form-control base: a fieldset that is off told apart from `disabled`, and the form value settled before pm-input and pm-change.
  // +0.2 (2026-12-12, GPT audit B4, B5, B9): 21660 to 21874 bytes. The form-control reset and first connect, and the value
  // checked whatever its source (impossible dates, bounds, disabled dates, ranges) with its messages.
  // +1.0 (Unreleased): its popup's transition and lifecycle events, as the data table. Measured: 21.40 KB before, 22.34 after.
  // Unreleased: element sheets that leave the layer order to the foundation and carry no comments, the transition part loaded with the element (a lazy import() made Bun write a preload table into every app entry that reached it, which cost more than it saved). Measured with everything counted: 22.28 KB before, 22.13 after.
  // +0.4 (Unreleased): a typed date with the month in words is read in any order and in every locale, digits of every
  // script are read, and the calendar's arrows keep the focus. Measured: 22.85 KB before, 23.32 after.
  { entry: 'elements-date-picker', keep: ['input', 'calendar'], maxGzipKB: 29.23 }, // +0.08 (0.24.4): as elements-input, and a toggle button that is off or busy is seen to be on. +0.03 (0.24.3): a quick pick out of every calendar ends at the first or last day. Measured: 29.14 KB. +0.01 (0.23.0): what is pressed goes in, in the dark too. +0.15 (Unreleased): a calendar ends with the years 1 and 9999 and reads the years before 100. Measured: 28.79 KB before, 28.94 after. +0.02 (Unreleased): as elements-input. Measured: 28.78 KB before, 28.79 after. +0.1 (0.2.1): the placement's sheet gesture is passed in. +0.1 (0.2.1): popups can be kept over a container (floating.ts `within`). +0.1 (0.2.1): hover only where a pointer hovers; month/year views, presets, footer, mobile bottom sheet + swipe +0.15 (Unreleased): labels (see elements-input).
  // +0.1 (Unreleased): 15606 to 15827 bytes. A command item's description (attribute, `description-key`, search, the
  // second line and its styles) and a chosen link followed as a click on a link.
  // +2.4 (Unreleased): the command items (icon, image, badge, meta) +1.3, and its transition and lifecycle events with focus given back after the exit. Measured: 15.49 KB before, 17.87 after.
  // Unreleased: element sheets that leave the layer order to the foundation and carry no comments, the transition part loaded with the element (a lazy import() made Bun write a preload table into every app entry that reached it, which cost more than it saved). Measured with everything counted: 17.78 KB before, 17.52 after.
  // +0.03 (Unreleased): as elements-data-table. Measured: 18.35 KB before, 18.40 after.
  { entry: 'elements-command', keep: ['command', 'dialog'], maxGzipKB: 23.31 }, // +0.15 (0.23.0): the focus finds its way back when it opened while another dialog closed, and opened again while it closes it begins anew. +0.05 (0.23.0): the corners and the space of a full dialog, and what is pressed goes in, in the dark too. +0.06: the ring of its results is straight under the field, and its line under the mouse is that of every box
  // +0.1 (form control): the message of a field waits for the pointer's release so a click is not lost, and a cleared error disappears at once
  // +0.2 (2026-12-11, audit): 19319 to 19654 bytes. Chosen values kept as a list (value-list.ts), the form-control base as for the date picker, and the React wrapper as for react-button.
  // +0.1 (2026-12-12, GPT audit B4, B5, B7): 19657 to 19671 bytes. The form-control reset, and `values` that join to the
  // same text updating the control.
  // +2.1 (Unreleased): the list's transition and lifecycle events, as the data table. Measured: 19.24 KB before, 21.34 after.
  // Unreleased: element sheets that leave the layer order to the foundation and carry no comments, the transition part loaded with the element (a lazy import() made Bun write a preload table into every app entry that reached it, which cost more than it saved). Measured with everything counted: 21.21 KB before, 21.02 after.
  // +0.25 (Unreleased): links as options (a chosen one is followed, src/follow-link.ts). Measured: 21.32 KB.
  // +0.05 (Unreleased): 21.84 KB on CI (its Bun, packageManager's): the listbox and the field read an app's
  // --pm-listbox-max and icons before their own defaults.
  // +0.1 (Unreleased): as react-button. Measured: 22.05 KB before, 22.27 after.
  { entry: 'react-combobox', keep: ['combobox', 'input'], maxGzipKB: 28.44 }, // +0.1 (0.24.4): as elements-date-picker. +0.08 (0.23.0): its list is solid inside a blurred part, and what is pressed goes in, in the dark too. +0.01: as elements-input. +0.02 (Unreleased): as elements-input. Measured: 27.92 KB before, 27.95 after. +0.01 (Unreleased): the same line; + server search (remote.ts, key mapping, retry); +0.1 for shared.ts (see elements-input); +0.25 for the wrapper's first-render fix (see react-button) +0.17 (Unreleased): labels (see elements-input).
];

describe('tree-shaking (Vite production builds)', () => {
  test('a native menu excludes the template renderer and the first shadow element stays small', () => {
    expect(has('elements-menu', MARK.menu)).toBe(true);
    expect(has('elements-menu', 'lit-html')).toBe(false);
    // 0.17.0: 9.5 KB to 10.7. The recipes of a menu's rows (tests/budget.test.ts), a page that keeps its place behind a
    // phone sheet (hold-page.ts), the focus given back to where it was (focused.ts), parameters in `style` (tuned.ts).
    // +10 bytes (Unreleased): the line of a control follows the script of its language. Measured: 11,343.
    expect(out['elements-menu']!.gzip).toBeLessThan(11_590); // +40 bytes (0.24.4): a menu has the name of what opens it. +10 bytes (0.23.0): a part that gives under the mouse keeps its edge. +2 bytes: the name of the layer for a text. +30 bytes: a menu's corner is one its first and last rows can follow
    expect(has('elements-kbd', 'pm-kbd')).toBe(true);
    expect(out['elements-kbd']!.gzip).toBeLessThan(11_020);
  });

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
    // Unreleased: as elements-button. Measured: 14.30 KB before, 14.06 after.
    // +0.2 (Unreleased): a button over each clickable row, so that the keyboard reaches and opens it, and a control in a
    // shadow tree that keeps its own click. Measured: 14.59 KB before, 14.9 after.
    // +0.55 (Unreleased): decimals and moments that arrive as text sorted by their value, rows shown also when a column's
    // format cannot be used, templates that keep their nodes, cards never wider than the table. Measured: 16.71 KB before,
    // 17.26 after.
    // +0.1 (Unreleased): whole numbers longer than a number holds, a refused format named for each column, and the formats of
    // sizes kept. Measured: 17.26 KB before, 17.37 after.
    // +0.4 (Unreleased): it says that it loads, that it has no rows and how many came. All in one tree: 17.81.
    // +0.4 (Unreleased): templates and styles as in the data table. Measured: 18.45 KB before, 18.88 after.
    expect(out['elements-table']!.gzip / 1024).toBeLessThanOrEqual(19.3); // +0.04 (0.23.0): what is pressed goes in, in the dark too. +0.21: its rows glide, one that has the focus has a whole ring, and a button in one is seen under the mouse
  });

  test('toast() alone ships no custom elements and no LitElement', () => {
    expect(has('toast', 'customElements.define')).toBe(false);
    expect(has('toast', 'litElementVersions')).toBe(false);
    // +1.5 (Unreleased): a toast moves by its transition and fires the lifecycle events (src/transition.ts) and carries the transition sheet, which toast() lacked without prismora.css. Measured: 5.61 KB before, 7.15 after.
    // the transition sheet, so it moves without prismora.css. Measured: 5.61 KB before, 7.41 with them.
    // Unreleased: element sheets that leave the layer order to the foundation and carry no comments, the transition part loaded with the element (a lazy import() made Bun write a preload table into every app entry that reached it, which cost more than it saved). Measured with everything counted: 7.08 KB before, 7.00 after.
    // +0.01 (Unreleased): the shared keyframes the transition sheet names now come from motion.css. Measured: 7.001 KB.
    // +0.02 (Unreleased): the button sheet's pressed rule (aria-pressed="true"), which the toast's action buttons carry. CI measured 7.059 KB.
    // +0.05 (Unreleased): a long label breaks inside every button, also in a toast on a phone. Measured: 7.93 KB before, 7.98 after.
    // +0.02 (Unreleased): a message finds a dialog of the page itself that opened over the others. Measured: 8.20 KB.
    // +0.1 (Unreleased): the focus goes back to a list that takes it for the moment only (focusOn in src/focused.ts). Measured: 8.39 KB.
    expect(out.toast!.gzip / 1024).toBeLessThanOrEqual(8.81); // +0.01 (0.24.4): its buttons, as elements-date-picker. +0.13 (0.23.0): its buttons, as elements-button. +0.01: its buttons, as elements-button. +0.1 for shared.ts: toasts, ids and phone mode are page-wide across copies
  });

  test('importing one icon ships one icon', () => {
    expect(has('icons', 'data-icon')).toBe(true);
    expect(has('icons', 'M20.985 12.486')).toBe(false); // moon
    expect(has('icons', 'M4 5h16')).toBe(false); // menu
    expect(has('icons', 'M12 .297c-6.63')).toBe(false); // brand marks (github)
    expect(out.icons!.gzip / 1024).toBeLessThanOrEqual(1);
  });
});
