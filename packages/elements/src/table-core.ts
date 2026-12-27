import { dateFormat, isDay } from './local-date';
/**
 * Shared by <pm-table> (basic) and <pm-data-table> (advanced): column type, natural sorting and locale formatting.
 * Kept small and free of side effects so the basic table stays light.
 */
import { html, type LitElement } from 'lit';
import { guard } from 'lit/directives/guard.js';
import { say } from './announce';
import type { Tone } from './base';
import { cssValue } from './css-value';
import { byteSize } from './byte-size';
import { localeOf } from './locale';
import { msg } from './messages';
import { lineIcon } from './named-icon';
import { appUrl } from './safe-url';
import { trustedHtml } from './trusted-html';
import { EITHER, FALL, RISE } from './shapes';

export type Row = Record<string, unknown>;
export type SortDirection = 'asc' | 'desc';
export interface SortState { key: string; direction: SortDirection }
export type ColumnType = 'text' | 'number' | 'currency' | 'percent' | 'date' | 'datetime' | 'time' | 'boolean' | 'bytes' | 'badge';

export interface TableColumn<R extends Row = Row> {
  key: string;
  label: string;
  sortable?: boolean | undefined;
  align?: 'start' | 'center' | 'end' | undefined;
  /** CSS width (e.g. "12rem"). */
  width?: string | undefined;
  /** Formats values with Intl for the table's `locale` (numbers, dates and times never wrap; numbers align end). */
  type?: ColumnType | undefined;
  /** `type: 'badge'`: tone per value, e.g. `{ "Paid": "success", "Overdue": "danger" }` (others are neutral). */
  tones?: Record<string, Tone> | undefined;
  /** ISO 4217 code for `type: 'currency'` (default USD). */
  currency?: string | undefined;
  /**
   * Intl options merged into the type's formatter (JSON-friendly), e.g. `{ "maximumFractionDigits": 0 }` or
   * `{ "dateStyle": "long" }`. A `timeZone` moves moments; a day (`2026-12-03`) or a clock time (`09:30`) stays as it is.
   */
  formatOptions?: Intl.NumberFormatOptions & Intl.DateTimeFormatOptions | undefined;
  /** Text around the formatted value, e.g. prefix "~" or suffix " kg". */
  prefix?: string | undefined;
  suffix?: string | undefined;
  /** Custom display value (text is escaped). Runs instead of `type` formatting. */
  format?: ((value: unknown, row: R) => unknown) | undefined;
  /** Custom sort value. */
  sortValue?: ((row: R) => unknown) | undefined;
  /** Cell content: text (escaped), a DOM node or a Lit template. Wins over templates and formatting. */
  render?: ((row: R) => unknown) | undefined;
  /** Header content: text, a DOM node or a Lit template (default: `label`, which stays the accessible/CSV name). */
  renderHeader?: ((col: TableColumn<R>) => unknown) | undefined;
  /** Extra classes on the column's cells (string, or per row). */
  cellClass?: string | ((row: R) => string | undefined);
  /** Extra classes on the header cell. */
  headerClass?: string | undefined;
  /** Wrap long text (default: text wraps; numbers, dates, times and booleans don't). */
  wrap?: boolean | undefined;
  /**
   * On narrow screens, where a row is a card: `'title'` shows the cell as the card's heading (no label, full width),
   * `'hide'` leaves it out. Default: a labelled line.
   */
  stack?: 'title' | 'hide' | undefined;
}

// One collator per locale given: building one is slow, and a sort compares thousands of times.
const collators = new Map<string | undefined, Intl.Collator>();
const empty = (v: unknown) => v == null || v === '' || (typeof v === 'number' && !Number.isFinite(v));
/** Natural, case-insensitive compare in the table's `locale` (default: the browser's); empty values sort last. */
export function compare(a: unknown, b: unknown, locale?: string): number {
  if (empty(a)) return empty(b) ? 0 : 1;
  if (empty(b)) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if ((typeof a === 'number' || typeof a === 'bigint') && (typeof b === 'number' || typeof b === 'bigint')) return a < b ? -1 : a > b ? 1 : 0;
  if ((a instanceof Date && b instanceof Date) || (typeof a === 'boolean' && typeof b === 'boolean')) return Number(a) - Number(b);
  let c = collators.get(locale);
  if (!c) collators.set(locale, c = new Intl.Collator(localeOf(locale), { numeric: true, sensitivity: 'base' }));
  return c.compare(String(a), String(b));
}

/**
 * What the rows of a column are put in order by. A database sends decimals as text ("-1.25", "1e3") and moments too: they
 * count as what the column says they are. Text that is none of these stays text. A whole number longer than a `number` can
 * hold (the id of an order) counts to its last digit.
 */
