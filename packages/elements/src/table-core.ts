import { localDate } from './local-date';
/**
 * Shared by <pm-table> (basic) and <pm-data-table> (advanced): column type, natural sorting and locale formatting.
 * Kept small and free of side effects so the basic table stays light.
 */
import { html } from 'lit';
import type { Tone } from './base';
import { byteSize } from './byte-size';
import { localeOf } from './locale';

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
  /** Intl options merged into the type's formatter (JSON-friendly), e.g. `{ "maximumFractionDigits": 0 }` or `{ "dateStyle": "long" }`. */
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
  if ((a instanceof Date && b instanceof Date) || (typeof a === 'boolean' && typeof b === 'boolean')) return Number(a) - Number(b);
  let c = collators.get(locale);
  if (!c) collators.set(locale, c = new Intl.Collator(localeOf(locale), { numeric: true, sensitivity: 'base' }));
  return c.compare(String(a), String(b));
}

/** Sort rows by several keys (stable), text in the order of `locale`. */
export function sortRows<R extends Row>(rows: R[], sorts: SortState[], columns: TableColumn<R>[], first?: (a: R, b: R) => number, locale?: string): R[] {
  const getters = sorts.map((s) => {
    const c = columns.find((x) => x.key === s.key);
    return [c?.sortValue ?? ((r: R) => r[s.key]), s.direction === 'desc' ? -1 : 1] as const;
  });
  if (!getters.length && !first) return rows;
  return [...rows].sort((a, b) => {
    const f = first?.(a, b);
    if (f) return f;
    for (const [get, m] of getters) { const d = compare(get(a), get(b), locale); if (d) return d * m; }
    return 0;
  });
}

const fmtCache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();
function fmt(given: string | undefined, type: ColumnType, currency?: string, extra?: object) {
  const id = `${given}|${type}|${currency}|${extra ? JSON.stringify(extra) : ''}`;
  let f = fmtCache.get(id);
  if (!f) {
    const locale = localeOf(given);
    const o = extra ?? {};
    f = type === 'date' || type === 'datetime' || type === 'time'
      ? new Intl.DateTimeFormat(locale, { dateStyle: type === 'time' ? undefined : 'medium', timeStyle: type === 'date' ? undefined : 'short', ...o })
      : type === 'currency' ? new Intl.NumberFormat(locale, { style: 'currency', currency: currency ?? 'USD', ...o })
      : type === 'percent' ? new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1, ...o })
      : new Intl.NumberFormat(locale, o);
    fmtCache.set(id, f);
  }
  return f;
}
/** "09:30" or "09:30:15" as a Date today (for `type: 'time'`). */
const timeOf = (v: string) => { const m = v.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/); if (!m) return null; const d = new Date(); d.setHours(+m[1]!, +m[2]!, +(m[3] ?? 0), 0); return d; };

function typed(value: unknown, col: TableColumn<Row>, locale?: string): unknown {
  const t = col.type;
  const o = col.formatOptions;
  if (t === 'date' || t === 'datetime' || t === 'time') {
    const clock = t === 'time' && typeof value === 'string' ? timeOf(value) : undefined;
    const d = value instanceof Date ? value : clock ?? localDate(value as string | number);
    return Number.isNaN(d.getTime()) ? String(value) : (fmt(locale, t, undefined, o) as Intl.DateTimeFormat).format(d);
  }
  if (t === 'number' || t === 'currency' || t === 'percent' || t === 'bytes') {
    const n = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(n)) return String(value);
    return t === 'bytes' ? byteSize(n, localeOf(locale)) : (fmt(locale, t, col.currency, o) as Intl.NumberFormat).format(n);
  }
  if (t === 'boolean') return value ? '✓' : '—';
  if (Array.isArray(value)) return value.join(', ');
  if (value instanceof Date) return (fmt(locale, 'date', undefined, o) as Intl.DateTimeFormat).format(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return value;
}

/** Display value for a cell (no templates): `format`, else Intl by `type` (+ `formatOptions`), plus prefix/suffix. */
export function formatValue<R extends Row>(value: unknown, col: TableColumn<R>, row: R, locale?: string): unknown {
  if (col.format) return col.format(value, row);
  if (value == null || value === '') return '';
  const v = typed(value, col as TableColumn<Row>, locale);
  return col.prefix || col.suffix ? `${col.prefix ?? ''}${String(v)}${col.suffix ?? ''}` : v;
}

