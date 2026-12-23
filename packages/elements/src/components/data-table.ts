import { composing } from '../composing';
import { controlOf } from '../control-of';
import { placeBelow } from '../floating';
import { focusGoesBack } from '../focused';
import { localDay } from '../local-date';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { beforePaint } from '../look';
import { OuterScrollController, markScrolling } from '../scrolling';
import { PmElement } from '../base';
import { defineShadow as defineElement } from '../register';
import { transitionSheet } from '../transition-sheet';
import checkboxCss from '../styles/checkbox';
import dataTableCss from '../styles/data-table';
import skeletonCss from '../styles/skeleton';
import tableCss from '../styles/table';
import badgeCss from '../styles/badge';
import toneCss from '../styles/tone';
import {
  SORT_ICON, alignOf, cellClassOf, cellContent, compare, nameCustomHeaders, watchTemplates, formatValue, headerContent, isNumeric, noWrap, sortRows,
  type Row, type SortDirection, type SortState,
} from '../table-core';
import { ICON } from '../data-table/icons';
import { aggregateValue, groupItems, matchNumber, numberQuery, mergeSpans, queryParams, toCsv } from '../data-table/logic';
import { readSizes } from '../data-table/sizes';
import { RemoteRequest, buildUrl, fetchJson, pick, type Loader } from '../remote';
import { DATA_TABLE_STRINGS, fillString, type DataTableStrings } from '../data-table/strings';
import type { DataTableColumn, DataTableItem as Item, DataTableQuery, DataTableResult, DataTableState } from '../data-table/types';
import './pagination';
import { ListPicker, type ListPickerConfig } from '../list-picker';
import listboxCss from '../styles/listbox';
import sheetCss from '../styles/sheet';
import { elementLocale } from '../locale';
import { escapeTaken } from '../top-layer';
import type { TransitionName } from '../transition';
import { arrowIcon } from '../named-icon';
import { AFTER } from '../shapes';

export type { Row, SortState, SortDirection } from '../table-core';
export type { DataTableColumn, DataTableQuery, DataTableResult, DataTableState, DataTableStrings };
/** Server loader: `async (query, { signal }) => rows | { rows, total, aggregates }` (or any shape, with `rows-path` / `total-path`). */
export type DataTableLoader = Loader<DataTableQuery, unknown>;
export { DATA_TABLE_STRINGS };

const UNPINNED = { pin: undefined, edge: false, style: '' };
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export interface PmDataTableEvents<R extends Row = Row> {
  'pm-sort': { key: string; direction: SortDirection | undefined; sorts: SortState[] };
  'pm-filter': { filter: string; filters: Record<string, string> };
  'pm-selection-change': { keys: string[]; rows: R[] };
  'pm-export': { selectedOnly: boolean; keys: string[]; rows: R[]; missing: string[] };
  'pm-page': { page: number; pageSize: number };
  'pm-row-click': { row: R; key: string };
  'pm-expand': { row: R | undefined; key: string; expanded: boolean };
  'pm-cell-edit': { row: R; key: string; value: unknown; previous: unknown };
  'pm-state-change': DataTableState;
  'pm-load': { query: DataTableQuery; rows: R[]; total: number | undefined };
  'pm-load-error': { query: DataTableQuery; error: unknown };
  'pm-end-reached': { rows: number };
  'pm-column-resize': { key: string; width: number | undefined };
}

/**
 * Advanced data table for business apps: search, filters, sorting, frozen columns, selection, grouping, editing
 * and export.
 *
 * Everything is optional and driven by column definitions:
 * - **Find**: global search box (`searchable`), per-column filters (text, select, number ranges), multi-column sort
 *   (Shift+click adds a sort level).
 * - **Columns**: freeze (`pin: 'start' | 'end'`), resize (drag or keyboard), reorder (drag headers or the column
 *   menu), show/hide (`column-picker`), header groups (`group`), and a per-column actions menu.
 * - **Rows**: single or multi selection (Shift+click for ranges, "select all N" across pages), pinned rows that stay
 *   on top (`pinned-rows`), expandable detail rows (`expandable` + `renderDetail`), grouping with counts
 *   (`group-by`), merged cells (`merge` → rowspan, `colSpan` → colspan), inline editing.
 * - **Data**: client-side paging or `manual` for server-side (events carry the full query), footer aggregates
 *   (sum/avg/min/max/count), Intl formatting by `type`, CSV export (`exportable` / `toCsv()`), infinite loading
 *   (`pm-end-reached`), saved views (`state`, `persist`).
 * - **Use**: spreadsheet-style keyboard grid (arrows, Home/End, PageUp/Down, Enter/F2 to edit, Space to select, Enter
 *   on a cell that is not edited to open the row with `row-clickable`), sticky header and footer, loading bar,
 *   labelled cards in narrow containers, every UI string replaceable.
 * - **Content**: per column `render(row)` (text, DOM node or Lit template), light-DOM `<template data-cell="key">`
 *   with escaped `{{field}}` placeholders, `format(value, row)`, or Intl formatting by `type` (number, currency,
 *   percent, bytes, date, datetime, time, boolean) with `formatOptions` and `prefix`/`suffix`. Headers the same way:
 *   `renderHeader(col)` or `<template data-header="key">`; `label` stays the accessible and CSV name.
 *
 * Server-side data: set `src` to a URL (`src="/api/orders"`; the query goes in as `q`, `page`, `pageSize`, `sort`,
 * `order`, `sorts` and `filter[key]` parameters, or as `{placeholders}` in the URL) and say where the rows and the
 * total are in the JSON (`rows-path="data"`, `total-path="meta.total"`), or set the `loader` property to your own
 * `async (query, { signal }) => ({ rows, total })`. `mapRow` formats each server row. Searching, sorting, filtering
 * and paging then reload from the server (search debounced by `debounce`), superseded requests are cancelled, and
 * loading and error (with Retry) states show. `reload()` fetches the current page again. The total row can only add up
 * the page it has, and says "Total of this page": answer with `aggregates` next to `rows` and `total`
 * (`{ amount: 1200 }`, by column key) and it shows the totals of all rows. Groups are made of the rows on the page, and
 * the sums in their headers say so too.
 *
 * Selection: `selected` is yours, and may name rows that are not there (yet). Such a key stays while the rows load, while
 * the list is empty and on another server page. The table counts and exports the selected rows it has, and says how many
 * of them are not shown (another page, a search). It drops a key, with `pm-selection-change`, when a whole list arrives
 * without a row that the list before it had. A row without its `row-key` field is known by its position, which another
 * page or new data gives to another row: such a selection is dropped when `rows` is replaced. Give rows a key field to
 * select across pages.
 *
 * Editing: a double click, Enter or F2 opens a cell of an `editable` column. The edit belongs to its row (`row-key`). Rows
 * may arrive, leave and move meanwhile: the row being edited stays in sight, and what is typed stays as it is. Enter or
 * leaving the field saves. An edit ends unsaved with Escape, when its row is gone from the whole list, and when you take
 * the table out of the page. While the table is hidden or `inert`, the edit waits. A saved value is written into the row
 * object after `pm-cell-edit`; a frozen object shows it when you give `rows` with the new value.
 *
 * With `manual` (server pages) the table remembers the selected rows of each page it shows, so a selection made over
 * several pages is counted and exported whole. It cannot export a selected key whose row it was never given (a selection
 * set from code): `pm-export` lists those keys, and the toolbar says how many the file leaves out.
 *
 * Columns and rows can be properties or JSON attributes (`columns='[{"key":"name","label":"Name","sortable":true}]'`).
 * For a light table without these features use `<pm-table>`.
 * @tag pm-data-table
 * @slot empty - Content when there are no rows.
 * @slot toolbar - Extra content in the toolbar (filters, bulk actions).
 * @fires pm-sort - The sort order changed. `detail.sorts` is the whole sort order.
 * @fires pm-filter - Search or column filters changed.
 * @fires pm-selection-change - The selected rows changed. `detail.keys` is the whole selection; `detail.rows` the selected rows the table has (with `manual`, from every page it has shown).
 * @fires pm-export - A CSV export is about to be made (`exportCsv()`, the toolbar's Export button). `detail.rows` is what the file will hold, and `detail.missing` the selected keys the table has no row for (with `manual`, rows of pages it never showed). Cancelable: call preventDefault to make the export yourself, from the server with every selected key.
 * @fires pm-page - The page or the page size changed.
 * @fires pm-row-click - A row was clicked, or Enter was pressed in it, on a cell that is not edited (with `row-clickable`).
 * @fires pm-expand - A row's detail was opened or closed.
 * @fires pm-cell-edit - A cell was edited. Cancelable (call preventDefault to reject).
 * @fires pm-state-change - Column layout, sort or filters changed.
 * @fires pm-column-resize - A column was resized by its handle (`key`, `width` in px), to save it.
 * @fires pm-load - Server rows arrived.
 * @fires pm-load-error - A server request failed.
 * @fires pm-end-reached - Scrolled near the bottom (load more rows). `detail.rows` is how many are loaded.
 * @example <pm-data-table label="Invoices" page-size="10" selectable searchable column-picker exportable></pm-data-table>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its choice lists (filters, page size, cell choices) open and close (default scale, from the button; a phone sheet slides up).
 */