function orderOf<R extends Row>(key: string, c?: TableColumn<R>): (row: R) => unknown {
  const get = c?.sortValue ?? ((row: R) => row[key]);
  const read = c?.type === 'date' || c?.type === 'datetime' ? Date.parse : c && isNumeric(c) ? (text: string) => (/^-?\d{16,}$/.test(text) ? BigInt(text) : Number(text)) : undefined;
  return read ? (row) => {
    const value = get(row);
    const n = value instanceof Date ? +value : typeof value === 'string' && value.trim() ? read(value) : NaN;
    return Number.isNaN(n) && !(value instanceof Date) ? value : n;
  } : get;
}

/** The group of a row: the text of its value, as it is. "Core" and "core" sort alike and are two groups. */
export const groupOf = (row: Row, key: string): string => String(row[key] ?? '');

/**
 * Sort rows by several keys (stable), text in the order of `locale`. With `group` the rows of a group stand together, and
 * the groups in the order of that column: up, or as it is sorted.
 */
export function sortRows<R extends Row>(rows: R[], sorts: SortState[], columns: TableColumn<R>[], locale?: string, group?: string): R[] {
  const levels: SortState[] = group ? [sorts.find((s) => s.key === group) ?? { key: group, direction: 'asc' }, ...sorts] : sorts;
  if (!levels.length) return rows;
  const readers = levels.map((s) => orderOf(s.key, columns.find((c) => c.key === s.key)));
  // Read once for each row: a sort compares each of them many times.
  return rows.map((row) => ({ row, by: readers.map((read) => read(row)), group: group ? groupOf(row, group) : '' })).sort((a, b) => {
    for (let i = 0; i < levels.length; i++) {
      const d = compare(a.by[i], b.by[i], locale);
      if (d) return levels[i]?.direction === 'desc' ? -d : d;
      if (a.group !== b.group) return a.group < b.group ? -1 : 1;
    }
    return 0;
  }).map(({ row }) => row);
}

/** What a column says of how its values look. */
type Look = Pick<TableColumn, 'key' | 'type' | 'currency' | 'formatOptions'>;
/** A formatter of `Intl`: of numbers, or of moments by their time. */
interface Format { format(value: number): string }
const formats = new Map<string, Format>();
/**
 * The formatter of a column: what its type looks like, with the column's own options. `Intl` refuses options that do not go
 * together, as `month` with the `dateStyle` of the type or two decimals at least with its one at most: then the column's
 * own count alone. What it refuses even so (a currency that is no code) is said once for each column, and the value is shown without it.
 * `utc`: for a day or a clock time, which is in no time zone. Read and written in UTC, none can move it.
 */
function fmt(given: string | undefined, type: ColumnType, col: Look, utc = false): Format {
  const own = col.formatOptions;
  const id = `${given}|${type}|${col.currency}|${utc}|${own ? JSON.stringify(own) : ''}`;
  let f = formats.get(id) ?? formats.get(`${id}|${col.key}`);
  if (!f) {
    let refused = '';
    const locale = localeOf(given);
    const moment = type === 'date' || type === 'datetime' || type === 'time';
    const base = type === 'currency' ? { style: type, currency: col.currency ?? 'USD' } : type === 'percent' ? { style: type } : {};
    const look = moment ? { dateStyle: type === 'time' ? undefined : 'medium', timeStyle: type === 'date' ? undefined : 'short' } : type === 'percent' ? { maximumFractionDigits: 1 } : {};
    const make = (options: object): Format => {
      const o = utc ? { ...options, timeZone: 'UTC' } : options;
      return moment ? dateFormat(locale, o) : new Intl.NumberFormat(locale, o);
    };
    for (const [i, options] of [{ ...base, ...look, ...own }, { ...base, ...own }, { ...base, ...look }].entries()) {
      try { f = make(options); break; }
      catch (e) { if (i === 1) { refused = `|${col.key}`; console.warn(`Prismora: column "${col.key}" is shown without its format. ${e}`); } }
    }
    formats.set(id + refused, f ??= make({}));
  }
  return f;
}
/** "09:30" or "09:30:15" as a Date in UTC (for `type: 'time'`). */
const timeOf = (v: string) => { const m = v.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m) return null; const [, h = 0, min = 0, s = 0] = m; const d = new Date(); d.setUTCHours(+h, +min, +s, 0); return d; };

