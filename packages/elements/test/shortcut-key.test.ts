import { expect, test } from 'bun:test';
import { shortcut } from '../src/block-editor/kinds';
import { shortcutKey } from '../src/shortcut-key';

test.each([
  ['Latin', 'K', 'KeyK', 'k'],
  ['Russian', 'л', 'KeyK', 'k'],
  ['Greek', 'κ', 'KeyK', 'k'],
  ['Hebrew', 'ל', 'KeyK', 'k'],
  ['Arabic, two letters on one key', 'لا', 'KeyB', 'b'],
  ['Thai, a vowel sign', 'ิ', 'KeyB', 'b'],
  ['Persian, a digit', '۱', 'Digit1', '1'],
  // The letter that is typed counts, not its place.
  ['French, A where Q is', 'a', 'KeyQ', 'a'],
  ['Dvorak, a comma where W is', ',', 'KeyW', ','],
  ['Polish', 'ł', 'KeyL', 'ł'],
  ['a key with a name', 'Enter', 'Enter', 'enter'],
  ['no place known', 'л', '', 'л'],
])('the key of a shortcut: %s', (_, key, code, meant) => {
  expect(shortcutKey({ key, code })).toBe(meant);
});

test('the block editor takes its shortcuts on every keyboard', () => {
  const ctrl = { ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
  expect(shortcut({ ...ctrl, key: 'и', code: 'KeyB' })).toBe('mark:bold');
  expect(shortcut({ ...ctrl, key: 'я', code: 'KeyZ' })).toBe('undo');
});
