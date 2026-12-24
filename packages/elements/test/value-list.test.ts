import { describe, expect, test } from 'bun:test';
import { ValueList, toList } from '../src/value-list';

describe('a selection behind a `value` text', () => {
  test('toList reads an array, a JSON array and comma-separated text', () => {
    expect(toList(['a', 1])).toEqual(['a', '1']);
    expect(toList('["Portland, OR","Salem"]')).toEqual(['Portland, OR', 'Salem']);
    expect(toList(' a, b ,,c ')).toEqual(['a', 'b', 'c']);
    expect(toList('[not json')).toEqual(['[not json']);
    expect([toList(7), toList(0)]).toEqual([['7'], ['0']]);
    expect(toList(undefined)).toEqual([]);
  });

  test('a written list is read back as it was, commas included', () => {
    const list = new ValueList();
    const text = list.write(['Portland, OR', 'Salem']);
    expect(text).toBe('Portland, OR,Salem');
    expect(list.read(text)).toEqual(['Portland, OR', 'Salem']);
  });

  test('any other text is read as a list: the comma shorthand and a JSON array', () => {
    const list = new ValueList();
    list.write(['Portland, OR']);
    expect(list.read('a,b')).toEqual(['a', 'b']);
    expect(list.read('["c, d"]')).toEqual(['c, d']);
    expect(list.read('')).toEqual([]);
    expect(list.read(undefined)).toEqual([]);
  });

  test('what it hands out is a copy, and the form state reads back as the same list', () => {
    const list = new ValueList();
    const text = list.write(['a, b', 'c']);
    list.read(text).push('d');
    expect(list.read(text)).toEqual(['a, b', 'c']);
    expect(new ValueList().read(list.state(text))).toEqual(['a, b', 'c']);
  });
});
