import { elementLocale } from '../locale';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement } from '../base';
import { defineShadow as defineElement } from '../register';
import { controlOf } from '../control-of';
import { beforePaint } from '../look';
import { OuterScrollController, fitShortOverflow, markScrolling } from '../scrolling';
import skeletonCss from '../styles/skeleton';
import tableCss from '../styles/table';
import badgeCss from '../styles/badge';
import toneCss from '../styles/tone';
import { SORT_ICON, alignOf, cellClassOf, cellContent, headerContent, nameCustomHeaders, tellRows, watchTemplates, noWrap, sortRows, type Row, type SortDirection, type SortState, type TableColumn } from '../table-core';
import { cssValue } from '../css-value';

export interface PmTableEvents<R extends Row = Row> {
  'pm-sort': { key: string; direction: SortDirection | undefined };
  'pm-row-click': { row: R; index: number };
}

/**
 * Basic table: columns and rows in, an accessible table out.
 *
 * Sortable columns (natural, locale-aware), Intl formatting by column `type`, sticky header, striped/hover rows,
 * loading skeleton, empty state, and labelled cards in narrow containers. About a third the size of
 * `<pm-data-table>`; use that for search, filters, selection, paging, pinned/resizable columns, grouping and
 * editing. For zero JS, style a plain `<table class="pm-table">`.
 *
 * With `row-clickable` a click on a row fires `pm-row-click`, and so does a button over the whole row that Tab
 * reaches, for the keyboard and for screen readers. Its name is the row's first cell, or the cell of the column with
 * `stack: 'title'`. Buttons, links and fields in a cell keep their own clicks.
 *
 * Cell content, first match wins: `render(row)` (text, DOM node or Lit template) → a light-DOM `<template
 * data-cell="key">` with `{{field}}` placeholders (values are escaped; also `{{value}}`, `{{text}}`) →
 * `format(value, row)` → Intl formatting by `type` (number, currency, percent, bytes, date, datetime, time, boolean)
 * with `formatOptions`, `prefix`/`suffix` → the plain value (arrays joined, objects as JSON). Headers:
 * `renderHeader(col)` → `<template data-header="key">` → `label` (always the accessible name). `cellClass`,
 * `headerClass` and `wrap` style columns.
 * @tag pm-table
 * @slot empty - Content when there are no rows.
 * @fires pm-sort - The sort order changed. `detail.direction` is not set when the sort was removed.
 * @fires pm-row-click - A row was clicked, or its button was pressed with the keyboard (with `row-clickable`).
 * @example <pm-table label="Plans" columns='[{"key":"name","label":"Plan","sortable":true},{"key":"price","label":"Price","type":"currency"}]' rows='[{"name":"Pro","price":12}]'></pm-table>
 */
export class PmTable<R extends Row = Row> extends PmElement<PmTableEvents<R>> {
  static override componentName = 'table';
  // Tables fill their container: the card layout uses a size container, which has no natural width of its own.
  static override styles = [...PmElement.styles, toneCss, badgeCss, tableCss, skeletonCss, css`    :host { display: block; inline-size: 100%; min-inline-size: 0; } tr[data-clickable] { position: relative; cursor: pointer; }
    .pm-table-open { position: absolute; inset: 0; padding: 0; border: 0; background: none; pointer-events: none; }`];
  static override properties: PropertyDeclarations = {
    columns: { type: Array }, rows: { type: Array }, label: {}, sort: { type: Object }, striped: { type: Boolean },
    loading: { type: Boolean, reflect: true }, emptyText: { attribute: 'empty-text' }, stack: {}, maxHeight: { attribute: 'max-height' },
    locale: {}, rowClickable: { type: Boolean, attribute: 'row-clickable' }, manual: { type: Boolean },
  };
  /** Column definitions: key, label, type, sorting, formatting and rendering. */
  declare columns: TableColumn<R>[];
  /** Row objects (or a JSON string). */
  declare rows: R[];
  /** Accessible name (caption). */
  declare label?: string | undefined;
  /** Current sort: `{ key, direction }`. */
  declare sort?: SortState | undefined;
  declare striped: boolean;
  declare loading: boolean;
  /** Shown when there are no rows. Say "No results" here when your own search or filter left none. */
  declare emptyText: string;
  /** Narrow containers (< 36rem): `auto` shows rows as labelled cards; `never` keeps a scrolling table. */
  declare stack?: 'auto' | 'never' | undefined;
  /** Scroll inside the table past this height (header stays visible), e.g. "24rem". */
  declare maxHeight?: string | undefined;
  /** BCP 47 locale for number/date formatting (default: the page's). */
  declare locale?: string | undefined;
  /** Rows are clickable and fire `pm-row-click`. */
  declare rowClickable: boolean;
  /** Rows are already sorted (server-side); just emit pm-sort. */
  declare manual: boolean;

