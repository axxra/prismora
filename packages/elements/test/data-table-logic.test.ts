/** Unit tests for the DOM-free data logic behind <pm-data-table>. */
import { describe, expect, spyOn, test } from 'bun:test';
import { aggregateValue, apartOf, csvField, groupItems, mergeSpans, numberQuery, numberTest, queryText, toCsv } from '../src/data-table/logic';
import { DATA_TABLE_STRINGS, fillString } from '../src/data-table/strings';
import type { DataTableColumn } from '../src/data-table/types';
import { type ColumnType, formatValue, type Row, type SortDirection, type SortState, sortRows } from '../src/table-core';

type R = { id: number; team: string; name: string; seats: number | null };
const rows: R[] = [
  { id: 1, team: 'Core', name: 'Ada', seats: 3 },
  { id: 2, team: 'Core', name: 'Grace', seats: 25 },
  { id: 3, team: 'Web', name: 'Linus', seats: null },
  { id: 4, team: 'Web', name: 'Tim', seats: 120 },
];

const matchNumber = (value: unknown, query: string, shows?: (n: number) => unknown) => numberTest(query, shows)(value);

describe('a number filter', () => {
  test('local decimal separators, ranges, percent units and empty cells', () => {
    expect(matchNumber(1234.56, numberQuery('1.234,56', 'de-DE'))).toBe(true);
    expect(matchNumber(1234.56, numberQuery('1.230..1.250', 'de-DE'))).toBe(true);
    expect(matchNumber(0.25, numberQuery('>=25%', 'fr-FR', { type: 'percent' }))).toBe(true);
    expect(matchNumber(25, numberQuery('٢٥', 'ar-EG'))).toBe(true);
    for (const blank of ['', '  ', null, undefined, NaN]) expect(matchNumber(blank, '<1')).toBe(false);
  });
  test('what the cells show is found as it stands there, in every language', () => {
    const found = (value: number, column: Partial<DataTableColumn>, locale: string, typed?: string) => {
      const shows = (n: number) => formatValue(n, { key: 'v', label: 'V', ...column }, undefined, locale);
      return matchNumber(value, numberQuery(typed ?? String(shows(value)), locale, column), shows);
    };
    for (const locale of ['en-US', 'de-DE', 'de-AT', 'de-CH', 'fr-FR', 'da-DK', 'ar-EG', 'sv-SE', 'hi-IN', 'fi-FI', 'ru-RU']) {
      for (let i = 1; i <= 1000; i++) if (!found(i / 1000, { type: 'percent' }, locale)) throw new Error(`${i / 10} % in ${locale}`);
      for (const amount of [1200, -5.5, 1234567.89]) for (const currency of ['USD', 'EUR', 'DKK', 'AED']) expect(found(amount, { type: 'currency', currency }, locale), `${amount} ${currency} in ${locale}`).toBe(true);
      for (const size of [1, 5, 1_340_000, 2_500, 48e9]) expect(found(size, { type: 'bytes' }, locale), `${size} bytes in ${locale}`).toBe(true);
      for (const beside of [{ suffix: ' kg' }, { prefix: '~' }, { suffix: '/5' }]) expect(found(1200.5, { type: 'number', ...beside }, locale), `${JSON.stringify(beside)} in ${locale}`).toBe(true);
    }
    for (const typed of ['-5,50 kr.', '-5,5 Kr', '-5.5 DKK']) expect(found(-5.5, { type: 'currency', currency: 'DKK' }, 'da-DK', typed), typed).toBe(true);
    expect(found(0.0114, { type: 'percent' }, 'en-US', '1.1%')).toBe(true);
    expect(found(0.254, { type: 'percent' }, 'en-US', '25%')).toBe(false);
    expect(found(1_040_000, { type: 'bytes' }, 'en-US', '> 1 MB')).toBe(false);
    expect(found(1_060_000, { type: 'bytes' }, 'en-US', '> 1 mb')).toBe(true);
  });
  test.each<[string, string, ColumnType | undefined, string]>([
    ['20%..30%', 'en-US', 'percent', '0.2..0.3'], ['20 .. 30 %', 'de-DE', 'percent', '0.2..0.3'], ['1.1%', 'en-US', 'percent', '0.011'], ['0,25', 'de-DE', 'percent', '0.25'],
    ['$1,200.00', 'en-US', 'currency', '1200.00'], ['>= 1.000,50 €', 'de-DE', 'currency', '>=1000.50'], ['-5,50 US$', 'da-DK', 'currency', '-5.50'], ['1.5', 'de-DE', 'number', '1.5'],
    ['> 1 MB', 'en-US', 'bytes', '>1000000'], ['500 kB..1.5 GB', 'en-US', 'bytes', '500000..1500000000'], ['1,3 Mo', 'fr-FR', 'bytes', '1300000'], ['..2 MB', 'en-US', 'bytes', '..2000000'],
    ['Order 42', 'en-US', 'number', 'Order 42'], ['5-', 'en-US', 'number', '5-'], ['>', 'en-US', 'number', '>'], ['12345678901234567890', 'en-US', 'number', '12345678901234567890'],
    // The decimal sign of another language, and a sign of thousands only where thousands are.
    ['1,5', 'en-US', 'number', '1.5'], ['1 234,5', 'en-US', 'number', '1234.5'], ['1,5', 'de-CH', 'number', '1.5'], ['0.123', 'de-DE', 'number', '0.123'], ['1.234', 'de-DE', 'number', '1234'],
    ['12,34,567', 'en-IN', 'number', '1234567'], ["1'234", 'en-US', 'number', '1234'], ['−3', 'en-US', 'number', '-3'], ['> -3', 'sv-SE', 'number', '>-3'],
    // What is no number of the column stays text, and finds nothing instead of everything or another number.
    ['abc', 'en-US', 'currency', 'abc'], ['1e3', 'en-US', 'currency', '1e3'], ['5k', 'en-US', 'currency', '5k'], ['5 usd', 'en-US', 'currency', '5'], ['5 €', 'en-US', 'currency', '5'], ['5 miles', 'en-US', 'bytes', '5 miles'],
  ])('%p typed on a %s page is a %s filter of %p', (typed, locale, type, query) => expect(numberQuery(typed, locale, { type })).toBe(query));
  test('a filter reads its query and writes its numbers once, however many rows there are', () => {
    let written = 0;
    const matches = numberTest('10..20', (n) => { written++; return n; });
    expect(Array.from({ length: 1000 }, (_, i) => i).filter(matches)).toHaveLength(11);
    expect(written).toBe(1002);
  });
  test('a number far from the one in the filter is not written out, and what is found is the same', () => {
    const columns: Partial<DataTableColumn>[] = [
      { type: 'number' }, { type: 'percent' }, { type: 'currency' }, { type: 'currency', currency: 'JPY' }, { type: 'bytes' }, { filter: 'number' }, { type: 'number', suffix: ' kg' }, { type: 'percent', formatOptions: { maximumFractionDigits: 0 } }, { type: 'percent', formatOptions: { style: 'decimal', maximumFractionDigits: 0 } },
      ...[{ maximumFractionDigits: 0 }, { maximumFractionDigits: 0, roundingMode: 'trunc' as const }, { maximumFractionDigits: 0, roundingIncrement: 50 as const }, { maximumSignificantDigits: 2 }, { minimumFractionDigits: 1, minimumSignificantDigits: 1 }, { style: 'percent' as const }, { notation: 'compact' as const }, { signDisplay: 'never' as const }].map((formatOptions) => ({ type: 'number' as const, formatOptions })),
    ];
    const values = [0, 1, 2, 7, 49, 50, 99, 120, 1500, 1_040_000, 48e9, 1e21].flatMap((n) => [n, n + 0.4, n + 0.5, n + 0.004, n + 0.0114]).flatMap((n) => [n, -n]);
    for (const given of columns) for (const locale of ['en-US', 'de-DE', 'ar-EG']) {
      const column = { key: 'v', label: 'V', ...given };
      let written = 0;
      const shows = (n: number) => { written++; return formatValue(n, column, undefined, locale); };
      for (const at of [0, 1, -1, 50, 0.5, 120, 1_040_000]) for (const query of [`${at}`, `>${at}`, `<=${at}`, `!=${at}`, `${at}..`, `..${at}`, `-1..${at}`]) {
        expect([given, locale, query, values.filter(numberTest(query, shows, apartOf(column)))]).toEqual([given, locale, query, values.filter(numberTest(query, shows))]);
      }
      written = 0;
      Array.from({ length: 1000 }, (_, i) => i).filter(numberTest('500', shows, apartOf(column)));
      if (!given.formatOptions && given.type !== 'bytes') expect([given, written < 10]).toEqual([given, true]);
    }
  });
  test('the field shows a filter that the app set as a person on that page would type it', () => {
    expect(queryText('>=1000.50', 'de-DE')).toBe('>=1000,50');
    expect(queryText('0.2..0.3', 'de-DE')).toBe('0,2..0,3');
    expect(queryText('0.5..', 'fr-FR')).toBe('0,5..');
    expect(queryText('>=1000.50', 'en-US')).toBe('>=1000.50');
    expect(queryText('v1.2', 'de-DE')).toBe('v1.2');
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

describe('sortRows', () => {
  const order = (type: ColumnType | undefined, values: unknown[], direction: SortDirection = 'asc') =>
    sortRows(values.map((v) => ({ v })), [{ key: 'v', direction }], [{ key: 'v', label: 'V', type }], 'en').map((r) => r.v);

  test.each<ColumnType>(['number', 'currency', 'percent', 'bytes'])('a %s column sorts decimals that arrive as text as numbers', (type) => {
    expect(order(type, ['1.5', '1.25', '9.90', '10.75', '1.13'])).toEqual(['1.13', '1.25', '1.5', '9.90', '10.75']);
    expect(order(type, ['-1.00', '3.00', '-10.00', '0.00', '-5.00'])).toEqual(['-10.00', '-5.00', '-1.00', '0.00', '3.00']);
    expect(order(type, ['1e3', 5, '40', null, ''], 'asc')).toEqual([5, '40', '1e3', null, '']);
    expect(order(type, ['1.5', '1.25', '10.75'], 'desc')).toEqual(['10.75', '1.5', '1.25']);
  });
  test('a whole number that is longer than a number can hold sorts to its last digit', () => {
    const ids = ['90071992547409931', '90071992547409930', '7.5', '-90071992547409931', 12, '-90071992547409930'];
    expect(order('number', ids)).toEqual(['-90071992547409931', '-90071992547409930', '7.5', 12, '90071992547409930', '90071992547409931']);
    expect(order('number', [-2n, 1n, -10n, 0.5])).toEqual([-10n, -2n, 0.5, 1n]);
  });
  test('moments sort by their time, however they are written', () => {
    const [first, second, third] = ['2026-12-03T10:00:00+02:00', '2026-12-03T09:00:00Z', '2026-12-03T06:00:00-04:00'];
    expect(order('datetime', [third, first, second])).toEqual([first, second, third]);
    const day = new Date('2026-12-01T00:00:00Z');
    const sorted = order('date', [new Date(NaN), '2026-12-03', day, Date.UTC(2026, 11, 2)]);
    expect(sorted.slice(0, 3)).toEqual([day, Date.UTC(2026, 11, 2), '2026-12-03']);
    expect(String(sorted[3])).toBe('Invalid Date');
  });
  test('text stays text: a version is no decimal, and what no number can be read from sorts as it is written', () => {
    expect(order(undefined, ['1.10', '1.9', '1.2'])).toEqual(['1.2', '1.9', '1.10']);
    expect(order('text', ['item 10', 'item 2'])).toEqual(['item 2', 'item 10']);
    expect(order('number', ['none', '12', 3])).toEqual([3, '12', 'none']);
  });
});

describe('formatValue', () => {
  const shown = (value: unknown, column: Partial<DataTableColumn>, locale = 'en-US') => String(formatValue(value, { key: 'v', label: 'V', ...column }, undefined, locale)).replace(/\s/g, ' ');
  test("a column's own options go before what its type looks like", () => {
    const day = '2026-12-03';
    expect(shown(day, { type: 'date', formatOptions: { month: 'short', day: 'numeric' } })).toBe('Dec 3');
    expect(shown(day, { type: 'date', formatOptions: { weekday: 'long' } })).toBe('Thursday');
    expect(shown(day, { type: 'date', formatOptions: { year: 'numeric', month: 'long' } }, 'de-DE')).toBe('Dezember 2026');
    expect(shown('2026-12-03T14:30:09Z', { type: 'datetime', formatOptions: { hour: 'numeric', second: 'numeric', minute: 'numeric', timeZone: 'UTC' } })).toBe('2:30:09 PM');
    expect(shown('09:30', { type: 'time', formatOptions: { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } })).toBe('09:30');
    expect(shown(0.5, { type: 'percent', formatOptions: { minimumFractionDigits: 2 } })).toBe('50.00%');
    expect(shown(0.5, { type: 'percent', formatOptions: { minimumFractionDigits: 1 } })).toBe('50.0%');
    expect(shown(1200, { type: 'currency', currency: 'EUR', formatOptions: { maximumFractionDigits: 0 } })).toBe('€1,200');
  });
  test('what Intl cannot use is said once with the name of the column, and the value is shown without it', () => {
    const said = spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (let row = 0; row < 3; row++) {
        for (const key of ['price', 'tax']) expect(shown(1200.5, { key, type: 'currency', currency: '€' })).toBe('1,200.5');
        expect(shown(new Date(2026, 11, 3), { key: 'due', type: 'date', formatOptions: { timeZone: 'Nowhere/Here' } })).toBe('Dec 3, 2026');
      }
      expect(said.mock.calls.map(([text]) => /column "(\w+)"/.exec(String(text))?.[1])).toEqual(['price', 'tax', 'due']);
    } finally {
      said.mockRestore();
    }
  });
  test('a date that is none is shown as such, also where the column has no type', () => {
    for (const type of [undefined, 'date', 'datetime', 'time'] as const) expect(shown(new Date(NaN), { type })).toBe('Invalid Date');
    expect(shown(new Date(2026, 11, 3), {})).toBe('Dec 3, 2026');
  });
});

describe('groupItems', () => {
  test('no grouping: rows only', () => expect(groupItems(rows, undefined).every((i) => i.type === 'row')).toBe(true));
  test('headers with counts; collapsed groups hide rows', () => {
    const items = groupItems(rows, 'team', new Set(['Web']));
    expect(items.map((i) => (i.type === 'group' ? `G:${i.value}:${i.count}` : i.row.name))).toEqual(['G:Core:2', 'Ada', 'Grace', 'G:Web:2']);
  });

  const drawn = (teams: string[], sorts: SortState[] = [], column: Partial<DataTableColumn<Row>> = {}) => {
    const list = teams.map((team, id): Row => ({ id, team }));
    return groupItems(sortRows(list, sorts, [{ key: 'team', label: 'Team', ...column }], 'en', 'team'), 'team')
      .map((i) => (i.type === 'group' ? i.value : i.row['id']));
  };
  test('values that differ in case, accents or leading zeros only are groups of their own, each once', () => {
    expect(drawn(['Core', 'core', 'Core', 'core', 'Web'])).toEqual(['Core', 0, 2, 'core', 1, 3, 'Web', 4]);
    expect(drawn(['Résumé', 'Resume', 'Résumé'])).toEqual(['Resume', 1, 'Résumé', 0, 2]);
    expect(drawn(['01', '1', '01'])).toEqual(['01', 0, 2, '1', 1]);
  });
  test('the groups stand in the order of their column: as it is sorted, by its own sort value', () => {
    const teams = ['Beta', 'Alpha', 'Gamma', 'Alpha'];
    expect(drawn(teams)).toEqual(['Alpha', 1, 3, 'Beta', 0, 'Gamma', 2]);
    expect(drawn(teams, [{ key: 'team', direction: 'desc' }])).toEqual(['Gamma', 2, 'Beta', 0, 'Alpha', 1, 3]);
    expect(drawn(teams, [{ key: 'id', direction: 'desc' }])).toEqual(['Alpha', 3, 1, 'Beta', 0, 'Gamma', 2]);
    const rank = ['Low', 'Medium', 'High'];
    expect(drawn(['High', 'Low', 'Medium', 'Low'], [], { sortValue: (r) => rank.indexOf(String(r['team'])) })).toEqual(['Low', 1, 3, 'Medium', 2, 'High', 0]);
  });
  test('rows of a group that a server sends apart stand together', () => {
    const items = groupItems([rows[0]!, rows[2]!, rows[1]!], 'team');
    expect(items.map((i) => (i.type === 'group' ? `G:${i.value}:${i.count}` : i.row.name))).toEqual(['G:Core:2', 'Ada', 'Grace', 'G:Web:1', 'Linus']);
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
  test('only the same value merges: not a name in another case or without its accents, nor a number with leading zeros', () => {
    const spans = (values: unknown[]) => mergeSpans([{ key: 'v', label: 'V', merge: true }], groupItems(values.map((v): Row => ({ v })), undefined)).get('v');
    expect(spans(['Müller', 'Muller', 'ACME', 'Acme', '007', '7'])).toEqual([1, 1, 1, 1, 1, 1]);
    expect(spans(['ACME', 'ACME', 'Acme'])).toEqual([2, 0, 1]);
    expect(spans([new Date(5), new Date(5), new Date(6)])).toEqual([2, 0, 1]);
    expect(spans([['a', 'b'], ['a', 'b'], ['a']])).toEqual([2, 0, 1]);
    expect(spans([{ a: 1 }, { a: 2 }])).toEqual([1, 1]);
    expect(spans([null, '', undefined, 0])).toEqual([3, 0, 0, 1]);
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
    // The full-width forms, which some spreadsheets read as the signs.
    for (const sign of '＝＋－＠') expect(csvField(`${sign}1`)).toBe(`'${sign}1`);
    expect(csvField('a;＝1')).toBe(`"a;'＝1"`);
    // Anything but a number is guarded, not only text: a list is written as its items.
    expect(csvField(['=SUM(A1)'])).toBe("'=SUM(A1)");
    expect(csvField(null)).toBe('');
    expect(csvField(new Date('2026-01-02T03:04:05Z'))).toBe('2026-01-02T03:04:05.000Z');
  });
  test('text stays text in a spreadsheet that splits a line at ";" or at tabs', () => {
    // Such a line has cells where the file has none: also inside the quotes of a field that is not the first in its line.
    const cells = (line: string) => line.split(/[;\t\r\n]/).map((cell) => cell.replace(/^"+/, ''));
    for (const text of ['Bob;=1+1;', 'Bob\t=1+1', 'Bob\n+1', 'a;;-1', 'a;"=1+1', '=1;=2', '\t=1', 'a;@x', '\r\n=1']) {
      expect(cells(`Ada,${csvField(text)}`).filter((cell) => /^[=+\-@]/.test(cell)), text).toEqual([]);
      expect(csvField(text), text).toMatch(/^"[^]*"$/);
    }
    expect(csvField('Bob;=1+1')).toBe(`"Bob;'=1+1"`);
    expect(csvField('a;b - c')).toBe('"a;b - c"');
    expect(csvField('one-two = 3')).toBe('one-two = 3');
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
