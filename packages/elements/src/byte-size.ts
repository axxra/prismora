// The units `Intl` can write; petabyte, the sixth, is the largest.
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte', 'petabyte'];
// Making a format costs more than a hundred uses of it, and a column of sizes writes one for each row.
const formats = new Map<string, Intl.NumberFormat>();

/**
 * A size in bytes as text: `1536` → "1.5 kB". Decimal units (1000, not 1024), as file managers and the SI
 * show them; one decimal below 10 of a unit, none above; the number in `locale` (default: the browser's).
 * The one rule for `formatBytes` in `utils/format`, a table's `bytes` columns and `<pm-file-upload>`.
 */
export function byteSize(n: number, locale?: string): string {
  let i = 0;
  while (Math.abs(n) >= 1000 && i < 5) { n /= 1000; i++; }
  const maximumFractionDigits = i && Math.abs(n) < 10 ? 1 : 0;
  const id = `${locale} ${i} ${maximumFractionDigits}`;
  let format = formats.get(id);
  if (!format) formats.set(id, format = new Intl.NumberFormat(locale, { style: 'unit', unit: UNITS[i], unitDisplay: i ? 'short' : 'long', maximumFractionDigits }));
  return format.format(n);
}
