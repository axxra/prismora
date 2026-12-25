/**
 * `<pm-block-editor>` in a real browser (standalone build + prismora.css): the document stays whole through every
 * command, its menus and blocks are reached with keys alone, and what other tools wrote comes in and goes out with its
 * text, its lines and its pictures. Each test starts from an empty page. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import type { DocBlock } from '@prismora/elements/block-editor';
import { BROWSER, eventually, launch, serve } from './serve';

setDefaultTimeout(40_000);
let browser: Browser;
let ctx: BrowserContext;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];
const watch = (p: Page) => {
  p.setDefaultTimeout(10_000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
};

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
  // Pictures of the documents below exist nowhere: every address outside the fixture answers with one pixel.
  await ctx.route(/\.(png|jpe?g|gif|webp)$/, (route) => route.fulfill({ contentType: 'image/gif', body: Buffer.from(PIXEL.slice(PIXEL.indexOf(',') + 1), 'base64') }));
  page = await ctx.newPage();
  watch(page);
  // Its own limit: the first browser start on a CI runner can take over the time a test gets.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });
beforeEach(async () => {
  errors.length = 0;
  await start(page);
});
afterEach(() => { expect(errors).toEqual([]); });

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=';

async function start(p: Page) {
  await p.goto('about:blank');
  await p.goto(url);
  await p.waitForFunction(() => !!customElements.get('pm-block-editor'));
}
/** Two frames: a selection made by a script has been told to the page, and what it changed is drawn. */
const drawn = (p = page) => p.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));

/** Write an editor into the page, between two fields a Tab can leave it to. */
async function open(html: string, attrs = '', p = page) {
  await p.evaluate(([html, attrs]) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = `<input id="before" aria-label="Before"><form id="form"><pm-block-editor label="Article" name="body" ${attrs}></pm-block-editor></form><input id="after" aria-label="After">`;
    tpl.content.querySelector('pm-block-editor')!.setAttribute('value', html!);
    document.getElementById('stage')!.replaceChildren(tpl.content);
  }, [html, attrs]);
  await drawn(p);
}
const value = (p = page) => p.evaluate(() => document.querySelector('pm-block-editor')!.value);
const doc = () => page.locator('pm-block-editor .pm-be-doc');

/** Put the caret in the text of the first match of a selector: a number of characters in, or at its end. */
async function caret(selector: string, at: number | 'end' = 'end', p = page) {
  await select(selector, at, selector, at, p);
}
/** Select from a place in the text of one element to a place in another. */
async function select(from: string, fromAt: number | 'end', to: string, toAt: number | 'end', p = page) {
  await p.evaluate(([from, fromAt, to, toAt]) => {
    const root = document.querySelector<HTMLElement>('pm-block-editor .pm-be-doc')!;
    const place = (selector: string, at: number | 'end'): [Node, number] => {
      const el = root.querySelector(selector)!;
      const texts = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let left = at === 'end' ? Infinity : at;
      let last: [Node, number] = [el, 0];
      for (let t = texts.nextNode(); t; t = texts.nextNode()) {
        const length = t.nodeValue!.length;
        if (left <= length) return [t, left];
        left -= length;
        last = [t, length];
      }
      return last;
    };
    root.focus();
    const [a, ao] = place(from, fromAt);
    const [f, fo] = place(to, toAt);
    getSelection()!.setBaseAndExtent(a, ao, f, fo);
  }, [from, fromAt, to, toAt] as const);
  await drawn(p);
}

/** What a document says: its words (two blocks without a gap between them count as one word), its pictures, its lists. */
const read = (html: string) => page.evaluate((html) => {
  const INLINE = new Set(['A', 'ABBR', 'B', 'CODE', 'EM', 'FONT', 'I', 'IMG', 'KBD', 'LABEL', 'MARK', 'S', 'SMALL', 'SPAN', 'STRONG', 'SUB', 'SUP', 'U']);
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  let text = '';
  const walk = (node: Node) => {
    for (const n of node.childNodes) {
      if (n instanceof Text) text += n.data;
      else if (n instanceof Element && !['SCRIPT', 'STYLE'].includes(n.tagName)) {
        const line = !INLINE.has(n.tagName);
        if (line) text += ' ';
        walk(n);
        if (line) text += ' ';
      }
    }
  };
  walk(body);
  const depth = (li: Element) => { let d = 0; for (let p = li.parentElement; p; p = p.parentElement) if (p.tagName === 'LI') d++; return d; };
  return {
    words: text.split(/\s+/).filter(Boolean),
    pictures: [...body.querySelectorAll('img')].map((i) => i.getAttribute('src')),
    items: [...body.querySelectorAll('li')].map(depth),
    blocks: [...body.children].map((b) => b.tagName),
  };
}, html);

/** What has the focus (the text, the open list, a tool, a field) and the option it names. */
const focus = () => page.evaluate(() => {
  const a = document.activeElement;
  const named = a?.getAttribute('aria-activedescendant');
  return {
    on: !a ? '' : a.matches('.pm-be-doc') ? 'text' : a.matches('[role="listbox"]') ? 'list' : (a as HTMLElement).dataset['cmd'] ?? (a.id || a.tagName),
    option: named ? document.getElementById(named)?.querySelector('.pm-option-label')?.textContent ?? 'missing' : '',
    open: !!document.querySelector('.pm-be-menu:popover-open'),
  };
});
/** In an open menu: down with the arrow key until the option is named, then Enter. */
async function choose(option: string) {
  for (let i = 0; i < 40 && (await focus()).option !== option; i++) await page.keyboard.press('ArrowDown');
  expect((await focus()).option).toBe(option);
  await page.keyboard.press('Enter');
  await drawn();
}

const LIST = '<ul><li>Fruit<ul><li>Apple</li><li>Pear</li></ul></li><li>Bread</li></ul>';
const TABLE = '<table><tbody><tr><th>Plan</th><th>Price</th></tr><tr><td>Team</td><td>49</td></tr></tbody></table><p>after</p>';
const FIGURE = `<p>One</p><figure><img src="${PIXEL}" alt="A"><figcaption>Cap</figcaption></figure><p>Two</p>`;

