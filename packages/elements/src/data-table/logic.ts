/**
 * DOM-free data logic of `<pm-data-table>`: column filters, grouping, merged cells, aggregates and CSV.
 * Pure functions, so they are unit-tested without a browser and reusable server-side (e.g. the same CSV on export).
 */
import { csvField } from '../csv-field';
import { localDigits } from '../local-date';
import { compare, type Row } from '../table-core';
import type { DataTableColumn, DataTableItem, DataTableQuery } from './types';

/**
 * Number filter. Accepts `>10`, `<=5`, `!=0`, `=3`, `3`, and ranges `10..20` (either end optional).
 * Anything else falls back to a case-insensitive text match.
 */
export function matchNumber(v: unknown, q: string): boolean {
  if (v == null || (typeof v === 'string' && !v.trim())) return false;
  const n = Number(v);
  const s = q.replace(/\s+/g, '');
  if (s.includes('..')) {
    const [a, b] = s.split('..');
    return Number.isFinite(n) && (!a || n >= Number(a)) && (!b || n <= Number(b));
  }
  const m = s.match(/^(>=|<=|!=|>|<|=)?(-?\d*\.?\d+)$/);
  if (!m) return String(v).toLowerCase().includes(q.toLowerCase());
  if (!Number.isFinite(n)) return false;
  const x = Number(m[2]);
  switch (m[1]) {
    case '>': return n > x;
    case '<': return n < x;
    case '>=': return n >= x;
    case '<=': return n <= x;
    case '!=': return n !== x;
    default: return n === x;
  }
}

/** Normalize a query once per filter, independent of how many rows it matches. */
export function numberQuery(q: string, locale?: string, percent = false) {
  const fmt = new Intl.NumberFormat(locale, { style: percent ? 'percent' : 'decimal', minimumFractionDigits: 1 });
  const symbols = fmt.formatToParts(-12345.6);
  let text = localDigits(q);
  for (const { type, value } of symbols) {
    if (type === 'group') text = text.split('..').map(side => side.replaceAll(value, '')).join('..');
    if (type === 'decimal') text = text.replaceAll(value, '.');
    if (type === 'minusSign') text = text.replaceAll(value, '-');
    if (type === 'percentSign') text = text.replaceAll(value, '%');
  }
  return percent ? text.replace(/(-?(?:\d*\.)?\d+)\s*%/g, (_, n) => String(Number(n) / 100)) : text;
}

/** Rows interleaved with group headers for `groupBy` (rows must already be sorted by it). Collapsed groups hide their rows. */
export function groupItems<R extends Row>(rows: R[], groupBy: string | undefined, collapsed: ReadonlySet<string> = new Set()): DataTableItem<R>[] {
  if (!groupBy) return rows.map((row) => ({ type: 'row', row }));
  const out: DataTableItem<R>[] = [];
  let group: Extract<DataTableItem<R>, { type: 'group' }> | undefined;
  let open = false;
  for (const row of rows) {
    const value = String(row[groupBy] ?? '');
    if (group?.value !== value) {
      group = { type: 'group', value, first: row, count: 0, rows: [] };
      out.push(group);
      open = !collapsed.has(value);
    }
    group.count = group.rows.push(row);
    if (open) out.push({ type: 'row', row });
  }
  return out;
}

/**
 * Row spans for columns with `merge`: per column, `spans[i]` is the rowspan of item i (0 = covered by the cell above).
 * Runs stop at group headers and between two rows for which `breakAfter(row, next)` is true (e.g. an expanded detail row).
 * Text is equal as the table's `locale` sorts it.
 */
export function mergeSpans<R extends Row>(cols: DataTableColumn<R>[], items: DataTableItem<R>[], breakAfter: (row: R, next: R) => boolean = () => false, locale?: string): Map<string, number[]> {
  const spans = new Map<string, number[]>();
  for (const c of cols) {
    if (!c.merge) continue;
    const eq = typeof c.merge === 'function' ? c.merge : (a: R, b: R) => compare(a[c.key], b[c.key], locale) === 0;
    const arr = new Array<number>(items.length).fill(1);
    for (let i = 0; i < items.length; i++) {
      const it = items[i]!;
      if (it.type !== 'row' || arr[i] === 0) continue;
      let j = i + 1;
      while (j < items.length) {
        const next = items[j]!;
        const prev = items[j - 1]!;
        if (next.type !== 'row' || (prev.type === 'row' && breakAfter(prev.row, next.row)) || !eq(it.row, next.row)) break;
        arr[j] = 0;
        j++;
      }
      arr[i] = j - i;
    }
    spans.set(c.key, arr);
  }
  return spans;
}

/**
 * Raw footer/group summary for a column's `aggregate` (before formatting): a number for the built-ins, whatever a
 * custom function returns, or `undefined` when there is nothing to summarise.
 */
export function aggregateValue<R extends Row>(c: DataTableColumn<R>, rows: R[]): unknown {
  const a = c.aggregate;
  if (!a) return undefined;
  if (typeof a === 'function') return a(rows);
  if (a === 'count') return rows.length;
  // Blank cells are skipped (Number(null) and Number('') would otherwise count as 0).
  // A column can have more entries than the engine's argument limit for Math.min(...values).
  let n = 0;
  let total = a === 'min' ? Infinity : a === 'max' ? -Infinity : 0;
  for (const row of rows) {
    const raw = c.sortValue ? c.sortValue(row) : row[c.key];
    if (raw == null || raw === '') continue;
    const value = Number(raw);
    if (!Number.isFinite(value)) continue;
    n++;
    total = a === 'min' ? Math.min(total, value) : a === 'max' ? Math.max(total, value) : total + value;
  }
  return n ? a === 'avg' ? total / n : total : undefined;
}

// The field rule is shared with `toCsv` in `utils/download`; the name stays exported from here.
export { csvField };

/** RFC 4180 CSV (CRLF line ends) with a header row of column labels; `exportValue` overrides a column's raw value. */
export function toCsv<R extends Row>(cols: DataTableColumn<R>[], rows: R[]): string {
  return [
    cols.map((c) => csvField(c.label)).join(','),
    ...rows.map((r) => cols.map((c) => csvField(c.exportValue ? c.exportValue(r) : r[c.key])).join(',')),
  ].join('\r\n');
}

/**
 * URL parameters for a server request (`src`): `q`, `page`, `pageSize`, `sort` + `order` (first level),
 * `sorts` (`key:dir,key:dir` for all levels) and `filter[key]` per column filter. Empty values are omitted.
 * Use any of them as `{placeholders}` in the `src` template; the rest are appended as query parameters.
 */
export function queryParams(q: DataTableQuery): Record<string, string | number | undefined> {
  const first = q.sorts[0];
  const out: Record<string, string | number | undefined> = {
    q: q.filter.trim() || undefined,
    page: q.page,
    pageSize: q.pageSize || undefined,
    sort: first?.key,
    order: first?.direction,
    sorts: q.sorts.length > 1 ? q.sorts.map((s) => `${s.key}:${s.direction}`).join(',') : undefined,
  };
  for (const [k, v] of Object.entries(q.filters)) if (v?.trim()) out[`filter[${k}]`] = v.trim();
  return out;
}
