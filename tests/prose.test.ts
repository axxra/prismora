/**
 * What stands in a text keeps its look: a button, a card or a table in `.pm-prose` is drawn as it is beside the text.
 * Every demo and the page of plain classes, measured twice in the same place: without the class and with it. The
 * space between the parts of a text is the text's.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser } from 'playwright-core';
import { DEMOS, openLooks } from './looks';
import { launch, serve } from './serve';

setDefaultTimeout(120_000);

let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => {
  repo = serve(join(import.meta.dir, '..'));
  browser = await launch();
}, 60_000);
afterAll(async () => {
  await browser?.close();
  repo?.stop();
});

/** The markup of the page that shows every class on plain HTML. */
const PLAIN = await Bun.file(join(import.meta.dir, '../playgrounds/html/index.html')).text()
  .then((page) => page.replace(/^[\s\S]*?<body[^>]*>|<script[\s\S]*?<\/script>|<\/body>[\s\S]*$/g, ''));

test.each([['the demos', DEMOS], ['the plain classes', PLAIN]])('in a text, %s look as they do beside it', async (_, html) => {
  const { page } = await openLooks(browser, repo.port, `<div id="text">${html}</div>`);
  const changed = await page.evaluate(() => {
    const text = document.getElementById('text')!;
    // What a text gives by inheritance, its letters and lines, is not listed: a part may take that over.
    const looks = ['color', 'backgroundColor', 'textDecorationLine', 'fontWeight', 'fontStyle', 'listStyleType', 'textAlign', 'borderTopWidth', 'borderBottomWidth', 'borderTopLeftRadius', 'paddingInlineStart', 'paddingBlockStart', 'marginInlineStart', 'display'] as const;
    // The terms of a plain <dl> are the text's own, also with a class for their size.
    const parts = [...text.querySelectorAll('*:not(dt, dd, dd *)')].filter((el) => el.localName.startsWith('pm-') || [...el.classList].some((c) => c.startsWith('pm-')));
    const read = () => parts.map((el) => { const s = getComputedStyle(el); return looks.map((name) => s[name]); });
    const before = read();
    text.className = 'pm-prose';
    const after = read();
    return [...new Set(parts.flatMap((el, i) => looks.flatMap((name, k) => {
      const [was, is] = [before[i]?.[k], after[i]?.[k]];
      return was === is ? [] : [`${window.looks.name(el)}: ${name} ${was} -> ${is}`];
    })))];
  });
  await page.context().close();
  expect(changed).toEqual([]);
});

test('in a text, a link with a look of its own (a button, a tag, a card) keeps it', async () => {
  const css = await Bun.file(join(import.meta.dir, '../packages/elements/css/dist/prismora.css')).text();
  const classes = [...new Set([...css.matchAll(/\.(pm-[a-z0-9-]+)/g)].map(([, name = '']) => name))];
  const { page } = await openLooks(browser, repo.port, '<div id="text"></div>');
  const { own, changed } = await page.evaluate((names) => {
    const text = document.getElementById('text')!;
    const links = ['', ...names].map((name) => Object.assign(document.createElement('a'), { href: '#', className: name, textContent: 'A' }));
    text.append(...links);
    const read = () => links.map((link) => { const s = getComputedStyle(link); return `${s.textDecorationLine} ${s.color} ${s.backgroundColor}`; });
    const before = read();
    const line = (look = '') => look.split(' ')[0];
    // Those that have no line where a plain link has one.
    const own = links.flatMap((_, i) => (line(before[i]) === line(before[0]) ? [] : [i]));
    text.className = 'pm-prose';
    const after = read();
    return { own: own.length, changed: own.flatMap((i) => (before[i] === after[i] ? [] : [`${links[i]?.className}: ${before[i]} -> ${after[i]}`])) };
  }, classes);
  await page.context().close();
  expect(own).toBeGreaterThan(8);
  expect(changed).toEqual([]);
});
