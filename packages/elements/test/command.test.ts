import { describe, expect, test } from 'bun:test';
import { commandScore, type CommandItem } from '../src/components/command';

describe('command palette search', () => {
  const page: CommandItem = { value: 'theming', label: 'Theming', description: 'One seed colour refracted into light and dark modes', keywords: ['colours'] };

  test('the label beats its keywords, which beat the description', () => {
    expect(commandScore(page, 'them')).toBe(4);
    expect(commandScore(page, 'colours')).toBe(3.75);
    expect(commandScore(page, 'refracted')).toBe(1);
  });

  test('each word of the query must be there, in any order; as one text it counts more', () => {
    const item: CommandItem = { value: 'new', label: 'Create project', keywords: ['new', 'client work'] };
    for (const query of ['new project', 'project create', ' Project  NEW ', 'proj new']) expect(commandScore(item, query), query).toBeGreaterThan(0);
    expect(commandScore(item, 'new invoice')).toBe(0);
    expect(commandScore(item, 'create project')).toBeGreaterThan(commandScore(item, 'project create'));
    expect(commandScore(item, 'client work')).toBeGreaterThan(commandScore(item, 'work client'));
  });

  test('one word may abbreviate the label; letters far apart or from several texts are no match', () => {
    const item: CommandItem = { value: 'new', label: 'Create project', keywords: ['new'] };
    for (const query of ['cp', 'crpr', 'crt', 'prjct']) expect(commandScore(item, query), query).toBe(0.5);
    for (const query of ['ctt', 'ptn', 'reat pt']) expect(commandScore(item, query), query).toBe(0);
    expect(commandScore({ value: 's', label: 'Slider', keywords: ['pm-slider', 'number', 'back', 'bar'] }, 'snackbar')).toBe(0);
    expect(commandScore({ value: 'm', label: 'Marquee', description: 'Multiple rows that scroll', keywords: ['select'] }, 'mlt slct')).toBe(0);
  });

  test('accents and case are ignored on both sides', () => {
    expect(commandScore({ value: 'a', label: 'Éditer le café' }, 'cafe')).toBe(3);
    expect(commandScore({ value: 'a', label: 'Cafe' }, 'CAFÉ')).toBe(5);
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
