/** The helpers that need no browser: formatters, list helpers, rate limiters and CSV. */
import { describe, expect, spyOn, test } from 'bun:test';
import { CODE_VARIANTS_KEY, CODE_VARIANTS_STYLE, codeVariantCss, codeVariantScript } from '../src/utils/code-variants';
import { chunk, fuzzyFilter, fuzzyScore, groupBy, optionOf, sortBy, sumBy, uniqueBy } from '../src/utils/collection';
import { toCsv } from '../src/utils/download';
import { isCardNumber, isEmailAddress, isKey, isOneOf, isRecord } from '../src/utils/validate';
import { formatRelative as elementRelative } from '../src/components/relative-time';
import { camelCase, componentName, eventProp, kebabCase, pascalCase } from '../src/utils/names';
import { formatBytes, formatCompact, formatCurrency, formatDate, formatDuration, formatList, formatNumber, formatPercent, formatRelative, initials, pluralize } from '../src/utils/format';
import { request } from '../src/utils/request';
import { persisted } from '../src/utils/storage';
import { debounce, sleep, throttle } from '../src/utils/timing';
import * as all from '../src/utils';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('format', () => {
  test('numbers, money, percent and compact follow the locale', () => {
    expect(formatNumber(1234.5, {}, 'en-US')).toBe('1,234.5');
    expect(formatNumber(1234.5, {}, 'de-DE')).toBe('1.234,5');
    expect(formatCurrency(1234.5, 'USD', 'en-US')).toBe('$1,234.50');
    expect(formatCurrency(1234.5, 'EUR', 'de-DE').replace(/\s/g, ' ')).toBe('1.234,50 €');
    expect(formatPercent(0.256, 1, 'en-US')).toBe('25.6%');
    expect(formatCompact(12400, 'en-US')).toBe('12.4K');
  });
  test('bytes and durations', () => {
    expect(formatBytes(0, 'en-US')).toBe('0 bytes');
    expect(formatBytes(1536, 'en-US')).toBe('1.5 kB');
    expect(formatBytes(52_000_000, 'en-US')).toBe('52 MB');
    expect([0, 45, 150, 3900, 90000].map(formatDuration)).toEqual(['0s', '45s', '2m 30s', '1h 5m', '1d 1h']);
  });
  test('dates, relative time and lists; a bad date is empty text, not "Invalid Date"', () => {
    expect(formatDate('2026-12-04T10:00:00Z', 'medium', 'en-US')).toBe('Dec 4, 2026');
    expect(formatDate('nope')).toBe('');
    expect(formatDate('2026-12-04T10:00:00Z', 'medium', 'en-US', true, { timeZone: 'UTC' })).toBe('Dec 4, 2026, 10:00 AM');
    const now = new Date('2026-12-04T12:00:00Z');
    expect(formatRelative('2026-12-04T11:57:00Z', now, 'en-US')).toBe('3 minutes ago');
    expect(formatRelative('2026-12-06T12:00:00Z', now, 'en-US')).toBe('in 2 days');
    expect(formatRelative('2026-12-03T12:00:00Z', now, 'en-US')).toBe('yesterday');
    expect(formatRelative('nope', now)).toBe('');
    expect(formatRelative('2026-12-03T12:00:00Z', now, 'en-US', 'always')).toBe('1 day ago');
  });
  test("the element module's formatRelative (locale second) is the same one, and an invalid date is empty text there too", () => {
    const now = new Date('2026-12-04T12:00:00Z').getTime();
    expect(elementRelative(new Date('2026-12-03T12:00:00Z'), 'en-US', now)).toBe(formatRelative('2026-12-03T12:00:00Z', now, 'en-US'));
    expect(elementRelative(new Date('2026-12-03T12:00:00Z'), 'en-US', now, 'always')).toBe('1 day ago');
    expect(elementRelative(new Date('nope'), 'en-US', now)).toBe('');
    expect(formatList(['Ada', 'Grace', 'Linus'], 'conjunction', 'en-US')).toBe('Ada, Grace, and Linus');
    expect(formatList(['card', 'bank'], 'disjunction', 'en-US')).toBe('card or bank');
  });
  test('initials and plurals', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('  émile   zola  jr ')).toBe('ÉZ');
    expect(initials('')).toBe('');
    expect([pluralize(1, 'order', undefined, 'en-US'), pluralize(1200, 'order', undefined, 'en-US'), pluralize(2, 'person', 'people', 'en-US')]).toEqual(['1 order', '1,200 orders', '2 people']);
  });
});

