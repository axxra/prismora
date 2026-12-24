/** The parts of the block editor that need no page: its keys, what is typed for a block, code, and the addresses it takes. */
import { describe, expect, test } from 'bun:test';
import { indentLines } from '../src/block-editor/code';
import { embedUrl, readingStats } from '../src/block-editor/content';
import { KINDS, kindTyped, matchKinds, shortcut } from '../src/block-editor/kinds';
import { pictureUrl } from '../src/block-editor/pictures';

describe('what is typed', () => {
  test.each([['#', 'h1'], ['##', 'h2'], ['###', 'h3'], ['####', 'h4'], ['-', 'ul'], ['*', 'ul'], ['1.', 'ol'], ['[]', 'check'], ['[ ]', 'check'], ['>', 'quote'], ['!', 'callout']])(
    'a line that begins with "%s" and a space becomes %s', (typed, kind) => {
      expect(kindTyped(`${typed} `)).toBe(kind);
      // A browser writes a space at the end of a line as a no-break space.
      expect(kindTyped(`${typed}\u00a0`)).toBe(kind);
      expect(kindTyped(typed)).toBeUndefined();
      expect(kindTyped(`a ${typed} `)).toBeUndefined();
    });
  test.each(['', ' ', '##### ', '2. ', 'word ', 'constructor ', 'toString ', '__proto__ '])('"%s" is text', (line) => { expect(kindTyped(line)).toBeUndefined(); });

  const found = (typed: string) => matchKinds(typed, (kind) => (kind.id === 'h2' ? 'Überschrift 2' : kind.label)).map((kind) => kind.id);
  test('after "/" a block is found by the start of each word, by its name in the language of the page or in English', () => {
    expect(found('')).toEqual(KINDS.map((kind) => kind.id));
    expect(found('num')).toEqual(['ol']);
    expect(found('LIST')).toEqual(['ul', 'ol']);
    expect(found('head 2')).toEqual(['h2']);
    expect(found('über')).toEqual(['h2']);
    expect(found('todo')).toEqual(['check']);
    // Not inside a word: "unordered" is another list.
    expect(found('ordered')).toEqual(['ol']);
    expect(found('eading')).toEqual([]);
  });
});

describe('shortcuts', () => {
  const press = (keys: string) => {
    const parts = keys.split('+');
    return shortcut({ key: parts.at(-1) ?? '', ctrlKey: parts.includes('Ctrl'), metaKey: parts.includes('Cmd'), altKey: parts.includes('Alt'), shiftKey: parts.includes('Shift') });
  };
  test.each([
    ['Ctrl+b', 'mark:bold'], ['Cmd+b', 'mark:bold'], ['Ctrl+i', 'mark:italic'], ['Ctrl+u', 'mark:underline'], ['Ctrl+e', 'mark:code'], ['Ctrl+k', 'mark:link'],
    ['Ctrl+Shift+X', 'mark:strike'], ['Ctrl+Shift+H', 'mark:mark'],
    ['Ctrl+z', 'undo'], ['Ctrl+Shift+Z', 'redo'], ['Ctrl+y', 'redo'],
    ['Ctrl+Shift+L', 'align:'], ['Ctrl+Shift+E', 'align:center'], ['Ctrl+Shift+R', 'align:right'], ['Ctrl+Shift+J', 'align:justify'],
    ['Ctrl+Alt+0', 'turn:p'], ['Ctrl+Alt+4', 'turn:h4'], ['Ctrl+Enter', 'tick'],
    // "/" needs Shift on many keyboards.
    ['Ctrl+/', 'menu'], ['Ctrl+Shift+/', 'menu'], ['Alt+F10', 'tools'],
    ['Alt+Shift+ArrowUp', 'up'], ['Alt+Shift+ArrowDown', 'down'],
  ])('%s is %s', (keys, command) => { expect(press(keys)).toBe(command); });
  test.each(['b', 'Shift+B', '/', 'Enter', 'Tab', 'Escape', 'F10', 'Ctrl+a', 'Ctrl+c', 'Ctrl+v', 'Ctrl+Shift+V', 'Ctrl+Alt+5', 'Ctrl+Alt+e', 'Alt+ArrowUp', 'Alt+b', 'Shift+ArrowUp'])(
    '%s is left to the browser', (keys) => { expect(press(keys)).toBeUndefined(); });
});