describe('commands keep the document', () => {
  const KINDS = ['Text', 'Heading 1', 'Heading 2', 'Heading 3', 'Heading 4', 'Bulleted list', 'Numbered list', 'Checklist', 'Quote', 'Callout', 'Code'];
  const LISTS = ['Bulleted list', 'Numbered list', 'Checklist'];
  const SOURCES: Record<string, string> = {
    'a paragraph with marks, a picture and two lines': `<p>Press <img src="${PIXEL}" alt="Play"> <strong>now</strong><br>or later</p>`,
    'a heading': '<h2>Release <em>notes</em></h2>',
    'a quote with a list in it': '<blockquote>Wise words<ul><li>One</li><li>Two<ul><li>Deep</li></ul></li></ul></blockquote>',
    'a callout of two lines': '<aside data-tone="warning">Mind the<br>gap</aside>',
    'a bulleted list three levels deep': `<ul><li>Fruit<ul><li>Apple</li><li>Pear<ul><li>Conference</li></ul></li></ul></li><li>Bread <img src="${PIXEL}" alt="Loaf"></li></ul>`,
    'a numbered list with a list in it': '<ol start="3"><li>Fruit<ol><li>Apple</li></ol></li><li>Bread</li></ol>',
    'a checklist with a list in it': '<ul data-checklist><li data-checked="true">Fruit<ul data-checklist><li data-checked="true">Apple</li><li>Pear</li></ul></li><li>Bread</li></ul>',
    'code of three lines': '<pre data-lang="ts"><code>if (a) {\n  run()\n}</code></pre>',
  };
  for (const [name, html] of Object.entries(SOURCES)) {
    test(`turning ${name} into any other block keeps its words, its pictures and what is nested`, async () => {
      const before = await read(html);
      for (const kind of KINDS) {
        await open(html);
        await caret('*', 1);
        await page.locator('.pm-be-type').click();
        await page.locator('.pm-be-menu [role="option"]').filter({ has: page.getByText(kind, { exact: true }) }).click();
        await drawn();
        const now = await value();
        const after = await read(now);
        expect(after.words, `${kind}: ${now}`).toEqual(before.words);
        expect(after.pictures, `${kind}: ${now}`).toEqual(before.pictures);
        // Between lists the items keep their level; to text each item is a block of its own.
        if (LISTS.includes(kind) && /^<[uo]l/.test(html)) expect(after.items, now).toEqual(before.items);
        if (['Text', 'Heading 2'].includes(kind) && /^<[uo]l/.test(html)) expect(after.blocks, now).toEqual(before.items.map(() => (kind === 'Text' ? 'P' : 'H2')));
        await page.keyboard.press('ControlOrMeta+z');
        expect((await read(await value())).words, `undo of ${kind}`).toEqual(before.words);
      }
    });
  }

  test('a list becomes another list in place: its nested lists of the same kind too, others stay as they are', async () => {
    await open('<ul><li>a<ul><li>b</li></ul></li><li>c<ol><li>d</li></ol></li></ul>');
    await caret('li');
    await page.locator('[data-cmd="kind:ol"]').click();
    expect(await value()).toBe('<ol><li>a<ol><li>b</li></ol></li><li>c<ol><li>d</li></ol></li></ol>');
    await page.locator('[data-cmd="kind:check"]').click();
    expect(await value()).toBe('<ul data-checklist=""><li>a<ul data-checklist=""><li>b</li></ul></li><li>c<ul data-checklist=""><li>d</li></ul></li></ul>');
    await page.locator('[data-cmd="kind:check"]').click();
    expect(await value()).toBe('<p>a</p><p>b</p><p>c</p><p>d</p>');
  });

  test('code becomes text with its lines, and text with line breaks becomes lines of code', async () => {
    await open('<pre><code>one\ntwo</code></pre>');
    await caret('code');
    await page.keyboard.press('ControlOrMeta+Alt+0');
    expect(await value()).toBe('<p>one<br>two</p>');
    await page.locator('.pm-be-type').click();
    await page.locator('.pm-be-menu [role="option"]').filter({ has: page.getByText('Code', { exact: true }) }).click();
    expect(await value()).toBe('<pre><code>one\ntwo</code></pre>');
  });

  test('Backspace at the start of a list takes the first item out, and nothing is lost', async () => {
    await open(LIST);
    await caret('li', 0);
    await page.keyboard.press('Backspace');
    expect(await value()).toBe('<p>Fruit</p><ul><li>Apple</li><li>Pear</li><li>Bread</li></ul>');
  });

  test('Enter, Backspace and Delete do the same in every browser, and typing goes on in the right place', async () => {
    const CHECKS = '<ul data-checklist=""><li data-checked="true">One</li></ul>';
    const EMPTY = '<ul><li>first</li><li><br></li><li>next</li></ul>';
    const NESTED = '<ul><li>first<ul><li><br></li></ul></li><li>next</li></ul>';
    const ONLY = '<p>before</p><ul><li><br></li></ul><p>after</p>';
    const PICTURE = '<p>before</p><figure><img src="/a.png" alt="A"><figcaption>One</figcaption></figure><p>after</p>';
    const CASES: [html: string, selector: string, at: number, key: string, expected: string][] = [
      ['<blockquote>One two</blockquote>', 'blockquote', 4, 'Enter', '<blockquote>One </blockquote><blockquote>Xtwo</blockquote>'],
      ['<aside data-tone="info">One two</aside>', 'aside', 4, 'Enter', '<aside data-tone="info">One </aside><aside data-tone="info">Xtwo</aside>'],
      ['<ul><li>One two<ul><li>in</li></ul></li></ul>', 'li', 4, 'Enter', '<ul><li>One </li><li>Xtwo<ul><li>in</li></ul></li></ul>'],
      ['<ul><li>One<ul><li>in</li></ul></li></ul>', 'li', 3, 'Enter', '<ul><li>One</li><li>X<ul><li>in</li></ul></li></ul>'],
      // The new item of a checklist is not done yet, on either side of the one that is.
      [CHECKS, 'li', 0, 'Enter', '<ul data-checklist=""><li><br></li><li data-checked="true">XOne</li></ul>'],
      [CHECKS, 'li', 3, 'Enter', '<ul data-checklist=""><li data-checked="true">One</li><li>X</li></ul>'],
      // Enter takes an empty item out of its list, the other two take it away.
      [EMPTY, 'li:nth-child(2)', 0, 'Enter', '<ul><li>first</li></ul><p>X</p><ul><li>next</li></ul>'],
      [EMPTY, 'li:nth-child(2)', 0, 'Backspace', '<ul><li>firstX</li><li>next</li></ul>'],
      [EMPTY, 'li:nth-child(2)', 0, 'Delete', '<ul><li>first</li><li>Xnext</li></ul>'],
      [NESTED, 'li li', 0, 'Enter', '<ul><li>first</li><li>X</li><li>next</li></ul>'],
      [NESTED, 'li li', 0, 'Backspace', '<ul><li>firstX</li><li>next</li></ul>'],
      [NESTED, 'li li', 0, 'Delete', '<ul><li>first</li><li>Xnext</li></ul>'],
      [ONLY, 'li', 0, 'Enter', '<p>before</p><p>X</p><p>after</p>'],
      [ONLY, 'li', 0, 'Backspace', '<p>before</p><p>X</p><p>after</p>'],
      [ONLY, 'li', 0, 'Delete', '<p>before</p><p>Xafter</p>'],
      ['<ul><li>first<ul><li>One</li></ul></li><li>next</li></ul>', 'li li', 3, 'Delete', '<ul><li>first<ul><li>OneXnext</li></ul></li></ul>'],
      // What follows an empty heading or quote does not become one.
      ['<h2><br></h2><p>after</p>', 'h2', 0, 'Delete', '<p>Xafter</p>'],
      ['<blockquote><br></blockquote><p>after</p>', 'blockquote', 0, 'Delete', '<p>Xafter</p>'],
      // A caption keeps its words, and takes none from the lines around the picture.
      [PICTURE, 'figcaption', 0, 'Backspace', PICTURE.replace('One', 'XOne')],
      [PICTURE, 'figcaption', 3, 'Delete', PICTURE.replace('One', 'OneX')],
    ];
    for (const [html, selector, at, key, expected] of CASES) {
      await open(html);
      await caret(selector, at);
      await page.keyboard.press(key);
      await page.keyboard.type('X');
      // Chrome and WebKit leave the <br> of an empty line in front of a list. Nobody sees it there.
      expect((await value()).replaceAll('&nbsp;', ' ').replace('X<br><ul>', 'X<ul>'), `${key} at ${at} in ${html}`).toBe(expected);
      await page.keyboard.press('ControlOrMeta+z');
      await page.keyboard.press('ControlOrMeta+z');
      expect((await read(await value())).words, `undo of ${key} at ${at} in ${html}`).toEqual((await read(html)).words);
    }
  });

  test('Enter on a phone, which has no key name while words are suggested, is a new line of code too', async () => {
    await open('<pre><code>one two</code></pre>');
    await caret('code', 3);
    await doc().evaluate((el) => el.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertParagraph', bubbles: true, cancelable: true })));
    expect(await value()).toBe('<pre><code>one\n two</code></pre>');
  });

  test('several selected blocks are turned and aligned together', async () => {
    await open('<p>One</p><p>Two</p><p>Three</p><p>Four</p>');
    await select('p:nth-child(1)', 1, 'p:nth-child(3)', 2);
    await page.locator('[data-cmd="kind:ol"]').click();
    expect(await value()).toBe('<ol><li>One</li><li>Two</li><li>Three</li></ol><p>Four</p>');
    await page.locator('[data-cmd="kind:ol"]').click();
    expect(await value()).toBe('<p>One</p><p>Two</p><p>Three</p><p>Four</p>');
    await select('p:nth-child(2)', 0, 'p:nth-child(3)', 'end');
    await page.keyboard.press('ControlOrMeta+Shift+e');
    expect(await value()).toBe('<p>One</p><p style="text-align: center">Two</p><p style="text-align: center">Three</p><p>Four</p>');
  });

  test('a table and a picture cannot be turned into something else: the buttons are off and the shortcut does nothing', async () => {
    const tools = () => page.evaluate(() => [...document.querySelectorAll<HTMLButtonElement>('.pm-be-type, [data-cmd^="kind:"]')].map((b) => b.disabled));
    for (const [html, at] of [[TABLE, 'td'], [FIGURE, 'figcaption']] as const) {
      await open(html);
      const before = await value();
      await caret('p');
      expect(new Set(await tools())).toEqual(new Set([false]));
      await caret(at);
      expect(new Set(await tools())).toEqual(new Set([true]));
      await page.keyboard.press('ControlOrMeta+Alt+2');
      expect(await value()).toBe(before);
    }
    // The block menu does not open in a caption either: it would act on the whole picture.
    await page.keyboard.type(' /head');
    await drawn();
    expect((await focus()).open).toBe(false);
    expect(await value()).toContain('<figcaption>Cap /head</figcaption>');
  });

  const MARKS = [['ControlOrMeta+b', 'strong'], ['ControlOrMeta+i', 'em'], ['ControlOrMeta+u', 'u'], ['ControlOrMeta+Shift+x', 's'], ['ControlOrMeta+e', 'code'], ['ControlOrMeta+Shift+h', 'mark']] as const;
  for (const [keys, tag] of MARKS) {
    test(`<${tag}> over several blocks marks the text of each one and leaves the blocks alone`, async () => {
      const cases = [
        ['<p>First paragraph</p><p>Second paragraph</p>', 'p:first-child', 6, 'p:last-child', 6, `<p>First <${tag}>paragraph</${tag}></p><p><${tag}>Second</${tag}> paragraph</p>`],
        ['<ul><li>one two</li><li>three four</li></ul>', 'li:first-child', 4, 'li:last-child', 5, `<ul><li>one <${tag}>two</${tag}></li><li><${tag}>three</${tag}> four</li></ul>`],
        ['<table><tbody><tr><td>Team</td><td>49 euro</td></tr></tbody></table>', 'td:first-child', 1, 'td:last-child', 2, `<table><tbody><tr><td>T<${tag}>eam</${tag}></td><td><${tag}>49</${tag}> euro</td></tr></tbody></table>`],
      ] as const;
      for (const [html, from, fromAt, to, toAt, marked] of cases) {
        await open(html);
        await select(from, fromAt, to, toAt);
        await page.keyboard.press(keys);
        expect(await value()).toBe(marked);
        // The same key takes it off again.
        await page.keyboard.press(keys);
        expect(await value()).toBe(html);
      }
    });
  }

  test('highlight goes around a selection with other marks in it, over a part of a highlight, and never into code', async () => {
    await open('<p>One <strong>two</strong> three <mark>four</mark> five</p><pre><code>run()</code></pre><p>Six</p>');
    await select('p', 4, 'p', 16);
    await page.keyboard.press('ControlOrMeta+Shift+h');
    expect(await value()).toBe('<p>One <mark><strong>two</strong> three four</mark> five</p><pre><code>run()</code></pre><p>Six</p>');
    await select('p', 8, 'p', 13);
    await page.keyboard.press('ControlOrMeta+Shift+h');
    expect(await value()).toBe('<p>One <mark><strong>two</strong> </mark>three<mark> four</mark> five</p><pre><code>run()</code></pre><p>Six</p>');
    await select('p', 19, 'p:last-child', 3);
    await page.keyboard.press('ControlOrMeta+Shift+h');
    expect(await value()).toBe('<p>One <mark><strong>two</strong> </mark>three<mark> four</mark> <mark>five</mark></p><pre><code>run()</code></pre><p><mark>Six</mark></p>');
  });

  test('a mark chosen with nothing selected is on for what is typed next', async () => {
    await open('<p>Hello</p>');
    await caret('p');
    await page.keyboard.press('ControlOrMeta+b');
    expect(await page.locator('.pm-be-toolbar [data-cmd="mark:bold"]').getAttribute('aria-pressed')).toBe('true');
    await page.keyboard.type(' word');
    await page.keyboard.press('ControlOrMeta+b');
    await page.keyboard.type(' end');
    expect((await value()).replaceAll('&nbsp;', ' ')).toBe('<p>Hello<strong> word</strong> end</p>');
  });

  test('Delete before a picture, a divider or a table chooses it and keeps the text; a second press removes it', async () => {
    for (const [island, tag] of [[`<figure><img src="${PIXEL}" alt="A"><figcaption>Cap</figcaption></figure>`, 'FIGURE'], ['<hr>', 'HR'], ['<table><tbody><tr><td>1</td></tr></tbody></table>', 'TABLE']] as const) {
      await open(`<p>A long sentence.</p>${island}<p>Next</p>`);
      const before = await value();
      await caret('p');
      await page.keyboard.press('Delete');
      expect(await value()).toBe(before);
      expect(await page.evaluate(() => document.querySelector('.pm-be-doc > [data-selected]')?.tagName)).toBe(tag);
      await page.keyboard.press('Delete');
      expect(await value()).toBe('<p>A long sentence.</p><p>Next</p>');
    }
  });

  test('Tab and Shift+Tab in code move the selected lines, and never replace them', async () => {
    await open('<pre><code>line1\nline2\nline3</code></pre>');
    await select('code', 2, 'code', 9);
    await page.keyboard.press('Tab');
    expect(await value()).toBe('<pre><code>  line1\n  line2\nline3</code></pre>');
    await page.keyboard.press('Shift+Tab');
    expect(await value()).toBe('<pre><code>line1\nline2\nline3</code></pre>');
  });

  // The keys of a phone say nothing, only the text arrives: a sign on its own, a word while it is composed.
  test.skipIf(BROWSER !== 'chromium')('what is typed on a phone starts a heading, a list, a quote and the block menu', async () => {
    const phone = await ctx.newCDPSession(page);
    const press = async (send: () => Promise<unknown>) => {
      const key = { key: 'Unidentified', windowsVirtualKeyCode: 229 };
      await phone.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...key });
      await send();
      await phone.send('Input.dispatchKeyEvent', { type: 'keyUp', ...key });
    };
    const signs = async (text: string) => { for (const sign of text) await press(() => phone.send('Input.insertText', { text: sign })); };
    const word = async (text: string) => {
      for (let n = 1; n <= text.length; n++) await press(() => phone.send('Input.imeSetComposition', { text: text.slice(0, n), selectionStart: n, selectionEnd: n }));
      await phone.send('Input.insertText', { text });
    };
    for (const [start, html] of [['# ', '<h1>Title</h1>'], ['- ', '<ul><li>Title</li></ul>'], ['1. ', '<ol><li>Title</li></ol>'], ['[] ', '<ul data-checklist=""><li>Title</li></ul>'], ['> ', '<blockquote>Title</blockquote>']] as const) {
      await open('<p></p>');
      await doc().click();
      await signs(start);
      await word('Title');
      expect(await value()).toBe(html);
    }
    await open('<p></p>');
    await doc().click();
    await signs('/');
    await word('num');
    await drawn();
    expect(await focus()).toEqual({ on: 'text', option: 'Numbered list', open: true });
    await page.keyboard.press('Enter');
    await word('first');
    expect(await value()).toBe('<ol><li>first</li></ol>');
    await phone.detach();
  });

  test('a slash in a sentence stays a slash', async () => {
    for (const [typed, stays] of [['Yes / no', 'Yes / no'], ['60 km / h', '60 km / h'], ['Tea and / or', 'Tea and / or'], ['1 /4 cup', '1 /4 cup']] as const) {
      await open('<p></p>');
      await doc().click();
      await page.keyboard.type(typed);
      await page.keyboard.press('Enter');
      await page.keyboard.type('next');
      expect((await value()).replaceAll('&nbsp;', ' ')).toBe(`<p>${stays}</p><p>next</p>`);
    }
    // "/" and the start of a word still finds a block.
    await open('<p></p>');
    await doc().click();
    await page.keyboard.type('/num');
    await drawn();
    expect(await focus()).toEqual({ on: 'text', option: 'Numbered list', open: true });
    await page.keyboard.press('Enter');
    await page.keyboard.type('first');
    expect(await value()).toBe('<ol><li>first</li></ol>');
  });

  test('selected text dragged to another place moves there', async () => {
    await open('<p>One TWO three.</p><p>Second line of text.</p>');
    await select('p', 4, 'p', 8);
    const at = await page.evaluate(() => {
      const from = getSelection()!.getRangeAt(0).getBoundingClientRect();
      const text = document.querySelector('.pm-be-doc > p:nth-child(2)')!.firstChild!;
      const r = document.createRange();
      r.setStart(text, 7);
      r.setEnd(text, 8);
      const to = r.getBoundingClientRect();
      return { x: from.x + from.width / 2, y: from.y + from.height / 2, toX: to.x, toY: to.y + to.height / 2 };
    });
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 8, at.y + 4);
    await page.mouse.move(at.toX, at.toY, { steps: 6 });
    await page.mouse.up();
    await eventually(async () => expect((await read(await value())).words).toEqual(['One', 'three.', 'Second', 'TWO', 'line', 'of', 'text.']));
    expect((await read(await value())).blocks).toEqual(['P', 'P']);
  });

  test('rows and columns are added and removed where the caret is, also in a table with joined cells', async () => {
    await open('<table><tbody><tr><th colspan="2">Head</th><th>C</th></tr><tr><td rowspan="2">1</td><td>2</td><td>3</td></tr><tr><td>5</td><td>6</td></tr></tbody></table>');
    await caret('tr:nth-child(3) td:first-child');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Remove the column');
    expect(await value()).toBe('<table><tbody><tr><th>Head</th><th>C</th></tr><tr><td rowspan="2">1</td><td>3</td></tr><tr><td>6</td></tr></tbody></table>');
    await caret('tr:nth-child(2) td:last-child');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Add a row');
    expect(await value()).toBe('<table><tbody><tr><th>Head</th><th>C</th></tr><tr><td rowspan="3">1</td><td>3</td></tr><tr><td><br></td></tr><tr><td>6</td></tr></tbody></table>');
    await caret('tr:nth-child(2) td:first-child');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Remove the row');
    expect(await value()).toBe('<table><tbody><tr><th>Head</th><th>C</th></tr><tr><td rowspan="2">1</td><td><br></td></tr><tr><td>6</td></tr></tbody></table>');
  });
});

