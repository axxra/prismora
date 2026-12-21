import { describe, expect, test } from 'bun:test';
import { commandScore, type CommandItem } from '../src/components/command';

describe('command palette search', () => {
  const page: CommandItem = { value: 'theming', label: 'Theming', description: 'One seed colour refracted into light and dark modes', keywords: ['colours'] };

  test('the label beats its keywords, which beat the description', () => {
    expect(commandScore(page, 'them')).toBe(4);
    expect(commandScore(page, 'colours')).toBe(3);
    expect(commandScore(page, 'seed colour')).toBe(1);
  });

  test('punctuation starts a new search term without splitting letters or digits', () => {
    const item = { value: 'docs', label: 'Translation (i18n) /CLI' };
    expect(commandScore(item, 'i18n')).toBe(3);
    expect(commandScore(item, 'CLI')).toBe(3);
    expect(commandScore(item, 'lation')).toBe(2);
    expect(commandScore(item, '8n')).toBe(2);
  });

  test('the description matches as written, not letter by letter: a long text holds almost any query', () => {
    expect(commandScore(page, 'dark modes')).toBeGreaterThan(0);
    expect(commandScore(page, 'xyz')).toBe(0);
    expect(commandScore(page, 'snlg')).toBe(0);
    expect(commandScore({ value: 'a', label: 'Alpha' }, 'seed')).toBe(0);
  });
});
