/**
 * DOM-free data logic of `<pm-data-table>`: column filters, grouping, merged cells, aggregates and CSV.
 * Pure functions, so they are unit-tested without a browser and reusable server-side (e.g. the same CSV on export).
 */
import { byteSize } from '../byte-size';
import { csvField } from '../csv-field';
import { localDigits } from '../local-date';
import { groupOf, type Row } from '../table-core';
import type { DataTableColumn, DataTableItem, DataTableQuery } from './types';

/**
 * Number filter, in the form the table keeps it: `>10`, `<=5`, `!=0`, `=3`, `3`, and ranges `10..20` (either end optional)
 * of plain numbers. Two numbers are the same when `shows` gives the same for both: a cell with "1.1%" is found by 0.011.
 * Anything else falls back to a case-insensitive text match. The query is read once, for as many values as there are.
 * Two numbers further from each other than `apart` never show the same, so most need not be written out.
 */
export function numberTest(q: string, shows: (n: number) => unknown = (n) => n, apart = Infinity): (v: unknown) => boolean {
  const s = q.replace(/\s+/g, '');
  const range = s.includes('..');
  const m = /^(>=|<=|!=|>|<|=)?(-?\d*\.?\d+(?:e[+-]?\d+)?)$/.exec(s);
  const text = q.toLowerCase();
  // An end that is left out is no limit.
  const ends = (range ? s.split('..') : [m?.[2]]).map((side) => (side ? { at: Number(side), as: shows(Number(side)) } : undefined));
  return (v) => {
    if (v == null || (typeof v === 'string' && !v.trim())) return false;
    if (!range && !m) return String(v).toLowerCase().includes(text);
    const n = Number(v);
    if (!Number.isFinite(n)) return false;
    const as = ends.some((end) => end && Math.abs(n - end.at) <= apart) ? shows(n) : undefined;
    /** How far the value is from the two ends of a range, or from the one number. */
    const [d, over] = ends.map((end) => (!end || end.as === as ? 0 : n - end.at));
    if (d === undefined) return false;
    if (range) return d >= 0 && (over ?? 0) <= 0;
    switch (m?.[1]) {
      case '>': return d > 0;
      case '<': return d < 0;
      case '>=': return d >= 0;
      case '<=': return d <= 0;
      case '!=': return d !== 0;
      default: return d === 0;
    }
  };
}

/**
 * How far from each other two numbers of a column can be and still show the same: two of its last digit at most (with
 * `trunc` -0.9 and 0.9 are both 0), which is a whole one with any count of decimals. `Infinity` where a digit is worth more
 * in a larger number ("1.2M"), or where no sign is written.
 */
export function apartOf({ type, formatOptions }: Pick<DataTableColumn, 'type' | 'formatOptions'>): number {
  if (type === 'bytes' || /"(?:nota|sign|style|roundingI|m..imumS)/.test(JSON.stringify(formatOptions) ?? '')) return Infinity;
  return type === 'percent' ? 0.02 : type === 'currency' || formatOptions ? 2 : 0.01;
}

/** What says how the numbers of a column are written. */
type Written = Pick<DataTableColumn, 'type' | 'currency' | 'prefix' | 'suffix'>;

/** The signs a language writes the numbers of a column with. In some, amounts have others: Austria "1.200,50 €", but "1 200,5". */
function signsOf(locale?: string, { type, currency = 'USD' }: Written = {}) {
  const signs: Partial<Record<string, string>> = {};
  const read = (options: Intl.NumberFormatOptions) => {
    for (const part of new Intl.NumberFormat(locale, { ...options, minimumFractionDigits: 1 }).formatToParts(-12345.6)) signs[part.type] = localDigits(part.value);
  };
  read({ style: 'percent' });
  if (type === 'currency') try { read({ style: type, currency }); } catch { /* no currency: the cells show plain numbers */ }
  return signs;
}

/** What stands beside a number, as it compares: "Kr." and "kr" are one. */
const bare = (text: unknown) => localDigits(String(text ?? '')).replace(/[\s.]/g, '').toLowerCase();

/** What an amount of a currency can have beside it in this language: "US$", "$", "USD". */
const namesOf = (currency = 'USD', locale?: string) => (['symbol', 'narrowSymbol', 'code'] as const).map((currencyDisplay) => {
  try { return bare(new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay }).formatToParts(1).find(({ type }) => type === 'currency')?.value); } catch { return ''; }
});

