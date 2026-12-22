import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues, type TemplateResult } from 'lit';
import { OuterScrollController, fitShortOverflow, markScrolling } from '../scrolling';
import { PmElement, defineElement } from '../base';
import { transitionSheet } from '../transition-sheet';
import checkboxCss from '../styles/checkbox';
import dataTableCss from '../styles/data-table';
import skeletonCss from '../styles/skeleton';
import tableCss from '../styles/table';
import badgeCss from '../styles/badge';
// --pm-chevron, which the filter and page-size selects draw (select.css owns it).
import chevronCss from '../styles/chevron';
import {
  SORT_ICON, alignOf, cellClassOf, cellContent, compare, nameCustomHeaders, watchTemplates, formatValue, headerContent, isNumeric, noWrap, parseArray, sortRows,
  type Row, type SortDirection, type SortState,
} from '../table-core';
import { ICON } from '../data-table/icons';
import { aggregateValue, groupItems, matchNumber, mergeSpans, queryParams, toCsv } from '../data-table/logic';
import { RemoteRequest, buildUrl, fetchJson, pick, type Loader } from '../remote';
import { DATA_TABLE_STRINGS, fillString, type DataTableStrings } from '../data-table/strings';
import type { DataTableColumn, DataTableItem as Item, DataTableQuery, DataTableResult, DataTableState } from '../data-table/types';
import './pagination';
import { ListPicker, type ListPickerConfig } from '../list-picker';
import listboxCss from '../styles/listbox';
import sheetCss from '../styles/sheet';
import { elementLocale } from '../locale';
import type { TransitionName } from '../transition';

