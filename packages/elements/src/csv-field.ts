/**
 * One CSV field (RFC 4180: quoted when it holds a quote, a separator or a line break, quotes doubled). Text stays text in
 * a spreadsheet: what it would run as a formula (a cell that starts with `=`, `+`, `-`, `@`, their full-width forms, tab
 * or return) gets a leading apostrophe. The same goes for what stands after a semicolon, a tab or a line break inside
 * the value, since a spreadsheet whose language separates cells by one of these starts a cell there. Numbers are left alone.
 * The one rule for `toCsv` in `utils/download` and for what `<pm-data-table>` exports.
 */
export function csvField(v: unknown): string {
  let s = v == null ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (typeof v !== 'number') s = s.replace(/([;\t\r\n]"*)(?=[=+\-@＝＋－＠])/g, "$1'").replace(/^(?=[=+\-@＝＋－＠\t\r])/, "'");
  return /[",;\t\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