/* ---------- Declarative templates: <template data-cell="key"> / <template data-header="key"> ---------- */

const get = (o: unknown, path: string) => path.split('.').reduce<unknown>((x, k) => (x == null ? undefined : (x as Record<string, unknown>)[k]), o);
const URL_ATTRS = /^(href|src|action|formaction|xlink:href|srcdoc|poster|data)$/i;
/**
 * Clone a template and fill `{{field}}` placeholders in text and attributes with escaped values (never parsed as
 * HTML). Event-handler attributes and `javascript:` URLs are removed. Available fields: the row's fields (dotted
 * paths allowed), `value` (raw), `text` (formatted), `key`, `label`.
 */
function fillTemplate(tpl: HTMLTemplateElement, data: Record<string, unknown>): DocumentFragment {
  const frag = tpl.content.cloneNode(true) as DocumentFragment;
  const sub = (s: string) => s.replace(/\{\{\s*([\w.$-]+)\s*\}\}/g, (_, k: string) => { const v = get(data, k); return v == null ? '' : String(v); });
  const walker = document.createTreeWalker(frag, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) { const t = n as Text; if (t.data.includes('{{')) t.data = sub(t.data); continue; }
    const el = n as Element;
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name)) { el.removeAttribute(a.name); continue; }
      if (!a.value.includes('{{')) continue;
      const v = sub(a.value);
      if (URL_ATTRS.test(a.name) && /^\s*(javascript|vbscript|data:text\/html)/i.test(v.replace(/[\u0000-\u001f\s]/g, ''))) el.removeAttribute(a.name);
      else el.setAttribute(a.name, v);
    }
  }
  return frag;
}
const tplOf = (host: Element | undefined, kind: 'cell' | 'header', key: string) =>
  host?.querySelector?.<HTMLTemplateElement>(`:scope > template[data-${kind}="${CSS.escape(key)}"]`) ?? null;

/** Cell content, first match wins: `render(row)` → `<template data-cell="key">` → formatted value. */
export function cellContent<R extends Row>(col: TableColumn<R>, row: R, locale?: string, host?: Element): unknown {
  if (col.render) return col.render(row);
  const value = row[col.key];
  const text = formatValue(value, col, row, locale);
  const tpl = tplOf(host, 'cell', col.key);
  if (tpl) return fillTemplate(tpl, { ...row, value, text, key: col.key, label: col.label });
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
  return tpl ? fillTemplate(tpl, { key: col.key, label: col.label }) : col.label;
}
/** Classes for a cell. */
export const cellClassOf = <R extends Row>(col: TableColumn<R>, row: R) => (typeof col.cellClass === 'function' ? col.cellClass(row) : col.cellClass) || undefined;
/** Whether a column's text should stay on one line. */
export const noWrap = <R extends Row>(c: TableColumn<R>) => c.wrap === false || (c.wrap !== true && !!c.type && c.type !== 'text');

export const isNumeric = <R extends Row>(c: TableColumn<R>) => c.type === 'number' || c.type === 'currency' || c.type === 'percent' || c.type === 'bytes';
export const alignOf = <R extends Row>(c: TableColumn<R>) => c.align ?? (isNumeric(c) ? 'end' : undefined);

export const SORT_ICON = (dir?: SortDirection) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
  dir === 'asc' ? html`<path d="M12 19V5M6 11l6-6 6 6"/>` : dir === 'desc' ? html`<path d="M12 5v14M6 13l6 6 6-6"/>` : html`<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>`}</svg>`;

/** Accept JSON strings for array properties (attribute-style values passed as properties by some frameworks). */
export function parseArray<T>(v: unknown): T[] {
  if (Array.isArray(v)) return v as T[];
  if (typeof v === 'string') { try { const p = JSON.parse(v); return Array.isArray(p) ? p : []; } catch { return []; } }
  return [];
}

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
    if (readable) el.removeAttribute('aria-label'); else el.setAttribute('aria-label', el.dataset['customHead']!);
  }
}