export type { Row, SortState, SortDirection } from '../table-core';
export type { DataTableColumn, DataTableQuery, DataTableResult, DataTableState, DataTableStrings };
/** Server loader: `async (query, { signal }) => rows | { rows, total }` (or any shape, with `rows-path` / `total-path`). */
export type DataTableLoader = Loader<DataTableQuery, unknown>;
export { DATA_TABLE_STRINGS };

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
 * - **Use**: spreadsheet-style keyboard grid (arrows, Home/End, PageUp/Down, Enter/F2 to edit, Space to select),
 *   sticky header and footer, loading bar, labelled cards in narrow containers, every UI string replaceable.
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
 * loading and error (with Retry) states show. `reload()` fetches the current page again.
 *
 * Selection and export with `manual` (server pages): the table remembers the selected rows of each page it shows, so a
 * selection made over several pages is exported whole. It cannot export a selected key whose row it was never given
 * (a selection set from code): `pm-export` lists those keys, and the toolbar says how many the file leaves out. A row
 * without its `row-key` field is known by its position, which another page or new data gives to another row: such a
 * selection is dropped when `rows` is replaced. Give rows a key field to select across pages.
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
 * @fires pm-row-click - A row was clicked (with `row-clickable`).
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
  static override styles = [...PmElement.styles, transitionSheet, tableCss, badgeCss, checkboxCss, skeletonCss, chevronCss, listboxCss, sheetCss, dataTableCss, css`    :host { display: block; inline-size: 100%; min-inline-size: 0; }
    tr[data-clickable] { cursor: pointer; } .count { font-variant-numeric: tabular-nums; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    columns: { type: Array }, rows: { type: Array }, label: {}, rowKey: { attribute: 'row-key' }, stack: {},
    selectable: { type: Boolean }, selection: {}, selected: { attribute: false, noAccessor: true }, sorts: { attribute: false }, filter: {}, filters: { attribute: false },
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
   * Field that identifies a row (default "id"). A row without it is known by its position, and a selection made that
   * way is dropped when `rows` is replaced. With a row type, a field of it; `Row` (or `YourRow & Row`) takes any name.
   */
  declare rowKey: keyof R & string;
  /** Show row checkboxes (see `selection` for single or multiple). */
  declare selectable: boolean;
  /** `multiple` (default, checkboxes) or `single` (radio buttons). */
  declare selection?: 'single' | 'multiple' | undefined;
  #selected = new Set<string>();
  /** Selected row keys. */
  get selected(): Set<string> { return this.#selected; }
  // A selection that is taken away is an empty one, never a missing one: every reader here finds a Set. (A
  // framework that stops passing the prop may write undefined; the React wrapper did.)
  set selected(next: Set<string> | null | undefined) {
    const old = this.#selected;
    this.#selected = next instanceof Set ? next : new Set(next);
    this.requestUpdate('selected', old);
  }
  /** Sort levels, first wins. */
  declare sorts: SortState[];
  /** Global search text (matches any visible column, raw or formatted). */
  declare filter?: string | undefined;
  /** Column filters by key. */
  declare filters: Record<string, string>;
  /** Rows per page (0 = no paging). */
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
  declare emptyText?: string | undefined;
  /** Emit pm-row-click and show a pointer on rows. */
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
  /** The selected rows of pages shown before (with `manual`), by key: the selection and its export hold them. */
  #kept = new Map<string, R>();
  /** What the last export left out, said in the toolbar until the selection changes. */
  #exportNote = '';
  #remote = new RemoteRequest<DataTableQuery, { rows: R[]; total?: number | undefined }>(this, {
    debounce: () => this.debounce,
    run: async (query, ctx) => {
      const data = this.loader ? await this.loader(query, ctx) : await fetchJson(buildUrl(this.src!, queryParams(query), true), ctx.signal);
      const list = this.rowsPath ? pick(data, this.rowsPath) : Array.isArray(data) ? data : pick(data, 'rows') ?? pick(data, 'data') ?? pick(data, 'items');
      if (!Array.isArray(list)) throw new Error(`Expected rows${this.rowsPath ? ` at "${this.rowsPath}"` : ''} in the server response`);
      const total = Number(this.totalPath ? pick(data, this.totalPath) : Array.isArray(data) ? undefined : pick(data, 'total') ?? pick(data, 'count'));
      return { rows: list.map((item) => (this.mapRow ? this.mapRow(item) : item as R)), total: Number.isFinite(total) ? total : undefined };
    },
    done: ({ rows, total }, query) => {
      this.rows = rows;
      this.total = total;
      this.emit('pm-load', { query, rows, total });
    },
    failed: (error, query) => this.emit('pm-load-error', { query, error }),
  });
  #remoteLoaded = false;
  /** Rows (or "no results") have been shown once: later loads keep them in place instead of skeleton rows, so the
   * table does not change height with each keystroke of a search. */
  #settled = false;
  #wholeFrame = 0;
  /** Rows come from a server now, and what `manual` was before they did. */
  #served = false;
  #ownManual = false;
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
  #anchor?: number | undefined;
  #editing?: { key: string; col: string } | undefined;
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
    const base = (k === 'empty' ? this.emptyText : undefined) ?? this.strings[k] ?? translate(this, DATA_TABLE_STRINGS[k]);
    return fillString(base, v);
  }

  #key(row: R): string {
    const k = row[this.rowKey];
    return String(k ?? this.#index.get(row) ?? this.rows.indexOf(row));
  }
  #findRow(key: string) { return this.rows.find((row) => this.#key(row) === key); }
  #column(key: string | undefined) { return this.columns.find((c) => c.key === key); }
  #pinOf(c: DataTableColumn<R>) { const p = this.#pins.get(c.key); return p === undefined ? c.pin : p ?? undefined; }
  #visible(c: DataTableColumn<R>) { return this.#vis.get(c.key) ?? !c.hidden; }

  /** Visible columns in display order (start-pinned, then free, then end-pinned). */
  get visibleColumns(): DataTableColumn<R>[] {
    return this.#display(this.#orderedColumns());
  }

  #display(columns: DataTableColumn<R>[]) {
    const visible = columns.filter((c) => this.#visible(c));
    const group = (pin?: 'start' | 'end') => visible.filter((c) => this.#pinOf(c) === pin);
    return [...group('start'), ...group(), ...group('end')];
  }

  #displayLocale: string | undefined;

  #text(c: DataTableColumn<R>, r: R) {
    const v = r[c.key];
    const f = formatValue(v, c, r, this.#displayLocale);
    return v == null ? '' : `${String(v)} ${typeof f === 'string' || typeof f === 'number' ? f : ''}`;
  }
  #match(c: DataTableColumn<R>, r: R, q: string) {
    if (c.filterFn) return c.filterFn(r, q);
    const v = r[c.key];
    if (c.filter === 'select') return String(v ?? '') === q;
    if (c.filter === 'number' || isNumeric(c)) return matchNumber(v, q);
    return this.#text(c, r).toLowerCase().includes(q.toLowerCase());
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
      if (c && value) out = out.filter((r) => this.#match(c, r, value));
    }
    const g = this.groupBy;
    return sortRows(out, this.sorts, this.columns, g ? (a, b) => compare(a[g], b[g], locale) : undefined, locale);
  }

  #items(rows: R[]): Item<R>[] { return groupItems(rows, this.groupBy, this.#collapsed); }

  get #pageCount() {
    if (!this.pageSize) return 1;
    const n = this.manual ? (this.total ?? this.rows.length) : this.#items(this.#mainRows(this.processedRows)).length;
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
  #changed() {
    this.requestUpdate();
    const s = this.state;
    if (this.persist) { try { localStorage.setItem(`pm-data-table:${this.persist}`, JSON.stringify(s)); } catch { /* storage full or blocked */ } }
    this.emit('pm-state-change', s);
  }

  #tplObserver?: MutationObserver | undefined;
  override connectedCallback() {
    super.connectedCallback();
    this.#tplObserver ??= watchTemplates(this);
    // Moved in the page (into a dialog, a tab…): Lit does not render again on reconnect, so watch the table's size
    // again (a request the move cut off is asked again by the remote controller).
    if (this.hasUpdated) {
      const table = this.renderRoot.querySelector('table');
      if (table && !this.#ro && typeof ResizeObserver !== 'undefined') { this.#ro = new ResizeObserver(() => this.#measure()); this.#ro.observe(table); }
      requestAnimationFrame(() => this.#measure());
    }
    if (this.persist) {
      try { const raw = localStorage.getItem(`pm-data-table:${this.persist}`); if (raw) this.state = JSON.parse(raw); } catch { /* ignore */ }
    }
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#ro?.disconnect(); this.#ro = undefined; this.#tplObserver?.disconnect(); this.#tplObserver = undefined; }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (this.#isRemote) { if (!this.#served) { this.#served = true; this.#ownManual = this.manual; } this.manual = true; }
    // The server is taken away (`src` or `loader` removed): the table sorts and pages the rows it has again, and
    // what the last request left (an error, a spinner) goes with it.
    else if (this.#served) { this.#served = this.#remoteLoaded = false; this.manual = this.#ownManual; this.#remote.cancel(); this.#remote.error = undefined; }
    if (!Array.isArray(this.columns)) this.columns = parseArray(this.columns);
    if (!Array.isArray(this.rows)) this.rows = parseArray(this.rows);
    if (!Array.isArray(this.pinnedRows)) this.pinnedRows = parseArray(this.pinnedRows);
    if (changed.has('rows')) {
      // Drop positional selections before indexing the replacement rows.
      let kept: Set<string> | undefined;
      for (const k of this.selected) if (this.#byPosition.has(k)) {
        this.#kept.delete(k);
        (kept ??= new Set(this.selected)).delete(k);
      }
      this.#index = new WeakMap();
      this.#byPosition.clear();
      this.rows.forEach((row, i) => {
        this.#index.set(row, i);
        if (row[this.rowKey] == null) this.#byPosition.add(String(i));
      });
      if (kept) this.#setSelected(kept);
      else if (this.manual) this.#keep();
    }
    if ((changed.has('filter') && changed.get('filter') !== undefined) || changed.has('filters') || changed.has('groupBy')) {
      if (this.hasUpdated) this.page = 1;
    }
    // Counting groups sorts and filters the entire data set. The first page is always valid.
    if (this.page > 1) this.page = Math.min(this.page, this.#pageCount);
    if (this.page < 1) this.page = 1;
  }

  /* ---------------- Sorting, filtering, paging ---------------- */

  #toggleSort(c: DataTableColumn<R>, add: boolean, force?: SortDirection | null) {
    const cur = this.sorts.find((s) => s.key === c.key)?.direction;
    const next = force !== undefined ? force ?? undefined : cur === 'asc' ? 'desc' : cur === 'desc' ? undefined : 'asc';
    const sorts = add ? this.sorts.filter((s) => s.key !== c.key) : [];
    if (next) {
      const i = add ? this.sorts.findIndex((s) => s.key === c.key) : -1;
      if (i >= 0) sorts.splice(i, 0, { key: c.key, direction: next }); else sorts.push({ key: c.key, direction: next });
    }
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
  #onSelect(k: string, i: number, keys: string[], e: MouseEvent | KeyboardEvent) {
    if (this.selection === 'single') { this.#setSelected(new Set([k])); this.#anchor = i; return; }
    const on = !this.selected.has(k);
    const n = new Set(this.selected);
    // A pinned row (i = -1) is not in the list a range runs over: it toggles alone and is no range's end.
    if (i < 0) { on ? n.add(k) : n.delete(k); this.#setSelected(n); return; }
    if (e.shiftKey && this.#anchor !== undefined) {
      const [a, b] = [Math.min(this.#anchor, i), Math.max(this.#anchor, i)];
      for (let j = a; j <= b; j++) on ? n.add(keys[j]!) : n.delete(keys[j]!);
    } else on ? n.add(k) : n.delete(k);
    this.#anchor = i;
    this.#setSelected(n);
  }
  /** Select every row that matches the current search and filters (all pages). */
  selectAllMatching() { this.#setSelected(new Set(this.processedRows.map((r) => this.#key(r)))); }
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
  #shift(c: DataTableColumn<R>, dir: -1 | 1) {
    const vis = this.visibleColumns;
    const i = vis.indexOf(c);
    const other = vis[i + dir];
    if (other && this.#pinOf(other) === this.#pinOf(c)) this.moveColumn(c.key, other.key, dir > 0);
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

  #startResize(e: PointerEvent, c: DataTableColumn<R>) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    const th = handle.closest('th')!;
    this.#freezeWidths();
    const startX = e.clientX;
    const startW = this.#widths.get(c.key) ?? th.getBoundingClientRect().width;
    const rtl = getComputedStyle(this).direction === 'rtl' ? -1 : 1;
    this.#resizing = true;
    handle.setPointerCapture(e.pointerId);
    // Pointer moves come faster than frames: draw the newest width once per frame.
    let frame = 0;
    let moved = false;
    const move = (ev: PointerEvent) => {
      moved = true;
      this.#widths.set(c.key, Math.max(c.minWidth ?? 56, Math.round(startW + (ev.clientX - startX) * rtl)));
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; this.requestUpdate(); });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      cancelAnimationFrame(frame);
      this.#resizing = false;
      if (!moved) return; // a click on the handle, not a resize
      this.emit('pm-column-resize', { key: c.key, width: this.#widths.get(c.key) });
      this.#changed();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  }
  #resizeKey(e: KeyboardEvent, c: DataTableColumn<R>) {
    const step = e.shiftKey ? 48 : 16;
    const rtl = getComputedStyle(this).direction === 'rtl' ? -1 : 1;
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
    const cells = [...this.renderRoot.querySelectorAll<HTMLElement>(`[data-col="${CSS.escape(c.key)}"]`)];
    this.#freezeWidths();
    const prev = this.#widths.get(c.key);
    this.#widths.set(c.key, 9999);
    this.requestUpdate();
    void this.updateComplete.then(() => {
      const w = Math.max(c.minWidth ?? 56, ...cells.filter((x) => x.isConnected).map((x) => Math.ceil(x.scrollWidth) + 2));
      this.#widths.set(c.key, Number.isFinite(w) ? Math.min(w, 640) : prev ?? 120);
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
    const a = anchor.getBoundingClientRect();
    const p = pop.getBoundingClientRect();
    let top = a.bottom + 4;
    if (top + p.height > innerHeight - 8) top = Math.max(8, a.top - p.height - 4);
    const left = Math.max(8, Math.min(a.right - p.width, innerWidth - p.width - 8));
    Object.assign(pop.style, { top: `${top}px`, left: `${left}px` });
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
  #menuKey = (e: KeyboardEvent) => {
    const items = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')];
    const i = items.indexOf(e.target as HTMLElement);
    const go = (j: number) => { e.preventDefault(); items[(j + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') (e.currentTarget as HTMLElement).hidePopover();
  };
  #menuAction(fn: () => void) {
    const pop = this.renderRoot.querySelector<HTMLElement>('#col-menu');
    const key = this.#menuCol;
    pop?.hidePopover();
    fn();
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`th[data-col="${CSS.escape(key ?? '')}"] .pm-dt-colmenu`)?.focus());
  }

  /* ---------------- Keyboard grid ---------------- */

  #rowsNav() { return [...this.renderRoot.querySelectorAll<HTMLTableRowElement>('tr[data-nav]')]; }
  #cellsOf(tr: Element) { return [...tr.querySelectorAll<HTMLElement>(':scope > td[data-c]:not([data-merged])')]; }
  #cellAt(rows: HTMLTableRowElement[], ri: number, c: number): HTMLElement | null {
    if (ri < 0 || ri >= rows.length) return null;
    for (let j = ri; j >= 0; j--) {
      const td = rows[j]!.querySelector<HTMLElement>(`:scope > td[data-c="${c}"]`);
      if (td && !td.hasAttribute('data-merged')) return td;
      if (!td) {
        // Covered by a colspan to the left.
        const cells = this.#cellsOf(rows[j]!).filter((x) => Number(x.dataset['c']) <= c);
        if (cells.length) return cells[cells.length - 1]!;
      }
    }
    return null;
  }
  #focusCell(td: HTMLElement | null | undefined) {
    if (!td) return;
    for (const x of this.renderRoot.querySelectorAll<HTMLElement>('td[data-c][tabindex="0"]')) if (x !== td) x.tabIndex = -1;
    td.tabIndex = 0;
    // Focus without the browser's own scroll (it scrolls every ancestor, the page too), then bring the cell into view
    // once; the scroll area's scroll-padding keeps it clear of the sticky header, pinned rows and frozen columns.
    td.focus({ preventScroll: true });
    td.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  #onGridKey = (e: KeyboardEvent) => {
    const origin = e.composedPath()[0] as HTMLElement;
    const td = origin.closest?.('td[data-c]') as HTMLElement | null;
    if (!td || !td.closest('tbody') || this.#editing) return;
    if (origin !== td) {
      if (e.key === 'Escape' || e.key === 'F2') { e.preventDefault(); td.focus(); }
      return;
    }
    const tr = td.parentElement as HTMLTableRowElement;
    const rows = this.#rowsNav();
    const ri = rows.indexOf(tr);
    const c = Number(td.dataset['c']);
    const cells = this.#cellsOf(tr);
    const ci = cells.indexOf(td);
    let target: HTMLElement | null | undefined;
    switch (e.key) {
      case 'ArrowRight': target = cells[ci + (getComputedStyle(this).direction === 'rtl' ? -1 : 1)]; break;
      case 'ArrowLeft': target = cells[ci + (getComputedStyle(this).direction === 'rtl' ? 1 : -1)]; break;
      case 'ArrowDown': target = this.#cellAt(rows, ri + (td as HTMLTableCellElement).rowSpan, c); break;
      case 'ArrowUp': target = this.#cellAt(rows, ri - 1, c); break;
      case 'PageDown': target = this.#cellAt(rows, Math.min(rows.length - 1, ri + 10), c); break;
      case 'PageUp': target = this.#cellAt(rows, Math.max(0, ri - 10), c); break;
      case 'Home': target = e.ctrlKey || e.metaKey ? this.#cellsOf(rows[0]!)[0] : cells[0]; break;
      case 'End': { const last = rows[rows.length - 1]!; const lc = this.#cellsOf(e.ctrlKey || e.metaKey ? last : tr); target = lc[lc.length - 1]; break; }
      case 'Enter':
      case 'F2': {
        e.preventDefault();
        const col = td.dataset['col'];
        const key = tr.dataset['key'];
        if (col && key && this.#canEdit(col, key)) { void this.#startEdit(key, col); return; }
        td.querySelector<HTMLElement>(FOCUSABLE)?.focus();
        return;
      }
      case ' ': {
        if (!this.selectable || !tr.dataset['key']) return;
        e.preventDefault();
        const keys = this.#pageKeys;
        this.#onSelect(tr.dataset['key'], keys.indexOf(tr.dataset['key']), keys, e);
        return;
      }
      default: return;
    }
    if (target) { e.preventDefault(); this.#focusCell(target); }
  };
  #pageKeys: string[] = [];

  /* ---------------- Editing ---------------- */

  #canEdit(col: string, key: string) {
    const c = this.#column(col);
    const r = this.#findRow(key);
    if (!c || !r || !c.editable) return false;
    return typeof c.editable === 'function' ? c.editable(r) : true;
  }
  #editOptions() {
    const c = this.#column(this.#editing?.col);
    return c ? this.#optionsOf((c.options ?? ['true', 'false']) as (string | { value: string; label: string })[]) : [];
  }
  #editValue() {
    const ed = this.#editing;
    const c = this.#column(ed?.col);
    const r = ed && this.#findRow(ed.key);
    return c && r ? String(r[c.key] ?? '') : '';
  }
  async #startEdit(key: string, col: string) {
    this.#editing = { key, col };
    this.requestUpdate();
    await this.updateComplete;
    const ed = this.renderRoot.querySelector<HTMLInputElement | HTMLButtonElement>('.pm-dt-editor');
    ed?.focus();
    if (ed instanceof HTMLInputElement) ed.select();
    else if (ed) this.#pickers.get('edit')?.show(ed);
  }
  /** Saves (or with `null` cancels) the cell being edited. `refocus`: Enter and Escape put focus back on the cell; a
   * blur does not (the person went somewhere else, and pulling focus and scroll back would undo that). */
  #commit(raw: string | null, refocus = true) {
    const ed = this.#editing;
    if (!ed) return;
    this.#editing = undefined;
    const c = this.#column(ed.col);
    const row = this.#findRow(ed.key);
    if (raw !== null && c && row) {
      const previous = row[c.key];
      const value: unknown = isNumeric(c) ? (raw === '' ? null : Number(raw)) : c.type === 'boolean' ? raw === 'true' : raw;
      if (value !== previous && !(typeof value === 'number' && Number.isNaN(value))) {
        const ok = this.emit('pm-cell-edit', { row, key: c.key, value, previous }, { cancelable: true });
        if (ok) (row as Row)[c.key] = value;
      }
    }
    if (refocus) this.#focusAfter = ed;
    this.requestUpdate();
  }

  /* ---------------- Export ---------------- */

  /** The rows an export holds: the filtered ones, or the selected ones the table has (see `pm-export`). */
  #exported(selectedOnly: boolean): R[] {
    if (!selectedOnly) return this.processedRows;
    if (this.manual) return this.#selectedRows();
    return this.processedRows.filter((r) => this.selected.has(this.#key(r)));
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
    const have = new Set(rows.map((r) => this.#key(r)));
    const missing = selectedOnly ? [...this.selected].filter((k) => !have.has(k)) : [];
    if (!this.emit('pm-export', { selectedOnly, keys: selectedOnly ? [...this.selected] : [], rows, missing })) return;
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

  #measure = () => {
    const table = this.renderRoot.querySelector<HTMLTableElement>('table.pm-table');
    if (!table) return;
    const th = (k: string) => table.querySelector<HTMLElement>(`thead th[data-col="${CSS.escape(k)}"]`);
    let acc = 0;
    this.#startKeys.forEach((k, i) => { table.style.setProperty(`--ps${i}`, `${Math.floor(acc)}px`); acc += th(k)?.getBoundingClientRect().width ?? 0; });
    const startW = acc;
    acc = 0;
    this.#endKeys.forEach((k, i) => { table.style.setProperty(`--pe${i}`, `${Math.floor(acc)}px`); acc += th(k)?.getBoundingClientRect().width ?? 0; });
    const endW = acc;
    // Offsets of columns that are no longer pinned.
    for (const [name, count] of [['--ps', this.#startKeys.length], ['--pe', this.#endKeys.length]] as const) for (let i = count; table.style.getPropertyValue(`${name}${i}`); i++) table.style.removeProperty(`${name}${i}`);
    for (const h of table.querySelectorAll<HTMLElement>('thead th[data-col] > .pm-dt-resizer')) h.setAttribute('aria-valuenow', String(Math.round(h.parentElement!.getBoundingClientRect().width)));
    // Whole pixels, rounded down: while a scroll runs the compositor places each sticky part on its own, and a
    // fractional offset (121.33px) rounds away from the header, opening a 1px line the rows show through. Rounded
    // down, neighbours overlap by under a pixel instead.
    // Header and pinned rows get whole-pixel heights. Text makes them fractional (76.33px), and while a scroll runs
    // the GPU draws the sticky header at a fractional offset: two opaque cells then each cover part of the pixel row
    // they share, and the rows beneath show through that seam as a 1px line.
    // Done in the next frame: changing the table's size inside the ResizeObserver callback is a resize loop (WebKit
    // reports it). The next measure finds the heights whole and changes nothing, so it settles.
    const stuck = [...table.querySelectorAll<HTMLElement>('thead > tr, tbody.pm-dt-pinned > tr')];
    // Also when a row was rounded before: its content may have changed since (density, an added column).
    if (stuck.some((tr) => tr.style.blockSize || tr.getBoundingClientRect().height % 1)) {
      cancelAnimationFrame(this.#wholeFrame);
      this.#wholeFrame = requestAnimationFrame(() => {
        for (const tr of stuck) tr.style.removeProperty('block-size');
        const natural = stuck.map((tr) => tr.getBoundingClientRect().height);
        stuck.forEach((tr, i) => { const h = natural[i]!; if (h % 1) tr.style.blockSize = `${Math.ceil(h)}px`; else if (!tr.getAttribute('style')) tr.removeAttribute('style'); });
      });
    }
    let top = table.tHead?.getBoundingClientRect().height ?? 0;
    for (const tr of table.querySelectorAll<HTMLElement>('tbody.pm-dt-pinned > tr')) { tr.style.setProperty('--_pin-top', `${Math.floor(top)}px`); top += tr.getBoundingClientRect().height; }
    // What stays in view over the rows (header, pinned rows, frozen columns): a cell brought into view by the keyboard
    // stops clear of it instead of under it.
    const area = table.parentElement as HTMLElement | null;
    fitShortOverflow(area);
    if (area) {
      area.style.scrollPaddingBlockStart = `${Math.round(top)}px`;
      area.style.scrollPaddingInlineStart = `${Math.round(startW)}px`;
      area.style.scrollPaddingInlineEnd = `${Math.round(endW)}px`;
    }
  };

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (this.#isRemote) {
      // Typing in search or filters waits for the debounce; everything else (sort, page, page size, source) loads now.
      const now = !this.#remoteLoaded || ['src', 'loader', 'sorts', 'page', 'pageSize'].some((k) => changed.has(k as keyof PmDataTable<R>));
      const typed = changed.has('filter') || changed.has('filters');
      if (now || typed) { this.#remoteLoaded = true; this.#remote.request(this.query, now); }
    }
    if (!this.#busy) this.#settled = true;
    this.#measure();
    nameCustomHeaders(this.renderRoot);
    const table = this.renderRoot.querySelector('table');
    if (table && !this.#ro && typeof ResizeObserver !== 'undefined') {
      this.#ro = new ResizeObserver(() => this.#measure());
      this.#ro.observe(table);
    }
    // Exactly one body cell is in the tab order (roving tabindex).
    const body = this.renderRoot.querySelectorAll<HTMLElement>('tbody td[data-c]:not([data-merged])');
    if (body.length && ![...body].some((x) => x.tabIndex === 0)) body[0]!.tabIndex = 0;
    if (this.#focusAfter) {
      const { key, col } = this.#focusAfter;
      this.#focusAfter = undefined;
      this.#focusCell(this.renderRoot.querySelector<HTMLElement>(`tr[data-key="${CSS.escape(key)}"] > td[data-col="${CSS.escape(col)}"]`));
    }
  }

  #onScroll = (e: Event) => {
    const el = e.currentTarget as HTMLElement;
    // Read the geometry before marking the area (marking restyles every row, and a read after it waits for that).
    const { scrollTop, clientHeight, scrollHeight } = el;
    markScrolling(e);
    // Only a vertical scroll near the end: a table that does not scroll vertically (no max-height) is always "at the
    // end", and a sideways scroll there must not ask for more rows.
    if (this.#busy || scrollHeight <= clientHeight + 1 || scrollTop + clientHeight < scrollHeight - 160) return;
    if (this.#endAt === this.rows.length) return;
    this.#endAt = this.rows.length;
    this.emit('pm-end-reached', { rows: this.rows.length });
  };

  /* ---------------- Render ---------------- */

  #pinAttrs(key: string): { pin?: 'start' | 'end' | undefined; style: string; edge: boolean } {
    const s = this.#startKeys.indexOf(key);
    if (s >= 0) return { pin: 'start', style: `inset-inline-start:var(--ps${s},0px);`, edge: s === this.#startKeys.length - 1 };
    const e = this.#endKeys.indexOf(key);
    if (e >= 0) return { pin: 'end', style: `inset-inline-end:var(--pe${e},0px);`, edge: e === this.#endKeys.length - 1 };
    return { style: '', edge: false };
  }

  /** Cards only: whether the sort and filter controls are shown (a button in the toolbar opens them). */
  #toolsOpen = false;

  /** Prismora's own lists for the table's choices (filters, rows per page, the cell editor), one per control. */
  #pickers = new Map<string, ListPicker>();
  #listFor(id: string, cfg: ListPickerConfig): ListPicker {
    let p = this.#pickers.get(id);
    if (!p) { p = new ListPicker(this, { ...cfg }); this.#pickers.set(id, p); }
    return p;
  }
  /** A select-like button that opens its picker. */
  #choice(p: ListPicker, cls: string, label: string, text: string) {
    const a = p.triggerAttrs();
    return html`<button type="button" class="pm-dt-input pm-dt-select ${cls}" role="combobox" aria-haspopup="listbox" aria-label=${label}
      aria-expanded=${a.expanded} aria-controls=${a.controls} aria-activedescendant=${a.active ?? nothing}
      @click=${(e: Event) => p.toggle(e.currentTarget as HTMLElement)}
      @keydown=${(e: KeyboardEvent) => { e.stopPropagation(); p.onKey(e, e.currentTarget as HTMLElement); }}><span class="pm-dt-select-text">${text}</span></button>${p.render()}`;
  }
  #optionsOf(list: (string | { value: string; label: string })[]) {
    return list.map((o) => (typeof o === 'string' ? { value: o, label: o } : { value: o.value, label: o.label }));
  }

  /** The choices of a select filter: the column's options, or the values in the rows (at most 200), after "All". */
  #filterOptions(key: string) {
    const c = this.#column(key);
    if (!c) return [];
    const opts = c.options ?? [...new Set(this.rows.map((r) => r[key]).filter((x) => x != null && x !== '').map(String))].sort((a, b) => compare(a, b, this.#displayLocale)).slice(0, 200);
    return [{ value: '', label: this.#t('all') }, ...this.#optionsOf(opts as (string | { value: string; label: string })[])];
  }

  #filterControl(c: DataTableColumn<R>) {
    const label = this.#t('filter', { label: c.label });
    const v = this.filters[c.key] ?? '';
    if (c.filter === 'select') {
      const key = c.key;
      const p = this.#listFor(`filter:${key}`, {
        options: () => this.#filterOptions(key), value: () => this.filters[key] ?? '', choose: (x) => this.#setFilter(key, x),
        label: () => this.#t('filter', { label: this.#column(key)?.label ?? key }),
        searchable: () => this.#filterOptions(key).length > 12,
      });
      return this.#choice(p, '', label, this.#filterOptions(key).find((o) => o.value === v)?.label ?? v);
    }
    return html`<input class="pm-dt-input" type="search" aria-label=${label} placeholder=${c.filter === 'number' || isNumeric(c) ? '>, <, a..b' : '…'}
      inputmode=${c.filter === 'number' || isNumeric(c) ? 'text' : nothing} .value=${v} @input=${(e: Event) => this.#setFilter(c.key, (e.target as HTMLInputElement).value)} />`;
  }

  #headerCell(c: DataTableColumn<R>, rowspan: number) {
    const dir = this.sorts.find((s) => s.key === c.key)?.direction;
    const level = this.sorts.length > 1 ? this.sorts.findIndex((s) => s.key === c.key) + 1 : 0;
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
        th.dataset['drop'] = (e.clientX - r.left > r.width / 2) !== (getComputedStyle(this).direction === 'rtl') ? 'after' : 'before';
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
    const item = (label: string, fn: () => void, opts: { disabled?: boolean | undefined; checked?: boolean } = {}) =>
      html`<button type="button" role="menuitem" class="pm-dt-menuitem" ?disabled=${opts.disabled} aria-current=${opts.checked ? 'true' : nothing} @click=${() => this.#menuAction(fn)}>${label}</button>`;
    const i = c ? vis.indexOf(c) : -1;
    const pin = c ? this.#pinOf(c) : undefined;
    const dir = c ? this.sorts.find((s) => s.key === c.key)?.direction : undefined;
    return html`<div id="col-menu" popover="auto" role="menu" class="pm-dt-pop" aria-label=${c ? this.#t('columnActions', { label: c.label }) : translate(this, 'Column actions')} @keydown=${this.#menuKey}>
      ${c ? html`
        ${c.sortable ? html`
          ${item(this.#t('sortAsc'), () => this.#toggleSort(c, false, 'asc'), { checked: dir === 'asc' })}
          ${item(this.#t('sortDesc'), () => this.#toggleSort(c, false, 'desc'), { checked: dir === 'desc' })}
          ${dir ? item(this.#t('clearSort'), () => this.#toggleSort(c, true, null)) : nothing}
          <hr />` : nothing}
        ${pin !== 'start' ? item(this.#t('pinStart'), () => this.pinColumn(c.key, 'start')) : nothing}
        ${pin !== 'end' ? item(this.#t('pinEnd'), () => this.pinColumn(c.key, 'end')) : nothing}
        ${pin ? item(this.#t('unpin'), () => this.pinColumn(c.key, null)) : nothing}
        <hr />
        ${item(this.#t('moveLeft'), () => this.#shift(c, -1), { disabled: i <= 0 || this.#pinOf(vis[i - 1]!) !== pin })}
        ${item(this.#t('moveRight'), () => this.#shift(c, 1), { disabled: i >= vis.length - 1 || this.#pinOf(vis[i + 1]!) !== pin })}
        ${this.groupBy === c.key ? item(this.#t('ungroup'), () => { this.groupBy = undefined; this.#changed(); }) : item(this.#t('groupBy'), () => { this.groupBy = c.key; this.#collapsed.clear(); this.#changed(); })}
        ${c.hideable !== false ? item(this.#t('hide'), () => this.setColumnVisible(c.key, false), { disabled: vis.length <= 1 }) : nothing}
      ` : nothing}
    </div>`;
  }

  #picker(columns: DataTableColumn<R>[], visible: number) {
    return html`<div id="col-picker" popover="auto" class="pm-dt-pop" role="dialog" aria-label=${this.#t('columns')}
      @toggle=${(e: ToggleEvent) => { if (e.newState === 'open') this.#place(e.currentTarget as HTMLElement, this.renderRoot.querySelector('[popovertarget="col-picker"]')!); }}>
      <fieldset class="pm-dt-picker"><legend class="pm-visually-hidden">${this.#t('columns')}</legend>
        ${columns.map((c) => html`<label class="pm-dt-check">
          <input type="checkbox" class="pm-checkbox" .checked=${this.#visible(c)} ?disabled=${c.hideable === false || (visible <= 1 && this.#visible(c))}
            @change=${(e: Event) => this.setColumnVisible(c.key, (e.target as HTMLInputElement).checked)} />${c.label}</label>`)}
      </fieldset>
      <button type="button" class="pm-dt-btn" @click=${() => this.resetColumns()}>${this.#t('resetColumns')}</button>
    </div>`;
  }

  #mergeSpans(cols: DataTableColumn<R>[], items: Item<R>[]) {
    return mergeSpans(cols, items, (row) => this.#expanded.has(this.#key(row)), this.#displayLocale);
  }

  #row(r: R, i: number, idx: number, cols: DataTableColumn<R>[], spans: Map<string, number[]>, keys: string[], ctx: { pinned?: boolean; aria: number }) {
    const k = this.#key(r);
    const on = this.selected.has(k);
    const open = this.#expanded.has(k);
    const single = this.selection === 'single';
    const out: TemplateResult[] = [];
    let skip = 0;
    let c0 = 0;
    const cells: unknown[] = [];
    if (this.selectable) {
      const p = this.#pinAttrs('__select');
      cells.push(html`<td class="pm-select-cell" data-c=${c0++} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} tabindex="-1"><label class="pm-dt-hit">
        <input type=${single ? 'radio' : 'checkbox'} class=${single ? 'pm-radio' : 'pm-checkbox'} name=${single ? 'pm-dt-row' : nothing} tabindex="-1"
          aria-label=${this.#t('selectRow')} .checked=${on} @click=${(e: MouseEvent) => { e.stopPropagation(); this.#onSelect(k, i, keys, e); }} /></label></td>`);
    }
    if (this.expandable) {
      const p = this.#pinAttrs('__expand');
      cells.push(html`<td class="pm-dt-expand-cell" data-c=${c0++} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} tabindex="-1">
        <button type="button" class="pm-dt-icon pm-dt-expand" tabindex="-1" aria-expanded=${String(open)} aria-label=${this.#t('expand')}
          @click=${(e: Event) => { e.stopPropagation(); this.toggleRow(k); }}>${ICON.chev}</button></td>`);
    }
    cols.forEach((c, ci) => {
      const p = this.#pinAttrs(c.key);
      const rs = spans.get(c.key)?.[idx] ?? 1;
      const merged = skip > 0 || rs === 0;
      const content = this.#editing?.key === k && this.#editing.col === c.key ? this.#editor(c, r) : cellContent(c, r, this.#displayLocale, this);
      let cs = 1;
      if (!merged && c.colSpan) cs = Math.max(1, Math.min(cols.length - ci, Math.floor(c.colSpan(r) || 1)));
      const editable = !!c.editable && (typeof c.editable !== 'function' || c.editable(r));
      cells.push(html`<td class=${cellClassOf(c, r) ?? nothing} data-c=${c0 + ci} data-col=${c.key} data-align=${alignOf(c) ?? nothing} ?data-nowrap=${noWrap(c)} data-label=${c.label} data-stack=${c.stack ?? nothing} data-pin=${p.pin ?? nothing}
        ?data-pin-edge=${p.edge} ?data-merged=${merged} ?data-editable=${editable} style=${p.style || nothing}
        rowspan=${rs > 1 ? rs : nothing} colspan=${cs > 1 ? cs : nothing} tabindex="-1"
        @dblclick=${editable ? () => void this.#startEdit(k, c.key) : nothing}>${content}</td>`);
      if (skip > 0) skip--;
      if (cs > 1) skip = cs - 1;
    });
    out.push(html`<tr data-nav data-key=${k} aria-rowindex=${ctx.aria} aria-selected=${this.selectable ? String(on) : nothing}
      ?data-pinned=${ctx.pinned} ?data-clickable=${this.rowClickable}
      @click=${(e: Event) => { if (this.rowClickable && !(e.target as Element).closest('input,button,a,select,textarea')) this.emit('pm-row-click', { row: r, key: k }); }}>${cells}</tr>`);
    if (this.expandable && open) {
      out.push(html`<tr class="pm-dt-detail"><td colspan=${cols.length + c0}><div class="pm-dt-detail-body">${this.renderDetail ? this.renderDetail(r) : nothing}</div></td></tr>`);
    }
    return out;
  }

  #editor(c: DataTableColumn<R>, r: R) {
    const v = r[c.key];
    const keydown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); this.#commit((e.target as HTMLInputElement).value); }
      else if (e.key === 'Escape') { e.preventDefault(); this.#commit(null); }
    };
    const blur = (e: FocusEvent) => this.#commit((e.target as HTMLInputElement).value, false);
    if (c.options || c.type === 'boolean') {
      // A list that opens with the editor: a choice saves it, Escape or leaving cancels.
      const p = this.#listFor('edit', {
        options: () => this.#editOptions(),
        value: () => this.#editValue(),
        choose: (x) => this.#commit(x),
        label: () => this.#column(this.#editing?.col)?.label ?? '',
        closed: (chosen) => { if (!chosen) this.#commit(null); },
      });
      const text = this.#editOptions().find((o) => o.value === String(v ?? ''))?.label ?? String(v ?? '');
      return this.#choice(p, 'pm-dt-editor', c.label, text);
    }
    const type = isNumeric(c) ? 'number' : c.type === 'date' ? 'date' : 'text';
    const val = c.type === 'date' && v ? new Date(v as string).toISOString().slice(0, 10) : String(v ?? '');
    return html`<input class="pm-dt-input pm-dt-editor" type=${type} step=${type === 'number' ? 'any' : nothing} aria-label=${c.label} .value=${val} @keydown=${keydown} @blur=${blur} />`;
  }

  #aggregate(c: DataTableColumn<R>, rows: R[]) {
    const v = aggregateValue(c, rows);
    if (v === undefined) return '';
    if (typeof c.aggregate === 'function') return v;
    if (c.aggregate === 'count') return new Intl.NumberFormat(this.#displayLocale).format(v as number);
    return formatValue(v, isNumeric(c) ? c : { ...c, type: 'number' }, rows[0]!, this.#displayLocale);
  }

  override render() {
    const columns = this.#orderedColumns();
    const cols = this.#display(columns);
    const util = [...(this.selectable ? ['__select'] : []), ...(this.expandable ? ['__expand'] : [])];
    this.#startKeys = [...util, ...cols.filter((c) => this.#pinOf(c) === 'start').map((c) => c.key)];
    this.#endKeys = cols.filter((c) => this.#pinOf(c) === 'end').map((c) => c.key).reverse();
    const span = util.length + cols.length;

    const processed = this.processedRows;
    const pinned = this.manual ? [] : this.pinnedRows.map((k) => this.#findRow(String(k))).filter((r): r is R => !!r);
    const main = this.#mainRows(processed);
    const items = this.#items(main);
    const paged = !this.manual && this.pageSize > 0;
    const start = paged ? (this.page - 1) * this.pageSize : 0;
    const pageItems = paged ? items.slice(start, start + this.pageSize) : items;
    const pageRows = pageItems.flatMap((it) => (it.type === 'row' ? [it.row] : []));
    const keys = pageRows.map((r) => this.#key(r));
    this.#pageKeys = keys;
    const selCount = keys.filter((k) => this.selected.has(k)).length;
    const allOn = keys.length > 0 && selCount === keys.length;
    const someOn = selCount > 0 && !allOn;
    const totalItems = this.manual ? (this.total ?? this.rows.length) : items.length;
    const matching = this.manual ? (this.total ?? this.rows.length) : processed.length;

    const grouped = cols.some((c) => c.group);
    const headRows = grouped ? 2 : 1;
    const hasFilters = cols.some((c) => c.filter);
    const hasFoot = cols.some((c) => c.aggregate);
    const spans = this.#mergeSpans(cols, pageItems);
    const fixed = this.#widths.size > 0;
    const widthOf = (k: string) => this.#widths.get(k) ?? (k === '__select' || k === '__expand' ? 44 : 160);
    const tableStyle = fixed ? `table-layout:fixed;inline-size:${[...util, ...cols.map((c) => c.key)].reduce((s, k) => s + widthOf(k), 0)}px;min-inline-size:100%` : '';

    const utilHead = (k: string, rowspan: number) => {
      const p = this.#pinAttrs(k);
      return k === '__select'
        ? html`<th class="pm-select-cell" scope="col" data-col="__select" data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} rowspan=${rowspan > 1 ? rowspan : nothing}>
            ${this.selection === 'single' ? html`<span class="pm-visually-hidden">${this.#t('selectRow')}</span>` : html`<label class="pm-dt-hit"><input type="checkbox" class="pm-checkbox" aria-label=${this.#t('selectAll')}
              .checked=${allOn} .indeterminate=${someOn} ?disabled=${!keys.length}
              @change=${() => { const n = new Set(this.selected); for (const k2 of keys) allOn ? n.delete(k2) : n.add(k2); this.#setSelected(n); }} /></label>`}</th>`
        : html`<th class="pm-dt-expand-cell" scope="col" data-col="__expand" data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} rowspan=${rowspan > 1 ? rowspan : nothing}><span class="pm-visually-hidden">${this.#t('expand')}</span></th>`;
    };

    // Header group row (merged header cells).
    const groupRow = () => {
      const cells: unknown[] = util.map((k) => utilHead(k, headRows));
      for (let i = 0; i < cols.length;) {
        const c = cols[i]!;
        if (!c.group) { cells.push(this.#headerCell(c, 2)); i++; continue; }
        let j = i + 1;
        while (j < cols.length && cols[j]!.group === c.group) j++;
        const allPinned = cols.slice(i, j).every((x) => this.#pinOf(x) === 'start');
        const p = allPinned ? this.#pinAttrs(c.key) : { style: '', pin: undefined, edge: false };
        cells.push(html`<th scope="colgroup" colspan=${j - i} class="pm-dt-group-head" data-pin=${p.pin ?? nothing} style=${p.style || nothing}>${c.group}</th>`);
        i = j;
      }
      return html`<tr>${cells}</tr>`;
    };
    const leafRow = () => html`<tr>${grouped ? nothing : util.map((k) => utilHead(k, 1))}${cols.filter((c) => !grouped || c.group).map((c) => this.#headerCell(c, 1))}</tr>`;

    // A narrow table (cards) keeps its sort and filters behind one button, so the rows come first.
    const tools = hasFilters || cols.some((c) => c.sortable);
    const active = Object.values(this.filters).filter((v) => v !== '' && v != null).length + this.sorts.length;
    const toolbar = this.searchable || this.columnPicker || this.exportable || tools || this.querySelector('[slot="toolbar"]') || this.selected.size > 0;
    let aria = headRows + (hasFilters ? 1 : 0) + 1 + start;
    let rowIdx = 0;

    return html`<div class="pm-data-table pm-table-wrap" part="base" data-stack=${this.stack ?? 'auto'} ?data-tools-open=${this.#toolsOpen}>
      ${toolbar ? html`<div class="pm-data-table-bar" part="toolbar" ?data-actions=${!!this.querySelector('[slot="toolbar"]')}>
        <div class="pm-dt-bar-start">
          ${this.searchable ? html`<label class="pm-dt-search">${ICON.search}<input class="pm-dt-input" type="search" placeholder=${this.#t('search')} aria-label=${this.#t('search')}
            .value=${this.filter ?? ''} @input=${(e: Event) => this.#setFilter(null, (e.target as HTMLInputElement).value)} /></label>` : nothing}
          <slot name="toolbar"></slot>
        </div>
        <div class="pm-dt-bar-end">
          ${this.selected.size ? html`<span class="count" aria-live="polite">${this.#t('selected', { n: this.selected.size })}</span>
            ${this.selection !== 'single' && allOn && !this.manual && matching > this.selected.size ? html`<button type="button" class="pm-dt-btn" data-variant="link" @click=${() => this.selectAllMatching()}>${this.#t('selectAllMatching', { n: matching })}</button>` : nothing}
            <button type="button" class="pm-dt-btn" data-variant="link" @click=${() => this.clearSelection()}>${this.#t('clearSelection')}</button>` : nothing}
          ${this.#exportNote ? html`<span class="count" role="status" data-export-note>${this.#exportNote}</span>` : nothing}
          ${tools ? html`<button type="button" class="pm-dt-btn pm-dt-tools" aria-expanded=${this.#toolsOpen ? 'true' : 'false'} aria-controls="pm-dt-head"
            title=${this.#t('sortFilter')} @click=${() => { this.#toolsOpen = !this.#toolsOpen; this.requestUpdate(); }}>${ICON.filter}<span class="pm-dt-btn-label">${this.#t('sortFilter')}</span>${active ? html`<span class="pm-dt-count">${active}</span>` : nothing}</button>` : nothing}
          ${this.columnPicker ? html`<button type="button" class="pm-dt-btn" popovertarget="col-picker" title=${this.#t('columns')}>${ICON.columns}<span class="pm-dt-btn-label">${this.#t('columns')}</span></button>` : nothing}
          ${this.exportable ? html`<button type="button" class="pm-dt-btn" title=${this.#t('exportCsv')} @click=${() => this.exportCsv(undefined, { selectedOnly: this.selected.size > 0 })}>${ICON.download}<span class="pm-dt-btn-label">${this.#t('exportCsv')}</span></button>` : nothing}
        </div>
      </div>` : nothing}
      ${this.#busy && pageRows.length ? html`<div class="pm-dt-progress" role="progressbar" aria-label=${translate(this, 'Loading')}></div>` : nothing}
      ${this.#remote.error && !this.#busy ? html`<div class="pm-dt-alert" role="alert" part="error">${this.#t('loadError')}
        <button type="button" class="pm-dt-btn" @click=${() => this.#remote.retry()}>${this.#t('retry')}</button></div>` : nothing}
      <div class="pm-data-table-scroll pm-table-scroll" part="scroll" role="region" aria-label=${this.label ?? translate(this, 'Table')}
        style=${this.maxHeight ? `--pm-table-max-height:${this.maxHeight}` : nothing} @scroll=${this.#onScroll}>
        <table class="pm-table" role="grid" ?data-striped=${this.striped} data-hover ?data-fixed=${fixed} aria-busy=${this.#busy ? 'true' : 'false'}
          aria-rowcount=${this.groupBy ? nothing : matching + headRows + (hasFilters ? 1 : 0)} aria-colcount=${span}
          aria-multiselectable=${this.selectable && this.selection !== 'single' ? 'true' : nothing}
          style=${tableStyle || nothing} @keydown=${this.#onGridKey}>
          ${this.label ? html`<caption class="pm-visually-hidden">${this.label}</caption>` : nothing}
          ${fixed ? html`<colgroup>${[...util, ...cols.map((c) => c.key)].map((k) => html`<col style=${`inline-size:${widthOf(k)}px`} />`)}</colgroup>` : nothing}
          <thead id="pm-dt-head">
            ${grouped ? groupRow() : nothing}
            ${leafRow()}
            ${hasFilters ? html`<tr class="pm-dt-filters">${util.map((k) => { const p = this.#pinAttrs(k); return html`<td data-pin=${p.pin ?? nothing} style=${p.style || nothing}></td>`; })}
              ${cols.map((c) => { const p = this.#pinAttrs(c.key); return html`<td data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing} data-label=${c.filter ? c.label : nothing}>${c.filter ? this.#filterControl(c) : nothing}</td>`; })}</tr>` : nothing}
          </thead>
          ${pinned.length ? html`<tbody class="pm-dt-pinned">${pinned.map((r) => this.#row(r, -1, -1, cols, new Map(), keys, { pinned: true, aria: aria++ }))}</tbody>` : nothing}
          <tbody>
            ${this.#busy && !pageRows.length && !this.#settled
              ? Array.from({ length: Math.min(this.pageSize || 5, 8) }, () => html`<tr>${Array.from({ length: span }, () => html`<td><span class="pm-skeleton" style="display:block;block-size:0.9em;inline-size:70%"></span></td>`)}</tr>`)
              : pageItems.length
                ? pageItems.map((it, idx) => {
                    if (it.type === 'group') {
                      const gc = this.#column(this.groupBy);
                      const shown = gc ? formatValue(it.first[gc.key], gc, it.first, this.#displayLocale) : it.value;
                      const open = !this.#collapsed.has(it.value);
                      return html`<tr class="pm-dt-group"><td colspan=${span}><div class="pm-dt-group-inner">
                        <button type="button" class="pm-dt-group-toggle" aria-expanded=${String(open)}
                          @click=${() => { open ? this.#collapsed.add(it.value) : this.#collapsed.delete(it.value); this.requestUpdate(); }}>${ICON.chev}
                          <span class="pm-dt-group-label">${gc?.label ?? this.groupBy}:</span> <strong>${shown === '' ? '—' : shown}</strong>
                          <span class="pm-dt-group-count">${it.count}</span></button>
                        ${cols.filter((c) => c.aggregate).map((c) => html`<span class="pm-dt-group-agg">${c.label}: <strong>${this.#aggregate(c, it.rows)}</strong></span>`)}
                      </div></td></tr>`;
                    }
                    return this.#row(it.row, rowIdx++, idx, cols, spans, keys, { aria: aria++ });
                  })
                : html`<tr><td colspan=${span} class="pm-table-empty"><slot name="empty">${this.#t('empty')}</slot></td></tr>`}
          </tbody>
          ${hasFoot ? html`<tfoot><tr>${util.map((k) => { const p = this.#pinAttrs(k); return html`<td data-pin=${p.pin ?? nothing} style=${p.style || nothing}></td>`; })}
            ${cols.map((c, i) => { const p = this.#pinAttrs(c.key); return html`<td data-align=${alignOf(c) ?? (c.aggregate ? 'end' : nothing)} data-label=${c.aggregate ? c.label : nothing} data-pin=${p.pin ?? nothing} ?data-pin-edge=${p.edge} style=${p.style || nothing}>${c.aggregate ? this.#aggregate(c, processed) : i === 0 ? this.#t('total') : nothing}</td>`; })}</tr></tfoot>` : nothing}
        </table>
      </div>
      ${this.pageSize && (totalItems > this.pageSize || this.pageSizes?.length) ? html`<div class="pm-data-table-bar" part="footer">
        <span class="count" aria-live="polite">${this.#t('range', { from: totalItems ? start + 1 : 0, to: Math.min(start + this.pageSize, totalItems), total: totalItems })}</span>
        <div class="pm-dt-bar-end">
          ${this.pageSizes?.length ? this.#choice(this.#listFor('page-size', {
            options: () => (this.pageSizes ?? []).map((n) => ({ value: String(n), label: `${n} / page` })),
            value: () => String(this.pageSize ?? ''),
            choose: (x) => { this.pageSize = Number(x); this.page = 1; this.emit('pm-page', { page: 1, pageSize: this.pageSize }); this.#changed(); },
            label: () => translate(this, 'Rows per page'),
          }), 'pm-dt-pagesize', translate(this, 'Rows per page'), translate(this, '{n} / page', { n: this.pageSize })) : nothing}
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