function typed(value: unknown, col: Look, locale?: string): unknown {
  const t = col.type;
  if (t === 'date' || t === 'datetime' || t === 'time') {
    const clock = t === 'time' && typeof value === 'string' ? timeOf(value) : undefined;
    const d = value instanceof Date ? value : clock ?? new Date(typeof value === 'string' ? value : Number(value));
    return Number.isNaN(+d) ? String(value) : fmt(locale, t, col, !!clock || isDay(value)).format(+d);
  }
  if (t === 'number' || t === 'currency' || t === 'percent' || t === 'bytes') {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return String(value);
    return t === 'bytes' ? byteSize(n, localeOf(locale)) : fmt(locale, t, col).format(n);
  }
  if (t === 'boolean') return value ? '✓' : '—';
  if (Array.isArray(value)) return value.join(', ');
  if (value instanceof Date) return Number.isNaN(+value) ? String(value) : fmt(locale, 'date', col).format(+value);
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

/** Display value for a cell (no templates): `format`, else Intl by `type` (+ `formatOptions`), plus prefix/suffix. */
export function formatValue<R extends Row>(value: unknown, col: TableColumn<R>, row: R | undefined, locale?: string): unknown {
  if (col.format && row) return col.format(value, row);
  if (value == null || value === '') return '';
  const v = typed(value, col, locale);
  return col.prefix || col.suffix ? `${col.prefix ?? ''}${String(v)}${col.suffix ?? ''}` : v;
}

/* ---------- Declarative templates: <template data-cell="key"> / <template data-header="key"> ---------- */

const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((x, k) => (x == null ? undefined : Object(x)[k]), o);
const URL_ATTRS = /^(href|src|action|formaction|xlink:href|data)$/i;
/** A drawing (`data:image/svg+xml`) is a document that can run script, but not where it is shown as a picture. */
const isPicture = (el: Element, url: string) => /^(?:img|image)$/i.test(el.localName) && /^\s*data:image\//i.test(url);
/** Replace the `{{field}}` placeholders in a text. */
const fill = (text: string, data: Record<string, unknown>, write = (value: string) => value) => text.replace(/\{\{\s*([\w.$-]+)\s*\}\}/g, (_, k: string) => { const v = get(data, k); return v == null ? '' : write(String(v)); });
/** What is in these is a program, a style sheet or text that HTML has no way to escape. */
const RAW = new Set(['script', 'style', 'noscript', 'iframe', 'noembed', 'noframes', 'xmp', 'plaintext']);

/** An attribute of a template with its values, or undefined when it has to go. */
function attributeOf(el: Element, { name, value }: Attr, data: Record<string, unknown>): string | undefined {
  if (name === 'srcdoc') return filledPage(value, data);
  // `style="{{look}}"` says that the field is a whole style.
  if (name === 'style' && !/^\s*\{\{[^{}]*\}\}\s*$/.test(value)) return fill(value, data, cssValue);
  const text = fill(value, data);
  return URL_ATTRS.test(name) && text.trim() && !isPicture(el, text) && !appUrl(text) ? undefined : text;
}
/** Fill the placeholders of a tree. `own` says whether an event handler without a placeholder may stay. */
function fillTree(root: Node, data: Record<string, unknown>, own: boolean): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n instanceof Text) { if (n.data.includes('{{')) n.data = fill(n.data, data); continue; }
    if (!(n instanceof Element)) continue;
    // A value is never part of a program: placeholders in a script stay as they are.
    if (RAW.has(n.localName)) for (let last = n.lastChild; last; last = last.lastChild) walker.currentNode = last;
    for (const a of n.localName === 'script' ? [] : [...n.attributes]) {
      const filled = a.value.includes('{{');
      const value = /^on/i.test(a.name) ? (filled || !own ? undefined : a.value) : filled ? attributeOf(n, a, data) : a.value;
      if (value === undefined) n.removeAttribute(a.name); else if (filled) n.setAttribute(a.name, value);
    }
    if (n instanceof HTMLTemplateElement) fillTree(n.content, data, own);
  }
}
/** A page in a `srcdoc` follows the same rules as the template around it, so it is read as a page before it is filled. */
function filledPage(html: string, data: Record<string, unknown>): string {
  const page = new DOMParser().parseFromString(trustedHtml(html), 'text/html');
  fillTree(page, data, true);
  return (page.doctype ? '<!doctype html>' : '') + page.documentElement.outerHTML;
}
/**
 * Clone a template and fill `{{field}}` placeholders in text and attributes with escaped values (never parsed as
 * HTML, also not in a `srcdoc`; a `<script>` and a `<style>` get none, and in a `style` a value stays one value).
 * Event-handler attributes and addresses that would run script are removed. Available fields: the row's fields (dotted
 * paths allowed), `value` (raw), `text` (formatted), `key`, `label`.
 */
