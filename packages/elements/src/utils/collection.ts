/**
 * Small list helpers for tables, filters and search: sort, group, search and sum without a library.
 * All of them return new arrays and leave the input alone.
 */
import { localeOf } from '../locale';
import { fold } from '../option-text';

type Key<T> = keyof T | ((item: T) => unknown);
const read = <T>(item: T, key: Key<T>): unknown => (typeof key === 'function' ? key(item) : item[key]);

/**
 * The option whose `value` is `value`, or else the one at `fallback` (the first by default): what a select, a
 * segmented control or a radio group stands for, also while it reports nothing. A list without options throws.
 */
export function optionOf<T extends { value: string }>(options: readonly T[], value: unknown, fallback = 0): T {
  const option = options.find((o) => o.value === value) ?? options[fallback] ?? options[0];
  if (!option) throw new Error('optionOf: the list has no options');
  return option;
}

/**
 * Sort by one or more keys. Text compares the way people read it ("item 2" before "item 10", version "1.9" before
 * "1.10"); empty values go last. For decimals that arrive as text give a function: `sortBy(rows, (r) => Number(r.price))`.
 */
export function sortBy<T>(items: readonly T[], keys: Key<T> | Key<T>[], direction: 'asc' | 'desc' | ('asc' | 'desc')[] = 'asc', locale?: string): T[] {
  const list = Array.isArray(keys) ? keys : [keys];
  const rules = list.map((key, i) => ({ key, sign: (Array.isArray(direction) ? direction[i] ?? 'asc' : direction) === 'desc' ? -1 : 1 }));
  const collator = new Intl.Collator(localeOf(locale), { numeric: true, sensitivity: 'base' });
  const empty = (v: unknown) => v === null || v === undefined || v === '' || Number.isNaN(v) || (v instanceof Date && Number.isNaN(v.getTime()));
  return [...items].sort((a, b) => {
    for (const { key, sign } of rules) {
      const x = read(a, key); const y = read(b, key);
      if (empty(x) || empty(y)) { if (empty(x) && empty(y)) continue; return empty(x) ? 1 : -1; }
      const c = typeof x === 'number' && typeof y === 'number' ? x - y
        : x instanceof Date && y instanceof Date ? x.getTime() - y.getTime()
        : collator.compare(String(x), String(y));
      if (c !== 0) return c * sign;
    }
    return 0;
  });
}

/** Group into `{ key: items[] }`, in the order the keys first appear. */
export function groupBy<T>(items: readonly T[], key: Key<T>): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const item of items) {
    const name = String(read(item, key));
    const group = Object.hasOwn(out, name) && out[name];
    if (group) group.push(item);
    else Object.defineProperty(out, name, { value: [item], enumerable: true, configurable: true, writable: true });
  }
  return out;
}

/** One of each, by a key (or by the value itself); the first one wins. */
export function uniqueBy<T>(items: readonly T[], key?: Key<T>): T[] {
  const seen = new Set<unknown>();
  return items.filter((item) => { const k = key === undefined ? item : read(item, key); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Total of a numeric key. */
export function sumBy<T>(items: readonly T[], key: Key<T>): number {
  return items.reduce((n, item) => n + (Number(read(item, key)) || 0), 0);
}

/** Pieces of `size` items: pages, rows of a grid. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  const width = Math.max(1, Math.trunc(size) || 1);
  for (let i = 0; i < items.length; i += width) out.push(items.slice(i, i + width));
  return out;
}

/**
 * How well `query` matches `text`: 0 for no match, higher is better. Letters must appear in order ("ordt" finds
 * "Order table"); a match at the start, at the start of a word or in one piece scores more. Case and accents are ignored.
 */
export function fuzzyScore(text: string, query: string): number {
  const t = fold(text); const q = fold(query.trim());
  if (!q) return 1;
  const at = t.indexOf(q);
  if (at >= 0) return 100 - Math.min(at, 40) + (at === 0 ? 50 : /\W/.test(t.charAt(at - 1)) ? 25 : 0);
  let score = 0; let from = 0; let last = -2;
  for (const ch of q) {
    const i = t.indexOf(ch, from);
    if (i < 0) return 0;
    score += i === last + 1 ? 3 : i === 0 || /\W/.test(t.charAt(i - 1)) ? 2 : 1;
    last = i; from = i + 1;
  }
  return score;
}

/** The items that match `query` in any of `keys` (or as text), best first. An empty query returns them all. */
export function fuzzyFilter<T>(items: readonly T[], query: string, keys?: Key<T>[]): T[] {
  if (!query.trim()) return [...items];
  const text = (item: T) => (keys ? keys.map((k) => String(read(item, k) ?? '')) : [String(item)]);
  return items
    .map((item, index) => ({ item, index, score: Math.max(...text(item).map((t) => fuzzyScore(t, query))) }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((r) => r.item);
}
