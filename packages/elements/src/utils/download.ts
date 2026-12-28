/** Save data as a file from the browser: CSV for spreadsheets, JSON, or any text or Blob. */
import { csvField } from '../csv-field';

export interface CsvColumn<T> {
  /** Key of the row, or a function that returns the cell. */
  key: keyof T | ((row: T) => unknown);
  /** Header text (default: the key). */
  label?: string | undefined;
}

/**
 * Rows as CSV text (RFC 4180: quotes doubled, CRLF line ends). Text opens as text in Excel, Sheets and LibreOffice, also
 * where they separate cells by a semicolon or a tab: what they would run as a formula (`=`, `+`, `-`, `@`, tab or return
 * at the start of a cell, or a sign after a semicolon, a tab or a line break in one) gets an apostrophe before it. Numbers
 * are left alone. A `Date` is written in UTC (`2026-01-02T03:04:05.000Z`); for the reader's day give a function as `key`: `(row) => localDay(row.due)`.
 */
export function toCsv<T extends object>(rows: readonly T[], columns?: (keyof T | CsvColumn<T>)[]): string {
  const isColumn = (c: keyof T | CsvColumn<T>): c is CsvColumn<T> => typeof c === 'object';
  const cols: { head: string; read: (row: T) => unknown }[] = columns
    ? columns.map((c) => {
      const { key, label }: CsvColumn<T> = isColumn(c) ? c : { key: c };
      return typeof key === 'function' ? { head: label ?? '', read: key } : { head: label ?? String(key), read: (row) => row[key] };
    })
    : Object.keys(rows[0] ?? {}).map((key) => ({ head: key, read: (row) => Reflect.get(row, key) }));
  // Objects and arrays are written as JSON; everything else follows the shared field rule.
  const cell = (v: unknown): string => csvField(v !== null && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v);
  const head = cols.map((c) => cell(c.head));
  const body = rows.map((row) => cols.map((c) => cell(c.read(row))).join(','));
  return [head.join(','), ...body].join('\r\n');
}

/** Save text or a Blob under `name`. Returns false where there is no document (on a server). */
export function downloadFile(name: string, content: string | Blob, type = 'text/plain;charset=utf-8'): boolean {
  if (typeof document === 'undefined') return false;
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.style.display = 'none';
  document.body.append(a);
  a.click();
  a.remove();
  // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
  // URL revoked before then fails the download with an InvalidStateError.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

/** Byte-order mark, written as a code so no editor can strip it from this file. */
const BOM = String.fromCharCode(0xfeff);

/**
 * Save rows, or CSV text made already, as a CSV file. A byte-order mark is added so Excel reads accents and
 * non-Latin text correctly.
 */
export function downloadCsv<T extends object>(name: string, rows: readonly T[] | string, columns?: (keyof T | CsvColumn<T>)[]): boolean {
  const text = typeof rows === 'string' ? rows : toCsv(rows, columns);
  return downloadFile(name.endsWith('.csv') ? name : `${name}.csv`, `${BOM}${text}`, 'text/csv;charset=utf-8');
}

/** Save a value as an indented JSON file. */
export function downloadJson(name: string, value: unknown): boolean {
  return downloadFile(name.endsWith('.json') ? name : `${name}.json`, JSON.stringify(value, null, 2), 'application/json');
}