describe('collection', () => {
  const rows = [{ name: 'item 10', n: 3, team: 'b' }, { name: 'Item 2', n: 1, team: 'a' }, { name: '', n: 2, team: 'b' }, { name: 'item 1', n: 3, team: 'a' }];
  test('sortBy reads text like people do, keeps empty values last, takes several keys and leaves the input alone', () => {
    expect(sortBy([5, NaN, 1, 3, NaN, 2], n => n)).toEqual([1, 2, 3, 5, NaN, NaN]);
    expect(sortBy([5, NaN, 1, 3, NaN, 2], n => n, 'desc')).toEqual([5, 3, 2, 1, NaN, NaN]);
    expect(sortBy(rows, 'name').map((r) => r.name)).toEqual(['item 1', 'Item 2', 'item 10', '']);
    expect(sortBy(rows, 'name', 'desc').map((r) => r.name)).toEqual(['item 10', 'Item 2', 'item 1', '']);
    expect(sortBy(rows, ['n', 'name'], ['desc', 'asc']).map((r) => r.name)).toEqual(['item 1', 'item 10', '', 'Item 2']);
    expect(sortBy(rows, (r) => r.n * -1).map((r) => r.n)).toEqual([3, 3, 2, 1]);
    expect(rows[0]!.name).toBe('item 10');
  });
  test('groupBy, uniqueBy, sumBy, chunk', () => {
    expect(Object.fromEntries(Object.entries(groupBy(rows, 'team')).map(([k, v]) => [k, v.length]))).toEqual({ b: 2, a: 2 });
    expect(uniqueBy(rows, 'team').map((r) => r.name)).toEqual(['item 10', 'Item 2']);
    expect(uniqueBy([1, 2, 2, 3, 1])).toEqual([1, 2, 3]);
    expect(sumBy(rows, 'n')).toBe(9);
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
  test('arbitrary group labels, zero and empty keys, and invalid page sizes preserve the input', () => {
    const labels = ['constructor', '__proto__', 'toString', '__proto__'];
    const groups = groupBy(labels, (s) => s);
    expect(Object.keys(groups)).toEqual(['constructor', '__proto__', 'toString']);
    expect(groups['__proto__']).toEqual(['__proto__', '__proto__']);
    expect(Object.getPrototypeOf(groups)).toBe(Object.prototype);
    expect(uniqueBy([[1, 2], [1, 3], [4]], 0)).toEqual([[1, 2], [4]]);
    expect(uniqueBy([{ '': 1 }, { '': 1 }], '')).toHaveLength(1);
    expect(chunk([1, 2, 3], Number.NaN)).toEqual([[1], [2], [3]]);
    expect(chunk([1, 2, 3, 4, 5], 2.5)).toEqual([[1, 2], [3, 4], [5]]);
  });
  test('fuzzy search: letters in order, best first, accents and case ignored', () => {
    expect(fuzzyScore('Order table', 'ordt')).toBeGreaterThan(0);
    expect(fuzzyScore('Order table', 'xyz')).toBe(0);
    expect(fuzzyScore('Orders', 'ord')).toBeGreaterThan(fuzzyScore('Reorder', 'ord'));
    const people = [{ name: 'Renée Dubois', city: 'Lyon' }, { name: 'Ada Lovelace', city: 'London' }, { name: 'Linus', city: 'Reno' }];
    expect(fuzzyFilter(people, 'rene', ['name']).map((p) => p.name)).toEqual(['Renée Dubois']);
    // "lo" starts London and is spread over Lyon: both match, the closer one first.
    expect(fuzzyFilter(people, 'lo', ['name', 'city']).map((p) => p.name)).toEqual(['Ada Lovelace', 'Renée Dubois']);
    expect(fuzzyFilter(people, '  ', ['name'])).toHaveLength(3);
    expect(fuzzyFilter(['beta', 'alphabet', 'gamma'], 'bet')).toEqual(['beta', 'alphabet']);
  });
});

describe('timing', () => {
  test('debounce runs once, with the last arguments; cancel and flush', async () => {
    const calls: number[] = [];
    const d = debounce((n: number) => calls.push(n), 20);
    d(1); d(2); d(3);
    expect(calls).toEqual([]);
    await wait(40);
    expect(calls).toEqual([3]);
    d(4); d.cancel(); await wait(40);
    expect(calls).toEqual([3]);
    d(5); d.flush();
    expect(calls).toEqual([3, 5]);
  });
  test('throttle runs at once, then at most once per interval, ending with the last call', async () => {
    const calls: number[] = [];
    const t = throttle((n: number) => calls.push(n), 30);
    t(1); t(2); t(3);
    expect(calls).toEqual([1]);
    await wait(50);
    expect(calls).toEqual([1, 3]);
  });
  test('sleep resolves, and rejects when aborted', async () => {
    const start = Date.now();
    await sleep(20);
    expect(Date.now() - start).toBeGreaterThanOrEqual(18);
    const ac = new AbortController();
    const p = sleep(1000, ac.signal);
    ac.abort(new Error('stop'));
    await expect(p).rejects.toThrow('stop');
    await expect(sleep(1000, ac.signal)).rejects.toThrow('stop');
  });
  test('sleep releases its listener when a long-lived signal outlasts the timer', async () => {
    const { signal } = new AbortController();
    const remove = spyOn(signal, 'removeEventListener');
    try {
      await sleep(0, signal);
      expect(remove).toHaveBeenCalledWith('abort', expect.any(Function));
    } finally { remove.mockRestore(); }
  });
});

describe('csv and storage', () => {
  test('toCsv quotes what needs it and disarms spreadsheet formulas', () => {
    const csv = toCsv([{ id: 1, name: 'Ada "the first"', note: 'a,b', amount: -40 }, { id: 2, name: '=HYPERLINK("x")', note: 'line\nbreak', amount: 5 }]);
    expect(csv.split('\r\n')).toEqual(['id,name,note,amount', '1,"Ada ""the first""","a,b",-40', '2,"\'=HYPERLINK(""x"")","line\nbreak",5']);
    expect(toCsv([{ a: 1, b: 2 }], [{ key: 'b', label: 'Total' }, { key: (r) => r.a + r.b, label: 'Sum' }])).toBe('Total,Sum\r\n2,3');
    // Objects and lists are written as JSON, dates as ISO text, empty cells as nothing.
    expect(toCsv([{ o: { x: 1 }, l: ['=1'], d: new Date('2026-01-02T03:04:05Z'), n: null, t: true }])).toBe('o,l,d,n,t\r\n"{""x"":1}","[""=1""]",2026-01-02T03:04:05.000Z,,true');
    expect(toCsv([])).toBe('');
  });
  test('persisted works without storage (a server, private mode): the value lives in memory', () => {
    const p = persisted('k', { n: 1 });
    const seen: number[] = [];
    const off = p.subscribe((v) => seen.push(v.n));
    p.set({ n: 2 });
    p.set((old) => ({ n: old.n + 1 }));
    off();
    p.set({ n: 9 });
    p.clear();
    expect(seen).toEqual([1, 2, 3]);
    expect(p.get()).toEqual({ n: 1 });
  });
  test('the index exports every helper once', () => {
    for (const name of ['hotkey', 'copyText', 'watchMedia', 'breakpoint', 'inView', 'lockScroll', 'trapFocus', 'longPress', 'swipe', 'downloadCsv', 'formatCurrency', 'sortBy', 'fuzzyFilter', 'persisted', 'debounce', 'throttle']) {
      expect(typeof (all as Record<string, unknown>)[name]).toBe('function');
    }
    // No document here: the browser helpers do nothing instead of throwing.
    expect(all.hotkey('mod+k', () => {})()).toBeUndefined();
    expect(all.lockScroll()()).toBeUndefined();
    expect(all.breakpoint()).toBe('desktop');
    expect(all.downloadFile('a.txt', 'x')).toBe(false);
  });
});

describe('code variants', () => {
  /** Runs the head script against a stand-in storage and document; returns the stylesheet it wrote. */
  const run = (saved: string | null) => {
    const styles: { id: string; textContent: string }[] = [];
    const scope = {
      localStorage: { getItem: (key: string) => (key === CODE_VARIANTS_KEY ? saved : null) },
      document: { createElement: () => ({ id: '', textContent: '' }), head: { appendChild: (el: { id: string; textContent: string }) => styles.push(el) } },
    };
    new Function('localStorage', 'document', codeVariantScript)(scope.localStorage, scope.document);
    return styles;
  };

  test('the head script writes the same rules as codeVariantCss, for the saved choices only', () => {
    const choices = { 'code-lang': 'JSX', pm: 'pnpm' };
    const [style, more] = run(JSON.stringify(choices));
    expect(more).toBeUndefined();
    expect(style!.id).toBe(CODE_VARIANTS_STYLE);
    expect(style!.textContent).toBe(codeVariantCss(choices));
    expect(style!.textContent).toContain('pm-code-block[sync="code-lang"]:not(:defined):has(>pre[data-variant="JSX"])>pre[data-variant="JSX"]{display:block}');
  });

  test('nothing saved, broken storage or names that could leave a selector write nothing', () => {
    expect(run(null)).toEqual([]);
    expect(run('not json')).toEqual([]);
    expect(run(JSON.stringify({ 'a"b': 'x', lang: 'J"]{}*{color:red' }))).toEqual([]);
    expect(codeVariantCss({ 'a"b': 'x', lang: 'J"]{}' })).toBe('');
  });
});

test('isEmailAddress checks a single trimmed address with a dotted domain', () => {
  expect(isEmailAddress('person+test@example.org')).toBe(true);
  for (const text of ['', 'a@@b.io', '@b.io', 'a@b', 'a@.io', 'a@b.', 'a@b.io ', 'x@y' + '.'.repeat(5000)]) {
    expect(isEmailAddress(text)).toBe(false);
  }
});

describe('request (its message and its region: tests/utils.test.ts)', () => {
  test('the button turns while it runs and works again after an answer, which is given back', async () => {
    const button = { loading: false };
    const states: boolean[] = [];
    const result = await request(async () => { states.push(button.loading); return { reference: 'A1' }; }, { button });
    expect(result).toEqual({ ok: true, value: { reference: 'A1' } });
    expect([...states, button.loading]).toEqual([true, false]);
  });
  test('what was thrown is given back, never thrown on, and the button works again', async () => {
    const button = { loading: false };
    const down = new TypeError('Failed to fetch');
    expect(await request(() => Promise.reject(down), { button })).toEqual({ ok: false, error: down });
    expect(button.loading).toBe(false);
    expect(await request(() => { throw down; }, { button })).toEqual({ ok: false, error: down });
    expect(button.loading).toBe(false);
  });
  test('an answer of false or nothing is an answer', async () => {
    expect(await request(async () => false)).toEqual({ ok: true, value: false });
    expect(await request(async () => {})).toEqual({ ok: true, value: undefined });
  });
  test('a second press while the button turns sends nothing', async () => {
    const button = { loading: false };
    let sent = 0;
    const send = () => request(async () => { sent++; await wait(5); }, { button });
    const both = await Promise.all([send(), send()]);
    expect([sent, both.map((r) => r.ok), button.loading]).toEqual([1, [true, false], false]);
  });
  test('after the page is left nothing is changed, whatever comes back, and nothing new is sent', async () => {
    const button = { loading: false };
    const left = new AbortController();
    const answered = request(async () => 1, { button, signal: left.signal });
    const refused = request(() => Promise.reject(new Error('down')), { signal: left.signal });
    left.abort();
    expect([await answered, await refused]).toEqual([{ ok: false }, { ok: false }]);
    expect(button.loading).toBe(true);
    let sent = 0;
    expect(await request(async () => { sent++; }, { signal: left.signal })).toEqual({ ok: false });
    expect(sent).toBe(0);
  });
});

test('isCardNumber: the Luhn check digit, 13 to 19 digits, spaces and dashes allowed between them', () => {
  expect(isCardNumber('4242 4242 4242 4242')).toBe(true);
  expect(isCardNumber('4242-4242-4242-4242')).toBe(true);
  expect(isCardNumber('4242424242424241')).toBe(false);
  expect(isCardNumber('424242424242')).toBe(false);
  expect(isCardNumber('4242 4242 4242 424a')).toBe(false);
  expect(isCardNumber('')).toBe(false);
});

test('isRecord: objects with keys, never null, a list or a primitive', () => {
  expect([{}, { a: 1 }, Object.create(null)].map(isRecord)).toEqual([true, true, true]);
  expect([null, undefined, [], [1], 'x', 1, true].map(isRecord)).toEqual([false, false, false, false, false, false, false]);
});

test('optionOf: the option of a value, else the fallback, else the first; no options throws', () => {
  const sizes = [{ value: 's' }, { value: 'm' }, { value: 'l' }];
  expect([optionOf(sizes, 'l'), optionOf(sizes, ''), optionOf(sizes, undefined, 1), optionOf(sizes, 'x', 9)].map((o) => o.value)).toEqual(['l', 's', 'm', 's']);
  expect(() => optionOf([], 'a')).toThrow('no options');
});

test('isKey and isOneOf: own keys and listed values only', () => {
  const periods = { '7d': 1, '30d': 2 };
  expect(['7d', '30d', '1y', 'toString', 'constructor', undefined, 7].map((k) => isKey(periods, k))).toEqual([true, true, false, false, false, false, false]);
  expect(['day', 'week', 'Day', '', undefined].map((v) => isOneOf(['day', 'week'], v))).toEqual([true, true, false, false, false]);
});

test('names: one spelling rule for attributes, properties, components and wrapper events', () => {
  expect([camelCase('icon-start'), camelCase('grid-2x2'), camelCase('label')]).toEqual(['iconStart', 'grid2x2', 'label']);
  expect([kebabCase('iconStart'), kebabCase('ButtonGroup'), kebabCase('label')]).toEqual(['icon-start', 'button-group', 'label']);
  expect([pascalCase('button-group'), pascalCase('order-detail'), pascalCase('x')]).toEqual(['ButtonGroup', 'OrderDetail', 'X']);
  expect([componentName('pm-button-group'), eventProp('pm-change'), eventProp('pm-before-close')]).toEqual(['ButtonGroup', 'onPmChange', 'onPmBeforeClose']);
  // Back and forth: every attribute of every element is the kebab-case of its camelCase.
  for (const name of ['icon-start', 'count-label', 'max-lines', 'heading-level']) expect(kebabCase(camelCase(name))).toBe(name);
});
