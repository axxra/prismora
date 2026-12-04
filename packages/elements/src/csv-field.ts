/**
 * One CSV field (RFC 4180: quoted when it holds a quote, a comma or a line break, quotes doubled). A cell that a
 * spreadsheet would run as a formula (starting with `=`, `+`, `-`, `@`, tab or return) gets a leading apostrophe,
 * so exported user input cannot execute in Excel or Sheets. Numbers are left alone.
 * The one rule for `toCsv` in `utils/download` and for what `<pm-data-table>` exports.
 */
export function csvField(v: unknown): string {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