describe('checklist', () => {
  const TASKS = '<ul data-checklist><li>Buy milk<ul data-checklist><li>Oat</li></ul></li><li data-checked="true">Call Ada</li></ul>';
  /** The middle of the drawn box of an item. */
  const box = (n: number, p = page) => p.evaluate((n) => {
    const li = document.querySelectorAll('.pm-be-doc li')[n]!;
    const r = li.getBoundingClientRect();
    const b = getComputedStyle(li, '::before');
    const half = parseFloat(b.inlineSize) / 2;
    const inset = parseFloat(b.insetInlineStart) || 0;
    return { x: getComputedStyle(li).direction === 'rtl' ? r.right - inset - half : r.left + inset + half, y: r.top + parseFloat(b.insetBlockStart) + half };
  }, n);
  const ticked = (p = page) => p.evaluate(() => [...document.querySelectorAll('.pm-be-doc li')].map((li) => li.getAttribute('data-checked') === 'true'));

  for (const dir of ['ltr', 'rtl']) {
    test(`a click on a box ticks its item and no other, a second click unticks it (${dir})`, async () => {
      await page.evaluate((dir) => document.documentElement.setAttribute('dir', dir), dir);
      await open(TASKS);
      const click = async (n: number) => { const at = await box(n); await page.mouse.click(at.x, at.y); };
      await click(0);
      expect(await ticked()).toEqual([true, false, true]);
      await click(1);
      expect(await ticked()).toEqual([true, true, true]);
      await click(0);
      await click(2);
      expect(await ticked()).toEqual([false, true, false]);
      expect(await value()).toBe('<ul data-checklist=""><li>Buy milk<ul data-checklist=""><li data-checked="true">Oat</li></ul></li><li>Call Ada</li></ul>');
      await page.keyboard.press('ControlOrMeta+z');
      expect(await ticked()).toEqual([false, true, true]);
      // A click on the words puts the caret there and ticks nothing.
      await page.locator('.pm-be-doc li').last().click({ position: { x: 60, y: 8 } });
      expect(await ticked()).toEqual([false, true, true]);
    });
  }

  test('Ctrl+Enter ticks the item with the caret, a read-only list cannot be ticked', async () => {
    await open(TASKS);
    await caret('li li');
    await page.keyboard.press('Control+Enter');
    expect(await ticked()).toEqual([false, true, true]);
    await open(TASKS, 'readonly');
    const at = await box(0);
    await page.mouse.click(at.x, at.y);
    expect(await ticked()).toEqual([false, false, true]);
  });

  test('a tap on a box ticks it and leaves the keyboard of a phone closed; a swipe that starts there only scrolls', async () => {
    // Firefox has touch, but no phone to imitate.
    const phone = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: BROWSER !== 'firefox' });
    try {
      const p = await phone.newPage();
      watch(p);
      await start(p);
      await open(`<ul data-checklist>${Array.from({ length: 40 }, (_, i) => `<li>Task ${i}</li>`).join('')}</ul>`, '', p);
      const at = await box(5, p);
      await p.evaluate(() => { const seen: string[] = []; Object.assign(window, { seen }); for (const type of ['pm-input', 'pm-change'] as const) document.querySelector('pm-block-editor')!.addEventListener(type, () => seen.push(type)); });
      await p.touchscreen.tap(at.x, at.y);
      await eventually(async () => expect((await ticked(p)).indexOf(true)).toBe(5));
      expect(await p.evaluate(() => document.activeElement === document.body)).toBe(true);
      // Nobody is writing: as with a checkbox, the change is done at once.
      expect(await p.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['pm-input', 'pm-change']);
      if (BROWSER !== 'chromium') return; // a swipe is sent through Chrome's protocol
      const cdp = await phone.newCDPSession(p);
      const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: at.x, y }] });
      await touch('touchStart', at.y);
      for (let y = at.y - 20; y > at.y - 160; y -= 20) { await touch('touchMove', y); await drawn(p); }
      await touch('touchEnd');
      await eventually(async () => expect(await p.evaluate(() => scrollY)).toBeGreaterThan(40));
      expect((await ticked(p)).filter(Boolean)).toHaveLength(1);
    } finally { await phone.close(); }
  });
});

