/** Unit tests for the DOM-free data logic behind <pm-data-table>. */
import { describe, expect, test } from 'bun:test';
import { aggregateValue, csvField, groupItems, matchNumber, mergeSpans, numberQuery, toCsv } from '../src/data-table/logic';
import { DATA_TABLE_STRINGS, fillString } from '../src/data-table/strings';
import type { DataTableColumn } from '../src/data-table/types';

type R = { id: number; team: string; name: string; seats: number | null };
const rows: R[] = [
  { id: 1, team: 'Core', name: 'Ada', seats: 3 },
  { id: 2, team: 'Core', name: 'Grace', seats: 25 },
  { id: 3, team: 'Web', name: 'Linus', seats: null },
  { id: 4, team: 'Web', name: 'Tim', seats: 120 },
];

describe('matchNumber', () => {
  test('local decimal separators, ranges, percent units and empty cells', () => {
    expect(matchNumber(1234.56, numberQuery('1.234,56', 'de-DE'))).toBe(true);
    expect(matchNumber(1234.56, numberQuery('1.230..1.250', 'de-DE'))).toBe(true);
    expect(matchNumber(0.25, numberQuery('>=25%', 'fr-FR', true))).toBe(true);
    expect(matchNumber(25, numberQuery('٢٥', 'ar-EG'))).toBe(true);
    for (const blank of ['', '  ', null, undefined, NaN]) expect(matchNumber(blank, '<1')).toBe(false);
  });

  test.each([
    [5, '>3', true], [5, '>5', false], [5, '>=5', true], [5, '<=4', false], [5, '!=5', false], [5, '=5', true], [5, '5', true],
    [5, '1..9', true], [5, '6..', false], [5, '..5', true], [-2, '<0', true], [2.5, '>2.4', true], [5, ' > 3 ', true],
  ])('%p %p → %p', (v, q, ok) => expect(matchNumber(v, q)).toBe(ok));
  test('non-numbers: comparisons fail, text falls back to contains', () => {
    expect(matchNumber(null, '>1')).toBe(false);
    expect(matchNumber('abc', '1..2')).toBe(false);
    expect(matchNumber('Order 42', 'order')).toBe(true);
  });
});

describe('groupItems', () => {
  test('no grouping: rows only', () => expect(groupItems(rows, undefined).every((i) => i.type === 'row')).toBe(true));
  test('headers with counts; collapsed groups hide rows', () => {
    const items = groupItems(rows, 'team', new Set(['Web']));
    expect(items.map((i) => (i.type === 'group' ? `G:${i.value}:${i.count}` : i.row.name))).toEqual(['G:Core:2', 'Ada', 'Grace', 'G:Web:2']);
  });
});

describe('mergeSpans', () => {
  const cols: DataTableColumn<R>[] = [{ key: 'team', label: 'Team', merge: true }, { key: 'name', label: 'Name' }];
  test('equal neighbours merge; unmerged columns are absent', () => {
    const spans = mergeSpans(cols, groupItems(rows, undefined));
    expect(spans.get('team')).toEqual([2, 0, 2, 0]);
    expect(spans.has('name')).toBe(false);
  });
  test('runs break at group headers and after expanded rows', () => {
    expect(mergeSpans(cols, groupItems(rows, 'team')).get('team')).toEqual([1, 2, 0, 1, 2, 0]);
    expect(mergeSpans(cols, groupItems(rows, undefined), (r) => r.id === 1).get('team')).toEqual([1, 1, 2, 0]);
  });
  test('custom equality', () => {
    const custom: DataTableColumn<R>[] = [{ key: 'team', label: 'Team', merge: () => true }];
    expect(mergeSpans(custom, groupItems(rows, undefined)).get('team')).toEqual([4, 0, 0, 0]);
  });
});

describe('aggregateValue', () => {
  const col = (aggregate: DataTableColumn<R>['aggregate']): DataTableColumn<R> => ({ key: 'seats', label: 'Seats', aggregate });
  test('large columns do not spread every value onto the call stack', () => {
    const many = Array<R>(250_000).fill(rows[0]!);
    many.push(rows[3]!);
    expect(aggregateValue(col('max'), many)).toBe(120);
    expect(aggregateValue(col('min'), many)).toBe(3);
  });
  test('built-ins skip empty values', () => {
    expect(aggregateValue(col('sum'), rows)).toBe(148);
    expect(aggregateValue(col('avg'), rows)).toBeCloseTo(148 / 3);
    expect(aggregateValue(col('min'), rows)).toBe(3);
    expect(aggregateValue(col('max'), rows)).toBe(120);
    expect(aggregateValue(col('count'), rows)).toBe(4);
  });
  test('nothing to summarise', () => {
    expect(aggregateValue(col(undefined), rows)).toBeUndefined();
    expect(aggregateValue(col('sum'), [])).toBeUndefined();
    expect(aggregateValue(col('count'), [])).toBe(0);
  });
  test('custom function and sortValue', () => {
    expect(aggregateValue(col((rs) => `${rs.length} rows`), rows)).toBe('4 rows');
    expect(aggregateValue({ key: 'name', label: 'N', aggregate: 'max', sortValue: (r) => r.name.length }, rows)).toBe(5);
  });
});

describe('CSV', () => {
  test('quotes, escapes and neutralises formulas', () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvField('-1')).toBe("'-1");
    expect(csvField(-1)).toBe('-1');
    // Anything but a number is guarded, not only text: a list is written as its items.
    expect(csvField(['=SUM(A1)'])).toBe("'=SUM(A1)");
    expect(csvField(null)).toBe('');
    expect(csvField(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
  });
  test('header row, exportValue, CRLF', () => {
    const cols: DataTableColumn<R>[] = [{ key: 'name', label: 'Name' }, { key: 'seats', label: 'Seats, total', exportValue: (r) => r.seats ?? 0 }];
    expect(toCsv(cols, rows.slice(2))).toBe('Name,"Seats, total"\r\nLinus,0\r\nTim,120');
  });
});

test('UI strings fill placeholders and leave unknown ones empty', () => {
  expect(fillString(DATA_TABLE_STRINGS.range, { from: 1, to: 10, total: 42 })).toBe('1–10 of 42');
  expect(fillString('{a}-{b}', { a: 1 })).toBe('1-');
});
