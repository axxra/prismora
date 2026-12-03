/** Two copies of this package on one page (two bundles, or two versions) must share page-wide state. */
import { describe, expect, test } from 'bun:test';

// A query string makes the runtime load the module again: a second copy with its own module scope.
const copy = <T>(file: string, tag: string) => import(`../src/${file}.ts?copy=${tag}`) as Promise<T>;

describe('page-wide state across copies of the package', () => {
  test('ids never repeat across copies', async () => {
    const a = await copy<typeof import('../src/id')>('id', 'a');
    const b = await copy<typeof import('../src/id')>('id', 'b');
    expect(a.nextId).not.toBe(b.nextId);
    const ids = [a.nextId('tip'), b.nextId('tip'), a.nextId('tip'), b.nextId('tip')];
    expect(new Set(ids).size).toBe(4);
  });

  test('phone mode set through one copy is seen by the other', async () => {
    const a = await copy<typeof import('../src/sheet')>('sheet', 'a');
    const b = await copy<typeof import('../src/sheet')>('sheet', 'b');
    let calls = 0;
    const off = b.onMobileChange(() => calls++);
    a.setMobile(true);
    expect(calls).toBe(1);
    off();
    a.setMobile(false);
    expect(calls).toBe(1);
  });

  test('the store is one object per page and keeps the first value', async () => {
    const a = await copy<typeof import('../src/shared')>('shared', 'a');
    const b = await copy<typeof import('../src/shared')>('shared', 'b');
    const first = a.shared('test-key', () => ({ from: 'a' }));
    expect(b.shared('test-key', () => ({ from: 'b' }))).toBe(first);
  });

  test('deprecated() warns once per API', async () => {
    const { deprecated } = await import('../src/deprecate');
    const seen: string[] = [];
    const warn = console.warn;
    console.warn = (m: string) => { seen.push(m); };
    try { deprecated('oldThing()', '0.2.0', 'newThing()'); deprecated('oldThing()', '0.2.0', 'newThing()'); } finally { console.warn = warn; }
    expect(seen).toEqual(['Prismora: oldThing() is deprecated since 0.2.0. Use newThing() instead.']);
  });
});