describe('keyboard', () => {
  /** From the field before the editor into its toolbar, and along it to a tool. */
  async function toTool(cmd: string) {
    await page.locator('#before').focus();
    await page.keyboard.press('Tab');
    // Firefox stops at a row that scrolls first.
    if ((await focus()).on === 'DIV') await page.keyboard.press('Tab');
    for (let i = 0; i < 20 && (await focus()).on !== cmd; i++) await page.keyboard.press('ArrowRight');
    expect((await focus()).on).toBe(cmd);
  }

  test('each menu of the toolbar opens, moves and chooses with keys, and Escape gives the focus back to its button', async () => {
    for (const [cmd, first, second, expected] of [
      ['type', 'Text', 'Heading 2', '<h2>One</h2>'],
      ['align', 'Align start', 'Align end', '<p style="text-align: right">One</p>'],
      ['insert', 'Image', 'Table', '<p>One</p><table><tbody><tr><th><br></th><th><br></th><th><br></th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></tbody></table>'],
    ] as const) {
      await open('<p>One</p>');
      await caret('p');
      await toTool(cmd);
      for (const key of ['Enter', 'ArrowDown']) {
        await page.keyboard.press(key);
        expect(await focus()).toEqual({ on: 'list', option: first, open: true });
        await page.keyboard.press('Escape');
        expect(await focus()).toEqual({ on: cmd, option: '', open: false });
      }
      await page.keyboard.press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowDown');
      expect(await focus()).toEqual({ on: 'list', option: second, open: true });
      await page.keyboard.press('Enter');
      await drawn();
      expect(await value()).toBe(expected);
      expect(await focus()).toEqual({ on: 'text', option: '', open: false });
    }
  });

  test('a menu opened with a press while the caret is in the text is worked from the text', async () => {
    await open('<p>One</p>');
    await caret('p');
    await page.locator('[data-cmd="align"]').click();
    expect(await focus()).toEqual({ on: 'text', option: 'Align start', open: true });
    // End, Home and the first letter move too, and none of it is typed into the document.
    await page.keyboard.press('End');
    expect((await focus()).option).toBe('Justify');
    await page.keyboard.press('Home');
    await page.keyboard.press('a');
    expect((await focus()).option).toBe('Align centre');
    await page.keyboard.press('Space');
    expect(await value()).toBe('<p style="text-align: center">One</p>');
    expect(await focus()).toEqual({ on: 'text', option: '', open: false });
  });

  test('from the text a shortcut opens the menu of the block, and everything in it is reached: tone, language, rows', async () => {
    await open('<aside data-tone="info">Note</aside><pre><code>a</code></pre><table><tbody><tr><td>1</td></tr></tbody></table>');
    expect(await doc().getAttribute('aria-keyshortcuts')).toMatch(/(^| )(Control|Meta)\+\/( |$)/);
    await caret('aside');
    await page.keyboard.press('ControlOrMeta+/');
    expect(await focus()).toEqual({ on: 'text', option: 'Callout', open: true });
    await page.keyboard.press('Escape');
    expect(await focus()).toEqual({ on: 'text', option: '', open: false });
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Warning');
    expect(await value()).toContain('<aside data-tone="warning">Note</aside>');
    // The caret is still where it was.
    await page.keyboard.type('!');
    expect(await value()).toContain('<aside data-tone="warning">Note!</aside>');
    await caret('code');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Language…');
    await page.keyboard.type('ts');
    await page.keyboard.press('Enter');
    expect(await value()).toContain('<pre data-lang="ts"><code>a</code></pre>');
    await page.keyboard.type('b');
    expect(await value()).toContain('<code>ab</code>');
    await caret('td');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Add a column');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Add a row');
    expect(await value()).toContain('<tr><td>1</td><td><br></td></tr><tr><td><br></td><td><br></td></tr>');
    // Escape in the question gives the focus back to the text as well.
    await caret('code');
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Language: ts');
    await page.keyboard.press('Escape');
    expect((await focus()).on).toBe('text');
  });

  test('the arrow keys choose a picture on their way, so its alternative text is reached without a mouse', async () => {
    await open(FIGURE);
    const chosen = () => page.evaluate(() => document.querySelector('.pm-be-doc > [data-selected]')?.tagName ?? '');
    await caret('p');
    await page.keyboard.press('ArrowDown');
    await eventually(async () => expect(await chosen()).toBe('FIGURE'));
    await page.keyboard.press('ControlOrMeta+/');
    await choose('Alternative text…');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('A red bicycle');
    await page.keyboard.press('Enter');
    expect(await value()).toContain('alt="A red bicycle"');
    // On to the line after it, and back up over it to the line before.
    await caret('p');
    await page.keyboard.press('ArrowRight');
    await eventually(async () => expect(await chosen()).toBe('FIGURE'));
    await page.keyboard.press('ArrowDown');
    await eventually(async () => expect(await chosen()).toBe(''));
    await page.keyboard.type('x');
    expect(await value()).toContain('<p>xTwo</p>');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await eventually(async () => expect(await chosen()).toBe('FIGURE'));
    await page.keyboard.press('ArrowUp');
    await page.keyboard.type('y');
    expect(await value()).toContain('<p>Oney</p>');
  });

  test('the block menu of the handle works with keys and gives the focus back', async () => {
    await open('<aside data-tone="info">Note</aside><p>End</p>');
    await caret('p');
    await page.locator('.pm-be-doc aside').hover();
    await page.locator('.pm-be-handle').click();
    await eventually(async () => expect((await focus()).option).toBe('Callout'));
    await choose('Danger');
    expect(await value()).toBe('<aside data-tone="danger">Note</aside><p>End</p>');
    expect(await focus()).toEqual({ on: 'text', option: '', open: false });
    await page.keyboard.type('!');
    expect(await value()).toBe('<aside data-tone="danger">Note</aside><p>End!</p>');
  });

  test('Escape closes the innermost: first the formatting bar, then the dialog around the editor', async () => {
    await open('<p>One two</p>');
    await page.evaluate(() => {
      const dialog = document.createElement('dialog');
      dialog.append(document.getElementById('form')!);
      document.getElementById('stage')!.append(dialog);
      dialog.showModal();
    });
    await select('p', 0, 'p', 3);
    const shown = () => page.evaluate(() => ({ bar: document.querySelector('.pm-be-bubble')!.matches(':popover-open'), dialog: document.querySelector('dialog')!.open }));
    await eventually(async () => expect(await shown()).toEqual({ bar: true, dialog: true }));
    await page.keyboard.press('Escape');
    expect(await shown()).toEqual({ bar: false, dialog: true });
    await page.keyboard.press('Escape');
    await eventually(async () => expect(await shown()).toEqual({ bar: false, dialog: false }));
  });

  test('Alt+F10 goes to the toolbar and Escape back to the caret', async () => {
    await open('<p>One</p>');
    await caret('p');
    await page.keyboard.press('Alt+F10');
    expect((await focus()).on).toBe('type');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Escape');
    expect((await focus()).on).toBe('text');
    await page.keyboard.type('!');
    expect(await value()).toBe('<p>One!</p>');
  });

  test('Tab leaves a list where nothing can be indented, and Escape, then Tab, leaves every block', async () => {
    await open('<ul data-checklist><li>one</li></ul>');
    await caret('li');
    await page.keyboard.press('Tab');
    expect((await focus()).on).toBe('after');
    await caret('li');
    await page.keyboard.press('Shift+Tab');
    expect((await focus()).on).not.toBe('text');
    // The second item can be indented, and outdented again; then Shift+Tab leaves.
    await open('<ul><li>one</li><li>two</li></ul>');
    await caret('li:last-child');
    await page.keyboard.press('Tab');
    expect(await value()).toBe('<ul><li>one<ul><li>two</li></ul></li></ul>');
    await page.keyboard.press('Shift+Tab');
    expect(await value()).toBe('<ul><li>one</li><li>two</li></ul>');
    await page.keyboard.press('Shift+Tab');
    expect((await focus()).on).not.toBe('text');
    expect(await value()).toBe('<ul><li>one</li><li>two</li></ul>');
    for (const [html, at] of [['<ul><li>one</li><li>two</li></ul>', 'li:last-child'], ['<pre><code>a</code></pre>', 'code'], ['<table><tbody><tr><td>1</td></tr></tbody></table>', 'td']] as const) {
      await open(html);
      await caret(at);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Tab');
      expect((await focus()).on, html).toBe('after');
      await caret(at);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Shift+Tab');
      expect((await focus()).on, html).not.toBe('text');
      expect(await value()).toBe(html);
    }
    // A screen reader hears about it when the field gets the focus.
    const said = await doc().evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? 'missing').join(' '));
    expect(said).toMatch(/Escape, then Tab/);
    expect(said).not.toContain('missing');
  });

  test('axe finds nothing wrong, also while a menu, the formatting bar or a question is open', async () => {
    await open(`<h2>Plan</h2>${LIST}<ul data-checklist><li data-checked="true">Done</li><li>Open</li></ul><aside data-tone="warning">Mind <a href="/x">this</a></aside><pre><code>run()</code></pre>${FIGURE}${TABLE}`, 'hint="Help" stats required');
    await page.addScriptTag({ content: await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text() });
    const wrong = () => page.evaluate(async () => {
      // While a list fades in, its words have less contrast than they will have.
      await Promise.allSettled(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished));
      const { axe } = window as unknown as { axe: { run(on: Element, options: object): Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } };
      const { violations } = await axe.run(document.querySelector('pm-block-editor')!, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] } });
      return violations.map(({ id, nodes }) => `${id}: ${nodes.map((n) => n.target.join(' ')).join(' | ')}`);
    });
    expect(await wrong()).toEqual([]);
    await select('h2', 0, 'h2', 3);
    await eventually(async () => expect(await page.locator('.pm-be-bubble').isVisible()).toBe(true));
    expect(await wrong()).toEqual([]);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.type('htps://x');
    await page.keyboard.press('Enter');
    expect(await page.locator('.pm-be-ask .pm-error').isVisible()).toBe(true);
    expect(await wrong()).toEqual([]);
    await page.keyboard.press('Escape');
    // The options of a block, from the text, and a list opened from the toolbar.
    await caret('aside');
    await page.keyboard.press('ControlOrMeta+/');
    expect((await focus()).on).toBe('text');
    expect(await wrong()).toEqual([]);
    await page.keyboard.press('Escape');
    await toTool('insert');
    await page.keyboard.press('Enter');
    expect((await focus()).on).toBe('list');
    expect(await wrong()).toEqual([]);
    await page.keyboard.press('Escape');
    for (const attr of ['readonly', 'disabled']) {
      await page.evaluate((attr) => document.querySelector('pm-block-editor')!.setAttribute(attr, ''), attr);
      expect(await wrong(), attr).toEqual([]);
    }
  });

  test('moving between the text and its toolbar is not leaving the field: pm-change fires once, on the way out', async () => {
    await open('<p>One</p>', 'required');
    await page.evaluate(() => { const seen: string[] = []; Object.assign(window, { seen }); document.querySelector('pm-block-editor')!.addEventListener('pm-change', (e) => seen.push(e.detail.value)); });
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
    await caret('p');
    await page.keyboard.type(' two');
    await page.keyboard.press('Alt+F10');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    expect(await seen()).toEqual([]);
    await page.locator('#after').focus();
    expect((await seen()).map((v) => v.replaceAll('&nbsp;', ' '))).toEqual(['<p>One two</p>']);
  });
});

