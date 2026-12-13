/**
 * DOM-free data logic of `<pm-data-table>`: column filters, grouping, merged cells, aggregates and CSV.
 * Pure functions, so they are unit-tested without a browser and reusable server-side (e.g. the same CSV on export).
 */
import { csvField } from '../csv-field';
import { compare, type Row } from '../table-core';
import { isRecord } from '../utils/validate';
import type { DataTableColumn, DataTableItem, DataTableQuery, DataTableState } from './types';

const isText = (x: unknown) => typeof x === 'string';
const listOf = (v: unknown, item: (x: unknown) => boolean) => v === undefined || (Array.isArray(v) && v.every(item));
const mapOf = (v: unknown, value: (x: unknown) => boolean) => v === undefined || (isRecord(v) && Object.values(v).every(value));
/**
 * A view `persist` saved, as `state` takes it: each part that is there has its shape (an older view with fewer parts
 * still applies). Anything else in storage is left alone.
 */
export const isSavedView = (v: unknown): v is Partial<DataTableState> => isRecord(v)
  && listOf(v['sorts'], (s) => isRecord(s) && isText(s['key']) && (s['direction'] === 'asc' || s['direction'] === 'desc'))
  && mapOf(v['filters'], isText) && (v['filter'] === undefined || isText(v['filter'])) && listOf(v['hidden'], isText)
  && mapOf(v['pins'], (p) => p === 'start' || p === 'end' || p === null) && mapOf(v['widths'], (w) => typeof w === 'number')
  && listOf(v['order'], isText) && (v['groupBy'] === undefined || isText(v['groupBy'])) && (v['pageSize'] === undefined || typeof v['pageSize'] === 'number');

/**
 * Number filter. Accepts `>10`, `<=5`, `!=0`, `=3`, `3`, and ranges `10..20` (either end optional).
 * Anything else falls back to a case-insensitive text match.
 */
export function matchNumber(v: unknown, q: string): boolean {
  const n = typeof v === 'number' ? v : Number(v);
  const s = q.replace(/\s+/g, '');
  if (s.includes('..')) {
    const [a, b] = s.split('..');
    return Number.isFinite(n) && (!a || n >= Number(a)) && (!b || n <= Number(b));
  }
  const m = s.match(/^(>=|<=|!=|>|<|=)?(-?\d*\.?\d+)$/);
  if (!m) return String(v ?? '').toLowerCase().includes(q.toLowerCase());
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

/** Rows interleaved with group headers for `groupBy` (rows must already be sorted by it). Collapsed groups hide their rows. */
export function groupItems<R extends Row>(rows: R[], groupBy: string | undefined, collapsed: ReadonlySet<string> = new Set()): DataTableItem<R>[] {
  if (!groupBy) return rows.map((row) => ({ type: 'row', row }));
  const groups: Extract<DataTableItem<R>, { type: 'group' }>[] = [];
  for (const row of rows) {
    const v = String(row[groupBy] ?? '');
    const last = groups[groups.length - 1];
    if (last && last.value === v) { last.rows.push(row); last.count++; } else groups.push({ type: 'group', value: v, first: row, count: 1, rows: [row] });
  }
  const out: DataTableItem<R>[] = [];
  for (const grp of groups) {
    out.push(grp);
    if (!collapsed.has(grp.value)) for (const row of grp.rows) out.push({ type: 'row', row });
  }
  return out;
}

/**
 * Row spans for columns with `merge`: per column, `spans[i]` is the rowspan of item i (0 = covered by the cell above).
 * Runs stop at group headers and after rows for which `breakAfter(row)` is true (e.g. an expanded detail row).
 * Text is equal as the table's `locale` sorts it.
 */
export function mergeSpans<R extends Row>(cols: DataTableColumn<R>[], items: DataTableItem<R>[], breakAfter: (row: R) => boolean = () => false, locale?: string): Map<string, number[]> {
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
        if (next.type !== 'row' || (prev.type === 'row' && breakAfter(prev.row)) || !eq(it.row, next.row)) break;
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
  const nums = rows
    .map((r) => (c.sortValue ? c.sortValue(r) : r[c.key]))
    .filter((v) => v != null && v !== '')
    .map(Number)
    .filter(Number.isFinite);
  if (!nums.length) return undefined;
  const sum = () => nums.reduce((s, x) => s + x, 0);
  return a === 'sum' ? sum() : a === 'avg' ? sum() / nums.length : a === 'min' ? Math.min(...nums) : Math.max(...nums);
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
  const out: Record<string, string | number | undefined> = {
    q: q.filter.trim() || undefined,
    page: q.page,
    pageSize: q.pageSize || undefined,
    sort: q.sorts[0]?.key,
    order: q.sorts[0]?.direction,
    sorts: q.sorts.length > 1 ? q.sorts.map((s) => `${s.key}:${s.direction}`).join(',') : undefined,
  };
  for (const [k, v] of Object.entries(q.filters)) if (v?.trim()) out[`filter[${k}]`] = v.trim();
  return out;
}