export class PmDataTable<R extends Row = Row> extends PmElement<PmDataTableEvents<R>> {
  static override componentName = 'data-table';
  // Tables fill their container: the card layout uses a size container, which has no natural width of its own.
  static override styles = [...PmElement.styles, transitionSheet, toneCss, tableCss, badgeCss, checkboxCss, skeletonCss, listboxCss, sheetCss, dataTableCss, css`    :host { display: block; inline-size: 100%; min-inline-size: 0; }
    tr[data-clickable] { cursor: pointer; } .count { font-variant-numeric: tabular-nums; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    columns: { type: Array }, rows: { type: Array }, label: {}, rowKey: { attribute: 'row-key' }, stack: {},
    selectable: { type: Boolean }, selection: {}, selected: { attribute: false, noAccessor: true }, sorts: { type: Array, attribute: false }, sort: { attribute: false, noAccessor: true, state: true }, state: { attribute: false, noAccessor: true, state: true }, filter: {}, filters: { attribute: false },
    pageSize: { type: Number, attribute: 'page-size' }, page: { type: Number, reflect: true }, total: { type: Number },
    manual: { type: Boolean }, loading: { type: Boolean, reflect: true }, striped: { type: Boolean }, emptyText: { attribute: 'empty-text' },
    rowClickable: { type: Boolean, attribute: 'row-clickable' }, searchable: { type: Boolean }, columnPicker: { type: Boolean, attribute: 'column-picker' },
    exportable: { type: Boolean }, columnMenu: { attribute: 'column-menu', converter: { fromAttribute: (v: string | null) => v !== 'false' && v !== 'off' } },
    groupBy: { attribute: 'group-by' }, expandable: { type: Boolean }, renderDetail: { attribute: false }, pinnedRows: { type: Array, attribute: 'pinned-rows' },
    locale: {}, maxHeight: { attribute: 'max-height' }, persist: {}, strings: { attribute: false }, pageSizes: { type: Array, attribute: 'page-sizes' },
    src: {}, loader: { attribute: false }, mapRow: { attribute: false }, rowsPath: { attribute: 'rows-path' }, totalPath: { attribute: 'total-path' },
    debounce: { type: Number },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Column definitions: key, label, type, sorting, filters, pinning, grouping, merging, editing and rendering. */
  declare columns: DataTableColumn<R>[];
  /** Row objects (or a JSON string). In `manual` mode, the current page from your server. */
  declare rows: R[];
  /** Accessible name (caption). */
  declare label?: string | undefined;
  /**
   * Field that identifies a row (default "id"), so the focus, an edit and a selection stay with their row when `rows` is
   * replaced. A row without it is known by its position, and a selection made that way is dropped then. With a row type,
   * a field of it; `Row` (or `YourRow & Row`) takes any name.
   */
  declare rowKey: keyof R & string;
  /** Show row checkboxes (see `selection` for single or multiple). */
  declare selectable: boolean;
  /** `multiple` (default, checkboxes) or `single` (radio buttons). */
  declare selection?: 'single' | 'multiple' | undefined;
  #selected = new Set<string>();
  /** Selected row keys. A key without a row is kept, and not counted until its row is there. */
  get selected(): Set<string> { return this.#selected; }
  // A selection that is taken away is an empty one, never a missing one: every reader here finds a Set. (A
  // framework that stops passing the prop may write undefined; the React wrapper did.)
  set selected(next: Set<string> | null | undefined) {
    const old = this.#selected;
    this.#selected = next instanceof Set ? next : new Set(next || []);
    this.requestUpdate('selected', old);
  }
  /** Sort levels, first wins. */
  declare sorts: SortState[];
  /** Global search text (matches any visible column, raw or formatted). */
  declare filter?: string | undefined;
  /** Column filters by key. */
  declare filters: Record<string, string>;
  /** Rows per page (0 = no paging: every row is drawn, so give a list of more than some hundred rows pages). */
  declare pageSize: number;
  /** Current page, starting at 1. */
  declare page: number;
  /** Total rows on the server (with `manual`). */
  declare total?: number | undefined;
  /** Rows are already sorted, filtered and paged by the server: render them and emit events with the query. */
  declare manual: boolean;
  declare loading: boolean;
  declare striped: boolean;
  /** Narrow containers (< 36rem): `auto` shows rows as labelled cards; `never` keeps a horizontally scrolling table. */
  declare stack?: 'auto' | 'never' | undefined;
  /** Shown when there are no rows, instead of "No results" (after a search or a filter) and "Nothing here". */
  declare emptyText?: string | undefined;
  /** A click or Enter on a row fires `pm-row-click`; rows show a pointer. */
  declare rowClickable: boolean;
  /** Show a search box in the toolbar. */
  declare searchable: boolean;
  /** Show a Columns menu to show, hide and reset columns. */
  declare columnPicker: boolean;
  /** Show an Export CSV button. */
  declare exportable: boolean;
  /** Per-column actions menu in each header (default on; `column-menu="false"` to hide). */
  declare columnMenu: boolean;
  /** Group rows by this column key (collapsible group headers with counts). */
  declare groupBy?: string | undefined;
  /** Add a toggle that shows `renderDetail(row)` under the row. */
  declare expandable: boolean;
  declare renderDetail?: ((row: R) => unknown) | undefined;
  /** Row keys pinned to the top (always visible, stay under the header while scrolling). */
  declare pinnedRows: string[];
  /** BCP 47 locale for number/date formatting. */
  declare locale?: string | undefined;
  /**
   * Scroll inside the table past this height, e.g. "28rem" (sticky header and footer). Rows that would overflow it by
   * less than a wheel notch are shown whole instead (a sliver of inner scroll catches the wheel); not in the narrow
   * card layout, where cards flow with the page.
   */
  declare maxHeight?: string | undefined;
  /** Save the user's view (columns, sort, filters) in localStorage under this key. */
  declare persist?: string | undefined;
  /** Override UI text (see DATA_TABLE_STRINGS). */
  declare strings: Partial<DataTableStrings>;
  /** Rows-per-page choices shown in the footer, e.g. [10, 25, 50]. */
  declare pageSizes?: number[] | undefined;
  /** Server URL for rows; the query is added as parameters (or fills `{placeholders}`). Response: JSON. Implies `manual`. */
  declare src?: string | undefined;
  /** Your own server loader (takes precedence over `src`). Implies `manual`. */
  declare loader?: DataTableLoader | undefined;
  /** Turn one server row into the row object the columns read. */
  declare mapRow?: ((item: unknown) => R) | undefined;
  /** Where the rows are in the response (dotted path; default: the response if it is an array, else `rows`, `data` or `items`). */
  declare rowsPath?: string | undefined;
  /** Where the total row count is in the response (dotted path; default `total`, then `count`). */
  declare totalPath?: string | undefined;
  /** Milliseconds to wait after typing in search or filters before asking the server. */
  declare debounce: number;

  #index = new WeakMap<object, number>();
  /** Keys of the rows that have no `rowKey` field, which are their positions: another page's rows have the same ones. */
  #byPosition = new Set<string>();
  /** The last whole list that had rows: a row of it that the next one lacks was removed. */
  #whole: R[] = [];
  /** The selected rows of pages shown before (with `manual`), by key: the selection and its export hold them. */
  #kept = new Map<string, R>();
  /** What the last export left out, said in the toolbar until the selection changes. */
  #exportNote = '';
  /** The totals the server sent with the rows, by column key. */
  #totals: ReadonlyMap<string, unknown> | undefined;
  #remote = new RemoteRequest<DataTableQuery, { rows: R[]; total?: number | undefined; totals: ReadonlyMap<string, unknown> | undefined }>(this, {
    debounce: () => this.debounce,
    run: async (query, ctx) => {
      const data = this.loader ? await this.loader(query, ctx) : await fetchJson(buildUrl(this.src!, queryParams(query), true), ctx.signal);
      const array = Array.isArray(data);
      const list = this.rowsPath ? pick(data, this.rowsPath) : array ? data : pick(data, 'rows') ?? pick(data, 'data') ?? pick(data, 'items');
      if (!Array.isArray(list)) throw new Error(`Expected rows${this.rowsPath ? ` at "${this.rowsPath}"` : ''} in the server response`);
      const total = Number(this.totalPath ? pick(data, this.totalPath) : array ? undefined : pick(data, 'total') ?? pick(data, 'count'));
      const sent = array ? undefined : pick(data, 'aggregates');
      return {
        rows: list.map((item) => (this.mapRow ? this.mapRow(item) : item as R)), total: Number.isFinite(total) ? total : undefined,
        totals: sent && typeof sent === 'object' ? new Map(Object.entries(sent)) : undefined,
      };
    },
    done: ({ rows, total, totals }, query) => {
      this.rows = rows;
      this.total = total;
      this.#totals = totals;
      this.emit('pm-load', { query, rows, total });
    },
    failed: (error, query) => this.emit('pm-load-error', { query, error }),
  });
  /** Rows (or "no results") have been shown once: later loads keep them in place instead of skeleton rows, so the
   * table does not change height with each keystroke of a search. */
  #settled = false;
  /** Rows come from a server now, and what `manual` was before they did. */
  #ownManual?: boolean | undefined;
  get #isRemote() { return !!(this.loader || this.src); }
  get #busy() { return this.loading || this.#remote.pending; }
  /** The current server query (page, search, column filters, sorts). */
  get query(): DataTableQuery {
    return { page: this.page, pageSize: this.pageSize, filter: this.filter ?? '', filters: { ...this.filters }, sorts: [...this.sorts] };
  }
  /** Fetch the current page from the server again (with `src` / `loader`). */
  reload() { if (this.#isRemote) this.#remote.request(this.query, true); }
  #order?: string[] | undefined;
  #vis = new Map<string, boolean>();
  #pins = new Map<string, 'start' | 'end' | null>();
  #widths = new Map<string, number>();
  #collapsed = new Set<string>();
  #expanded = new Set<string>();
  #anchor?: string | undefined;
  /** The cell being edited: its row, the value it had, the row's place on the page, the editor and its first text. */
  #editing?: { key: string; col: string; row: R; value: unknown; at: number; el?: HTMLElement; initial?: string } | undefined;
  #menuCol?: string | undefined;
  #dragCol?: string | undefined;
  #resizing = false;
  #endAt = -1;
  #startKeys: string[] = [];
  #endKeys: string[] = [];
  #ro?: ResizeObserver | undefined;
  #focusAfter?: { key: string; col: string } | undefined;

  constructor() {
    super();
    // Its outer scroll is a controller the element keeps by registering it; nothing else reads it.
    new OuterScrollController(this);
    this.columns = []; this.rows = []; this.rowKey = 'id'; this.selectable = false; this.selected = new Set(); this.sorts = []; this.filters = {};
    this.pageSize = 0; this.page = 1; this.manual = false; this.loading = false; this.debounce = 300; this.striped = false; this.rowClickable = false;
    this.searchable = false; this.columnPicker = false; this.exportable = false; this.columnMenu = true; this.expandable = false; this.pinnedRows = [];
    this.strings = {};
  }

  /** First sort level (kept for single-sort code). */
  get sort(): SortState | undefined { return this.sorts[0]; }
  set sort(v: SortState | undefined) { this.sorts = v ? [v] : []; }

  #t(k: keyof DataTableStrings, v: Record<string, unknown> = {}) {
    const base = this.strings[k] ?? translate(this, DATA_TABLE_STRINGS[k]);
    return fillString(base, v);
  }

  #key(row: R): string { return String(row[this.rowKey] ?? this.#index.get(row) ?? this.rows.indexOf(row)); }
  #findRow(key: string) { return this.rows.find((row) => this.#key(row) === key); }
  #column(key: string | undefined) { return this.columns.find((c) => c.key === key); }
  #pinOf(c: DataTableColumn<R>) { const p = this.#pins.get(c.key); return p === undefined ? c.pin : p ?? undefined; }
  #visible(c: DataTableColumn<R>) { return this.#vis.get(c.key) ?? !c.hidden; }

  /** Visible columns in display order (start-pinned, then free, then end-pinned). */
  get visibleColumns(): DataTableColumn<R>[] {
    return this.#display(this.#orderedColumns());
  }

  #display(columns: DataTableColumn<R>[], utilityKeys?: string[]) {
    const start: DataTableColumn<R>[] = [], end: DataTableColumn<R>[] = [], free: DataTableColumn<R>[] = [];
    for (const c of columns) if (this.#visible(c)) {
      const pin = this.#pinOf(c);
      (pin === 'start' ? start : pin === 'end' ? end : free).push(c);
    }
    if (utilityKeys) {
      this.#startKeys = [...utilityKeys, ...start.map((c) => c.key)];
      this.#endKeys = end.map((c) => c.key).reverse();
      this.#sticky.clear();
      for (const [pin, keys] of [['start', this.#startKeys], ['end', this.#endKeys]] as const) keys.forEach((key, i) => this.#sticky.set(key, {
        pin, edge: i === keys.length - 1, style: `inset-inline-${pin}:var(--p${pin[0]}${i},0px);`,
      }));
    }
    return [...start, ...free, ...end];
  }

  #displayLocale: string | undefined;

  #text(c: DataTableColumn<R>, r: R) {
    const v = r[c.key];
    const f = formatValue(v, c, r, this.#displayLocale);
    return v == null ? '' : `${String(v)} ${typeof f === 'string' || typeof f === 'number' ? f : ''}`;
  }
  // Resolve the filter kind and normalize its query once for the whole column.
  #matches(c: DataTableColumn<R>, value: string, locale?: string) {
    const { key, filterFn } = c;
    if (filterFn) return (r: R) => filterFn.call(c, r, value);
    if (c.filter === 'select') return (r: R) => String(r[key] ?? '') === value;
    if (c.filter === 'number' || isNumeric(c)) {
      const q = numberQuery(value, locale, c.type === 'percent');
      return (r: R) => matchNumber(r[key], q);
    }
    const q = value.toLowerCase();
    return (r: R) => this.#text(c, r).toLowerCase().includes(q);
  }

  /** Filtered and sorted rows (all pages; grouping order applied). */
  get processedRows(): R[] {
    // Resolve the language once for this pass. Cells, filters, sorting and totals use the same locale.
    const locale = this.#displayLocale = elementLocale(this, this.locale);
    if (this.manual) return this.rows;
    let out = this.rows;
    const q = this.filter?.trim().toLowerCase();
    if (q) {
      const cols = this.columns.filter((c) => this.#visible(c));
      out = out.filter((r) => cols.some((c) => this.#text(c, r).toLowerCase().includes(q)));
    }
    for (const [k, v] of Object.entries(this.filters)) {
      const c = this.#column(k);
      const value = v?.trim();
      if (c && value) out = out.filter(this.#matches(c, value, locale));
    }
    return this.#sorted(out, locale);
  }
  #sorted(rows: R[], locale = elementLocale(this, this.locale)) {
    const g = this.groupBy;
    return sortRows(rows, this.sorts, this.columns, g ? (a, b) => compare(a[g], b[g], locale) : undefined, locale);
  }

  #items(rows: R[]): Item<R>[] { return groupItems(rows, this.groupBy, this.#collapsed); }

  get #pageCount() {
    if (!this.pageSize) return 1;
    const n = this.manual ? this.total ?? this.rows.length : this.#items(this.#mainRows(this.processedRows)).length;
    return Math.max(1, Math.ceil(n / this.pageSize));
  }
  #mainRows(rows: R[]) {
    if (!this.pinnedRows.length || this.manual) return rows;
    const pin = new Set(this.pinnedRows.map(String));
    return rows.filter((r) => !pin.has(this.#key(r)));
  }

  /* ---------------- State ---------------- */

  /** The user's current view; assign a saved one to restore it. */
  get state(): DataTableState {
    return {
      sorts: this.sorts.map((s) => ({ ...s })), filters: { ...this.filters }, filter: this.filter ?? '',
      hidden: this.columns.filter((c) => !this.#visible(c)).map((c) => c.key),
      pins: Object.fromEntries(this.#pins), widths: Object.fromEntries(this.#widths),
      order: this.#order ? [...this.#order] : this.columns.map((c) => c.key), groupBy: this.groupBy, pageSize: this.pageSize,
    };
  }
  set state(s: Partial<DataTableState>) {
    // Nothing was saved yet.
    if (!s) return;
    if (s.sorts) this.sorts = s.sorts;
    if (s.filters) this.filters = s.filters;
    if (s.filter !== undefined) this.filter = s.filter;
    if (s.hidden) {
      this.#vis.clear();
      for (const c of this.columns) this.#vis.set(c.key, true);
      for (const key of s.hidden) this.#vis.set(key, false);
    }
    if (s.pins) this.#pins = new Map(Object.entries(s.pins));
    if (s.widths) this.#widths = new Map(Object.entries(s.widths));
    if (s.order) this.#order = [...s.order];
    if ('groupBy' in s) this.groupBy = s.groupBy;
    if (s.pageSize !== undefined) this.pageSize = s.pageSize;
    this.requestUpdate();
  }
  /** Back to the column definitions (order, visibility, pins and widths). */
  resetColumns() {
    this.#order = undefined; this.#vis.clear(); this.#pins.clear(); this.#widths.clear();
    this.#changed();
  }
  get #storageKey() { return `pm-data-table:${this.persist}`; }
  #changed() {
    this.requestUpdate();
    const s = this.state;
    if (this.persist) { try { localStorage.setItem(this.#storageKey, JSON.stringify(s)); } catch { /* storage full or blocked */ } }
    this.emit('pm-state-change', s);
  }

  #tplObserver?: MutationObserver | undefined;
  override connectedCallback() {
    super.connectedCallback();
    this.#tplObserver ??= watchTemplates(this);
    // Moved in the page (into a dialog, a tab…): Lit does not render again on reconnect, so watch the table's size
    // again (a request the move cut off is asked again by the remote controller).
    if (this.hasUpdated) { this.#observe(); beforePaint(this, this.#look); }
    if (this.persist) {
      try { const raw = localStorage.getItem(this.#storageKey); if (raw) this.state = JSON.parse(raw); } catch { /* ignore */ }
    }
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    cancelAnimationFrame(this.#wholeFrame);
    this.#wholeFrame = 0;
    this.#ro?.disconnect();
    this.#ro = undefined;
    this.#tplObserver?.disconnect();
    this.#tplObserver = undefined;
    this.#commit(null, false);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (this.#isRemote) { this.#ownManual ??= this.manual; this.manual = true; }
    // The server is taken away (`src` or `loader` removed): the table sorts and pages the rows it has again, and
    // what the last request left (an error, a spinner) goes with it.
    else if (this.#ownManual !== undefined) {
      this.manual = this.#ownManual;
      this.#ownManual = this.#totals = undefined;
      this.#remote.cancel();
      this.#remote.error = undefined;
    }
    let kept: Set<string> | undefined;
    const drop = (k: string) => { (kept ??= new Set(this.selected)).delete(k); };
    if (changed.has('rows')) {
      // Drop positional selections before indexing the replacement rows.
      for (const k of this.selected) if (this.#byPosition.has(k)) { this.#kept.delete(k); drop(k); }
      this.#index = new WeakMap();
      this.#byPosition.clear();
      this.rows.forEach((row, i) => {
        this.#index.set(row, i);
        if (row[this.rowKey] == null) this.#byPosition.add(String(i));
      });
    }
    // The selection is the app's: a key without a row stays. It goes when its row does, and only a whole list can say
    // that: not a page of a server's, not one that still loads, and not an empty one, which is how a refresh starts.
    if (!this.manual && !this.loading && this.rows.length && this.rows !== this.#whole) {
      if (this.selected.size) {
        const keys = (rows: R[]) => new Set(rows.map((row) => String(row[this.rowKey])));
        const [had, has] = [keys(this.#whole), keys(this.rows)];
        for (const k of this.selected) if (had.has(k) && !has.has(k)) drop(k);
      }
      this.#whole = this.rows;
    }
    if (kept) this.#setSelected(kept);
    else if (this.manual && (changed.has('rows') || changed.has('selected'))) this.#keep();
    // An edit stays with its row. It ends, unsaved, when that row is gone.
    const ed = this.#editing;
    if (ed && (changed.has('rows') || changed.has('loading'))) {
      const row = this.#edited();
      if (row) { ed.row = row; ed.key = this.#key(row); }
      else if (this.rows.length && (ed.row[this.rowKey] == null || !(this.manual || this.loading))) this.#editing = undefined;
    }
    if (this.hasUpdated && (changed.get('filter') !== undefined || changed.has('filters') || changed.has('groupBy'))) this.page = 1;
    // Counting groups sorts and filters the entire data set. The first page is always valid.
    if (this.page > 1 && (!this.manual || this.total !== undefined)) this.page = Math.min(this.page, this.#pageCount);
    if (this.page < 1) this.page = 1;
  }

  /* ---------------- Sorting, filtering, paging ---------------- */

  #toggleSort(c: DataTableColumn<R>, add: boolean, force?: SortDirection | null) {
    const i = this.sorts.findIndex((s) => s.key === c.key);
    const cur = this.sorts[i]?.direction;
    const next = force !== undefined ? force ?? undefined : cur === 'asc' ? 'desc' : cur === 'desc' ? undefined : 'asc';
    const sorts = add ? this.sorts.filter((s) => s.key !== c.key) : [];
    if (next) sorts.splice(i < 0 ? sorts.length : i, 0, { key: c.key, direction: next });
    this.sorts = sorts;
    this.page = 1;
    this.#toTop();
    this.emit('pm-sort', { key: c.key, direction: next, sorts });
    this.#changed();
  }
  #setFilter(key: string | null, value: string) {
    if (key === null) this.filter = value;
    else this.filters = { ...this.filters, [key]: value };
    this.page = 1;
    this.#toTop();
    this.emit('pm-filter', { filter: this.filter ?? '', filters: this.filters });
    this.#changed();
  }
  #goTo(page: number) { this.page = page; this.#toTop(); this.emit('pm-page', { page, pageSize: this.pageSize }); }
  /** Another page, sort or filter shows other rows: start them at the top of the scroll area, not where the last ones
   * were scrolled to. The page itself is not scrolled. */
  #toTop() { const area = this.renderRoot.querySelector<HTMLElement>('[part="scroll"]'); if (area) area.scrollTop = 0; }

  /* ---------------- Selection ---------------- */

  #setSelected(next: Set<string>) {
    this.selected = next;
    this.#exportNote = '';
    if (this.manual) this.#keep();
    this.emit('pm-selection-change', { keys: [...next], rows: this.#selectedRows() });
  }
  /** Remember the selected rows of the page shown (with `manual`), and forget the rows no longer selected. */
  #keep() {
    for (const k of this.#kept.keys()) if (!this.selected.has(k)) this.#kept.delete(k);
    for (const r of this.rows) { const k = this.#key(r); if (this.selected.has(k) && !this.#byPosition.has(k)) this.#kept.set(k, r); }
  }
  /**
   * The selected rows the table has: of its rows in their order, or with `manual` in the order they were selected,
   * the page shown first, then those remembered from the pages before.
   */
  #selectedRows(): R[] {
    if (!this.manual) return this.rows.filter((r) => this.selected.has(this.#key(r)));
    const here = new Map(this.rows.map((r) => [this.#key(r), r]));
    return [...this.selected].flatMap((k) => { const r = here.get(k) ?? this.#kept.get(k); return r ? [r] : []; });
  }
  #onSelect(k: string, i: number, e: MouseEvent | KeyboardEvent) {
    const keys = this.#pageKeys;
    if (this.selection === 'single') { this.#setSelected(new Set([k])); this.#anchor = k; return; }
    // Pinned rows neither start nor extend a range.
    const anchor = i >= 0 && e.shiftKey && this.#anchor !== undefined ? keys.indexOf(this.#anchor) : -1;
    if (i >= 0) this.#anchor = k;
    this.#select(anchor < 0 ? [k] : keys.slice(Math.min(anchor, i), Math.max(anchor, i) + 1), !this.selected.has(k));
  }
  #select(keys: string[], on: boolean) {
    const n = new Set(this.selected);
    for (const key of keys) on ? n.add(key) : n.delete(key);
    this.#setSelected(n);
  }
  /** Select every row that matches the current search and filters (all pages), next to what is selected already. */
  selectAllMatching() { this.#select(this.processedRows.map((r) => this.#key(r)), true); }
  clearSelection() { this.#setSelected(new Set()); }

  /* ---------------- Columns ---------------- */

  // Each saved key once, followed by new columns in declaration order.
  #orderedColumns() {
    const byKey = new Map(this.columns.map((c) => [c.key, c]));
    const order = new Set([...(this.#order ?? []), ...byKey.keys()]);
    return [...order].flatMap((key) => byKey.get(key) ?? []);
  }
  /** Move a column before (or after) another one. */
  moveColumn(key: string, to: string, after = false) {
    const target = this.#column(to);
    const src = this.#column(key);
    if (!target || !src || src === target) return;
    const order = this.#orderedColumns().map((c) => c.key).filter((k) => k !== key);
    order.splice(order.indexOf(to) + (after ? 1 : 0), 0, key);
    this.#order = order;
    const pin = this.#pinOf(target);
    if (pin !== this.#pinOf(src)) this.#pins.set(key, pin ?? null);
    this.#changed();
  }
  /** Freeze a column at an edge (`null` unpins). */
  pinColumn(key: string, side: 'start' | 'end' | null) { this.#pins.set(key, side); this.#changed(); }
  /** Show or hide a column. */
  setColumnVisible(key: string, visible: boolean) {
    if (!visible && this.visibleColumns.length <= 1) return;
    this.#vis.set(key, visible);
    this.#changed();
  }
  /** Pin or unpin a row at the top. */
  pinRow(key: string, pinned = true) {
    const set = this.pinnedRows.map(String).filter((k) => k !== key);
    this.pinnedRows = pinned ? [...set, key] : set;
  }
  /** Expand or collapse a row's detail. */
  toggleRow(key: string, open = !this.#expanded.has(key)) {
    open ? this.#expanded.add(key) : this.#expanded.delete(key);
    const row = this.#findRow(key);
    this.emit('pm-expand', { row, key, expanded: open });
    this.requestUpdate();
  }

  get #direction() { return getComputedStyle(this).direction === 'rtl' ? -1 : 1; }

  #startResize(e: PointerEvent, c: DataTableColumn<R>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    const th = handle.closest('th')!;
    this.#freezeWidths();
    const startX = e.clientX;
    const startW = this.#widths.get(c.key) ?? th.getBoundingClientRect().width;
    const rtl = this.#direction;
    this.#resizing = true;
    handle.setPointerCapture(e.pointerId);
    // Pointer moves come faster than frames: draw the newest width once per frame.
    let frame = 0;
    let moved = false;
    handle.onpointermove = (ev) => {
      moved = true;
      this.#widths.set(c.key, Math.max(c.minWidth ?? 56, Math.round(startW + (ev.clientX - startX) * rtl)));
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; this.requestUpdate(); });
    };
    handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = () => {
      handle.onpointermove = handle.onpointerup = handle.onpointercancel = handle.onlostpointercapture = null;
      cancelAnimationFrame(frame);
      this.#resizing = false;
      if (!moved) return; // a click on the handle, not a resize
      this.emit('pm-column-resize', { key: c.key, width: this.#widths.get(c.key) });
      this.#changed();
    };
  }
  #resizeKey(e: KeyboardEvent, c: DataTableColumn<R>) {
    const step = e.shiftKey ? 48 : 16;
    const rtl = this.#direction;
    const d = e.key === 'ArrowRight' ? step * rtl : e.key === 'ArrowLeft' ? -step * rtl : 0;
    if (e.key === 'Enter') { e.preventDefault(); this.#autosize(c); return; }
    if (!d) return;
    e.preventDefault();
    this.#freezeWidths();
    this.#widths.set(c.key, Math.max(c.minWidth ?? 56, (this.#widths.get(c.key) ?? 120) + d));
    this.#changed();
  }
  /** Fit a column to its widest cell. */
  #autosize(c: DataTableColumn<R>) {
    const cells = this.renderRoot.querySelectorAll<HTMLElement>(`[data-col="${CSS.escape(c.key)}"]`);
    this.#freezeWidths();
    this.#widths.set(c.key, 9999);
    this.requestUpdate();
    void this.updateComplete.then(() => {
      let width = c.minWidth ?? 56;
      for (const cell of cells) if (cell.isConnected) width = Math.max(width, cell.scrollWidth + 2);
      this.#widths.set(c.key, Math.min(width, 640));
      this.#changed();
    });
  }
  /** Switch to fixed layout using the widths columns have right now (so resizing one doesn't reflow the rest). */
  #freezeWidths() {
    // Only the columns without a width yet: one restored by `persist` or set before keeps its own, and the others keep
    // what they have now instead of falling back to the default.
    for (const th of this.renderRoot.querySelectorAll<HTMLElement>('thead th[data-col]')) {
      const k = th.dataset['col']!;
      if (!k.startsWith('__') && !this.#widths.has(k)) this.#widths.set(k, Math.ceil(th.getBoundingClientRect().width));
    }
  }

  /* ---------------- Popovers (column menu, column picker) ---------------- */

  #place(pop: HTMLElement, anchor: Element) {
    placeBelow(pop, anchor, { align: 'end', matchWidth: false });
  }
  async #openMenu(c: DataTableColumn<R>, btn: HTMLElement) {
    this.#menuCol = c.key;
    this.requestUpdate();
    await this.updateComplete;
    const pop = this.renderRoot.querySelector<HTMLElement>('#col-menu')!;
    try { (pop.showPopover as (this: HTMLElement, o?: unknown) => void).call(pop, { source: btn }); } catch { pop.showPopover(); }
    this.#place(pop, btn);
    pop.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }
  #menuKey(e: KeyboardEvent) {
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')];
    const i = items.indexOf(e.target as HTMLElement);
    const go = (j: number) => { e.preventDefault(); items[(j + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') (e.currentTarget as HTMLElement).hidePopover();
  }
  #menuAction(fn: () => void) {
    const pop = this.renderRoot.querySelector<HTMLElement>('#col-menu');
    const key = this.#menuCol;
    pop?.hidePopover();
    fn();
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`th[data-col="${CSS.escape(key ?? '')}"] .pm-dt-colmenu`)?.focus());
  }

  /* ---------------- Keyboard grid ---------------- */

  #navRows() { return [...this.renderRoot.querySelectorAll<HTMLTableRowElement>('tr[data-nav]')]; }
  #cellsOf(tr: Element) { return [...tr.querySelectorAll<HTMLElement>(':scope > td[data-c]:not([data-merged])')]; }
  #cellAt(rows: HTMLTableRowElement[], ri: number, c: number): HTMLElement | null {
    if (ri < 0 || ri >= rows.length) return null;
    for (let j = ri; j >= 0; j--) {
      const td = rows[j]!.querySelector<HTMLElement>(`:scope > td[data-c="${c}"]`);
      if (td && !td.hasAttribute('data-merged')) return td;
      if (!td) {
        // Covered by a colspan to the left.
        const cell = this.#cellsOf(rows[j]!).reverse().find((x) => Number(x.dataset['c']) <= c);
        if (cell) return cell;
      }
    }
    return null;
  }
  /** The cell in the tab order is the one that had the focus last, by key or by mouse (roving tabindex). */
  #onFocusIn(e: FocusEvent) {
    const td = (e.target as Element).closest<HTMLElement>('tbody td[data-c]');
    if (!td) return;
    // An edit that waited while the table was hidden or inert has no focus to lose: going to another cell leaves its field.
    const field = this.#editing?.el;
    if (field instanceof HTMLInputElement && !td.contains(field)) this.#commit(field.value, false);
    if (td.tabIndex === 0) return;
    for (const x of this.renderRoot.querySelectorAll<HTMLElement>('td[data-c][tabindex="0"]')) x.tabIndex = -1;
    td.tabIndex = 0;
  }
  #focusCell(td: HTMLElement | null | undefined) {
    if (!td) return;
    // Focus without the browser's own scroll (it scrolls every ancestor, the page too), then bring the cell into view
    // once; the scroll area's scroll-padding keeps it clear of the sticky header, pinned rows and frozen columns.
    td.focus({ preventScroll: true });
    td.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  /** The first control in a cell: a native one, or an element with one in its shadow tree (`pm-button`). */
  #controlIn(td: Element) {
    return [...td.querySelectorAll<HTMLElement>('*')].find((el) => el.matches(FOCUSABLE) || el.shadowRoot?.querySelector(FOCUSABLE));
  }
  #onGridKey(e: KeyboardEvent) {
    const path = e.composedPath();
    const td = path.find((n): n is HTMLElement => n instanceof HTMLElement && n.matches('tbody td[data-c]'));
    if (!td || this.#editing) return;
    if (path[0] !== td) {
      // Out of the control to its cell, but first Escape closes what is open there (a row's menu).
      if (!e.defaultPrevented && (e.key === 'F2' || (e.key === 'Escape' && !escapeTaken(e, td)))) { e.preventDefault(); td.focus(); }
      return;
    }
    const tr = td.parentElement as HTMLTableRowElement;
    const rows = this.#navRows();
    const ri = rows.indexOf(tr);
    const c = Number(td.dataset['c']);
    const cells = this.#cellsOf(tr);
    const ci = cells.indexOf(td);
    let target: HTMLElement | null | undefined;
    switch (e.key) {
      case 'ArrowRight': target = cells[ci + this.#direction]; break;
      case 'ArrowLeft': target = cells[ci - this.#direction]; break;
      case 'ArrowDown': target = this.#cellAt(rows, ri + (td as HTMLTableCellElement).rowSpan, c); break;
      case 'ArrowUp': target = this.#cellAt(rows, ri - 1, c); break;
      case 'PageDown': target = this.#cellAt(rows, Math.min(rows.length - 1, ri + 10), c); break;
      case 'PageUp': target = this.#cellAt(rows, Math.max(0, ri - 10), c); break;
      case 'Home': target = e.ctrlKey || e.metaKey ? this.#cellsOf(rows[0]!)[0] : cells[0]; break;
      case 'End': target = (e.ctrlKey || e.metaKey ? this.#cellsOf(rows.at(-1)!) : cells).at(-1); break;
      case 'Enter':
      case 'F2': {
        e.preventDefault();
        const col = td.dataset['col'];
        const key = tr.dataset['key'];
        if (col && key && td.hasAttribute('data-editable')) { void this.#startEdit(this.#findRow(key), col); return; }
        const opens = e.key === 'Enter' && this.rowClickable;
        // Into the cell's own control first, if it has one. The checkbox has Space: Enter in its cell opens the row.
        const control = opens && td.matches('.pm-select-cell') ? undefined : this.#controlIn(td);
        if (control) control.focus();
        else if (opens) tr.click();
        return;
      }
      case ' ': {
        if (!this.selectable || !tr.dataset['key']) return;
        e.preventDefault();
        const key = tr.dataset['key'];
        this.#onSelect(key, this.#pageKeys.indexOf(key), e);
        return;
      }
      default: return;
    }
    if (target) { e.preventDefault(); this.#focusCell(target); }
  }
  #pageKeys: string[] = [];

  /* ---------------- Editing ---------------- */

  /** The row being edited as the app has it now: the same object, or the one with its key. */
  #edited() {
    const ed = this.#editing;
    if (!ed || this.rows.includes(ed.row)) return ed?.row;
    return ed.row[this.rowKey] == null ? undefined : this.#findRow(ed.key);
  }
  async #startEdit(row: R | undefined, col: string) {
    // A double click in the field selects a word there.
    if (!row || (this.#editing?.row === row && this.#editing.col === col)) return;
    this.#editing = { key: this.#key(row), col, row, value: row[col], at: 0 };
    this.requestUpdate();
    await this.updateComplete;
    const el = this.renderRoot.querySelector<HTMLInputElement | HTMLButtonElement>('.pm-dt-editor');
    if (!el || !this.#editing) { this.#editing = undefined; return; }
    this.#editing.el = el;
    el.focus();
    if (el instanceof HTMLInputElement) {
      this.#editing.initial = el.value;
      if (el.type !== 'date') el.select();
    }
    else this.#pickers.get('edit')?.show(el);
  }
  /** Saves (or with `null` cancels) the cell being edited. `refocus`: Enter and Escape put focus back on the cell; a
   * blur does not (the person went somewhere else, and pulling focus and scroll back would undo that). */
  #commit(raw: string | null, refocus = true) {
    const ed = this.#editing;
    if (!ed) return;
    const row = this.#edited() ?? ed.row;
    this.#editing = undefined;
    const c = this.#column(ed.col);
    if (raw !== null && raw !== ed.initial && c) {
      const previous = row[c.key];
      const value: unknown = isNumeric(c) ? (raw === '' ? null : Number(raw)) : c.type === 'boolean' ? raw === 'true' : raw;
      if (value !== previous && !(typeof value === 'number' && Number.isNaN(value))) {
        const ok = this.emit('pm-cell-edit', { row, key: c.key, value, previous }, { cancelable: true });
        // A row of a store that freezes its state takes no value: the app's next rows bring it.
        if (ok) Reflect.set(row, c.key, value);
      }
    }
    if (refocus) this.#focusAfter = ed;
    this.requestUpdate();
  }

  /* ---------------- Export ---------------- */

  /** The rows an export holds: the filtered ones, or the selected ones the table has (see `pm-export`). */
  #exported(selectedOnly: boolean): R[] {
    if (!selectedOnly) return this.processedRows;
    return this.manual ? this.#selectedRows() : this.#sorted(this.#selectedRows());
  }

  /**
   * CSV of the visible columns for all filtered rows (or only selected ones). Formula-like text is neutralised. With
   * `manual` the table has the page it shows, and the selected rows of the pages it showed before: a selected key
   * whose row it never had is not in the file (`pm-export` lists them).
   */
  toCsv(opts: { selectedOnly?: boolean | undefined } = {}): string {
    return toCsv(this.visibleColumns, this.#exported(!!opts.selectedOnly));
  }

  /** Download `toCsv()` as a file, after a cancelable `pm-export` that says what the file holds and what it leaves out. */
  exportCsv(filename = `${(this.label ?? 'table').replace(/[^\w.-]+/g, '-').toLowerCase()}.csv`, opts: { selectedOnly?: boolean } = {}) {
    const selectedOnly = !!opts.selectedOnly;
    const rows = this.#exported(selectedOnly);
    const keys = selectedOnly ? [...this.selected] : [];
    const have = new Set(keys.length ? rows.map((r) => this.#key(r)) : []);
    const missing = keys.filter((k) => !have.has(k));
    if (!this.emit('pm-export', { selectedOnly, keys, rows, missing })) return;
    // Not silently: the toolbar says how many selected rows the file leaves out.
    this.#exportNote = missing.length ? this.#t('exportMissing', { n: missing.length }) : '';
    this.requestUpdate();
    const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(this.visibleColumns, rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
    // URL revoked before then fails the download with an InvalidStateError.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  /* ---------------- Layout measurement (frozen columns, pinned rows) ---------------- */

  #observe() {
    if (this.#ro || typeof ResizeObserver === 'undefined') return;
    const table = this.renderRoot.querySelector('table');
    if (table) (this.#ro = new ResizeObserver(this.#measure)).observe(table);
  }

  #sizes() {
    const table = this.renderRoot.querySelector<HTMLTableElement>('table.pm-table');
    return table ? readSizes(table, this.#startKeys, this.#endKeys) : undefined;
  }
  #look = () => { const sizes = this.#sizes(); return () => { sizes?.place(); if (sizes?.even) this.#even(sizes.even); }; };
  /** Set for the rest of the frame in which the rows were evened: the sizes reported then are from that. */
  #wholeFrame = 0;
  #even(change: VoidFunction) {
    cancelAnimationFrame(this.#wholeFrame);
    change();
    this.#wholeFrame = requestAnimationFrame(() => { this.#wholeFrame = 0; });
  }
  #measure = () => {
    const sizes = this.#sizes();
    sizes?.place();
    // With the next frame, by the sizes it begins with: a table that changes its own while sizes are being reported is a
    // resize loop (WebKit reports it).
    if (sizes?.even && !this.#wholeFrame) beforePaint(this, this.#look);
  };

  /** The table draws: a field that loses the focus now was not left by the person. */
  #drawing = false;
  /**
   * Before a draw: what in the rows has the focus, the cell in the tab order, the place of its row, and whether the
   * rows are `idle`: they change places, and nothing in them has a state of its own (an edit, the app's content).
   */
  #before: { el: Element | null; cell: HTMLElement | null; control: boolean; at: number; idle: boolean } | undefined;
  /** The rows that are drawn hold content of the app: `render`, a `<template>` or a `format` gave more than text. */
  #hosts = false;
  protected override update(changed: PropertyValues<this>) {
    const at = this.shadowRoot?.activeElement;
    const el = at?.closest('tbody') ? at : null;
    const cell = this.renderRoot.querySelector<HTMLElement>('tbody td[data-c][tabindex="0"]');
    this.#before = { el, cell, control: cell !== el && !!cell?.contains(el), at: this.#navRows().findIndex((tr) => tr === cell?.parentElement),
      idle: (changed.has('sorts') || changed.has('page')) && !el && !this.#editing && !this.#expanded.size && !this.#hosts };
    this.#drawing = true;
    try { super.update(changed); } finally { this.#drawing = false; }
  }
  /**
   * After a draw: the focus goes back to what had it. A row that moved lost it on the way, a control may be drawn anew,
   * and a row that is gone leaves it to the cell that has its place now. That cell is in the tab order either way.
   */
  #refocus() {
    const { el, cell, control, at = -1 } = this.#before ?? {};
    const after = this.#focusAfter;
    this.#before = this.#focusAfter = undefined;
    const place = () => {
      if (cell?.isConnected) return cell;
      const rows = this.#navRows();
      return this.#cellAt(rows, Math.min(at, rows.length - 1), Number(cell?.dataset['c']));
    };
    const next = after && this.renderRoot.querySelector<HTMLElement>(`tr[data-key="${CSS.escape(after.key)}"] > td[data-col="${CSS.escape(after.col)}"]`);
    if (next || (el && !this.shadowRoot?.activeElement)) {
      const same = next ? undefined : el?.isConnected ? el : control && cell?.isConnected ? this.#controlIn(cell) : undefined;
      if (same instanceof HTMLElement) same.focus({ preventScroll: true });
      else this.#focusCell(next || place());
    }
    // Exactly one body cell is in the tab order (roving tabindex).
    if (this.renderRoot.querySelector('tbody td[data-c][tabindex="0"]:not([data-merged])')) return;
    const stop = place() ?? this.renderRoot.querySelector<HTMLElement>('tbody td[data-c]:not([data-merged])');
    if (stop) stop.tabIndex = 0;
  }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (this.#isRemote) {
      // Typing in search or filters waits for the debounce; everything else (sort, page, page size, source) loads now.
      const now = changed.has('src') || changed.has('loader') || changed.has('sorts') || changed.has('page') || changed.has('pageSize');
      const typed = changed.has('filter') || changed.has('filters');
      if (now || typed) this.#remote.request(this.query, now);
    }
    if (!this.#busy) this.#settled = true;
    beforePaint(this, this.#look);
    nameCustomHeaders(this.renderRoot);
    this.#observe();
    // The app hid or moved the column, or pinned the row: what was typed is gone with the field, so the edit is over.
    if (this.#editing?.el?.isConnected === false) this.#commit(null);
    this.#refocus();
  }

  #onScroll(e: Event) {
    const el = e.currentTarget as HTMLElement;
    // Read the geometry before marking the area (marking restyles every row, and a read after it waits for that).
    const { scrollTop, clientHeight, scrollHeight } = el;
    markScrolling(e);
    // Only a vertical scroll near the end: a table that does not scroll vertically (no max-height) is always "at the
    // end", and a sideways scroll there must not ask for more rows.
    if (this.#busy || scrollHeight <= clientHeight + 1 || scrollTop + clientHeight < scrollHeight - 160) return;
    const rows = this.rows.length;
    if (this.#endAt === rows) return;
    this.#endAt = rows;
    this.emit('pm-end-reached', { rows });
  }

  /* ---------------- Render ---------------- */

  // Pin attributes are per column. Reuse them across every row instead of scanning both edges for each cell.
  #sticky = new Map<string, { pin: 'start' | 'end'; style: string; edge: boolean }>();
  #pinAttrs(key: string) { return this.#sticky.get(key) ?? UNPINNED; }

  /** Cards only: whether the sort and filter controls are shown (a button in the toolbar opens them). */
  #toolsOpen = false;

  /** Prismora's own lists for the table's choices (filters, rows per page, the cell editor), one per control. */
  #pickers = new Map<string, ListPicker>();
  #choice(id: string, cls: string, label: string, value: string, list: NonNullable<DataTableColumn<R>['options']>, choose: (value: string) => void, text?: string) {
    // Build options once per render. Trigger, search and popup all use the same snapshot.
    const options = list.map((o) => typeof o === 'string' ? { value: o, label: o } : o);
    const cfg: ListPickerConfig = {
      options: () => options, value: () => value, label: () => label, choose,
      searchable: () => !cls && options.length > 12,
      // After a choice there is no edit left to end. The choice that the cell has already saves nothing and ends it here.
      closed: () => { if (id === 'edit') this.#commit(null, !!this.shadowRoot?.activeElement); },
    };
    let p = this.#pickers.get(id);
    if (!p) { p = new ListPicker(this, cfg); this.#pickers.set(id, p); }
    const a = p.triggerAttrs(cfg);
    text ??= options.find((o) => o.value === value)?.label ?? value;
    return html`<button type="button" class="pm-dt-input pm-dt-select ${cls}" role="combobox" aria-haspopup="listbox" aria-label=${label}
      aria-expanded=${a.expanded} aria-controls=${a.controls} aria-activedescendant=${a.active ?? nothing}
      @click=${(e: Event) => p.toggle(e.currentTarget as HTMLElement)}
      @keydown=${(e: KeyboardEvent) => { e.stopPropagation(); p.onKey(e, e.currentTarget as HTMLElement); }}><span class="pm-dt-select-text">${text}</span></button>${p.render()}`;
  }

  #filterControl(c: DataTableColumn<R>) {
    const label = this.#t('filter', { label: c.label });
    const v = this.filters[c.key] ?? '';
    if (c.filter === 'select') {
      const key = c.key;
      const opts = c.options ?? [...new Set(this.rows.map((r) => r[key]).filter((x) => x != null && x !== '').map(String))]
        .sort((a, b) => compare(a, b, this.#displayLocale)).slice(0, 200);
      return this.#choice(`filter:${key}`, '', label, v, [{ value: '', label: this.#t('all') }, ...opts], (x) => this.#setFilter(key, x));
    }
    const numeric = c.filter === 'number' || isNumeric(c);
    return html`<input class="pm-dt-input" type="search" aria-label=${label} placeholder=${numeric ? '>, <, a..b' : '…'}
      inputmode=${numeric ? 'text' : nothing} .value=${v} @input=${(e: Event) => this.#setFilter(c.key, (e.target as HTMLInputElement).value)} />`;
  }

  #headerCell(c: DataTableColumn<R>, rowspan: number) {
    const i = this.sorts.findIndex((s) => s.key === c.key);
    const dir = this.sorts[i]?.direction;
    const level = this.sorts.length > 1 ? i + 1 : 0;
    const p = this.#pinAttrs(c.key);
    const w = this.#widths.get(c.key);
    const style = p.style + (w ? `inline-size:${w}px;min-inline-size:${w}px;max-inline-size:${w}px;` : c.width ? `inline-size:${c.width};` : '');
    const resizable = c.resizable !== false;
    const head = headerContent(c, this);
    // Custom header content (icons, badges…) keeps `label` as the accessible name.
    const custom = head !== c.label;
    return html`<th scope="col" class=${c.headerClass ?? nothing} data-custom-head=${custom && !c.sortable ? c.label : nothing} data-col=${c.key} data-align=${alignOf(c) ?? nothing} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge}
      rowspan=${rowspan > 1 ? rowspan : nothing} style=${style || nothing} draggable=${this.columnMenu ? 'true' : 'false'}
      aria-sort=${dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : c.sortable ? 'none' : nothing}
      @dragstart=${(e: DragEvent) => {
        if (this.#resizing || (e.composedPath()[0] as Element).closest?.('.pm-dt-resizer')) { e.preventDefault(); return; }
        this.#dragCol = c.key; e.dataTransfer?.setData('text/plain', c.key); if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
      }}
      @dragover=${(e: DragEvent) => {
        if (!this.#dragCol || this.#dragCol === c.key) return;
        e.preventDefault();
        const th = e.currentTarget as HTMLElement; const r = th.getBoundingClientRect();
        th.dataset['drop'] = (e.clientX - r.left > r.width / 2) !== (this.#direction < 0) ? 'after' : 'before';
      }}
      @dragleave=${(e: DragEvent) => { delete (e.currentTarget as HTMLElement).dataset['drop']; }}
      @drop=${(e: DragEvent) => {
        e.preventDefault();
        const th = e.currentTarget as HTMLElement; const after = th.dataset['drop'] === 'after'; delete th.dataset['drop'];
        if (this.#dragCol) this.moveColumn(this.#dragCol, c.key, after);
        this.#dragCol = undefined;
      }}
      @dragend=${() => { this.#dragCol = undefined; }}>
      <div class="pm-dt-th">
        ${c.sortable
          ? html`<button type="button" class="pm-sort" data-dir=${dir ?? nothing} title=${level ? `${level}` : nothing} data-custom-head=${custom ? c.label : nothing} @click=${(e: MouseEvent) => this.#toggleSort(c, e.shiftKey)}><span class="pm-dt-label">${head}</span>${SORT_ICON(dir)}${level && dir ? html`<span class="pm-dt-level">${level}</span>` : nothing}</button>`
          : html`<span class="pm-dt-label">${head}</span>`}
        ${p.pin ? html`<span class="pm-dt-pinmark" title=${p.pin === 'start' ? this.#t('pinStart') : this.#t('pinEnd')}>${ICON.pin}</span>` : nothing}
        ${this.columnMenu ? html`<button type="button" class="pm-dt-icon pm-dt-colmenu" aria-haspopup="menu" aria-label=${this.#t('columnActions', { label: c.label })}
          @click=${(e: Event) => void this.#openMenu(c, e.currentTarget as HTMLElement)}>${ICON.dots}</button>` : nothing}
      </div>
      ${resizable ? html`<span class="pm-dt-resizer" role="separator" aria-orientation="vertical" tabindex="0" aria-label=${this.#t('resize', { label: c.label })}
        aria-valuemin=${c.minWidth ?? 56} aria-valuemax="2000"
        @pointerdown=${(e: PointerEvent) => this.#startResize(e, c)} @keydown=${(e: KeyboardEvent) => this.#resizeKey(e, c)}
        @dblclick=${() => this.#autosize(c)} @click=${(e: Event) => e.stopPropagation()}></span>` : nothing}
    </th>`;
  }

  #menu(vis: DataTableColumn<R>[]) {
    const c = this.#column(this.#menuCol);
    const item = (label: keyof DataTableStrings, fn: () => void, disabled = false, checked = false) =>
      html`<button type="button" role="menuitem" class="pm-dt-menuitem" ?disabled=${disabled} aria-current=${checked ? 'true' : nothing} @click=${() => this.#menuAction(fn)}>${this.#t(label)}</button>`;
    const i = c ? vis.indexOf(c) : -1;
    const pin = c ? this.#pinOf(c) : undefined;
    const shift = (col: DataTableColumn<R>, step: number) => {
      const other = vis[i + step];
      return item(step < 0 ? 'moveLeft' : 'moveRight', () => other && this.moveColumn(col.key, other.key, step > 0), !other || this.#pinOf(other) !== pin);
    };
    const dir = c && this.sorts.find((s) => s.key === c.key)?.direction;
    return html`<div id="col-menu" popover="auto" role="menu" class="pm-dt-pop" aria-label=${c ? this.#t('columnActions', { label: c.label }) : translate(this, 'Column actions')} @beforetoggle=${focusGoesBack} @keydown=${this.#menuKey}>
      ${c ? html`
        ${c.sortable ? html`
          ${item('sortAsc', () => this.#toggleSort(c, false, 'asc'), false, dir === 'asc')}
          ${item('sortDesc', () => this.#toggleSort(c, false, 'desc'), false, dir === 'desc')}
          ${dir ? item('clearSort', () => this.#toggleSort(c, true, null)) : nothing}
          <hr />` : nothing}
        ${pin !== 'start' ? item('pinStart', () => this.pinColumn(c.key, 'start')) : nothing}
        ${pin !== 'end' ? item('pinEnd', () => this.pinColumn(c.key, 'end')) : nothing}
        ${pin ? item('unpin', () => this.pinColumn(c.key, null)) : nothing}
        <hr />
        ${shift(c, -1)}${shift(c, 1)}
        ${item(this.groupBy === c.key ? 'ungroup' : 'groupBy', () => {
          this.groupBy = this.groupBy === c.key ? undefined : c.key;
          this.#collapsed.clear();
          this.#changed();
        })}
        ${c.hideable !== false ? item('hide', () => this.setColumnVisible(c.key, false), vis.length <= 1) : nothing}
      ` : nothing}
    </div>`;
  }

  #picker(columns: DataTableColumn<R>[], visible: number) {
    return html`<div id="col-picker" popover="auto" class="pm-dt-pop" role="dialog" aria-label=${this.#t('columns')} @beforetoggle=${focusGoesBack}
      @toggle=${(e: ToggleEvent) => { if (e.newState === 'open') this.#place(e.currentTarget as HTMLElement, this.renderRoot.querySelector('[popovertarget="col-picker"]')!); }}>
      <fieldset class="pm-dt-picker"><legend class="pm-visually-hidden">${this.#t('columns')}</legend>
        ${columns.map((c) => html`<label class="pm-dt-check">
          <input type="checkbox" class="pm-checkbox" .checked=${this.#visible(c)} ?disabled=${c.hideable === false || (visible <= 1 && this.#visible(c))}
            @change=${(e: Event) => this.setColumnVisible(c.key, (e.target as HTMLInputElement).checked)} />${c.label}</label>`)}
      </fieldset>
      <button type="button" class="pm-dt-btn" @click=${() => this.resetColumns()}>${this.#t('resetColumns')}</button>
    </div>`;
  }

  #row(r: R, i: number, idx: number, cols: DataTableColumn<R>[], spans: Map<string, number[]>, aria: number) {
    const k = this.#key(r);
    const on = this.selected.has(k);
    const open = this.#expanded.has(k);
    const single = this.selection === 'single';
    let skip = 0;
    let c0 = 0;
    const cells: unknown[] = [];
    if (this.selectable) {
      const p = this.#pinAttrs('__select');
      cells.push(html`<td class="pm-select-cell" data-c=${c0++} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} tabindex="-1"><label class="pm-dt-hit">
        <input type=${single ? 'radio' : 'checkbox'} class=${single ? 'pm-radio' : 'pm-checkbox'} name=${single ? 'pm-dt-row' : nothing} tabindex="-1"
          aria-label=${this.#t('selectRow')} .checked=${on} @click=${(e: MouseEvent) => { e.stopPropagation(); this.#onSelect(k, i, e); }} /></label></td>`);
    }
    if (this.expandable) {
      const p = this.#pinAttrs('__expand');
      cells.push(html`<td class="pm-dt-expand-cell" data-c=${c0++} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} tabindex="-1">
        <button type="button" class="pm-dt-icon pm-dt-expand" tabindex="-1" aria-expanded=${String(open)} aria-label=${this.#t('expand')}
          @click=${(e: Event) => { e.stopPropagation(); this.toggleRow(k); }}>${arrowIcon(AFTER)}</button></td>`);
    }
    cols.forEach((c, ci) => {
      const p = this.#pinAttrs(c.key);
      const rs = spans.get(c.key)?.[idx] ?? 1;
      const merged = skip > 0 || rs === 0;
      const content = this.#editing?.row === r && this.#editing.col === c.key ? this.#editor(c, r) : cellContent(c, r, this.#displayLocale, this, () => { this.#hosts = true; });
      let cs = 1;
      if (!merged && c.colSpan) cs = Math.max(1, Math.min(cols.length - ci, Math.floor(c.colSpan(r) || 1)));
      const editable = !!c.editable && (typeof c.editable !== 'function' || c.editable(r));
      cells.push(html`<td class=${cellClassOf(c, r) ?? nothing} data-c=${c0 + ci} data-col=${c.key} data-align=${alignOf(c) ?? nothing} ?data-nowrap=${noWrap(c)} data-label=${c.label} data-stack=${c.stack ?? nothing} data-pin=${p.pin ?? nothing}
        ?data-pin-edge=${p.edge} ?data-merged=${merged} ?data-editable=${editable} style=${p.style || nothing}
        rowspan=${rs > 1 ? rs : nothing} colspan=${cs > 1 ? cs : nothing} tabindex="-1"
        @dblclick=${editable ? () => void this.#startEdit(r, c.key) : nothing}>${content}</td>`);
      if (skip > 0) skip--;
      if (cs > 1) skip = cs - 1;
    });
    return html`<tr data-nav data-key=${k} aria-rowindex=${aria} aria-selected=${this.selectable ? String(on) : nothing}
      ?data-pinned=${i < 0} ?data-clickable=${this.rowClickable}
      @click=${(e: Event) => { if (this.rowClickable && !controlOf(e, e.currentTarget)) this.emit('pm-row-click', { row: r, key: k }); }}>${cells}</tr>${this.expandable && open
        ? html`<tr class="pm-dt-detail"><td colspan=${cols.length + c0}><div class="pm-dt-detail-body">${this.renderDetail ? this.renderDetail(r) : nothing}</div></td></tr>` : nothing}`;
  }

  #editor(c: DataTableColumn<R>, r: R) {
    const keydown = (e: KeyboardEvent) => {
      if (composing(e)) return;
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.#commit((e.target as HTMLInputElement).value); }
      else if (e.key === 'Escape') { e.preventDefault(); this.#commit(null); }
    };
    const blur = (e: FocusEvent) => {
      if (this.#drawing) return;
      const ed = this.#editing;
      const field = e.target as HTMLInputElement;
      // A field that the app hides, makes inert or takes out of the page loses the focus too, and nobody left it. Whether
      // it can still be used, and is still being edited, shows when the app's code has run.
      queueMicrotask(() => {
        const usable = !this.closest('[inert]') && field.checkVisibility?.({ visibilityProperty: true }) !== false;
        if (usable && this.#editing === ed) this.#commit(field.value, false);
      });
    };
    if (c.options || c.type === 'boolean') {
      // A list that opens with the editor: a choice saves it, Escape or leaving cancels.
      return this.#choice('edit', 'pm-dt-editor', c.label, String(r[c.key] ?? ''), c.options ?? ['true', 'false'], (x) => this.#commit(x));
    }
    // The value the edit began with: one that somebody else saves meanwhile does not replace what is typed.
    const v = this.#editing?.value;
    const type = isNumeric(c) ? 'number' : c.type === 'date' ? 'date' : 'text';
    const val = c.type === 'date' && v ? localDay(v as string | number | Date) : String(v ?? '');
    return html`<input class="pm-dt-input pm-dt-editor" type=${type} step=${type === 'number' ? 'any' : nothing} aria-label=${c.label} .value=${val} @keydown=${keydown} @blur=${blur} />`;
  }

  /** A column's summary of `rows` as text, or of `sent`: the totals of a server, which knows every row. */
  #aggregate(c: DataTableColumn<R>, rows: R[], sent?: ReadonlyMap<string, unknown>) {
    const own = typeof c.aggregate === 'function';
    const v = sent && !own ? sent.get(c.key) : aggregateValue(c, rows);
    if (own || v == null) return v ?? '';
    if (c.aggregate === 'count') return new Intl.NumberFormat(this.#displayLocale).format(Number(v));
    return formatValue(v, isNumeric(c) ? c : { ...c, type: 'number' }, rows[0], this.#displayLocale);
  }

  #groupHeader(it: Extract<Item<R>, { type: 'group' }>, span: number, aggregates: DataTableColumn<R>[], ofPage?: DataTableColumn<R>) {
    const gc = this.#column(this.groupBy);
    const shown = gc ? formatValue(it.first[gc.key], gc, it.first, this.#displayLocale) : it.value;
    const open = !this.#collapsed.has(it.value);
    return html`<tr class="pm-dt-group"><td colspan=${span}><div class="pm-dt-group-inner">
      <button type="button" class="pm-dt-group-toggle" aria-expanded=${String(open)}
        @click=${() => { open ? this.#collapsed.add(it.value) : this.#collapsed.delete(it.value); this.requestUpdate(); }}>${arrowIcon(AFTER)}
        <span class="pm-dt-group-label">${gc?.label ?? this.groupBy}:</span> <strong>${shown === '' ? '—' : shown}</strong>
        <span class="pm-dt-group-count">${it.count}</span></button>
      ${aggregates.map((c) => html`<span class="pm-dt-group-agg">${c === ofPage ? `${this.#t('pageTotal')} · ` : ''}${c.label}: <strong>${this.#aggregate(c, it.rows)}</strong></span>`)}
    </div></td></tr>`;
  }

  /** What a row is drawn by: its key. A row known by its position gets another one when rows arrive, so while it is edited the edit is its key. */
  #drawKey(row: R): unknown {
    const k = this.#key(row);
    return row === this.#editing?.row && this.#byPosition.has(k) ? this.#editing : k;
  }
  /**
   * Rows drawn by key, so a row that moves takes its elements along: the editor with what is typed in it, an open menu in
   * a cell. Two rows with the same key are drawn as two.
   */
  #keyed(rows: [key: unknown, content: unknown][], elements = (keys: unknown[]) => keys) {
    const seen = new Map<unknown, number>();
    const drawnBy = elements(rows.map(([key]) => {
      const before = seen.get(key) ?? 0;
      seen.set(key, before + 1);
      return before ? `${String(key)}\u0000${before}` : key;
    }));
    return repeat(rows, (_, i) => drawnBy[i], ([, content]) => content);
  }
  /** The elements of the rows, a number for each, by the key of the row and in the order they stand. */
  #elements = new Map<unknown, number>();
  #made = 0;
  /** The element of each row: its own. After a sort, or on another page, the elements stay where they are and the rows change places in them when nobody uses one: to move or to make them all costs more. */
  #elementsFor = (keys: unknown[]) => {
    const had = this.#before?.idle ? [...this.#elements.values()] : keys.map((key) => this.#elements.get(key));
    this.#elements = new Map(keys.map((key, i) => [key, had[i] ?? ++this.#made]));
    return [...this.#elements.values()];
  };

  /** One page of the rows. The one being edited stays in it when it would go to another page, a search hides it, or the list is away for a moment. */
  #drawn(items: Item<R>[], start: number, size: number, pinned: R[]): Item<R>[] {
    const page = size ? items.slice(start, start + size) : items;
    const ed = this.#editing;
    if (!ed || pinned.includes(ed.row)) return page;
    const place = (list: Item<R>[]) => list.findIndex((it) => it.type === 'row' && it.row === ed.row);
    const here = place(page);
    if (here >= 0) { ed.at = here; return page; }
    const i = place(items);
    const at = i < 0 ? ed.at : i < start ? 0 : page.length;
    return [...page.slice(0, at), { type: 'row', row: ed.row }, ...page.slice(at)];
  }

  override render() {
    this.#hosts = false;
    const columns = this.#orderedColumns();
    const util = [...(this.selectable ? ['__select'] : []), ...(this.expandable ? ['__expand'] : [])];
    const cols = this.#display(columns, util);
    const span = util.length + cols.length;

    const processed = this.processedRows;
    const pinned = this.manual ? [] : this.pinnedRows.map((k) => this.#findRow(String(k))).filter((r): r is R => !!r);
    const main = this.#mainRows(processed);
    const items = this.#items(main);
    const paged = !this.manual && this.pageSize > 0;
    const start = paged ? (this.page - 1) * this.pageSize : 0;
    const pageItems = this.#drawn(items, start, paged ? this.pageSize : 0, pinned);
    const keys = this.#pageKeys = pageItems.flatMap((it) => it.type === 'row' ? [this.#key(it.row)] : []);
    const selCount = keys.filter((k) => this.selected.has(k)).length;
    const allOn = keys.length > 0 && selCount === keys.length;
    const someOn = selCount > 0 && !allOn;
    // What is counted and exported: the selected rows the table has, on this page or not.
    const chosen = this.selected.size ? this.#selectedRows().length : 0;
    const away = chosen - selCount - pinned.filter((r) => this.selected.has(this.#key(r))).length;
    const totalItems = this.manual ? this.total ?? this.rows.length : items.length;
    const matching = this.manual ? totalItems : processed.length;

    const grouped = cols.some((c) => c.group);
    const headRows = grouped ? 2 : 1;
    const hasFilters = cols.some((c) => c.filter);
    const aggregates = cols.filter((c) => c.aggregate);
    // The first number that is added up from one page of a server's rows. It says so in a group header, and in the total
    // row unless the server sent the totals.
    const summed = !this.manual || totalItems <= this.rows.length ? undefined : aggregates.find((c) => typeof c.aggregate !== 'function');
    const ofPage = this.#totals ? undefined : summed;
    const total = this.#t(ofPage ? 'pageTotal' : 'total');
    const edited = this.#editing?.row;
    const spans = mergeSpans(cols, pageItems, (row, next) => this.#expanded.has(this.#key(row)) || row === edited || next === edited, this.#displayLocale);
    const widths = this.#widths.size ? [...util, ...cols.map((c) => c.key)].map((key, i) =>
      this.#widths.get(key) ?? (i < util.length ? 44 : 160)) : undefined;
    const tableStyle = widths ? `table-layout:fixed;inline-size:${widths.reduce((sum, w) => sum + w, 0)}px;min-inline-size:100%` : nothing;

    const utilHead = (k: string) => {
      const p = this.#pinAttrs(k);
      const select = k === '__select';
      return html`<th class=${select ? 'pm-select-cell' : 'pm-dt-expand-cell'} scope="col" data-col=${k} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} rowspan=${grouped ? 2 : nothing}>
        ${select && this.selection !== 'single'
          ? html`<label class="pm-dt-hit"><input type="checkbox" class="pm-checkbox" aria-label=${this.#t('selectAll')}
              .checked=${allOn} .indeterminate=${someOn} ?disabled=${!keys.length} @change=${() => this.#select(keys, !allOn)} /></label>`
          : html`<span class="pm-visually-hidden">${this.#t(select ? 'selectRow' : 'expand')}</span>`}
      </th>`;
    };

    // Header group row (merged header cells).
    const groupRow = () => {
      const cells: unknown[] = util.map(utilHead);
      for (let i = 0; i < cols.length;) {
        const c = cols[i]!;
        if (!c.group) { cells.push(this.#headerCell(c, 2)); i++; continue; }
        let j = i + 1;
        while (j < cols.length && cols[j]!.group === c.group) j++;
        const allPinned = cols.slice(i, j).every((x) => this.#pinOf(x) === 'start');
        const p = allPinned ? this.#pinAttrs(c.key) : UNPINNED;
        cells.push(html`<th scope="colgroup" colspan=${j - i} class="pm-dt-group-head" data-pin=${p.pin ?? nothing} style=${p.style || nothing}>${c.group}</th>`);
        i = j;
      }
      return html`<tr>${cells}</tr>`;
    };
    const leafRow = () => html`<tr>${grouped ? nothing : util.map(utilHead)}${cols.filter((c) => !grouped || c.group).map((c) => this.#headerCell(c, 1))}</tr>`;

    // A narrow table (cards) keeps its sort and filters behind one button, so the rows come first.
    const tools = hasFilters || cols.some((c) => c.sortable);
    const active = Object.values(this.filters).filter(Boolean).length + this.sorts.length;
    const actions = !!this.querySelector('[slot="toolbar"]');
    const toolbar = this.searchable || this.columnPicker || this.exportable || tools || actions || chosen > 0;
    let aria = headRows + (hasFilters ? 1 : 0) + 1 + start;
    let rowIdx = 0;

    return html`<div class="pm-data-table pm-table-wrap" part="base" data-stack=${this.stack ?? 'auto'} ?data-tools-open=${this.#toolsOpen}>
      ${toolbar ? html`<div class="pm-data-table-bar" part="toolbar" ?data-actions=${actions}>
        <div class="pm-dt-bar-start">
          ${this.searchable ? html`<label class="pm-dt-search">${ICON.search}<input class="pm-dt-input" type="search" placeholder=${this.#t('search')} aria-label=${this.#t('search')}
            .value=${this.filter ?? ''} @input=${(e: Event) => this.#setFilter(null, (e.target as HTMLInputElement).value)} /></label>` : nothing}
          <slot name="toolbar"></slot>
        </div>
        <div class="pm-dt-bar-end">
          ${chosen ? html`<span class="count" aria-live="polite">${this.#t('selected', { n: chosen })}${away > 0 ? ` · ${this.#t('notShown', { n: away })}` : ''}</span>
            ${this.selection !== 'single' && allOn && !this.manual && processed.some((r) => !this.selected.has(this.#key(r))) ? html`<button type="button" class="pm-dt-btn" data-variant="link" @click=${() => this.selectAllMatching()}>${this.#t('selectAllMatching', { n: matching })}</button>` : nothing}
            <button type="button" class="pm-dt-btn" data-variant="link" @click=${() => this.clearSelection()}>${this.#t('clearSelection')}</button>` : nothing}
          ${this.#exportNote ? html`<span class="count" role="status" data-export-note>${this.#exportNote}</span>` : nothing}
          ${tools ? html`<button type="button" class="pm-dt-btn pm-dt-tools" aria-expanded=${this.#toolsOpen ? 'true' : 'false'} aria-controls="pm-dt-head"
            title=${this.#t('sortFilter')} @click=${() => { this.#toolsOpen = !this.#toolsOpen; this.requestUpdate(); }}>${ICON.filter}<span class="pm-dt-btn-label">${this.#t('sortFilter')}</span>${active ? html`<span class="pm-dt-count">${active}</span>` : nothing}</button>` : nothing}
          ${this.columnPicker ? html`<button type="button" class="pm-dt-btn" popovertarget="col-picker" title=${this.#t('columns')}>${ICON.columns}<span class="pm-dt-btn-label">${this.#t('columns')}</span></button>` : nothing}
          ${this.exportable ? html`<button type="button" class="pm-dt-btn" title=${this.#t('exportCsv')} @click=${() => this.exportCsv(undefined, { selectedOnly: chosen > 0 })}>${ICON.download}<span class="pm-dt-btn-label">${this.#t('exportCsv')}</span></button>` : nothing}
        </div>
      </div>` : nothing}
      ${this.#busy && keys.length ? html`<div class="pm-dt-progress" role="progressbar" aria-label=${translate(this, 'Loading')}></div>` : nothing}
      ${this.#remote.error && !this.#busy ? html`<div class="pm-dt-alert" role="alert" part="error">${this.#t('loadError')}
        <button type="button" class="pm-dt-btn" @click=${() => this.#remote.retry()}>${this.#t('retry')}</button></div>` : nothing}
      <div class="pm-data-table-scroll pm-table-scroll" part="scroll" role="region" aria-label=${this.label ?? translate(this, 'Table')}
        style=${this.maxHeight ? `--pm-table-max-height:${this.maxHeight}` : nothing} @scroll=${this.#onScroll}>
        <table class="pm-table" role="grid" ?data-striped=${this.striped} data-hover ?data-fixed=${!!widths} aria-busy=${String(this.#busy)}
          aria-rowcount=${this.groupBy ? nothing : matching + headRows + (hasFilters ? 1 : 0)} aria-colcount=${span}
          aria-multiselectable=${this.selectable && this.selection !== 'single' ? 'true' : nothing}
          style=${tableStyle} @keydown=${this.#onGridKey} @focusin=${this.#onFocusIn}>
          ${this.label ? html`<caption class="pm-visually-hidden">${this.label}</caption>` : nothing}
          ${widths ? html`<colgroup>${widths.map((w) => html`<col style=${`inline-size:${w}px`} />`)}</colgroup>` : nothing}
          <thead id="pm-dt-head">
            ${grouped ? groupRow() : nothing}
            ${leafRow()}
            ${hasFilters ? html`<tr class="pm-dt-filters">${util.map((k) => { const p = this.#pinAttrs(k); return html`<td data-pin=${p.pin ?? nothing} style=${p.style || nothing}></td>`; })}
              ${cols.map((c) => { const p = this.#pinAttrs(c.key); return html`<td data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} data-label=${c.filter ? c.label : nothing}>${c.filter ? this.#filterControl(c) : nothing}</td>`; })}</tr>` : nothing}
          </thead>
          ${pinned.length ? html`<tbody class="pm-dt-pinned">${this.#keyed(pinned.map((r) => [this.#drawKey(r), this.#row(r, -1, -1, cols, spans, aria++)]))}</tbody>` : nothing}
          <tbody>
            ${this.#busy && !keys.length && !this.#settled
              ? Array.from({ length: Math.min(this.pageSize || 5, 8) }, () => html`<tr>${Array.from({ length: span }, () => html`<td><span class="pm-skeleton" style="display:block;block-size:0.9em;inline-size:70%"></span></td>`)}</tr>`)
              : pageItems.length
                ? this.#keyed(pageItems.map((it, idx) => it.type === 'group'
                    ? [`\u0000${it.value}`, this.#groupHeader(it, span, aggregates, summed)]
                    : [this.#drawKey(it.row), this.#row(it.row, rowIdx++, idx, cols, spans, aria++)]), this.#elementsFor)
                : html`<tr><td colspan=${span} class="pm-table-empty"><slot name="empty">${this.emptyText ?? this.strings.empty ?? translate(this, this.filter || Object.values(this.filters).some(Boolean) ? 'No results' : 'Nothing here')}</slot></td></tr>`}
          </tbody>
          ${aggregates.length ? html`<tfoot><tr>${util.map((k) => { const p = this.#pinAttrs(k); return html`<td data-pin=${p.pin ?? nothing} style=${p.style || nothing}></td>`; })}
            ${cols.map((c, i) => { const p = this.#pinAttrs(c.key); return html`<td data-align=${alignOf(c) ?? (c.aggregate ? 'end' : nothing)} data-label=${c.aggregate ? c.label : nothing} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing}>${c === ofPage && cols[0]?.aggregate ? `${total}: ` : nothing}${c.aggregate ? this.#aggregate(c, processed, this.#totals) : i === 0 ? total : nothing}</td>`; })}</tr></tfoot>` : nothing}
        </table>
      </div>
      ${this.pageSize && (totalItems > this.pageSize || this.pageSizes?.length) ? html`<div class="pm-data-table-bar" part="footer">
        <span class="count" aria-live="polite">${this.#t('range', { from: totalItems ? start + 1 : 0, to: Math.min(start + this.pageSize, totalItems), total: totalItems })}</span>
        <div class="pm-dt-bar-end">
          ${this.pageSizes?.length ? this.#choice('page-size', 'pm-dt-pagesize', translate(this, 'Rows per page'), String(this.pageSize),
            this.pageSizes.map((n) => ({ value: String(n), label: translate(this, '{n} / page', { n }) })),
            (x) => { this.pageSize = Number(x); this.#goTo(1); this.#changed(); },
            translate(this, '{n} / page', { n: this.pageSize })) : nothing}
          ${totalItems > this.pageSize ? html`<pm-pagination .page=${this.page} .pages=${Math.ceil(totalItems / this.pageSize)} label=${this.#t('pages', { label: this.label ?? translate(this, 'Table') })}
            @pm-change=${(e: CustomEvent<{ page: number }>) => { e.stopPropagation(); this.#goTo(e.detail.page); }}></pm-pagination>` : nothing}
        </div>
      </div>` : nothing}
      ${this.columnMenu ? this.#menu(cols) : nothing}
      ${this.columnPicker ? this.#picker(columns, cols.length) : nothing}
    </div>`;
  }
}

defineElement('pm-data-table', PmDataTable);

declare global {
  interface HTMLElementTagNameMap {
    'pm-data-table': PmDataTable;
  }
}