  constructor() {
    super();
    // Its outer scroll is a controller the element keeps by registering it; nothing else reads it.
    new OuterScrollController(this);
    this.columns = []; this.rows = []; this.striped = false; this.loading = false; this.emptyText = 'Nothing here'; this.rowClickable = false; this.manual = false;
  }

  /** Rows in display order. */
  get sortedRows(): R[] { return this.manual || !this.sort ? this.rows : sortRows(this.rows, [this.sort], this.columns, elementLocale(this, this.locale)); }

  #toggle(c: TableColumn<R>) {
    const cur = this.sort?.key === c.key ? this.sort.direction : undefined;
    this.sort = cur === 'asc' ? { key: c.key, direction: 'desc' } : cur === 'desc' ? undefined : { key: c.key, direction: 'asc' };
    this.emit('pm-sort', this.sort ?? { key: c.key, direction: undefined });
  }

  /** A click on the row or on its own button. A control in a cell keeps its click. */
  #open(e: Event, row: R, index: number) {
    const control = controlOf(e, e.currentTarget);
    if (this.rowClickable && (!control || control.matches('.pm-table-open'))) this.emit('pm-row-click', { row, index });
  }

  #tplObserver?: MutationObserver | undefined;
  override connectedCallback() { super.connectedCallback(); this.#tplObserver ??= watchTemplates(this); }
  override disconnectedCallback() { super.disconnectedCallback(); this.#tplObserver?.disconnect(); this.#tplObserver = undefined; }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    nameCustomHeaders(this.renderRoot);
    this.#told = tellRows(this, this.#told, this.loading, this.rows.length);
    if (this.maxHeight) beforePaint(this, this.#fit);
  }
  #told?: string | undefined;
  #fit = () => fitShortOverflow(this.renderRoot.querySelector<HTMLElement>('[part="scroll"]'));

  override render() {
    const rows = this.sortedRows;
    const locale = elementLocale(this, this.locale);
    const n = this.columns.length;
    // The cell that names a clickable row holds its button: a `tr` is no control, and a click handler has no key.
    const named = this.rowClickable ? this.columns.find((c) => c.stack === 'title') ?? this.columns.find((c) => c.stack !== 'hide') : undefined;
    return html`<div class="pm-table-wrap" part="base" data-stack=${this.stack ?? 'auto'}>
      <div class="pm-table-scroll" part="scroll" tabindex="0" role="region" aria-label=${this.label ?? translate(this, 'Table')} style=${this.maxHeight ? `--pm-table-max-height:${cssValue(this.maxHeight)}` : nothing} @scroll=${markScrolling}>
        <table class="pm-table" ?data-striped=${this.striped} data-hover aria-busy=${this.loading ? 'true' : 'false'}>
          ${this.label ? html`<caption class="pm-visually-hidden">${this.label}</caption>` : nothing}
          <thead><tr>${this.columns.map((c) => {
            const dir = this.sort?.key === c.key ? this.sort.direction : undefined;
            const head = headerContent(c, this);
            const custom = head !== c.label;
            return html`<th scope="col" class=${c.headerClass ?? nothing} data-align=${alignOf(c) ?? nothing} style=${c.width ? `inline-size:${cssValue(c.width)}` : nothing}
              data-custom-head=${custom && !c.sortable ? c.label : nothing}
              aria-sort=${dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : c.sortable ? 'none' : nothing}>${c.sortable
                ? html`<button type="button" class="pm-sort" data-dir=${dir ?? nothing} data-custom-head=${custom ? c.label : nothing} @click=${() => this.#toggle(c)}>${head}${SORT_ICON(dir)}</button>`
                : head}</th>`;
          })}</tr></thead>
          <tbody>${this.loading && !rows.length
            ? Array.from({ length: 4 }, () => html`<tr>${Array.from({ length: n }, () => html`<td><span class="pm-skeleton" style="display:block;block-size:0.9em;inline-size:70%"></span></td>`)}</tr>`)
            : rows.length
              ? rows.map((r, i) => html`<tr ?data-clickable=${this.rowClickable}
                  @click=${(e: Event) => this.#open(e, r, i)}>
                  ${this.columns.map((c) => html`<td id=${c === named ? `row-${i}` : nothing} class=${cellClassOf(c, r) ?? nothing} data-align=${alignOf(c) ?? nothing} ?data-nowrap=${noWrap(c)} data-label=${c.label} data-stack=${c.stack ?? nothing}>${cellContent(c, r, locale, this)}${c === named
                    ? html`<button type="button" class="pm-table-open" aria-labelledby=${`row-${i}`}></button>` : nothing}</td>`)}</tr>`)
              : html`<tr><td colspan=${n || 1} class="pm-table-empty"><slot name="empty">${defaultMessage(this, 'empty-text', this.emptyText, 'Nothing here')}</slot></td></tr>`}</tbody>
        </table>
      </div>
    </div>`;
  }
}

defineElement('pm-table', PmTable);

declare global {
  interface HTMLElementTagNameMap {
    'pm-table': PmTable;
  }
}
