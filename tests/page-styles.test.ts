/**
 * The elements and the page's own styles: what an import changes in the page (nothing), and what a page's own
 * stylesheet leaves of an element.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { PLAIN_HTML } from '../packages/elements/src/plain';
import { PAGE_SHEETS, SHEET_CLASSES } from '../packages/elements/src/sheet-classes';
import { buildThemeCss } from '../packages/elements/src/theme';
import { DEMOS as TEXT_DEMOS, openLooks } from './looks';
import { elementsDefined, launch, serve, settle, updated } from './serve';

/** What the whole bundle puts on the page. */
declare const Prismora: Pick<typeof import('../packages/elements/src/toast'), 'toast'> & Pick<typeof import('../packages/elements/src/confirm'), 'confirm'>;

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let context: BrowserContext;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  context = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const CSS = '/packages/elements/css/dist';
const ELEMENTS = '/packages/elements/dist/prismora.standalone.js';
const DEMOS = CATALOG.filter((c) => !c.childOf);

/** A page with these stylesheets, and with the elements unless it is to import them later. */
async function open(head: string, elements = true): Promise<Page> {
  const page = await context.newPage();
  await page.route('**/page-styles.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page</title><link rel="icon" href="data:,">
    ${head}${elements ? `<script type="module" src="${ELEMENTS}"></script>` : ''}</head><body><main></main></body></html>` }));
  await page.goto(`http://localhost:${server.port}/page-styles.html`);
  if (elements) { await page.waitForFunction(() => !!customElements.get('pm-button')); await elementsDefined(page); }
  return page;
}
const link = (...files: string[]) => files.map((file) => `<link rel="stylesheet" href="${CSS}/${file}">`).join('');

/** What a reader sees of each part in `main`: its box, its colours and its type. `deep`: in shadow trees too. */
const looks = (page: Page, deep = false): Promise<{ part: string; look: Record<string, string> }[]> => page.evaluate((deep) => {
  const PROPERTIES = ['display', 'position', 'color', 'background-color', 'background-image', 'background-repeat', 'border-top-width', 'border-bottom-width', 'border-left-width', 'border-top-color', 'border-top-left-radius',
    'box-shadow', 'font-size', 'font-weight', 'line-height', 'width', 'height', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'margin-top', 'margin-bottom', 'margin-left', 'margin-right', 'column-gap', 'max-width', 'opacity', 'cursor', 'list-style-type', 'text-decoration-line'];
  const all = (root: ParentNode, host = ''): [Element, string][] => [...root.querySelectorAll('*')].flatMap((el) => [[el, host], ...(deep && el.shadowRoot ? all(el.shadowRoot, `${el.localName} > `) : [])]);
  const parts = all(document.querySelector('main') ?? document.body);
  // What fades or moves is read where it ends.
  for (const root of new Set(parts.map(([el]) => el.getRootNode()))) {
    if (root instanceof Document || root instanceof ShadowRoot) for (const animation of root.getAnimations()) if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
  }
  // What an element has no slot for is not drawn, and WebKit still gives it a style of the page's rules.
  const drawn = (el: Element): boolean => {
    const up = el.parentElement, root = el.getRootNode();
    if (up) return (!up.shadowRoot || !!el.assignedSlot) && drawn(up);
    return root instanceof ShadowRoot ? drawn(root.host) : true;
  };
  return parts.filter(([el]) => getComputedStyle(el).display !== 'none' && drawn(el)).map(([el, host]) => {
    const style = getComputedStyle(el);
    return { part: `${host}${el.localName}${[...el.classList].map((c) => `.${c}`).join('')}`, look: Object.fromEntries(PROPERTIES.map((name) => [name, style.getPropertyValue(name)])) };
  });
}, deep);
const changes = (before: Awaited<ReturnType<typeof looks>>, after: typeof before) => [...new Set(after.flatMap(({ part, look }, i) =>
  Object.entries(look).filter(([name, value]) => before[i]?.look[name] !== value).map(([name, value]) => `${part} ${name}: ${before[i]?.look[name]}, then ${value}`)))];

describe('importing an element', () => {
  test('changes nothing in markup with Prismora\'s classes, in a page that links the stylesheet', async () => {
    // The markup of every element, as a page could have written it: what is drawn in shadow trees, without the elements.
    // Not of those with a sheet that is only theirs (the floating button, the cookie consent): its classes are no markup for a page.
    const theirs = (tag: string) => PAGE_SHEETS[tag.slice(3)]?.split(' ').some((sheet) => !(sheet in SHEET_CLASSES));
    const maker = await open(link('prismora.css'));
    const html: string[] = [];
    for (const { demo } of DEMOS.filter(({ tag }) => !theirs(tag))) {
      await maker.evaluate((html) => { const main = document.querySelector('main'); if (main) main.innerHTML = html; }, demo);
      await updated(maker);
      html.push(await maker.evaluate(() => {
        const trees = (root: Element | ShadowRoot): ShadowRoot[] => [...root.querySelectorAll('*')].flatMap((el) => (el.shadowRoot ? [el.shadowRoot, ...trees(el.shadowRoot)] : []));
        return trees(document.body).map((tree) => {
          const copy = document.createElement('template');
          copy.innerHTML = tree.innerHTML;
          for (const style of copy.content.querySelectorAll('style')) style.remove();
          const comments = document.createNodeIterator(copy.content, NodeFilter.SHOW_COMMENT);
          for (let node = comments.nextNode(); node; node = comments.nextNode()) (node as Comment).remove();
          return `<section>${copy.innerHTML.replace(/<(\/?)pm-/g, '<$1x-')}</section>`;
        }).join('');
      }));
    }
    await maker.close();
    const page = await open(link('prismora.css'), false);
    await page.evaluate((html) => { const main = document.querySelector('main'); if (main) main.innerHTML = html; }, html.join(''));
    const before = await looks(page);
    expect(before.length).toBeGreaterThan(2000);
    await page.evaluate(async (url) => {
      await import(url);
      Prismora.toast('Saved');
      void Prismora.confirm('Delete it?');
    }, ELEMENTS);
    await elementsDefined(page);
    expect(await page.evaluate(() => document.adoptedStyleSheets.length)).toBeGreaterThan(10);
    expect(changes(before, await looks(page))).toEqual([]);
    await page.close();
  });

  test('an answer brings the rules of its text and layout for itself alone', async () => {
    const page = await open(link('base.css', 'theme.css'));
    await page.evaluate(() => { const main = document.querySelector('main'); if (main) main.innerHTML = '<div class="pm-stack"><article class="pm-prose"><ul><li>One</li></ul></article></div><pm-ai-response value="- One"></pm-ai-response>'; });
    await updated(page);
    expect(await page.evaluate(() => [...document.querySelectorAll('.pm-stack, .pm-prose, ul')].map((el) => { const style = getComputedStyle(el); return `${style.display} ${style.lineHeight} ${style.paddingLeft}`; }))).toEqual(['block 24px 0px', 'block 24px 0px', 'block 24px 40px', 'block 26.4px 0px', 'block 26.4px 22.4px']);
    await page.close();
  });

  test('brings the styles of what it draws in the page itself, in a page with base.css and a theme', async () => {
    const drawn = async (head: string) => {
      const page = await open(head);
      const look = await page.evaluate(async (url) => {
        await import(url);
        Prismora.toast({ title: 'Saved', action: { label: 'Undo', onClick() {} } });
        await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
        return [...document.querySelectorAll('.pm-toast, .pm-toast .pm-button')].map((el) => { const style = getComputedStyle(el); return [style.position, style.paddingLeft, style.minHeight, style.borderRadius, style.backgroundColor, style.fontWeight]; });
      }, ELEMENTS);
      await page.close();
      return look;
    };
    const [alone, linked] = [await drawn(link('base.css', 'theme.css')), await drawn(link('prismora.css'))];
    // The toast, its action and its close button.
    expect(alone.length).toBe(3);
    expect(alone).toEqual(linked);
  });
});

describe('in the shadow root of an application\'s own element', () => {
  // The elements that draw in the page itself. A class on the application's own markup is the application's to style there.
  const DRAWN = DEMOS.filter(({ demo }) => Object.keys(PAGE_SHEETS).some((name) => demo.includes(`<pm-${name}`)))
    .map(({ tag, demo }) => ({ tag, demo: demo.replace(/(<button\b[^>]*?) class="pm-button"/g, '$1') }));

  test('an element looks as in the page', async () => {
    expect(DRAWN.length).toBeGreaterThan(15);
    const page = await open(link('theme.css'));
    const differs: string[] = [];
    for (const { tag, demo } of DRAWN) {
      const shown = async (shadow: boolean) => {
        await page.evaluate(({ demo, shadow }) => {
          const part = document.createElement('app-part');
          document.querySelector('main')?.replaceChildren(part);
          (shadow ? part.attachShadow({ mode: 'open' }) : part).innerHTML = demo;
        }, { demo, shadow });
        await updated(page);
        await settle(page);
        return looks(page, shadow);
      };
      const [there, here] = [(await shown(false)).slice(1), (await shown(true)).filter(({ part }) => part.startsWith('app-part > '))];
      expect(here.length).toBe(there.length);
      differs.push(...changes(there, here.map(({ part, look }) => ({ part: `${tag}: ${part.slice(11)}`, look }))));
    }
    await page.close();
    expect(differs).toEqual([]);
  });
});

describe('a page with Tailwind, set up as the docs say', () => {
  // Its reset is in a layer before Prismora's, and still wins over what an element says of itself and of what is slotted.
  const TAILWIND = `<style>@layer theme, base, pm, components, utilities; @layer base { ${readFileSync(join(import.meta.dir, 'fixtures/preflight.css'), 'utf8')} }</style>`;
  const MARKUP: [string, string][] = [
    ...DEMOS.map(({ tag, demo }): [string, string] => [tag, demo]),
    ['prose', `<article class="pm-prose"><h1>Title</h1><p>Text <strong>b</strong> <code>c</code> <kbd>K</kbd> <mark>m</mark></p><h2>Two</h2><ul><li>One<ul><li>Deeper</li></ul></li></ul><ol><li>One</li></ol><ol type="a"><li>One</li></ol>
      <blockquote><p>Quote</p></blockquote><pre>code</pre><hr><table><thead><tr><th>A</th></tr></thead><tbody><tr><td>B</td></tr></tbody></table><dl><dt>T</dt><dd>D</dd></dl><details><summary>S</summary>more</details></article>`],
    ['lists', '<pm-alert heading="Check"><ul><li>One</li></ul></pm-alert><div class="pm-alert"><div class="pm-alert-title">Check</div><ol class="pm-alert-body"><li>One</li></ol></div>'],
    ['dividers', '<pm-divider>or</pm-divider><div class="pm-cluster">a<pm-divider orientation="vertical"></pm-divider>b</div>'],
    ['avatars', ['xs', 'sm', 'lg', 'xl'].map((size) => `<pm-avatar-group size="${size}"><pm-avatar name="Ada Lovelace"></pm-avatar><pm-avatar name="Alan Turing"></pm-avatar></pm-avatar-group>`).join('')],
    ['rows', '<pm-list divided><pm-list-item heading="A"></pm-list-item><pm-list-item heading="B" hidden></pm-list-item><pm-list-item heading="C"></pm-list-item></pm-list>'],
    ['code', '<pm-code-block label="a.txt"><pre>x</pre></pm-code-block><pm-code-block compact><pre>x</pre></pm-code-block>'],
  ];
  const drawn = async (head: string) => {
    const page = await open(head);
    const out: Awaited<ReturnType<typeof looks>> = [];
    for (const [, html] of MARKUP) {
      await page.evaluate((html) => {
        const main = document.querySelector('main');
        if (main) main.innerHTML = html;
        // WebKit gives what is slotted in a closed dialog no style of its element.
        for (const el of document.querySelectorAll('pm-command')) Object.assign(el, { open: true });
      }, html);
      await updated(page);
      out.push(...await looks(page, true));
    }
    await page.close();
    return out;
  };

  test('every element looks as it does without', async () => {
    // Tailwind's word on an app's own text stands: the margins around a list or code, the line under a link (below), and
    // the letters of <ol type="a">, which no stylesheet can give back. It also takes a browser's own px in a button and the
    // weight in a native list. A width or height is of another part of the same box.
    const theirs = /^(?:(?:ul|ol|pre) margin-|(?:.* )?a text-decoration-line|(?:ol|li) list-style-type: lower-alpha|(?:hr color|optgroup|option)\b|(?:.* )?button\S* padding-(?:top|bottom): [1-3]px|.* (?:width|height): )/;
    expect(changes(await drawn(link('prismora.css')), await drawn(TAILWIND + link('prismora.css'))).filter((change) => !theirs.test(change))).toEqual([]);
  });

  test('a link on a ground with a colour keeps its line, and any other link is as Tailwind leaves it', async () => {
    const page = await open(TAILWIND + link('prismora.css', 'utilities.css'));
    const GROUNDS = ['<pm-alert>A</pm-alert>', '<pm-alert variant="solid" tone="danger">A</pm-alert>', '<div class="pm-alert" data-tone="info"><p class="pm-alert-body">A</p></div>', '<pm-banner tone="warning">A</pm-banner>', '<pm-banner variant="solid">A</pm-banner>',
      '<pm-chat-message from="me">A</pm-chat-message>', '<pm-chat-message>A</pm-chat-message>', '<div class="pm-tooltip" style="display: block; position: static">A</div>', '<p class="pm-bg-accent-solid">A</p>', '<p class="pm-bg-success">A</p>'];
    const PAGE = ['<p>A</p>', '<pm-card>A</pm-card>', '<pm-alert><div class="pm-card">A</div></pm-alert>'];
    const lines = (html: string[], a: string) => page.evaluate(async ({ html, a }) => {
      const main = document.querySelector('main');
      if (main) main.innerHTML = html.map((ground) => ground.replace('>A<', `>${a}<`)).join('');
      await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
      return [...document.querySelectorAll('main a')].map((link) => getComputedStyle(link).textDecorationLine);
    }, { html, a });
    expect(await lines(GROUNDS, '<a href="#a">Read more</a>')).toEqual(GROUNDS.map(() => 'underline'));
    // The app's class decides, as in a page without colours.
    expect(await lines(GROUNDS, '<a class="cta" href="#a">Read more</a>')).toEqual(GROUNDS.map(() => 'none'));
    expect(await lines(PAGE, '<a href="#a">Read more</a>')).toEqual(PAGE.map(() => 'none'));
    await page.close();
  });

  test('the action of a tree row shows under the pointer and with the focus only', async () => {
    const page = await open(TAILWIND + link('prismora.css'));
    await page.evaluate(() => {
      const main = document.querySelector('main');
      if (main) main.innerHTML = '<pm-tree label="Files"><pm-tree-item label="index.ts"><button slot="end" data-reveal>More</button></pm-tree-item><pm-tree-item label="app.ts"><button slot="end" data-reveal>More</button></pm-tree-item></pm-tree>';
    });
    await updated(page);
    const shown = async () => { await settle(page); return page.evaluate(() => [...document.querySelectorAll('button')].map((el) => getComputedStyle(el).opacity)); };
    expect(await shown()).toEqual(['0', '0']);
    await page.locator('pm-tree-item').first().hover();
    expect(await shown()).toEqual(['1', '0']);
    await page.mouse.move(900, 800);
    await page.locator('button').last().focus();
    expect(await shown()).toEqual(['0', '1']);
    await page.close();
  });

  test('an app\'s own rule still decides, in its layer or in none', async () => {
    const page = await open(`${TAILWIND}${link('prismora.css')}<style>@layer components { pm-divider { margin: 3px 0; } pm-avatar { margin-inline-start: 5px; } } pm-list-item { border: 0; }</style>`);
    await page.evaluate((html) => { const main = document.querySelector('main'); if (main) main.innerHTML = html; }, MARKUP.filter(([name]) => /^(?:dividers|avatars|rows)$/.test(name)).map(([, html]) => html).join(''));
    await updated(page);
    expect(await page.evaluate(() => (['pm-divider', 'pm-avatar:nth-child(2)', 'pm-list-item'] as const).map((name) => {
      const el = document.querySelector(name);
      if (!el) throw new Error(name);
      const style = getComputedStyle(el);
      return [style.marginTop, style.marginLeft, style.borderBottomWidth].join(' ');
    }))).toEqual(['3px 0px 0px', '0px 5px 0px', '0px 0px 0px']);
    await page.close();
  });

  // Getting started, "Add your own styles".
  for (const sheets of ['prismora.css', 'foundation.css'])
    test(`a rule for a bare element in pm.base goes over the reset and under the components (${sheets})`, async () => {
      const page = await open(`${link(sheets)}${sheets === 'prismora.css' ? '' : link('components/button.css')}<style>@layer pm.base { h2 { margin-block: 30px 10px; } a { color: rgb(1, 2, 3); } } .wide { inline-size: 321px; }</style>`);
      expect(await page.evaluate(() => {
        const main = document.querySelector('main');
        if (!main) throw new Error('no main');
        main.innerHTML = '<h2>Title</h2><a href="#x">Link</a><a class="pm-button" href="#x">Button</a><a class="pm-button wide" href="#x">Wide</a>';
        const [title, plain, button, wide] = [...main.children].map((el) => getComputedStyle(el));
        return [title?.marginTop, title?.marginBottom, plain?.color, button?.color === plain?.color, wide?.width];
      })).toEqual(['30px', '10px', 'rgb(1, 2, 3)', false, '321px']);
      await page.close();
    });

  test('the stylesheet says of an element what the element says of itself', async () => {
    const box = /^(?:pm-\S+|button\S*) (?:margin|padding|border-\w+-width|opacity)|^pre padding-\w+: [1-9]/;
    const own = await drawn(link('theme.css'));
    expect(own.filter(({ part, look }) => /^(?:pm-|pre)/.test(part) && look['margin-left']?.startsWith('-')).length).toBeGreaterThan(5);
    expect(changes(own, await drawn(link('prismora.css'))).filter((change) => box.test(change))).toEqual([]);
  });
});

test('in a page with base.css and a theme, an element draws all it writes as with the whole stylesheet', async () => {
  // An answer with every text and every layout its renderer knows.
  const inside = [
    ...[2, 3, 4].map((level) => ({ type: 'heading', text: 'Plans', level })), { type: 'text', text: 'Small', size: 'sm', muted: true }, { type: 'text', text: 'Large', size: 'lg' },
    { type: 'markdown', text: '## Two\n\nText with `code`\n\n- One\n- Two' }, ...['start', 'center', 'end', 'between'].map((align, i) => ({ type: 'row', align, gap: ['xs', 'sm', 'md', 'lg'][i], children: [{ type: 'badge', text: 'A' }, { type: 'badge', text: 'B' }] })),
    ...['2xs', 'xs', 'sm', 'md', 'lg'].map((min) => ({ type: 'grid', min, children: [{ type: 'card', heading: 'A', children: ['One', { type: 'stack', children: ['Two', 'Three'] }] }, { type: 'stat', label: 'B', value: '2' }] })),
    { type: 'list', items: [{ heading: 'Renewals', end: '312' }] }, { type: 'suggestions', items: ['Yes', 'No'] }, { type: 'alert', text: 'Check', children: ['One', 'Two'] },
    { type: 'form', action: 'send', children: [{ type: 'input', name: 'name', label: 'Name' }, { type: 'input', name: 'team', label: 'Team' }] }, { type: 'tabs', label: 'Views', children: [{ type: 'tab', label: 'One', children: ['A', 'B'] }] },
  ];
  const answer = `# Title\n\nRevenue **grew** *mostly* from ~~two~~ [renewals](/a) and \`code\`.\n\n## Next\n\n### Then\n\n#### Last\n\n- One\n- Two\n  1. Deeper\n  2. Deepest\n\n1. One\n2. Two\n\n- [x] Done\n- [ ] To do\n\n> A quote\n\n> [!NOTE]\n> Check it.\n>\n> Twice.\n\n| A | B | C |\n| :-- | :-: | --: |\n| 1 | 2 | 3 |\n\n---\n\n![A picture](/a.png)\n\n\`\`\`js\nconst a = 1\n\`\`\`\n\n\`\`\`ui\n${JSON.stringify({ type: 'stack', gap: 'lg', children: inside })}\n\`\`\``;
  const escaped = answer.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  // The classes in a demo's own markup are taken out: their sheets are for the page to link.
  const markup = [...DEMOS.map(({ demo }) => demo.replace(/ class="[^"]*"/g, '')), `<pm-ai-response value="${escaped}"></pm-ai-response>`];
  const drawn = async (head: string) => {
    const page = await open(head);
    const out: Awaited<ReturnType<typeof looks>> = [];
    for (const html of markup) {
      await page.evaluate((html) => { const main = document.querySelector('main'); if (main) main.innerHTML = html; }, html);
      await updated(page);
      out.push(...await looks(page, true));
    }
    await page.close();
    return out;
  };
  const whole = await drawn(link('prismora.css'));
  for (const name of ['pm-prose', 'pm-stack', 'pm-cluster', 'pm-grid', 'pm-scroll-x', 'pm-heading', 'pm-muted', 'pm-text-end', 'pm-justify-between']) expect(whole.some(({ part }) => part.split('.').includes(name)), name).toBe(true);
  // The editors draw their field in the page, where checkbox.css sets every `.pm-hint` a little lower.
  const lower = /^(?:span\.pm-hint margin-top|(?:pm-(?:block-)?editor\S*|div\.pm-field) height)/;
  expect(changes(whole, await drawn(link('base.css', 'theme.css'))).filter((change) => !lower.test(change))).toEqual([]);
});

test('two pictures of another shape fill a comparison alike', async () => {
  const page = await open(link('prismora.css'));
  const picture = (slot: string, height: number) => `<img slot="${slot}" alt="" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='${height}'%3E%3C/svg%3E">`;
  await page.evaluate((html) => { const main = document.querySelector('main'); if (main) main.innerHTML = html; }, `<pm-compare label="Two crops">${picture('before', 120)}${picture('after', 240)}</pm-compare>`);
  await updated(page);
  const [before, after] = await page.evaluate(() => [...document.querySelectorAll('img')].map((el) => Math.round(el.getBoundingClientRect().height)));
  expect(after).toBeGreaterThan(200);
  expect(before).toBe(after ?? 0);
  await page.close();
});

// What stands in a text keeps its look: a button, a card or a table in `.pm-prose` is drawn as it is beside the text. Each
// is measured twice in the same place, without the class and with it. The space between the parts of a text is the text's.

/** The markup of the page that shows every class on plain HTML. */
const PLAIN = new HTMLRewriter().on('head, script', { element: (part) => { part.remove(); } })
  .transform(await Bun.file(join(import.meta.dir, '../playgrounds/html/index.html')).text());

test.each([['the demos', TEXT_DEMOS], ['the plain classes', PLAIN]])('in a text, %s look as they do beside it', async (_, html) => {
  const { page } = await openLooks(browser, server.port, `<div id="text">${html}</div>`);
  const changed = await page.evaluate(() => {
    const text = document.querySelector('#text') ?? document.body;
    // What a text gives by inheritance, its letters and lines, is not listed: a part may take that over.
    const looks = ['color', 'backgroundColor', 'textDecorationLine', 'fontWeight', 'fontStyle', 'listStyleType', 'textAlign', 'borderTopWidth', 'borderBottomWidth', 'borderTopLeftRadius', 'paddingInlineStart', 'paddingBlockStart', 'marginInlineStart', 'display'] as const;
    // The terms of a plain <dl> are the text's own, also with a class for their size.
    const parts = [...text.querySelectorAll('*:not(dt, dd, dd *)')].filter((el) => el.localName.startsWith('pm-') || [...el.classList].some((c) => c.startsWith('pm-')));
    // The space over a part of the text itself is the text's; inside a part it is that part's.
    const inPart = (el: Element) => !!el.parentElement?.closest('#text [class*="pm-"], #text [slot]');
    const read = () => parts.map((el) => { const s = getComputedStyle(el); return [...looks.map((name) => s[name]), inPart(el) ? s.marginBlockStart : '']; });
    const before = read();
    text.className = 'pm-prose';
    const after = read();
    return [...new Set(parts.flatMap((el, i) => [...looks, 'marginBlockStart'].flatMap((name, k) => {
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
  const { page } = await openLooks(browser, server.port, '<div id="text"></div>');
  const { own, changed } = await page.evaluate((names) => {
    const text = document.querySelector('#text') ?? document.body;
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

describe('the halves of base.css', () => {
  const theme = (switches: boolean) => `<style>${buildThemeCss({ seed: '#0f766e', surface: 'glass' }, { switches })}</style>`;
  const COMPONENTS = link('layout.css', 'typography.css', ...Object.keys(SHEET_CLASSES).map((sheet) => `components/${sheet}.css`));
  /** The looks of `html` with these sheets, light and dark. */
  const drawn = async (head: string, html: string) => {
    const page = await open(head, false);
    await page.evaluate(async (html) => {
      const main = document.querySelector('main');
      if (main) main.innerHTML = html;
      // A picture has no size before it is there, and one that fails has the same none in every page.
      await Promise.all([...document.images].map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); }));
    }, html);
    const light = await looks(page);
    await page.evaluate(() => { document.documentElement.dataset.mode = 'dark'; });
    const all = [...light, ...await looks(page)];
    await page.close();
    return all;
  };

  test('a page of classes looks the same with base-classes.css and a theme without switches', async () => {
    const html = Object.values(PLAIN_HTML).map(({ html }) => `<section>${html}</section>`).join('');
    const before = await drawn(link('base.css') + theme(true) + COMPONENTS, html);
    expect(before.length).toBeGreaterThan(300);
    expect(changes(before, await drawn(link('base-classes.css') + theme(false) + COMPONENTS, html))).toEqual([]);
  });

  test('elements that wait for their script look the same with both halves, and need the second', async () => {
    const html = DEMOS.map(({ demo }) => `<section>${demo}</section>`).join('');
    const before = await drawn(link('base.css') + theme(true), html);
    expect(before.length).toBeGreaterThan(300);
    expect(changes(before, await drawn(link('base-classes.css', 'base-elements.css') + theme(true), html))).toEqual([]);
    expect(changes(before, await drawn(link('base-classes.css') + theme(true), html)).length).toBeGreaterThan(100);
  });
});