describe('content from elsewhere', () => {
  /** A page as WordPress, a Markdown renderer and a rich text field write it. */
  const PAGE = `<h1>Guide</h1>
<p>Intro with <a href="/docs">a link</a>, <img src="images/icon.png" alt="an icon"> and text.</p>
<figure class="wp-block-image size-large"><a href="https://example.com/full.jpg"><img src="../uploads/photo.jpg" alt="A photo" width="1024" class="wp-image-7"></a><figcaption>Our <em>office</em></figcaption></figure>
<p><img src="//cdn.example.com/wide.png" alt="Wide"></p>
<figure class="wp-block-table"><table><caption>Prices</caption><thead><tr><th>Plan</th><th>Price</th></tr></thead><tbody><tr><td rowspan="2">Team</td><td>49</td></tr><tr><td>59</td></tr><tr><td colspan="2">Ask us</td></tr></tbody></table><figcaption>Per month</figcaption></figure>
<pre class="wp-block-code"><span class="k">const</span> a = 1;<br>const b = 2;</pre>
<pre><div>line one</div><div><br></div><div>line three</div></pre>
<pre><code class="language-js">run()


</code></pre>
<ol start="5"><li>five</li><li>
<p>six</p>
<p>more</p>
</li></ol>
<ul class="contains-task-list"><li class="task-list-item"><input type="checkbox" checked disabled> Done</li><li class="task-list-item"><label><input type="checkbox" disabled> Open</label></li></ul>
<dl><dt>Term</dt><dd>Meaning</dd><dt>Second</dt><dd>Other</dd></dl>
<details><summary>More</summary>Hidden text</details>
<center>Centred</center><address>Street 1<br>City</address>
<blockquote>
<p>First.</p>
<p>Second.</p>
</blockquote>
<figure><blockquote>Said it</blockquote><figcaption>Someone</figcaption></figure>
<figure class="gallery"><figure><img src="/a.png" alt="1"></figure><figure><img src="/b.png" alt="2"></figure><figcaption>Both</figcaption></figure>
<div class="columns"><div>Left</div><div>Right <main>Middle</main></div></div>
<a href="/card"><h3>Card</h3><p>Text of the card</p></a>`;

  test('a page of a CMS comes in and goes out with its words, its pictures and its lines, and stays the same when saved again', async () => {
    await open(PAGE);
    const saved = await value();
    const [before, after] = [await read(PAGE), await read(saved)];
    expect(after.words).toEqual(before.words);
    expect(after.pictures).toEqual(before.pictures);
    const kept = await page.evaluate((html) => {
      const body = new DOMParser().parseFromString(html, 'text/html').body;
      const all = (selector: string) => [...body.querySelectorAll(selector)];
      return {
        code: all('pre').map((p) => p.textContent),
        lang: all('pre').map((p) => p.getAttribute('data-lang')),
        start: all('ol').map((o) => o.getAttribute('start')),
        spans: all('[rowspan], [colspan]').map((c) => [c.textContent, c.getAttribute('rowspan'), c.getAttribute('colspan')]),
        tasks: all('ul[data-checklist] > li').map((li) => [li.textContent, li.getAttribute('data-checked')]),
        links: all('a').map((a) => [a.textContent, a.getAttribute('href')]),
        quotes: all('blockquote').map((q) => q.innerHTML),
        item: all('ol > li')[1]?.innerHTML,
        empty: all('figure').filter((f) => !f.querySelector('img, iframe')).length,
      };
    }, saved);
    expect(kept).toEqual({
      code: ['const a = 1;\nconst b = 2;', 'line one\n\nline three', 'run()\n\n\n'],
      lang: [null, null, 'js'],
      start: ['5'],
      spans: [['Team', '2', null], ['Ask us', null, '2']],
      tasks: [['Done', 'true'], ['Open', null]],
      links: [['a link', '/docs'], ['', 'https://example.com/full.jpg'], ['Card', '/card'], ['Text of the card', '/card']],
      quotes: ['First.<br>Second.', 'Said it'],
      item: 'six<br>more',
      empty: 0,
    });
    // Opened and saved again, nothing moves; the form sends the same.
    expect(await page.evaluate(() => new FormData(document.querySelector<HTMLFormElement>('#form')!).get('body'))).toBe(saved);
    await open(saved);
    expect(await value()).toBe(saved);
  });

  test('what cannot be kept is named in the console, once for each kind of thing, and leaves its text', async () => {
    const warnings: string[] = [];
    const listen = (m: { type(): string; text(): string }) => { if (m.type() === 'warning') warnings.push(m.text()); };
    page.on('console', listen);
    try {
      await open('<p>Map</p><iframe src="https://maps.example/x"></iframe><svg><circle r="1"/></svg><figure><img src="data:image/svg+xml,x" alt="Logo"><figcaption>Our logo</figcaption></figure><p><img src="javascript:x"></p>');
      expect(await value()).toBe('<p>Map</p><p>Our logo</p>');
      await eventually(() => expect(warnings.filter((w) => w.includes('pm-block-editor'))).toHaveLength(1));
      expect(warnings.join()).toMatch(/iframe.*svg.*img/);
      warnings.length = 0;
      await open('<p>Fine</p>');
      expect(warnings).toEqual([]);
    } finally { page.off('console', listen); }
  });

  /** A paste as the browser announces it: the parts another program put on the clipboard. */
  const paste = (data: { html?: string; text?: string; picture?: boolean }) => page.evaluate(({ html, text, picture }) => {
    const parts: Record<string, string | undefined> = { 'text/html': html, 'text/plain': text };
    const files = picture ? [new File(['x'], 'image.png', { type: 'image/png' })] : [];
    const event = Object.defineProperty(new Event('paste', { bubbles: true, cancelable: true }), 'clipboardData', { value: { getData: (type: string) => parts[type] ?? '', files, types: Object.keys(parts) } });
    document.querySelector('.pm-be-doc')!.dispatchEvent(event);
  }, data);

  test('cells of a spreadsheet arrive as a table, not as a picture of it', async () => {
    await open('<p>Sales</p>');
    await caret('p');
    await paste({ html: '<html><body><table><tr><td>Region</td><td>Sales</td></tr><tr><td>North</td><td>1200</td></tr></table></body></html>', text: 'Region\tSales\nNorth\t1200', picture: true });
    await eventually(async () => expect((await read(await value())).words).toEqual(['Sales', 'Region', 'Sales', 'North', '1200']));
    expect((await read(await value())).pictures).toEqual([]);
    // A picture copied from a page has no text beside it: that one is a picture.
    await open('<p>Sales</p>');
    await caret('p');
    await paste({ html: '<img src="https://example.com/a.png">', picture: true });
    await eventually(async () => expect((await read(await value())).pictures).toHaveLength(1));
  });

  test('text from Google Docs keeps the formatting it has and gets none it has not', async () => {
    await open('<p>Start</p>');
    await caret('p');
    await page.keyboard.type(' ');
    await paste({ html: '<meta charset="utf-8"><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-weight:400">Plain </span><span style="font-weight:700">bold</span><span style="font-style:italic"> slanted</span></p><ul><li dir="ltr" role="checkbox" aria-checked="true"><img src="data:image/png;base64,AAAA" alt="checked" aria-roledescription="checkbox"><p dir="ltr"><span style="font-weight:400">Task</span></p></li></ul></b><br class="Apple-interchange-newline">', text: 'x' });
    const now = (await value()).replaceAll('&nbsp;', ' ');
    expect(now).toBe('<p>Start Plain <strong>bold</strong><em> slanted</em></p><ul data-checklist=""><li data-checked="true">Task</li></ul>');
  });

  /** What a paste of this into an empty document makes of it. */
  const pasted = async (html: string) => {
    await open('<p></p>');
    await caret('p');
    await paste({ html, text: 'x' });
    return (await value()).replaceAll('&nbsp;', ' ');
  };

  test('pasted: text that its page hides stays away, and what is shown inside of it comes', async () => {
    for (const [what, html, result] of [
      ['a style', '<p>Seen<span style="display:none"> gone</span></p><p style="display:none">gone</p><p>end</p>', '<p>Seen</p><p>end</p>'],
      ['the attribute', '<div hidden>gone</div><ul><li>One</li><li hidden>gone</li></ul><p hidden style="display:block">Seen</p>', '<ul><li>One</li></ul><p>Seen</p>'],
      ['hidden text of Word', "<p class=MsoNormal>Seen<span style='display:none;mso-hide:all'> gone</span></p><p class=MsoNormal><span style='mso-hide:all'>gone</span></p><p>end</p>", '<p>Seen</p><p>end</p>'],
      ['invisible', '<p style="visibility:hidden">gone</p><p style="visibility:hidden">gone <b>gone</b><span style="visibility:visible">Seen</span></p><p>end</p>', '<p>Seen</p><p>end</p>'],
      ['no size', '<div style="font-size:0"><span style="font-size:14px">Seen</span> <span style="font-size:80%">gone</span><span style="font-size:1rem">too</span></div><p>end</p>', '<p>Seen too</p><p>end</p>'],
      ['a hidden column and an invisible cell', '<table><tr><td>One</td><td style="display:none">gone</td><td style="visibility:hidden">gone</td></tr></table>', '<table><tbody><tr><td>One</td><td><br></td></tr></tbody></table>'],
      ['a line beside it', '<div><span hidden>gone</span><hr></div><p>end</p>', '<hr><p>end</p>'],
      ['code', '<pre>one<span hidden>gone</span>\n  two</pre>', '<pre><code>one\n  two</code></pre>'],
      ['a checklist with boxes of its own', '<ul><li><input type="checkbox" hidden checked> Done</li></ul>', '<ul data-checklist=""><li data-checked="true">Done</li></ul>'],
    ] as const) expect([what, await pasted(html)]).toEqual([what, result]);
  });

  test('pasted: a style makes text bold or slanted on every element, and ends it inside of one', async () => {
    for (const [what, html, result] of [
      ['formatting and a link', '<p><i style="font-weight:700">both</i> <a href="https://example.com" style="font-weight:bold;text-decoration:underline">link</a></p>', '<p><em><strong>both</strong></em> <a href="https://example.com" rel="noopener noreferrer"><strong>link</strong></a></p>'],
      ['a paragraph', '<p style="font-weight:600">Bold <i>and</i> more</p><p>end</p>', '<p><strong>Bold <em>and</em> more</strong></p><p>end</p>'],
      ['a wrapper around a heading and a picture', '<div style="font-weight:700"><h2>Title</h2><img src="/a.png" alt="A"><p>Text</p></div>', '<h2>Title</h2><figure><img src="/a.png" alt="A"></figure><p><strong>Text</strong></p>'],
      ['items', '<ul style="font-weight:700"><li>One<ul style="font-style:italic"><li>Two</li></ul></li><li style="font-weight:400">Three</li></ul>', '<ul><li><strong>One</strong><ul><li><strong><em>Two</em></strong></li></ul></li><li>Three</li></ul>'],
      ['cells', '<table><thead style="font-weight:700"><tr><th>Name</th></tr></thead><tbody><tr style="font-style:italic"><td style="font-weight:700">Total</td></tr></tbody></table>', '<table><thead><tr><th>Name</th></tr></thead><tbody><tr><td><em><strong>Total</strong></em></td></tr></tbody></table>'],
      ['a part that is not bold', '<p><strong>Bold <span style="font-weight:normal">not</span> bold</strong></p>', '<p><strong>Bold </strong>not<strong> bold</strong></p>'],
      ['a part of other formatting that is not bold', '<p><b><i>a<span style="font-weight:400">b</span></i></b></p>', '<p><strong><em>a</em></strong><em>b</em></p>'],
      ['a line that is not slanted', '<em>a<p style="font-style:normal">b</p></em>', '<p><em>a</em></p><p>b</p>'],
      ['a picture beside its text', '<p>a <img src="/a.png" alt="A" style="vertical-align:sub"></p>', '<p>a <img src="/a.png" alt="A"></p>'],
    ] as const) expect([what, await pasted(html)]).toEqual([what, result]);
  });

  test('what is pasted keeps its kind, the words around it stay apart from it, and typing goes on after it', async () => {
    const P = '<p>left right</p>';
    const CASES: [where: string, selector: string, html: string, expected: string][] = [
      [P, 'p', '<p>Copied line.</p><br class="Apple-interchange-newline">', '<p>left Copied line.!right</p>'],
      [P, 'p', '<p>one</p><p>two</p>', '<p>left one</p><p>two!right</p>'],
      ['<h2>left right</h2>', 'h2', '<h1>one</h1><p>two</p>', '<h2>left </h2><h1>one</h1><h2>two!right</h2>'],
      [P, 'p', '<pre>one\n  two</pre>', '<p>left </p><pre><code>one\n  two!</code></pre><p>right</p>'],
      [P, 'p', '<figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure>', '<p>left </p><figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure><p>!right</p>'],
      [P, 'p', '<table><tr><td>one</td><td>two</td></tr></table>', '<p>left </p><table><tbody><tr><td>one</td><td>two!</td></tr></tbody></table><p>right</p>'],
      ['<p>a</p><p></p><p>b</p>', 'p:nth-child(2)', '<figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure>', '<p>a</p><figure><img src="/a.png" alt="A"><figcaption>Cap</figcaption></figure><p>!b</p>'],
      ['<p>a</p><p></p><p>b</p>', 'p:nth-child(2)', 'one <b>two</b> ', '<p>a</p><p>one <strong>two</strong> !</p><p>b</p>'],
      ['<ul><li>left right</li></ul>', 'li', '<ol><li>one<ol><li>in</li></ol></li><li>two</li></ol>', '<ul><li>left </li><li>one<ol><li>in</li></ol></li><li>two!</li><li>right</li></ul>'],
      ['<ul><li>left right</li></ul>', 'li', '<h1>one</h1><p>two</p>', '<ul><li>left one<br>two!right</li></ul>'],
      ['<table><tbody><tr><td>left right</td></tr></tbody></table>', 'td', '<p>one</p><p>two</p>', '<table><tbody><tr><td>left one<br>two!right</td></tr></tbody></table>'],
      ['<p>a <strong>left right</strong></p>', 'strong', 'one', '<p>a <strong>left </strong>one!<strong>right</strong></p>'],
      ['<p><a href="/x">left right</a></p>', 'a', '<a href="/y">one</a>', '<p><a href="/x">left </a><a href="/y">one</a>!<a href="/x">right</a></p>'],
    ];
    for (const [where, selector, html, expected] of CASES) {
      await open(where);
      await caret(selector, 5);
      await paste({ html, text: 'x' });
      await page.keyboard.type('!');
      expect((await value()).replaceAll('&nbsp;', ' '), html).toBe(expected);
      // One step back takes the letter and one the paste.
      await page.keyboard.press('ControlOrMeta+z');
      await page.keyboard.press('ControlOrMeta+z');
      expect((await read(await value())).words, html).toEqual((await read(where)).words);
    }
    // In the place of a selection that reaches over two blocks.
    await open('<p>First line</p><p>Second line</p>');
    await select('p', 6, 'p:last-child', 7);
    await paste({ html: '<b>and</b> ', text: 'and ' });
    expect((await value()).replaceAll('&nbsp;', ' ')).toBe('<p>First <strong>and</strong> line</p>');
  });

  test('every picture that is shown is saved, whatever its kind and whatever address the upload gives', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20"/></svg>';
    await open('<p>x</p>');
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.pm-be-doc img')].map((i) => i.getAttribute('src')));
    const saved = async () => (await read(await value())).pictures;
    const pick = (files: { name: string; mimeType: string; buffer: Buffer }[]) => page.locator('pm-block-editor input[type="file"]').setInputFiles(files);
    await caret('p');
    // No upload of its own: a drawing is kept as a picture every browser can show.
    await pick([{ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) }]);
    await eventually(async () => expect(await shown()).toHaveLength(1));
    expect(await saved()).toEqual(await shown());
    // What no browser can draw is refused and told to the app; nothing stands in the text that would be missing later.
    const refused = page.evaluate(() => new Promise<string>((done) => document.querySelector('pm-block-editor')!.addEventListener('pm-upload-error', (e) => done(e.detail.file.name), { once: true })));
    await pick([{ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('not a picture') }]);
    expect(await refused).toBe('photo.heic');
    expect(await shown()).toHaveLength(1);
    // The app's own upload may answer with any address of a picture.
    for (const address of ['uploads/a.png', '../a.png', '//cdn.example.com/a.png', '/a.png', 'https://example.com/a.png']) {
      await open('<p>x</p>');
      await page.evaluate((address) => { document.querySelector('pm-block-editor')!.upload = async () => address; }, address);
      await caret('p');
      await pick([{ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('x') }]);
      await eventually(async () => expect(await shown()).toEqual([address]));
      expect(await saved()).toEqual([address]);
    }
  });
});