function fillTemplate(tpl: HTMLTemplateElement, data: Record<string, unknown>): Node {
  const clone = tpl.content.cloneNode(true);
  fillTree(clone, data, false);
  return clone;
}
/**
 * What a template gives for a cell. It is made anew when it says something else, and stays when anything else in the table
 * changes: a button in it keeps the focus, a field what was typed in it.
 */
const filled = (tpl: HTMLTemplateElement, data: Record<string, unknown>) => guard([tpl, fill(tpl.innerHTML, data)], () => fillTemplate(tpl, data));
const tplOf = (host: Element | undefined, kind: 'cell' | 'header', key: string) =>
  host?.querySelector?.<HTMLTemplateElement>(`:scope > template[data-${kind}="${CSS.escape(key)}"]`) ?? null;

/**
 * Cell content, first match wins: `render(row)` → `<template data-cell="key">` → formatted value. `hosts` is called when
 * the application gives more than text (an element, a template): that can hold a state of its own.
 */
export function cellContent<R extends Row>(col: TableColumn<R>, row: R, locale?: string, host?: Element, hosts?: () => void): unknown {
  const given = (content: unknown) => { if (content && typeof content === 'object') hosts?.(); return content; };
  if (col.render) return given(col.render(row));
  const value = row[col.key];
  const text = given(formatValue(value, col, row, locale));
  const tpl = tplOf(host, 'cell', col.key);
  if (tpl) return given(filled(tpl, { ...row, value, text, key: col.key, label: col.label }));
  if (col.type === 'badge' && text !== '') {
    const tone = col.tones?.[String(value)] ?? 'neutral';
    return html`<span class="pm-badge" data-tone=${tone}>${text}</span>`;
  }
  return text;
}
/** Header content: `renderHeader(col)` → `<template data-header="key">` → label. */
export function headerContent<R extends Row>(col: TableColumn<R>, host?: Element): unknown {
  if (col.renderHeader) return col.renderHeader(col);
  const tpl = tplOf(host, 'header', col.key);
  return tpl ? filled(tpl, { key: col.key, label: col.label }) : col.label;
}
/** Classes for a cell. */
export const cellClassOf = <R extends Row>(col: TableColumn<R>, row: R) => (typeof col.cellClass === 'function' ? col.cellClass(row) : col.cellClass) || undefined;
/** Whether a column's text should stay on one line. */
export const noWrap = <R extends Row>(c: TableColumn<R>) => c.wrap === false || (c.wrap !== true && !!c.type && c.type !== 'text');

export const isNumeric = <R extends Row>(c: TableColumn<R>) => c.type === 'number' || c.type === 'currency' || c.type === 'percent' || c.type === 'bytes';
export const alignOf = <R extends Row>(c: TableColumn<R>) => c.align ?? (isNumeric(c) ? 'end' : undefined);

export const SORT_ICON = (dir?: SortDirection) => lineIcon(dir === 'asc' ? RISE : dir === 'desc' ? FALL : EITHER);

/** Re-render the host when `<template data-cell|data-header>` children are added or removed. */
export function watchTemplates(host: HTMLElement & { requestUpdate(): void }): MutationObserver | undefined {
  if (typeof MutationObserver === 'undefined') return undefined;
  const mo = new MutationObserver((list) => {
    if (list.some((m) => [...m.addedNodes, ...m.removedNodes].some((n) => n instanceof HTMLTemplateElement))) host.requestUpdate();
  });
  mo.observe(host, { childList: true });
  return mo;
}

/**
 * Custom header content keeps the visible text as the accessible name (WCAG 2.5.3); only headers with no readable
 * text (icons, symbols) are named by the column `label`. Call after render on elements marked `data-custom-head`.
 */
export function nameCustomHeaders(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>('[data-custom-head]')) {
    const readable = /[\p{L}\p{N}]/u.test(el.textContent ?? '');
    el.ariaLabel = readable ? null : el.dataset['customHead'] ?? null;
  }
}

/**
 * What a glance at the rows tells is said as well: that they are being fetched, that there are none, and when some
 * came how many (`count`). `said`: a live region of the table has told what came. Call it after render with what it gave
 * back the last time.
 */
export function tellRows(table: LitElement & { label?: string | undefined }, before: string | undefined, busy: boolean, count: number, said = false): string {
  const none = table.renderRoot.querySelector<HTMLSlotElement>('.pm-table-empty slot');
  const now = busy ? msg(table, 'Loading…') : (none?.assignedElements()[0] ?? none)?.textContent?.trim() ?? '';
  const words = now || (count ? msg(table, 'Results: {count}', { count }) : '');
  if (before !== undefined && now !== before && words && (busy || !said)) say(table, [table.label, words].filter(Boolean).join('. '));
  return now;
}