/** How much one of a unit is in the data of a column: "%" a hundredth, "MB" a million. NaN for what is no unit of it. */
function unitOf(unit: string, { type, currency }: Written, locale?: string): number {
  if (type === 'percent' && unit === '%') return 0.01;
  if (type === 'currency' && (/^\p{L}{0,3}\p{Sc}$/u.test(unit) || namesOf(currency, locale).includes(unit))) return 1;
  if (type !== 'bytes') return NaN;
  // As the cells write it in this language, for one or for more of them, else by its first letter: "mb", "M", "MiB".
  const own = [0, 1, 2, 3, 4, 5].findIndex((i) => [1, 2, 5].some((n) => bare(byteSize(n * 1000 ** i, locale)).replace(/\d/g, '') === unit));
  const i = own < 0 && /^[kmgtp]?i?b?$/.test(unit) ? 'bkmgtp'.indexOf(unit.charAt(0)) : own;
  return i < 0 ? NaN : 1000 ** i;
}

/** Whether a number filter is in the form the table keeps. */
export const isPlainQuery = (query: string): boolean => query.split('..').every((side) => /^(?:[<>]=?|!?=)?(?:-?\d*\.?\d+(?:e[+-]?\d+)?)?$/.test(side));

/**
 * What a person types in the number filter of a column, in the form the table keeps: plain numbers in the unit of the
 * data, whatever language the page has. "20 %..30 %" is `0.2..0.3`, "$1,200.00" is `1200.00`, "> 1 MB" is `>1000000`.
 * One unit counts for both ends of a range. What cannot be read as numbers stays as it was typed.
 */
export function numberQuery(typed: string, locale?: string, column: Written = {}): string {
  const { group = '', decimal = '.', minusSign = '-', percentSign = '%' } = signsOf(locale, column);
  // The sign of thousands stands before three digits (in India before two and three), and never after a zero alone.
  const thousands = new RegExp(`^(\\D*[1-9]\\d{0,2})((?:[${group}'’]\\d{2,3})*[${group}'’]\\d{3})(?!\\d)`);
  const beside = [column.prefix, column.suffix].map((text) => localDigits(text ?? '').replace(/\s/g, ''));
  const sides = localDigits(typed).replace(/\s/g, '').split('..').map((side) => {
    const [, op = '', rest = ''] = /^([<>]=?|!?=)?(.*)$/.exec(side) ?? [];
    // A point or a comma that sets off no thousands is a decimal sign in every language; the point of a unit ("kr.") says nothing.
    const text = beside.reduce((left, own) => left.replace(own, ''), rest)
      .replace(thousands, (_, first: string, more: string) => first + more.replace(/\D/g, ''))
      .replace(decimal, '.').replace(/,(?=\d)/, '.').replace(minusSign, '-').replace(/−/, '-').replace(percentSign, '%').replace(/\.(?!\d)|(\p{L})\./gu, '$1');
    // Letters in the middle ("1e3", "5k5") are no unit.
    return { op, number: /\d[^\d.]+\d/.test(text) ? '?' : text.replace(/[^\d.-]/g, ''), unit: text.replace(/[\d.-]/g, '').toLowerCase() };
  });
  const shared = sides.map(({ unit }) => unit).find(Boolean) ?? '';
  const read = sides.map(({ op, number, unit }) => {
    const by = unit || shared ? unitOf(unit || shared, column, locale) : 1;
    return { op, by, number: number && by !== 1 ? String(+(Number(number) * by).toPrecision(15)) : number };
  });
  return read.every(({ by, number }) => by && Number.isFinite(Number(number))) ? read.map(({ op, number }) => op + number).join('..') : typed.trim();
}