describe('links', () => {
  const link = async (typed: string) => {
    await select('p', 4, 'p', 8);
    await page.keyboard.press('ControlOrMeta+k');
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type(typed);
    await page.keyboard.press('Enter');
    await drawn();
  };
  const href = () => page.evaluate(() => document.querySelector('.pm-be-doc a')?.getAttribute('href') ?? null);

  test('an address without a scheme becomes a whole one', async () => {
    for (const [typed, saved] of [
      ['example.com', 'https://example.com'], ['www.example.com/page.html', 'https://www.example.com/page.html'], ['example.com?x=1', 'https://example.com?x=1'],
      ['example.com:8080/x', 'https://example.com:8080/x'], ['münchen.de', 'https://münchen.de'], ['ada@example.com', 'mailto:ada@example.com'],
      ['/docs', '/docs'], ['#top', '#top'], ['../a.html', '../a.html'], ['http://example.com', 'http://example.com'],
    ] as const) {
      await open('<p>see word here</p>');
      await link(typed);
      expect(await href(), typed).toBe(saved);
    }
  });

  test('Enter in the box sends no form of the app, and the tools of the editor are not in one', async () => {
    await open('<p>see word here</p>');
    await page.evaluate(() => { const sent: string[] = []; Object.assign(window, { sent }); document.addEventListener('submit', (e) => { e.preventDefault(); sent.push(e.target instanceof Element ? e.target.className : ''); }); });
    await link('example.com');
    expect(await href()).toBe('https://example.com');
    expect(await page.evaluate(() => (window as unknown as { sent: string[] }).sent)).toEqual([]);
    expect(await page.evaluate(() => [...document.querySelector<HTMLFormElement>('#form')!.elements].map((el) => el.localName))).toEqual(['pm-block-editor']);
  });

  test('an address that cannot be used is said in the box, and the link stays as it was', async () => {
    await open('<p>see <a href="https://example.com/old">word</a> here</p>');
    await link('htps://example.com/new');
    expect(await href()).toBe('https://example.com/old');
    expect(await page.locator('.pm-be-ask .pm-error').textContent()).toBeTruthy();
    expect(await page.evaluate(() => document.activeElement?.matches('.pm-be-ask input'))).toBe(true);
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('example.com/new');
    await page.keyboard.press('Enter');
    expect(await href()).toBe('https://example.com/new');
  });
});

