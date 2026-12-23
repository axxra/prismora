import { describe, expect, test } from 'bun:test';
import { HeldValue, normalizeOptions, shownOptions, shownValues, textOf, withHidden } from '../src/choices';
import type { CascaderOption } from '../src/components/cascader';
import type { TransferOption } from '../src/components/transfer';

describe('the options of a control, in one shape', () => {
  test('a value is compared as text; none is the empty text', () => {
    expect([1, 0, 'a', '', null, undefined, false].map(textOf)).toEqual(['1', '0', 'a', '', '', '', 'false']);
  });

  test('strings and numbers are value and label, ids become text, a missing label is the value', () => {
    // As data arrives from a page's own script or a server: the types ask for text and nothing checks it there.
    const list: TransferOption[] = JSON.parse('["Red", 7, {"value":1,"label":"One","disabled":true}, {"value":"x"}, {"value":2024,"label":2024}, {"value":0,"label":null}]');
    expect(normalizeOptions(list)).toEqual([
      { value: 'Red', label: 'Red' },
      { value: '7', label: '7' },
      { value: '1', label: 'One', disabled: true },
      { value: 'x', label: 'x' },
      { value: '2024', label: '2024' },
      { value: '0', label: '0' },
    ]);
  });

  test('every level of a tree', () => {
    const text = '[{"value":1,"label":"Europe","children":[{"value":2,"label":"Paris"},"Rome"]}]';
    const tree: CascaderOption[] = JSON.parse(text);
    expect(normalizeOptions(tree)).toEqual([{ value: '1', label: 'Europe', children: [{ value: '2', label: 'Paris' }, { value: 'Rome', label: 'Rome' }] }]);
    // The app's own list is not written to.
    expect(JSON.stringify(tree)).toBe(text);
  });

  test('a list that is right is not copied, and no list yet is an empty one', () => {
    const list: CascaderOption[] = [{ value: 'a', label: 'A', children: [{ value: 'b', label: '' }] }];
    expect(normalizeOptions(list)).toBe(list);
    expect(normalizeOptions(undefined)).toEqual([]);
    expect(normalizeOptions(null)).toEqual([]);
  });
});

describe('a held list and what is offered of it', () => {
  const offered = new Set(['a', 'c']);
  test('shown is what is offered, in the order it is held', () => {
    expect(shownValues(['c', 'b', 'a'], offered)).toEqual(['c', 'a']);
    expect(shownValues(['c'], new Set())).toEqual([]);
  });
  test('the same as options: of two with one value the first one, and none while nothing is held', () => {
    const options = [{ value: 'a', label: 'A' }, { value: 'c', label: 'C' }, { value: 'a', label: 'Again' }];
    expect(shownOptions(['c', 'b', 'a'], options)).toEqual([{ value: 'c', label: 'C' }, { value: 'a', label: 'A' }]);
    expect(shownOptions([], options)).toEqual([]);
    const tree: CascaderOption[] = [{ value: 'eu', label: 'Europe', children: [{ value: 'par', label: 'Paris' }] }, { value: 'x', label: 'Other' }];
    expect(shownOptions(['x', 'par', 'gone', 'eu'], tree).map((o) => o.label)).toEqual(['Other', 'Paris', 'Europe']);
  });
  test('a choice replaces what is on screen; the values that are not offered stay, after it', () => {
    expect(withHidden(['a'], ['x', 'c', 'y'], offered)).toEqual(['a', 'x', 'y']);
    expect(withHidden([], ['c'], offered)).toEqual([]);
  });
});

describe('a value, and a default the control picked itself', () => {
  test('what is written is held as text, and no value is nothing set', () => {
    const held = new HeldValue();
    expect(held.value).toBeUndefined();
    for (const [written, value] of [['a', 'a'], [0, '0'], ['', ''], [null, undefined], ['b', 'b'], [undefined, undefined]] as const) {
      held.heard(written);
      expect(held.value).toBe(value);
    }
  });
  test('the control’s own writes are not held, and the next one is', () => {
    const held = new HeldValue();
    held.heard('a');
    held.own(() => held.heard('b'));
    expect(held.value).toBe('a');
    expect(() => held.own(() => { throw new Error('no'); })).toThrow('no');
    held.heard('b');
    expect(held.value).toBe('b');
  });
  test('on show is the held one, or a default that stays while it is offered', () => {
    const held = new HeldValue();
    const shown = (values: string[]) => {
      const options = values.map((value) => ({ value }));
      return held.shown(options, (before) => before ?? options[0])?.value;
    };
    expect(shown(['a', 'b'])).toBe('a');
    expect(shown(['z', 'a', 'b'])).toBe('a');
    expect(shown([])).toBeUndefined();
    expect(shown(['z', 'a', 'b'])).toBe('a');
    expect(shown(['z', 'b'])).toBe('z');
    expect(shown(['a', 'b', 'z'])).toBe('z');

    held.heard('c');
    expect(shown(['a', 'b'])).toBeUndefined();
    expect(shown(['a', 'c'])).toBe('c');
    // An empty value is held where an option has it, and is no value elsewhere.
    held.heard('');
    expect(shown(['a', ''])).toBe('');
    expect(shown(['a', 'b'])).toBe('a');
  });
});