describe('Tab in code', () => {
  /** The text with the selection written into it as "[" and "]". */
  const indent = (marked: string, out = false) => {
    const start = marked.indexOf('[');
    const end = marked.indexOf(']') - 1;
    const made = indentLines(marked.replace(/[[\]]/g, ''), start, end, out);
    return `${made.text.slice(0, made.start)}[${made.text.slice(made.start, made.end)}]${made.text.slice(made.end)}`;
  };
  test('moves every line the selection touches, and the same characters stay selected', () => {
    expect(indent('one\nt[wo\nth]ree\nfour')).toBe('one\n  t[wo\n  th]ree\nfour');
    expect(indent('one\n  t[wo\n  th]ree\nfour', true)).toBe('one\nt[wo\nth]ree\nfour');
  });
  test('leaves the line alone that only the end of the selection reaches, and an empty one', () => {
    expect(indent('[one\n]two')).toBe('  [one\n]two');
    expect(indent('[one\n\ntwo]')).toBe('  [one\n\n  two]');
  });
  test('moves out by up to two spaces or a tab, and gives the text back when there is nothing to move', () => {
    expect(indent('[   one\n two\n\tthree]', true)).toBe('[ one\ntwo\nthree]');
    expect(indent('[one]', true)).toBe('[one]');
    // The caret in the spaces that go stays on its line.
    expect(indent('one\n []  two', true)).toBe('one\n[] two');
  });
});

describe('addresses', () => {
  test.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=3', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    [' https://youtu.be/dQw4w9WgXcQ ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'],
    ['https://vimeo.com/123456789', 'https://player.vimeo.com/video/123456789'],
    ['https://player.vimeo.com/video/123456789', 'https://player.vimeo.com/video/123456789'],
  ])('%s is the video %s', (typed, player) => { expect(embedUrl(typed)).toBe(player); });
  test.each(['', 'text', 'http://youtu.be/dQw4w9WgXcQ', 'https://youtube.com.example/watch?v=dQw4w9WgXcQ', 'https://example.com/watch?v=dQw4w9WgXcQ', 'https://youtu.be/a"b', 'https://vimeo.com/about', 'javascript:alert(1)'])(
    '%j is no video', (typed) => { expect(embedUrl(typed)).toBeUndefined(); });

  test.each(['https://example.com/a.png', 'http://example.com/a.png', '//cdn.example.com/a.png', '/a.png', 'a.png', '../a.png', 'blob:https://example.com/1', 'data:image/png;base64,AAAA', 'data:image/avif;base64,AAAA'])(
    '%s is a picture', (src) => { expect(pictureUrl(src)).toBe(src); });
  test.each(['', 'javascript:alert(1)', 'java\nscript:alert(1)', 'data:image/svg+xml,x', 'data:text/html;base64,AAAA', 'ftp://example.com/a.png'])(
    '%j is no picture', (src) => { expect(pictureUrl(src)).toBeUndefined(); });
});

test('the words of a text are counted in every script, and no text takes less than a minute', () => {
  expect(readingStats('')).toEqual({ words: 0, minutes: 1 });
  expect(readingStats("It's a well-known café, 2 of 3.")).toEqual({ words: 7, minutes: 1 });
  expect(readingStats('Привет, мир')).toEqual({ words: 2, minutes: 1 });
  expect(readingStats('word '.repeat(700))).toEqual({ words: 700, minutes: 3 });
});