describe('the app and the document', () => {
  test('a value set while the person types leaves the caret in its place', async () => {
    await open('<p>first</p><p>second</p>');
    await caret('p:nth-child(2)');
    await page.keyboard.type(' my');
    await page.evaluate(() => { const el = document.querySelector('pm-block-editor')!; el.value = el.value.replace('first', 'First'); });
    await page.keyboard.type(' text');
    expect((await value()).replaceAll('&nbsp;', ' ')).toBe('<p>First</p><p>second my text</p>');
  });

  test('the same document, written in another way by a server, leaves the undo steps and the caret as they are', async () => {
    await open('<p>One</p><p>Two</p>');
    await caret('p');
    await page.keyboard.type('!');
    await page.evaluate(() => { document.querySelector('pm-block-editor')!.value = '\n<p >One!</p>\n<p>Two</p>\n'; });
    await page.keyboard.type('?');
    expect(await value()).toBe('<p>One!?</p><p>Two</p>');
    await page.keyboard.press('ControlOrMeta+z');
    expect(await value()).toBe('<p>One</p><p>Two</p>');
  });

  test('undo and redo make only the changed blocks again: a video beside them does not start over', async () => {
    const video = '<figure data-embed><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video"></iframe></figure>';
    // The player is another site's: the page answers for it.
    await ctx.route('https://www.youtube-nocookie.com/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Player</title>' }));
    await open(`<p>One</p><p>Two</p>${video}<p>Three</p>`);
    await page.evaluate(() => { for (const el of document.querySelectorAll('.pm-be-doc > *')) Object.assign(el, { first: true }); });
    const kept = () => page.evaluate(() => [...document.querySelectorAll('.pm-be-doc > *')].map((el) => Object.hasOwn(el, 'first')));
    await caret('p:nth-child(2)');
    await page.keyboard.type('!');
    await page.keyboard.press('Enter');
    await page.keyboard.type('new');
    const [before, words] = [await value(), ['One', 'Two', 'Three']];
    for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+z');
    expect((await read(await value())).words).toEqual(words);
    expect(await kept()).toEqual([true, false, true, true]);
    for (let i = 0; i < 3; i++) await page.keyboard.press('ControlOrMeta+Shift+z');
    expect(await value()).toBe(before);
    expect(await kept()).toEqual([true, false, false, true, true]);
  });

  test('undo puts the caret back where it was, also in a text the browser holds in pieces', async () => {
    await open('<p>One two</p><p>Three</p>');
    await page.evaluate(() => { const text = document.querySelector('.pm-be-doc p')!.firstChild; if (text instanceof Text) text.splitText(3); });
    await caret('p', 5);
    // A space ends a step of undo. It is noted, with the place of the caret, before the caret goes elsewhere.
    await page.keyboard.type('x ');
    await drawn();
    await caret('p:nth-child(2)');
    await page.keyboard.type('!');
    await page.keyboard.press('ControlOrMeta+z');
    await page.keyboard.type('y');
    expect(await value()).toBe('<p>One tx ywo</p><p>Three</p>');
  });

  test('a document set before the element is defined is there when it is', async () => {
    // What a framework does when the elements load in a later chunk: it renders the tags and sets properties first.
    const values = await page.evaluate(async () => {
      const frame = document.createElement('iframe');
      document.getElementById('stage')!.append(frame);
      const inner = frame.contentDocument!;
      inner.body.innerHTML = '<pm-block-editor label="One"></pm-block-editor><pm-block-editor label="Two"></pm-block-editor>';
      const [one, two] = inner.querySelectorAll('pm-block-editor');
      one!.value = '<p>Written early</p>';
      two!.blocks = [{ type: 'heading', level: 3, html: 'A block' }];
      for (const script of document.querySelectorAll<HTMLScriptElement>('script[src]')) {
        const copy = inner.createElement('script');
        copy.type = script.type;
        copy.src = script.src;
        inner.head.append(copy);
      }
      await frame.contentWindow!.customElements.whenDefined('pm-block-editor');
      await new Promise((done) => setTimeout(done));
      return [one!.value, two!.value, inner.querySelector('.pm-be-doc')!.textContent];
    });
    expect(values).toEqual(['<p>Written early</p>', '<h3>A block</h3>', 'Written early']);
  });

  test('a document set while the one before it is still being read is the one that stays', async () => {
    await open('<p>Start</p>');
    const stays = await page.evaluate(() => {
      const el = document.querySelector('pm-block-editor')!;
      const parse = DOMParser.prototype.parseFromString;
      // What a waiting microtask does in a browser that runs it inside the parser.
      DOMParser.prototype.parseFromString = function (...args) {
        DOMParser.prototype.parseFromString = parse;
        el.value = '<p>Newer</p>';
        return parse.apply(this, args);
      };
      el.value = '<p>Older</p>';
      return el.value;
    });
    expect(stays).toBe('<p>Newer</p>');
  });

  test('a copy of the editor, or its markup written again, holds the document and nothing of the editor itself', async () => {
    await page.evaluate(() => {
      const tpl = document.createElement('template');
      tpl.innerHTML = '<pm-block-editor label="Article" hint="Help"><p>Text</p><pre>a\n\n</pre></pm-block-editor>';
      document.getElementById('stage')!.replaceChildren(tpl.content);
    });
    const copies = await page.evaluate(() => {
      const el = document.querySelector('pm-block-editor')!;
      const clone = el.cloneNode(true) as typeof el;
      const again = document.createElement('div');
      again.innerHTML = el.outerHTML;
      document.getElementById('stage')!.append(clone, again);
      return [...document.querySelectorAll('pm-block-editor')].map((e) => e.value);
    });
    expect(new Set(copies)).toEqual(new Set(['<p>Text</p><pre><code>a\n\n</code></pre>']));
  });

  const RICH = `<h2 style="text-align: center">Title</h2><p>Go <a href="/x"><img src="/icon.png" alt="Icon"></a> now, or <img src="/b.png" alt="B"> later</p><ul><li style="text-align: center">one</li><li>two<ul data-checklist=""><li data-checked="true">done</li><li>open</li></ul></li></ul><ol start="4"><li>four</li></ol><figure data-width="wide" style="text-align: center"><a href="https://example.com/" rel="noopener noreferrer"><img src="/a.png" alt="A"></a><figcaption>Cap</figcaption></figure><table><tbody><tr><th>Plan</th><th>Price</th></tr><tr><th>Team</th><td rowspan="2">49</td></tr><tr><th>Solo</th></tr></tbody></table><pre data-lang="ts"><code>a\n\n</code></pre>`;

  test('blocks give back the same document', async () => {
    await open(RICH);
    const [before, after] = await page.evaluate(() => {
      const el = document.querySelector('pm-block-editor')!;
      const before = el.value;
      const blocks = JSON.parse(JSON.stringify(el.blocks)) as DocBlock[];
      el.value = '';
      el.blocks = blocks;
      return [before, el.value];
    });
    expect(after).toBe(before!);
    expect(before).toBe(RICH);
  });

  test('Markdown reads back as the same words, pictures, links and ticks', async () => {
    const html = `<h2>C #</h2><p>## not a heading</p><p>---</p><p>un<em>believ</em>able, <strong>one</strong><strong>two</strong> and look!<a href="/x">here</a></p><p>See https://example.com/my_page?a=1&amp;b=2 or a_b@example.com</p><p>A <img src="/icon.png" alt="picture"> in a line and <a href="/x"><img src="/b.png" alt="one in a link"></a></p><h3>Two<br>lines</h3><ul data-checklist><li data-checked="true">a<ul data-checklist><li data-checked="true">b</li><li>c</li></ul></li></ul><ul><li>step<pre><code>one\ntwo</code></pre></li></ul>`;
    await open(html);
    const md = await page.evaluate(() => document.querySelector('pm-block-editor')!.markdown);
    const back = Bun.markdown.html(md, { tables: true, strikethrough: true, tasklists: true });
    const [before, after] = [await read(html), await read(back)];
    expect(after.words, md).toEqual(before.words);
    expect(after.pictures, md).toEqual(before.pictures);
    const kept = await page.evaluate((html) => {
      const body = new DOMParser().parseFromString(html, 'text/html').body;
      return { headings: [...body.querySelectorAll('h1, h2, h3, h4')].length, rules: body.querySelectorAll('hr').length, links: [...body.querySelectorAll('a')].map((a) => a.getAttribute('href')), ticks: [...body.querySelectorAll('input')].map((i) => i.checked), em: [...body.querySelectorAll('em')].map((e) => e.textContent), code: [...body.querySelectorAll('pre')].map((p) => p.textContent?.trim()) };
    }, back);
    expect(kept, `${md}\n\n${back}`).toEqual({ headings: 2, rules: 0, links: ['/x', '/x'], ticks: [true, true, false], em: ['believ'], code: ['one\ntwo'] });
  });
});