/** A number filter as somebody on this page would type it: with the decimal sign of its language. */
export function queryText(query: string, locale?: string): string {
  const sides = query.split('..');
  if (!query.includes('.') || sides.some((side) => Number.isNaN(Number(side.replace(/^[<>!=]+/, ''))))) return query;
  const { decimal = '.' } = signsOf(locale);
  return sides.map((side) => side.replaceAll('.', decimal)).join('..');
}

/**
 * Rows under the headers of their groups for `groupBy`: each group once, where its first row stands, also when a server
 * sends its rows apart. Collapsed groups hide their rows.
 */
export function groupItems<R extends Row>(rows: R[], groupBy: string | undefined, collapsed: ReadonlySet<string> = new Set()): DataTableItem<R>[] {
  if (!groupBy) return rows.map((row) => ({ type: 'row', row }));
  const groups = new Map<string, Extract<DataTableItem<R>, { type: 'group' }>>();
  for (const row of rows) {
    const value = groupOf(row, groupBy);
    let group = groups.get(value);
    if (!group) groups.set(value, group = { type: 'group', value, first: row, count: 0, rows: [] });
    group.count = group.rows.push(row);
  }
  const out: DataTableItem<R>[] = [];
  for (const group of groups.values()) {
    out.push(group);
    if (!collapsed.has(group.value)) for (const row of group.rows) out.push({ type: 'row', row });
  }
  return out;
}

/** Whether two cells hold the same: the same text, number, moment or list, or nothing. "Müller" and "Muller" only sort alike. */
const same = (a: unknown, b: unknown): boolean => Object.is(a ?? '', b ?? '')
  || (a instanceof Date && b instanceof Date && +a === +b)
  || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => Object.is(x, b[i])));

/**
 * Row spans for columns with `merge`: per column, `spans[i]` is the rowspan of item i (0 = covered by the cell above).
 * Runs stop at group headers and between two rows for which `breakAfter(row, next)` is true (e.g. an expanded detail row).
 */
export function mergeSpans<R extends Row>(cols: DataTableColumn<R>[], items: DataTableItem<R>[], breakAfter: (row: R, next: R) => boolean = () => false): Map<string, number[]> {
  const spans = new Map<string, number[]>();
  for (const c of cols) {
    if (!c.merge) continue;
    const eq = typeof c.merge === 'function' ? c.merge : (a: R, b: R) => same(a[c.key], b[c.key]);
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

/**
 * Writes the moments of a column as every spreadsheet reads them: the day (`2026-12-02`), the time (`14:30:00`), or both
 * with a space between. As in the cells they are those of the reader's time zone, or of the column's own.
 */
function momentsOf<R extends Row>(c: DataTableColumn<R>): (date: Date) => string {
  const pair = '2-digit';
  // Swedish writes a moment in this form.
  const format = (timeZone?: string) => new Intl.DateTimeFormat('sv', { year: 'numeric', month: pair, day: pair, hour: pair, minute: pair, second: pair, hourCycle: 'h23', timeZone });
  let f: Intl.DateTimeFormat;
  try { f = format(c.formatOptions?.timeZone); } catch { f = format(); /* no time zone: the cells show the reader's */ }
  return (date) => {
    if (Number.isNaN(+date)) return String(date);
    const text = f.format(date);
    return c.type === 'date' ? text.slice(0, 10) : c.type === 'time' ? text.slice(11) : text;
  };
}

/** RFC 4180 CSV (CRLF line ends) with a header row of column labels; `exportValue` overrides a column's raw value. */
export function toCsv<R extends Row>(cols: DataTableColumn<R>[], rows: R[]): string {
  const readers = cols.map((c) => {
    const moment = momentsOf(c);
    return (row: R) => { const v = c.exportValue ? c.exportValue(row) : row[c.key]; return csvField(v instanceof Date ? moment(v) : v); };
  });
  return [cols.map((c) => csvField(c.label)), ...rows.map((row) => readers.map((read) => read(row)))].map((fields) => fields.join(',')).join('\r\n');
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
