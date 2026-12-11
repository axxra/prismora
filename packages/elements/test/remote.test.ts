/** Unit tests for the shared server-data helpers (URL templates, response paths, debounced race-safe requests). */
import { describe, expect, test } from 'bun:test';
import { queryParams } from '../src/data-table/logic';
import { RemoteRequest, buildUrl, field, pick } from '../src/remote';

describe('pick / field', () => {
  const res = { data: { items: [{ id: 7, name: 'Ada', meta: { title: 'Dr' } }] }, total: 3 };
  test('dotted paths, arrays by index, missing parts', () => {
    expect(pick(res, 'data.items.0.name')).toBe('Ada');
    expect(pick(res, '')).toBe(res);
    expect(pick(res, 'data.nope.x')).toBeUndefined();
    expect(pick(null, 'a')).toBeUndefined();
  });
  test('first defined field wins; skips empty keys', () => {
    const it = res.data.items[0];
    expect(field(it, [undefined, 'value', 'id'])).toBe(7);
    expect(field(it, ['meta.title', 'name'])).toBe('Dr');
    expect(field('plain', ['x'])).toBe('plain');
  });
});

describe('buildUrl', () => {
  test('fills and encodes placeholders', () => {
    expect(buildUrl('/api/users?q={query}', { query: 'a&b c' })).toBe('/api/users?q=a%26b%20c');
    expect(buildUrl('/api/{value}/children', { value: 'src/lib' })).toBe('/api/src%2Flib/children');
    expect(buildUrl('/x?q={missing}', {})).toBe('/x?q=');
  });
  test('appends unused params, skipping empty ones', () => {
    expect(buildUrl('/api/orders', { q: 'ada', page: 2, empty: '', none: undefined }, true)).toBe('/api/orders?q=ada&page=2');
    expect(buildUrl('/api/orders?v=1', { page: 1 }, true)).toBe('/api/orders?v=1&page=1');
    expect(buildUrl('/api/orders?page={page}', { page: 3, q: 'x' }, true)).toBe('/api/orders?page=3&q=x');
  });
});

test('data table query → URL parameters', () => {
  const p = queryParams({ page: 2, pageSize: 25, filter: ' acme ', filters: { status: 'paid', note: ' ' }, sorts: [{ key: 'date', direction: 'desc' }, { key: 'id', direction: 'asc' }] });
  expect(p).toEqual({ q: 'acme', page: 2, pageSize: 25, sort: 'date', order: 'desc', sorts: 'date:desc,id:asc', 'filter[status]': 'paid' });
  expect(buildUrl('/api/orders', p, true)).toBe('/api/orders?q=acme&page=2&pageSize=25&sort=date&order=desc&sorts=date%3Adesc%2Cid%3Aasc&filter%5Bstatus%5D=paid');
});

describe('RemoteRequest', () => {
  const host = () => ({ updates: 0, addController() {}, removeController() {}, requestUpdate() { this.updates++; }, updateComplete: Promise.resolve(true) });
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  test('debounces: only the last query runs', async () => {
    const calls: string[] = [];
    const done: string[] = [];
    const r = new RemoteRequest<string, string>(host(), { debounce: () => 30, run: async (q) => { calls.push(q); return q.toUpperCase(); }, done: (v) => done.push(v) });
    r.request('a'); r.request('ab'); r.request('abc');
    await sleep(60);
    expect(calls).toEqual(['abc']);
    expect(done).toEqual(['ABC']);
  });

  test('a slow older response never overwrites a newer one; superseded requests are aborted', async () => {
    const done: string[] = [];
    const aborted: string[] = [];
    const r = new RemoteRequest<number, string>(host(), {
      run: (ms, { signal }) => new Promise((res) => { signal.addEventListener('abort', () => aborted.push(`${ms}`)); setTimeout(() => res(`took ${ms}`), ms); }),
      done: (v) => done.push(v),
    });
    r.request(50); r.request(5);
    await sleep(80);
    expect(done).toEqual(['took 5']);
    expect(aborted).toEqual(['50']);
    expect(r.loading).toBe(false);
  });

  test('an answer that arrives while the next query waits out its debounce is not accepted, and its request is aborted', async () => {
    const done: string[] = [];
    const failed: string[] = [];
    const answers = new Map<string, { resolve(v: string): void; reject(e: unknown): void; signal: AbortSignal }>();
    const make = () => new RemoteRequest<string, string>(host(), {
      debounce: () => 40,
      run: (q, { signal }) => new Promise((resolve, reject) => { answers.set(q, { resolve, reject, signal }); }),
      done: (v, q) => done.push(`${q}: ${v}`),
      failed: (_e, q) => failed.push(q),
    });
    // The old answer comes first, during the debounce of the new query. Before: it was accepted ("first: old").
    let r = make();
    r.request('first', true);
    r.request('second');
    expect(answers.get('first')!.signal.aborted).toBe(true);
    expect(r.pending).toBe(true);
    answers.get('first')!.resolve('old');
    await sleep(10);
    expect(done).toEqual([]);
    await sleep(50);
    answers.get('second')!.resolve('new');
    await sleep(5);
    expect(done).toEqual(['second: new']);
    expect([r.loading, r.pending]).toEqual([false, false]);

    // The same for an old failure: it is not the new query's error.
    done.length = 0; answers.clear();
    r = make();
    r.request('first', true);
    r.request('second');
    answers.get('first')!.reject(new Error('old failure'));
    await sleep(10);
    expect([failed, r.error]).toEqual([[], undefined]);
    await sleep(50);
    answers.get('second')!.resolve('new');
    await sleep(5);
    expect(done).toEqual(['second: new']);

    // The other order: the old answer comes after the new request has started. Discarded, as before.
    done.length = 0; answers.clear();
    r = make();
    r.request('first', true);
    r.request('second');
    await sleep(60);
    answers.get('first')!.resolve('old');
    answers.get('second')!.resolve('new');
    await sleep(5);
    expect(done).toEqual(['second: new']);
  });

  test('errors are kept for the UI and retry runs the same query', async () => {
    let n = 0;
    const failed: unknown[] = [];
    const done: number[] = [];
    const r = new RemoteRequest<string, number>(host(), {
      run: async () => { n++; if (n === 1) throw new Error('boom'); return n; },
      done: (v) => done.push(v), failed: (e) => failed.push(e),
    });
    r.request('x');
    await sleep(5);
    expect((r.error as Error).message).toBe('boom');
    expect(failed.length).toBe(1);
    r.retry();
    await sleep(5);
    expect(r.error).toBeUndefined();
    expect(done).toEqual([2]);
  });
});
