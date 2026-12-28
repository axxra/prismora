/**
 * Tables, trees and lists that a person works in, with real keys, a real wheel and real touches (standalone build +
 * prismora.css): Tab into a tree, a record opened from a table, an edit while rows arrive, a selection while they are
 * away, a row dragged by finger, a page that scrolls on. Each test starts from an empty page and writes its own markup.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import type { Browser, BrowserContext, Locator, Page } from 'playwright-core';
import type { DataTableQuery } from '../packages/elements/src/data-table/types';
import { BROWSER, eventually, launch, rendering, serve, settle, tap, updated } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let ctx: BrowserContext;
let server: ReturnType<typeof serve>;
let page: Page;
let phone: Page;
const errors: string[] = [];

/** A fresh document of the fixture, ready for `mount()`. */
async function open(p: Page): Promise<void> {
  await p.goto('about:blank');
  await p.goto(`http://localhost:${server.port}/tests/fixtures/workflows.html`);
  await p.waitForFunction(() => !!customElements.get('pm-tree') && !!customElements.get('pm-data-table'));
}

/** Write markup into the page and wait until every element in it has drawn. */
async function mount(html: string, p = page): Promise<void> {
  await p.evaluate((markup) => { document.getElementById('stage')?.replaceChildren(document.createRange().createContextualFragment(markup)); }, html);
  await updated(p);
}

/** What has the focus, through shadow roots: its label, id or text. */
const focused = (p = page) => p.evaluate(() => {
  let el = document.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return !el || el === document.body ? 'nothing' : el.getAttribute('label') ?? (el.id || el.getAttribute('aria-label') || el.textContent?.trim().slice(0, 40) || el.localName);
});

/** Press the keys one after the other, and say what had the focus after each. */
async function press(...keys: string[]): Promise<string[]> {
  const seen: string[] = [];
  for (const key of keys) {
    await page.keyboard.press(key);
    seen.push(await focused());
  }
  return seen;
}

/**
 * A finger set down at one point and moved to another, through Chrome's own input: it scrolls the page as a real one
 * does (Playwright's touch does not). `hold`: how long it rests before it moves; `end`: lifted, or taken by the system.
 */
async function finger(p: Page, [x, y]: [number, number], [toX, toY]: [number, number], { hold = 0, end = 'touchEnd' as 'touchEnd' | 'touchCancel' } = {}) {
  const cdp = await p.context().newCDPSession(p);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await send('touchStart', [{ x, y }]);
  if (hold) await new Promise((rest) => setTimeout(rest, hold));
  for (let i = 1; i <= 8; i++) {
    await send('touchMove', [{ x: x + ((toX - x) * i) / 8, y: y + ((toY - y) * i) / 8 }]);
    await new Promise((frame) => setTimeout(frame, 16));
  }
  await send(end, []);
  await cdp.detach();
}

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  ctx = await browser.newContext({ viewport: { width: 1400, height: 800 } });
  page = await ctx.newPage();
  phone = await (await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true })).newPage();
  for (const p of [page, phone]) {
    p.setDefaultTimeout(10_000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  }
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });
beforeEach(() => open(page));

describe('tree: one Tab stop, wherever the active item is', () => {
  const TREE = (attrs = '') => `<button id="before">Before</button>
    <pm-tree label="Files" ${attrs}>
      <pm-tree-item label="src" expanded><button slot="end" id="more-src">More</button>
        <pm-tree-item label="components" expanded>
          <pm-tree-item label="tree.ts" value="tree"><button slot="end" id="more-tree">More</button></pm-tree-item>
          <pm-tree-item label="table.ts"></pm-tree-item>
        </pm-tree-item>
      </pm-tree-item>
      <pm-tree-item label="README.md"></pm-tree-item>
    </pm-tree><button id="after">After</button>`;

  test('Tab enters at a nested selected item, goes on to its own controls, and Shift+Tab comes back the same way', async () => {
    await mount(TREE('value="tree"'));
    await page.focus('#before');
    expect(await press('Tab', 'Tab', 'Tab')).toEqual(['tree.ts', 'more-tree', 'after']);
    expect(await press('Shift+Tab', 'Shift+Tab', 'Shift+Tab')).toEqual(['more-tree', 'tree.ts', 'before']);
    // A click on a folder around it: now Tab finds the folder and the folder's controls.
    await page.locator('pm-tree-item[label="src"] > .pm-tree-row').click();
    expect(await focused()).toBe('src');
    expect(await press('Tab', 'Tab')).toEqual(['more-src', 'after']);
    expect(await press('Shift+Tab', 'Shift+Tab', 'Shift+Tab')).toEqual(['more-src', 'src', 'before']);
  });

  test('the arrows walk into a folder; Tab leaves from there and comes back to the same item, from both sides', async () => {
    await mount(TREE());
    await page.focus('#before');
    expect(await press('Tab', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Tab')).toEqual(['src', 'components', 'tree.ts', 'table.ts', 'after']);
    expect(await press('Shift+Tab', 'Shift+Tab', 'Tab')).toEqual(['table.ts', 'before', 'table.ts']);
    // Up through the folders again: ArrowLeft closes one or goes to its parent.
    expect(await press('ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowDown')).toEqual(['components', 'components', 'src', 'components', 'README.md']);
  });

  test('Tab still finds the tree after the page removes, moves or hides the active item', async () => {
    const item = (label: string) => page.locator(`pm-tree-item[label="${label}"]`);
    const into = async () => { await updated(page); await page.focus('#before'); return (await press('Tab'))[0]; };
    await mount(TREE('value="tree"'));
    await item('tree.ts').evaluate((el) => el.remove());
    expect(await into()).toBe('components');

    await mount(TREE('value="tree"'));
    await item('README.md').evaluate((el) => { el.setAttribute('expanded', ''); el.append(document.querySelector('pm-tree-item[label="tree.ts"]')!); });
    expect(await into()).toBe('tree.ts');

    await mount(TREE('value="tree"'));
    await page.evaluate(() => { for (const el of document.querySelectorAll('pm-tree-item')) el.expanded = false; });
    expect(await into()).toBe('src');
  });

  test('an item that arrives later is no Tab stop of its own, and neither are its controls', async () => {
    await mount(TREE('value="tree"'));
    await page.locator('pm-tree-item[label="components"]').evaluate((el) => el.insertAdjacentHTML('afterbegin', '<pm-tree-item label="new.ts"><button slot="end">New</button></pm-tree-item>'));
    await updated(page);
    await page.focus('#before');
    expect(await press('Tab')).toEqual(['tree.ts']);
    expect(await press('ArrowUp', 'Tab')).toEqual(['new.ts', 'New']);
  });

  test('with checkboxes, a folder whose items load later is chosen itself, and hands its tick on to them', async () => {
    await mount(`<pm-tree label="Rights" selection="checkbox"><pm-tree-item label="Reports" value="reports" lazy></pm-tree-item>
      <pm-tree-item label="Orders" value="orders" lazy></pm-tree-item></pm-tree>`);
    await page.evaluate(() => {
      const sent: string[][] = [];
      Object.assign(window, { sent });
      const tree = document.querySelector('pm-tree');
      if (tree) tree.loader = async ({ value }) => ['read', 'write'].map((right) => ({ label: `${right} ${value}`, value: `${value}.${right}` }));
      tree?.addEventListener('pm-check', (e) => sent.push(e.detail.values));
    });
    const item = (label: string) => page.locator(`pm-tree-item[aria-label="${label}"]`);
    /** Every item with its box, what the tree says is chosen, and the last list that the app was sent. */
    const state = async () => {
      await updated(page);
      return page.evaluate(() => ({
        boxes: [...document.querySelectorAll('pm-tree-item')].map((el) => `${el.label} ${el.ariaChecked}`),
        values: document.querySelector('pm-tree')?.values, sent: (window as unknown as { sent: string[][] }).sent.at(-1),
      }));
    };
    await item('Reports').locator('.pm-tree-check').click();
    expect(await state()).toEqual({ boxes: ['Reports true', 'Orders false'], values: ['reports'], sent: ['reports'] });

    // Opened: what comes in is ticked with it. Under a folder without a tick it is not.
    for (const label of ['Reports', 'Orders']) {
      await item(label).locator('.pm-tree-toggle').first().click();
      await item(`write ${label.toLowerCase()}`).waitFor();
    }
    expect(await state()).toMatchObject({ boxes: ['Reports true', 'read reports true', 'write reports true', 'Orders false', 'read orders false', 'write orders false'], values: ['reports.read', 'reports.write'] });
    await item('write reports').locator('.pm-tree-check').click();
    expect(await state()).toMatchObject({ boxes: ['Reports mixed', 'read reports true', 'write reports false', 'Orders false', 'read orders false', 'write orders false'], sent: ['reports.read'] });

    // An app that hands back the list it was sent before the items were there means all of them.
    await page.evaluate(() => { const tree = document.querySelector('pm-tree'); if (tree) tree.values = ['reports', 'orders.read']; });
    expect(await state()).toMatchObject({ values: ['reports.read', 'reports.write', 'orders.read'] });
  });
});

// Safari has no forced colours.
if (BROWSER !== 'webkit') describe('forced colours (Windows high contrast)', () => {
  let forced: Page;
  beforeAll(async () => { forced = await (await browser.newContext({ viewport: { width: 1000, height: 800 }, forcedColors: 'active' })).newPage(); });
  const picture = async (selector: string) => PNG.sync.read(await forced.locator(selector).screenshot());
  /** The share of the pixels that differ between two pictures of the same size. */
  const apart = async (a: string, b: string) => {
    const [x, y] = [await picture(a), await picture(b)];
    return pixelmatch(x.data, y.data, undefined, x.width, x.height) / (x.width * x.height);
  };

  test('an empty, a ticked and a partly ticked box look different, and so do an empty and a chosen radio', async () => {
    await open(forced);
    await mount(`<div class="pm-cluster">
      <input type="checkbox" class="pm-checkbox" id="empty" aria-label="Empty"><input type="checkbox" class="pm-checkbox" id="ticked" aria-label="Ticked" checked>
      <input type="checkbox" class="pm-checkbox" id="partly" aria-label="Partly"><input type="radio" class="pm-radio" id="other" aria-label="Other"><input type="radio" class="pm-radio" id="chosen" aria-label="Chosen" checked>
    </div>`, forced);
    await forced.locator('#partly').evaluate((el) => { (el as HTMLInputElement).indeterminate = true; });
    await settle(forced);
    expect(await apart('#empty', '#ticked')).toBeGreaterThan(0.3);
    expect(await apart('#empty', '#partly')).toBeGreaterThan(0.3);
    expect(await apart('#ticked', '#partly')).toBeGreaterThan(0.03);
    expect(await apart('#other', '#chosen')).toBeGreaterThan(0.3);
  });

  test('the ticked rows of a tree select, and the dot of the current slide, can be seen', async () => {
    await open(forced);
    await mount(`<pm-tree-select id="ts" label="Places" multiple></pm-tree-select>
      <pm-carousel id="car" label="Pictures"><div>One</div><div>Two</div><div>Three</div></pm-carousel>`, forced);
    await forced.locator('#ts').evaluate((el) => {
      Object.assign(el, { values: ['a'], options: [{ value: 'eu', label: 'Europe', children: [{ value: 'a', label: 'Berlin' }, { value: 'b', label: 'Munich' }] }] });
    });
    await updated(forced);
    const dots = await picture('#car .pm-carousel-dots');
    // Three dots and nothing between them: as many separate marks along the middle of the row.
    const line = Array.from({ length: dots.width }, (_, x) => (dots.data[(Math.floor(dots.height / 2) * dots.width + x) * 4 + 1] ?? 255) < 200);
    expect(line.filter((on, x) => on && !line[x - 1])).toHaveLength(3);
    await forced.locator('#ts button[aria-haspopup]').click();
    await settle(forced);
    const box = (label: string) => `#ts [role="treeitem"]:has-text("${label}") .pm-tree-box`;
    expect(await apart(box('Berlin'), box('Munich'))).toBeGreaterThan(0.3);
    expect(await apart(box('Europe'), box('Munich'))).toBeGreaterThan(0.3);
  });

  test('the button over a clickable row of a simple table hides nothing', async () => {
    await open(forced);
    const shots: Buffer[] = [];
    for (const attrs of ['', 'row-clickable']) {
      await mount(`<pm-table ${attrs} columns='[{"key":"name","label":"Name"},{"key":"city","label":"City"}]' rows='[{"name":"Ada","city":"London"}]'></pm-table>`, forced);
      shots.push((await picture('pm-table tbody')).data);
    }
    const [plain, opens] = shots;
    expect(opens?.length).toBe(plain?.length ?? 0);
    // Firefox draws the letters under the button on a layer of their own: their edges differ by one or two steps of 255.
    const apart = plain?.reduce((most, value, i) => Math.max(most, Math.abs(value - (opens?.[i] ?? 0))), 0);
    expect(apart).toBeLessThan(4);
  });

  test('a selected row has a line around it, across the frozen columns too', async () => {
    await open(forced);
    await mount('<pm-data-table id="t" label="Orders" selectable></pm-data-table>', forced);
    await forced.locator('#t').evaluate((el) => {
      Object.assign(el, {
        columns: [{ key: 'id', label: 'Order', pin: 'start', width: 120 }, { key: 'name', label: 'Customer' }, { key: 'total', label: 'Total', pin: 'end', width: 120 }],
        rows: ['a', 'b', 'c'].map((id) => ({ id, name: `Customer ${id}`, total: 10 })), selected: new Set(['b']),
      });
    });
    await updated(forced);
    await settle(forced);
    /** The share of a row's top edge that is drawn on (the edge of a row that is not selected is empty). */
    const edge = async (row: number) => {
      const { data, width } = await picture(`#t tbody tr:nth-child(${row})`);
      let drawn = 0;
      for (let x = 0; x < width; x++) if (Math.min(data[(width + x) * 4] ?? 255, data[(width + x) * 4 + 1] ?? 255) < 200) drawn++;
      return drawn / width;
    };
    expect(await edge(2)).toBeGreaterThan(0.95);
    expect(await edge(3)).toBeLessThan(0.05);
  });
});

describe('the page scrolls on over an inner scroller that has nothing (more) to scroll that way', () => {
  const text = (n: number) => Array.from({ length: n }, (_, i) => `<p>Line ${i + 1}</p>`).join('');
  const buttons = (n: number) => `<div class="pm-cluster">${'<pm-button>Filter</pm-button>'.repeat(n)}</div>`;
  const app = (side: string, detail = '') => `<pm-app nav="sidebar" ${detail && 'detail-open'}><aside class="pm-app-side" id="side"><pm-nav label="Main"><pm-nav-item href="#a">Home</pm-nav-item></pm-nav>${side}</aside>
    <div class="pm-app-main"><main class="pm-app-content">${text(80)}</main></div>${detail && `<aside class="pm-app-detail" id="detail">${detail}</aside>`}</pm-app>`;
  /** What is drawn, and what the pointer is over (the first element when not said). */
  const SHORT: Record<string, [markup: string, over?: string]> = {
    'a scroll area whose text fits': [`<pm-scroll-area>${text(2)}</pm-scroll-area>`],
    'a row that swipes': [`<pm-scroll-area orientation="horizontal">${buttons(30)}</pm-scroll-area>`],
    'a row that fits': [`<pm-scroll-area orientation="horizontal">${buttons(1)}</pm-scroll-area>`],
    'a virtual list of three': ['<pm-virtual-list label="Rows" items="[1,2,3]"></pm-virtual-list>'],
    'a chat with one message': ['<div style="block-size: 14rem"><pm-chat label="Support"><pm-message author="Ada">Hello</pm-message></pm-chat></div>', 'pm-chat .pm-chat'],
    'a transfer list of two': ['<pm-transfer label="Members"></pm-transfer>', 'pm-transfer .pm-listbox'],
    'a list that pulls to refresh': ['<pm-pull-refresh style="block-size: 14rem"><p>One line</p></pm-pull-refresh>'],
  };
  const WIDE: typeof SHORT = {
    'the sidebar of an app': [app(''), '#side'],
    'a sidebar that opens as a drawer on a phone': [app('').replace('id="side"', 'id="side" popover'), '#side'],
    'the detail pane of an app': [app('', '<p>One order</p>'), '#detail'],
    'the navigation of a docs page': [`<div class="pm-docs"><nav class="pm-docs-nav" id="nav" aria-label="Docs"><a href="#a">Start</a></nav><main class="pm-docs-main">${text(60)}</main></div>`, '#nav'],
  };
  /** Scrolled to its end first: nothing more to scroll that way. */
  const LONG: typeof SHORT = {
    'a scroll area at its end': [`<pm-scroll-area>${text(60)}</pm-scroll-area>`, 'pm-scroll-area .pm-scroll-area'],
    'a virtual list at its end': [`<pm-virtual-list label="Rows" items="[${Array.from({ length: 90 }, (_, i) => i).join()}]"></pm-virtual-list>`, 'pm-virtual-list .pm-vlist'],
    'a chat at its end': [`<div style="block-size: 14rem"><pm-chat label="Support">${'<pm-message author="Ada">Hello</pm-message>'.repeat(20)}</pm-chat></div>`, 'pm-chat .pm-chat'],
    'the day of a scheduler at its end': ['<pm-scheduler label="Week" view="day" style="--height: 14rem"></pm-scheduler>', 'pm-scheduler .pm-scheduler-scroll'],
    'a list that pulls to refresh, at its end': [`<pm-pull-refresh style="block-size: 14rem">${text(30)}</pm-pull-refresh>`],
  };

  /** Draw it in a tall page, scroll it to its end, and give the point in the middle of what shows of it. */
  async function put([markup, over = '#stage > *']: [string, string?], p: Page) {
    await open(p);
    await mount(markup, p);
    await p.evaluate(() => { document.body.style.minBlockSize = '3000px'; });
    const at = p.locator(over).first();
    await at.evaluate((el) => { el.scrollTop = 1e6; });
    await updated(p);
    const box = await at.boundingBox();
    if (!box) throw new Error(`Nothing drawn for ${over}`);
    return { x: box.x + Math.min(box.width, 300) / 2, y: box.y + Math.min(box.height, 200) / 2 };
  }
  /**
   * Turns the wheel, or swipes, until the page has moved. More than once: a box scrolled to its end by script may have
   * a part of a pixel left, and takes the first turn for it.
   */
  const scrolls = (p: Page, gesture: (dx: number) => Promise<void>) => {
    let turn = 0;
    return eventually(async () => {
      await gesture((turn++ % 3) * 20); // Moved a little: Chrome gives the wheel to the same box until the pointer moves.
      await updated(p);
      expect(await p.evaluate(() => scrollY)).toBeGreaterThan(60);
    }, 2_000);
  };

  for (const [name, what] of Object.entries({ ...SHORT, ...WIDE, ...LONG })) {
    test(`by wheel: ${name}`, async () => {
      const { x, y } = await put(what, page);
      await scrolls(page, async (dx) => { await page.mouse.move(x + dx, y); await page.mouse.wheel(0, 200); });
    });
  }
  if (BROWSER === 'chromium') for (const [name, what] of Object.entries({ ...SHORT, ...LONG })) {
    test(`by finger: ${name}`, async () => {
      const { x, y } = await put(what, phone);
      await scrolls(phone, (dx) => finger(phone, [x + dx, y], [x + dx, y - 120]));
    });
  }

  test('over the page they keep it still: the sidebar as a drawer and the detail pane on a phone', async () => {
    await open(phone);
    await mount(app('', '<p>One order</p>').replace('id="side"', 'id="side" popover'), phone);
    await phone.evaluate(() => document.getElementById('side')?.showPopover());
    for (const id of ['#side', '#detail']) {
      expect(await phone.locator(id).evaluate((el) => [getComputedStyle(el).position, getComputedStyle(el).overscrollBehaviorY])).toEqual(['fixed', 'contain']);
    }
  });

  if (BROWSER === 'chromium') test('a pull while the list refreshes does nothing, and is not left to the browser\'s own pull to refresh', async () => {
    const { x, y } = await put(['<pm-pull-refresh style="block-size: 14rem"><p>One line</p></pm-pull-refresh>'], phone);
    await phone.evaluate(() => {
      const list = document.querySelector('pm-pull-refresh');
      if (list) list.refreshing = true;
      const seen: string[] = [];
      Object.assign(window, { seen });
      addEventListener('pm-refresh', () => seen.push('refresh'));
      addEventListener('touchmove', (e) => { if (!e.defaultPrevented) seen.push('left to the browser'); });
    });
    await finger(phone, [x, y], [x, y + 120]);
    expect(await phone.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
  });

  test('a row still moves sideways, and keeps a swipe past its end from leaving the page', async () => {
    const { x, y } = await put([`<pm-scroll-area orientation="horizontal">${buttons(30)}</pm-scroll-area>`], page);
    await page.mouse.move(x, y);
    await page.mouse.wheel(200, 0);
    const row = page.locator('pm-scroll-area .pm-scroll-area');
    await eventually(async () => expect(await row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(60));
    expect(await row.evaluate((el) => getComputedStyle(el).overscrollBehaviorX)).toBe('contain');
  });
});

describe('lists put in order by hand: a sortable list and a kanban', () => {
  const HANDLE = '<span data-handle style="padding: 0.75rem">::</span>';
  const rows = (n: number, inside = '') => Array.from({ length: n }, (_, i) => `<div data-value="${'abcdefghijklmnopqrst'.charAt(i)}" style="block-size: 3.5rem">${inside}<span>Row ${i + 1}</span></div>`).join('');
  const list = (n: number, inside = '') => `<pm-sortable label="Steps">${rows(n, inside)}</pm-sortable>`;
  /** Draw it, and collect the events a person's work fires. */
  async function put(html: string, p = page) {
    await open(p);
    await mount(`${html}<div style="block-size: 1500px"></div>`, p);
    await p.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      Object.assign(document, { ariaNotify: (text: string) => Object.assign(window, { said: text }) });
      addEventListener('pm-reorder', (e) => {
        const { from, to, order } = (e as CustomEvent<{ from: number; to: number; order: string[] }>).detail;
        seen.push(`${from} to ${to}: ${order.join('')}`);
      });
      addEventListener('click', (e) => seen.push(`click ${(e.target as Element).id || (e.target as Element).localName}`));
    });
  }
  const seen = (p = page) => p.evaluate(() => (window as unknown as { seen: string[] }).seen);
  const order = (p = page) => p.locator('pm-sortable').first().evaluate((el) => (el as unknown as { value: string[] }).value.join(''));
  const middle = async (selector: string, p = page): Promise<[number, number]> => {
    const box = await p.locator(selector).first().boundingBox();
    if (!box) throw new Error(`Nothing drawn for ${selector}`);
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const row = (value: string) => `pm-sortable > [data-value="${value}"]`;
  /** What a screen reader was told last (src/announce.ts). */
  const said = (p = page) => p.evaluate(() => (window as unknown as { said?: string }).said);

  if (BROWSER === 'chromium') {
    test('by finger: a swipe over the rows scrolls the page, and holding still first picks a row up', async () => {
      await put(list(14), phone);
      await finger(phone, await middle(row('i'), phone), [195, 60]);
      expect(await order(phone)).toBe('abcdefghijklmn');
      await eventually(async () => expect(await phone.evaluate(() => scrollY)).toBeGreaterThan(200));

      await put(list(5), phone);
      const [x, y] = await middle(row('b'), phone);
      await finger(phone, [x, y], [x, (await middle(row('d'), phone))[1] + 10], { hold: 400 });
      expect(await order(phone)).toBe('acdbe');
      expect(await seen(phone)).toEqual(['1 to 3: acdbe']);
      expect(await phone.evaluate(() => scrollY)).toBe(0);
    });

    test('by finger: a touch that the system takes away puts the row back, and stores nothing', async () => {
      await put(list(5), phone);
      const [x, y] = await middle(row('b'), phone);
      await finger(phone, [x, y], [x, y + 130], { hold: 400, end: 'touchCancel' });
      expect(await order(phone)).toBe('abcde');
      expect(await seen(phone)).toEqual([]);
      await eventually(async () => expect(await said(phone)).toBe('Row 2 returned to position 2.'));
    });

    test('by finger: a handle drags at once, and beside it a swipe scrolls the page', async () => {
      await put(list(5, HANDLE), phone);
      const [x, y] = await middle(`${row('b')} [data-handle]`, phone);
      await finger(phone, [x, y], [x, y + 130]);
      expect(await order(phone)).toBe('acdbe');
      expect(await phone.evaluate(() => scrollY)).toBe(0);
      const [x2, y2] = await middle(row('e'), phone);
      await finger(phone, [x2, y2], [x2, y2 - 200]);
      expect(await order(phone)).toBe('acdbe');
      await eventually(async () => expect(await phone.evaluate(() => scrollY)).toBeGreaterThan(80));
    });

    test('by finger, a kanban: a swipe scrolls, a hold moves the card, and a touch taken away puts it back', async () => {
      const board = async () => {
        await put('<pm-kanban label="Board"></pm-kanban>', phone);
        await phone.evaluate(() => {
          const el = document.querySelector('pm-kanban');
          if (!el) return;
          Object.assign(el, { columns: [{ id: 'todo', title: 'To do' }], items: ['a', 'b', 'c', 'd'].map((id) => ({ id, column: 'todo', title: `Card ${id}` })) });
          el.addEventListener('pm-move', (e) => (window as unknown as { seen: string[] }).seen.push(e.detail.items.map((i) => i.id).join('')));
        });
        await updated(phone);
        return { from: await middle('.pm-kanban-card[data-id="b"]', phone), to: await middle('.pm-kanban-card[data-id="d"]', phone) };
      };
      let { from, to } = await board();
      await finger(phone, from, [from[0], from[1] - 150]);
      expect(await seen(phone)).toEqual([]);
      await eventually(async () => expect(await phone.evaluate(() => scrollY)).toBeGreaterThan(60));
      ({ from, to } = await board());
      await finger(phone, from, [to[0], to[1] + 25], { hold: 400, end: 'touchCancel' });
      expect(await seen(phone)).toEqual([]);
      ({ from, to } = await board());
      await finger(phone, from, [to[0], to[1] + 25], { hold: 400 });
      expect(await seen(phone)).toEqual(['acdb']);
    });
  }

  /** The mouse pressed at one point, moved to another, and let go (or not yet). */
  async function drag([x, y]: [number, number], [toX, toY]: [number, number], drop = true) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y + 8, { steps: 2 });
    await page.mouse.move(toX, toY, { steps: 6 });
    if (drop) await page.mouse.up();
  }

  test('by mouse: a row follows, a click after it is none, a picture in it does not start a drag of its own, and Escape puts it back', async () => {
    const picture = '<img alt="" width="40" height="40" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'40\' height=\'40\'%3E%3Crect width=\'40\' height=\'40\'/%3E%3C/svg%3E">';
    await put(list(5, picture));
    const to = await middle(row('d'));
    await drag(await middle(`${row('b')} img`), [to[0], to[1] + 10]);
    expect(await order()).toBe('acdbe');
    expect(await seen()).toEqual(['1 to 3: acdbe']);
    await drag(await middle(row('a')), [to[0], to[1] + 10], false);
    expect(await order()).toBe('cdbae');
    await page.keyboard.press('Escape');
    expect(await order()).toBe('acdbe');
    await page.mouse.up();
    expect((await seen()).filter((s) => !s.startsWith('click'))).toEqual(['1 to 3: acdbe']);
  });

  test('a row whose class the page writes anew keeps its look, its keys and the mouse', async () => {
    await put(list(3));
    const look = () => page.locator(row('a')).evaluate((el) => { const { display, cursor, padding, borderRadius } = getComputedStyle(el); return { display, cursor, padding, borderRadius }; });
    const before = await look();
    await page.locator(row('a')).evaluate((el) => { el.setAttribute('class', 'late'); });
    await eventually(async () => expect(await page.locator(row('a')).getAttribute('class')).toBe('late pm-sortable-item'));
    expect(await look()).toEqual(before);
    await page.locator(row('a')).focus();
    await press('Space', 'ArrowDown', 'Space');
    expect(await order()).toBe('bac');
    expect(await said()).toBe('Row 1 dropped at position 2 of 3.');
    const to = await middle(row('c'));
    await drag(await middle(row('a')), [to[0], to[1] + 10]);
    expect(await order()).toBe('bca');
  });

  /** A kanban of three columns with the cards a, b and c in the first, that collects its moves. */
  async function board(attrs = '', p = page) {
    await put(`<pm-kanban label="Board" ${attrs}></pm-kanban>`, p);
    await p.evaluate(() => {
      const el = document.querySelector('pm-kanban');
      if (!el) return;
      el.columns = ['todo', 'doing', 'done'].map((id) => ({ id, title: id }));
      el.items = ['a', 'b', 'c'].map((id) => ({ id, column: 'todo', title: `Card ${id}` }));
      const { seen } = window as unknown as { seen: string[] };
      el.addEventListener('pm-move', (e) => seen.push(`${e.detail.id} from ${e.detail.from.column} to ${e.detail.to.column}`));
      el.addEventListener('pm-select', (e) => seen.push(`open ${e.detail.id}`));
    });
    await updated(p);
  }
  const card = (id: string, p = page) => p.locator(`.pm-kanban-card[data-id="${id}"]`);
  /** The cards as they are drawn, column by column, and the one that is held and has the focus. */
  const cards = (p = page) => p.evaluate(() => {
    const root = document.querySelector('pm-kanban')?.shadowRoot;
    const drawn = [...(root?.querySelectorAll<HTMLElement>('.pm-kanban-column') ?? [])].map((c) => `${c.dataset.column} ${[...c.querySelectorAll<HTMLElement>('.pm-kanban-card')].map((el) => el.dataset.id).join('')}`);
    return { drawn: drawn.join(', '), held: root?.activeElement?.matches('[data-grabbed]') ? root.activeElement.getAttribute('data-id') : null };
  });

  // An app gives the board new cards in one of two ways: its own list again, or what the board has and one more.
  for (const own of [true, false]) for (const [key, moves, end] of [['Space', ['a from todo to done'], 'todo bcd, doing , done a'], ['Escape', [], 'todo abcd, doing , done ']] as const) {
    test(`a card stays held while ${own ? 'the app gives its cards again' : 'a card is added to those of the board'}, and ${key} ends it`, async () => {
      await board();
      await card('a').focus();
      await press('Space', 'ArrowRight');
      expect(await cards()).toEqual({ drawn: 'todo bc, doing a, done ', held: 'a' });
      await page.evaluate((own) => {
        const el = document.querySelector('pm-kanban');
        if (el) el.items = [...(own ? ['a', 'b', 'c'].map((id) => ({ id, column: 'todo', title: `Card ${id}` })) : el.items), { id: 'd', column: 'todo', title: 'Card d' }];
      }, own);
      await updated(page);
      expect(await cards()).toEqual({ drawn: 'todo bcd, doing a, done ', held: 'a' });
      expect(await seen()).toEqual([]);
      await press('ArrowRight', key);
      expect(await cards()).toEqual({ drawn: end, held: null });
      expect(await seen()).toEqual([...moves]);
      expect(await focused()).toContain('Card a');
    });
  }

  for (const by of ['mouse', 'finger'] as const) test(`by ${by}, without a drag: a press picks a card or a row up, and one on a place puts it there`, async () => {
    const p = by === 'mouse' ? page : phone;
    const press = (target: Locator) => (by === 'mouse' ? target.click() : tap(target));
    const done = async () => (await seen(p)).filter((s) => !s.startsWith('click'));
    await board('', p);
    const move = (id: string) => card(id, p).getByRole('button', { name: `Move Card ${id}` });
    await press(move('a'));
    expect((await cards(p)).held).toBe('a');
    await press(p.locator('[data-column="done"] .pm-kanban-heading'));
    expect(await cards(p)).toEqual({ drawn: 'todo bc, doing , done a', held: null });
    // The place of another card, in a column it comes to and in its own.
    await press(move('b'));
    await press(card('a', p));
    expect((await cards(p)).drawn).toBe('todo c, doing , done ba');
    await press(move('b'));
    await press(card('a', p));
    expect((await cards(p)).drawn).toBe('todo c, doing , done ab');
    // The button again, or Escape: back where it was.
    await press(move('c'));
    await press(move('c'));
    await press(move('c'));
    await p.keyboard.press('Escape');
    expect(await cards(p)).toEqual({ drawn: 'todo c, doing , done ab', held: null });
    expect(await done()).toEqual(['a from todo to done', 'b from todo to done', 'b from done to done']);
    await press(card('b', p));
    expect((await done()).at(-1)).toBe('open b');

    await put(list(4, HANDLE), p);
    const handle = (value: string) => p.locator(`${row(value)} [data-handle]`);
    await press(handle('a'));
    await press(p.locator(row('c')));
    expect(await order(p)).toBe('bcad');
    await press(handle('d'));
    await press(handle('b'));
    expect(await order(p)).toBe('dbca');
    await press(handle('c'));
    await press(handle('c'));
    // Without a handle that was pressed, a row is only a row.
    await press(p.locator(row('a')));
    await press(p.locator(row('b')));
    expect(await order(p)).toBe('dbca');
    expect(await done()).toEqual(['0 to 2: bcad', '3 to 0: dbca']);
  });

  test('a card that is held with the keyboard stays where it was moved to when another one is picked up with a press', async () => {
    await board();
    await card('a').focus();
    await press('Space', 'ArrowRight');
    await card('b').getByRole('button', { name: 'Move Card b' }).click();
    expect(await cards()).toEqual({ drawn: 'todo bc, doing a, done ', held: 'b' });
    expect((await seen()).filter((s) => !s.startsWith('click'))).toEqual(['a from todo to doing']);
  });

  test('a button in the handle of a row is a button, and the rest of the handle picks the row up', async () => {
    await put(list(3, '<span data-handle style="padding: 0.75rem"><button type="button" id="pin">Pin</button> <b>::</b></span>'));
    await page.locator(`${row('a')} [data-handle] button`).click();
    await page.locator(row('c')).click();
    expect(await order()).toBe('abc');
    await page.locator(`${row('a')} [data-handle] b`).click();
    await page.locator(row('c')).click();
    expect(await order()).toBe('bca');
  });

  test('controls in a row keep their clicks and their keys', async () => {
    await put(`<pm-sortable label="Steps"><div data-value="a">
        <pm-button id="button">Delete</pm-button><pm-switch id="switch" label="On"></pm-switch><pm-checkbox id="box" label="Done"></pm-checkbox>
        <label id="label"><input type="checkbox" id="native">Tick</label><details id="details"><summary id="summary">More</summary>Text</details>
        <input id="field" aria-label="Name" value="Alpha"><select id="select" aria-label="Size"><option>S</option><option>M</option></select>
      </div><div data-value="b">Beta</div><div data-value="c">Gamma</div></pm-sortable>`);
    for (const id of ['button', 'switch', 'box', 'label', 'summary']) await page.locator(`#${id}`).click();
    expect(await page.evaluate(() => {
      const on = (id: string) => (document.getElementById(id) as HTMLInputElement).checked;
      return { switch: on('switch'), box: on('box'), native: on('native'), open: document.querySelector('details')?.open, button: (window as unknown as { seen: string[] }).seen.includes('click button') };
    })).toEqual({ switch: true, box: true, native: true, open: true, button: true });
    await page.focus('#field');
    expect(await press('Home', 'End', 'ArrowDown', 'ArrowUp')).toEqual(['field', 'field', 'field', 'field']);
    if (BROWSER !== 'webkit') { // Safari opens the list instead.
      await page.focus('#select');
      expect(await press('ArrowDown')).toEqual(['select']);
      expect(await page.locator('#select').evaluate((el) => (el as HTMLSelectElement).value)).toBe('M');
    }
    expect(await order()).toBe('abc');
  });
});

describe('a row that is swiped and a bar that is dragged, with presses alone', () => {
  test('the button at the end of a row shows its actions, one side after the other', async () => {
    await mount(`<pm-list label="Mail"><pm-list-item heading="One" interactive><pm-button slot="swipe-start" id="archive">Archive</pm-button><pm-button slot="swipe-end" id="delete">Delete</pm-button></pm-list-item>
      <pm-list-item heading="Two" interactive><pm-button slot="swipe-end">Delete</pm-button></pm-list-item><pm-list-item heading="Three" interactive></pm-list-item></pm-list>`);
    await page.evaluate(() => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      addEventListener('pm-select', (e) => seen.push(`open ${(e as CustomEvent<{ value: string }>).detail.value}`));
      addEventListener('click', (e) => seen.push((e.target as Element).id || (e.target as Element).localName));
    });
    const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));
    const open = () => page.locator('pm-list-item').evaluateAll((rows) => rows.map((row) => row.getAttribute('open')));
    const more = page.getByRole('button', { name: 'Actions' });
    expect(await more.count()).toBe(2);
    await more.first().click();
    expect(await open()).toEqual(['end', null, null]);
    await page.locator('#delete').click();
    await eventually(async () => expect(await open()).toEqual([null, null, null]));
    await more.first().click();
    await more.first().click();
    expect(await open()).toEqual(['start', null, null]);
    await page.locator('#archive').click();
    await eventually(async () => expect(await open()).toEqual([null, null, null]));
    // The other row has one side.
    for (const side of ['end', null]) {
      await more.nth(1).click();
      expect(await open()).toEqual([null, side, null]);
    }
    expect(await seen()).toEqual(['delete', 'archive']);
  });

  test('a press on the bar of a splitter goes to its least, to its greatest and back', async () => {
    await mount('<pm-splitter label="Files" position="30" min="20" max="80" style="inline-size: 600px"><p slot="start">Files</p><p slot="end">Text</p></pm-splitter>');
    const bar = page.getByRole('separator', { name: 'Files' });
    const at = () => bar.getAttribute('aria-valuenow');
    for (const position of ['20', '80', '30']) {
      await bar.click();
      expect(await at()).toBe(position);
    }
    // A drag is no press: the bar stays where it was let go, a tenth of the box (and half its own width) further.
    const box = await bar.boundingBox();
    if (!box) throw new Error('No bar');
    await page.mouse.move(box.x + box.width / 2, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 60, box.y + 40, { steps: 4 });
    await page.mouse.up();
    expect(Math.abs(Number(await at()) - 40)).toBeLessThan(2);
    // Limits that are no tenth of a percent (a third of the box) are reached as well.
    await mount('<pm-splitter label="Files" position="50" min="33.37" max="66.64" style="inline-size: 600px"><p slot="start">Files</p><p slot="end">Text</p></pm-splitter>');
    for (const position of ['33.4', '66.6', '50']) {
      await bar.click();
      expect(await at()).toBe(position);
    }
    for (const position of ['33.4', '50']) {
      await bar.press('Enter');
      expect(await at()).toBe(position);
    }
  });

  test('the button at the end of a row stands beside the text, also where the row is narrow, and an app can hide it', async () => {
    for (const dir of ['ltr', 'rtl']) for (const width of [140, 260, 600]) {
      await mount(`<style>.own::part(more) { display: none; }</style><pm-list label="Mail" dir="${dir}" style="inline-size: ${width}px">${['', 'own'].map((own) => `<pm-list-item class="${own}" heading="Invoices of the last month" interactive><pm-button slot="swipe-end">Delete</pm-button></pm-list-item>`).join('')}</pm-list>`);
      const button = page.getByRole('button', { name: 'Actions' });
      expect(await button.count()).toBe(1);
      const [more, text] = [await button.boundingBox(), await page.locator('pm-list-item').first().locator('.pm-list-main').boundingBox()];
      if (!more || !text) throw new Error('not drawn');
      const middle = more.y + more.height / 2;
      expect(middle > text.y && middle < text.y + text.height, `${dir}, ${width} px`).toBe(true);
    }
  });
});

describe('a row that opens a record', () => {
  /** Draws a table of two orders: a name, a note that can be edited (grid only) and a Prismora button. Collects what is opened and pressed. */
  async function orders(tag: 'pm-table' | 'pm-data-table', attrs = '', p = page, wrap = (table: string) => table) {
    await mount(`<button id="before">Before</button>${wrap(`<${tag} id="t" label="Orders" row-key="id" row-clickable ${attrs}></${tag}>`)}<button id="after">After</button>`, p);
    await p.locator('#t').evaluate((el) => {
      const seen: string[] = [];
      Object.assign(window, { seen });
      Object.assign(el, {
        columnMenu: false,
        columns: [{ key: 'id', label: 'Order', resizable: false }, { key: 'note', label: 'Note', editable: true, resizable: false },
          { key: 'pay', label: 'Action', resizable: false, render: (r: { id: string }) => Object.assign(document.createElement('pm-button'), { textContent: `Pay ${r.id}`, onclick: () => seen.push(`pay ${r.id}`) }) }],
        rows: [{ id: 'A-1', note: 'Call first' }, { id: 'A-2', note: 'Leave at the door' }],
      });
      el.addEventListener('pm-row-click', (e) => seen.push(`open ${(e as CustomEvent<{ row: { id: string } }>).detail.row.id}`));
    });
    await updated(p);
  }
  const opened = (p = page) => p.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));

  test('grid: Enter opens it from every cell but one that is edited, and goes into a control in the cell first', async () => {
    await orders('pm-data-table', 'selectable');
    await page.focus('#before');
    await page.keyboard.press('Tab');  // "Select all"
    await page.keyboard.press('Tab');  // the first cell, with the row's checkbox
    await page.keyboard.press('Enter');
    expect(await opened()).toEqual(['open A-1']);
    await page.keyboard.press('Space');
    expect(await page.locator('#t').evaluate((el) => [...(el as unknown as { selected: Set<string> }).selected])).toEqual(['A-1']);
    expect(await press('ArrowRight', 'ArrowDown', 'Enter')).toEqual(['A-1', 'A-2', 'A-2']);
    expect(await opened()).toEqual(['open A-2']);
    expect(await press('ArrowRight', 'Enter')).toEqual(['Leave at the door', 'Note']);
    expect(await press('Escape', 'ArrowRight', 'Enter')).toEqual(['Leave at the door', 'Pay A-2', 'button']);
    expect(await opened()).toEqual([]);
    await page.keyboard.press('Enter');
    expect(await opened()).toEqual(['pay A-2']);
    expect(await press('Escape')).toEqual(['Pay A-2']);
    expect(await opened()).toEqual([]);
  });

  test('simple table: Tab goes from row to row, each with its name and a ring around it', async () => {
    for (const width of [1400, 400]) { // as rows, and as cards
      await page.setViewportSize({ width, height: 800 });
      await orders('pm-table');
      await page.focus('#before');
      await page.keyboard.press('Tab'); // the box that scrolls
      await page.keyboard.press('Tab');
      const button = page.getByRole('button', { name: width > 1000 ? 'A-1' : 'Order A-1', exact: true });
      expect(await button.evaluate((el) => {
        const [box, row] = [el.getBoundingClientRect(), el.closest('tr')?.getBoundingClientRect() ?? new DOMRect()];
        const covers = Math.abs(box.left - row.left) < 2 && Math.abs(box.right - row.right) < 2 && Math.abs(box.top - row.top) < 2 && Math.abs(box.bottom - row.bottom) < 2;
        return { focused: el.matches(':focus-visible'), covers, ring: getComputedStyle(el).outlineStyle };
      })).toEqual({ focused: true, covers: true, ring: 'solid' });
      await page.keyboard.press('Enter');
      expect(await opened()).toEqual(['open A-1']);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      expect(await opened()).toEqual(['pay A-1']);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Space');
      expect(await opened()).toEqual(['open A-2']);
      // The mouse still meets the cells: their text, their controls, and the row for the rest.
      await page.locator('#t tbody tr:nth-child(1) td:nth-child(2)').click();
      await page.locator('#t pm-button').first().click();
      expect(await opened()).toEqual(['open A-1', 'pay A-1']);
    }
    await page.setViewportSize({ width: 1400, height: 800 });
  });

  test('a click beside a checkbox, on a Prismora button or in a label does not open the row too', async () => {
    await orders('pm-data-table', 'selectable');
    const cell = await page.locator('#t tbody .pm-select-cell').first().boundingBox();
    if (!cell) throw new Error('no cell');
    await page.mouse.click(cell.x + 4, cell.y + cell.height / 2);
    expect(await page.locator('#t').evaluate((el) => (el as unknown as { selected: Set<string> }).selected.size)).toBe(1);
    await page.locator('#t pm-button').first().click();
    expect(await opened()).toEqual(['pay A-1']);
    await page.locator('#t tbody tr:nth-child(2) td[data-col="id"]').click();
    expect(await opened()).toEqual(['open A-2']);
  });

  test('a detail pane over the page takes the focus, and gives it back to the row it came from', async () => {
    for (const tag of ['pm-table', 'pm-data-table'] as const) {
      await open(phone);
      await orders(tag, '', phone, (table) => `<pm-app><div class="pm-app-main"><main class="pm-app-content">${table}</main></div>
        <aside class="pm-app-detail" id="pane" aria-label="Order"><button id="close">Close</button></aside></pm-app>`);
      await phone.evaluate(() => {
        const app = document.querySelector('pm-app');
        document.getElementById('t')?.addEventListener('pm-row-click', () => app?.showDetail());
        document.getElementById('close')?.addEventListener('click', () => app?.hideDetail());
      });
      const row = phone.locator(tag === 'pm-table' ? '#t tbody tr:nth-child(2) .pm-table-open' : '#t tbody tr:nth-child(2) td[data-col="id"]');
      await row.focus();
      await phone.keyboard.press('Enter');
      expect(await focused(phone)).toBe('pane');
      await phone.keyboard.press('Tab');
      await phone.keyboard.press('Enter');
      await eventually(async () => expect(await phone.locator('#pane').isVisible()).toBe(false));
      expect(await row.evaluate((el) => el.matches(':focus'))).toBe(true);
    }
  });
});

describe('the selection of a data table belongs to the app', () => {
  /** A table of people. What it says about the selection is kept until `set()` reads it. */
  async function people(attrs = '') {
    await mount(`<pm-data-table label="People" selectable exportable row-key="id" ${attrs} columns='[{"key":"name","label":"Name"}]'></pm-data-table>`);
    await page.evaluate(() => {
      const said: string[] = [];
      Object.assign(window, { said });
      const table = document.querySelector('pm-data-table');
      table?.addEventListener('pm-selection-change', (e) => said.push(e.detail.keys.join()));
      table?.addEventListener('pm-export', (e) => { e.preventDefault(); said.push(`export ${e.detail.rows.map((r) => r['name'])}, without ${e.detail.missing}`); });
    });
  }
  /** Sets what an app sets (the people in the list, the selected keys, any property), and gives what the table shows and said then. */
  const set = (props: Record<string, unknown> & { names?: string[]; picked?: string[] } = {}) => page.evaluate(async ({ names, picked, ...rest }) => {
    const table = document.querySelector('pm-data-table');
    if (!table?.shadowRoot) throw new Error('no table');
    Object.assign(table, rest, names && { rows: names.map((name) => ({ id: name.toLowerCase(), name })) }, picked && { selected: new Set(picked) });
    await table.updateComplete;
    const ticked = [...table.shadowRoot.querySelectorAll<HTMLElement>('tbody tr[data-key]')].filter((tr) => tr.querySelector('input')?.checked).map((tr) => tr.dataset['key']);
    return {
      keys: [...table.selected].join(), ticked: ticked.join(),
      bar: table.shadowRoot.querySelector('[part="toolbar"] .count')?.textContent?.trim() ?? '',
      said: (window as unknown as { said: string[] }).said.splice(0),
    };
  }, props);
  const tick = (name: string) => page.locator('pm-data-table tbody tr', { hasText: name }).locator('input').click();

  test('keys wait for their rows: before the first list, and while a refresh has none', async () => {
    await people();
    const waiting = { keys: 'ada,cy', ticked: '', bar: '', said: [] };
    const there = { keys: 'ada,cy', ticked: 'ada,cy', bar: '2 selected', said: [] };
    expect(await set({ picked: ['ada', 'cy'], names: [], loading: true })).toEqual(waiting);
    expect(await set({ names: ['Ada', 'Bob', 'Cy'], loading: false })).toEqual(there);
    expect(await set({ names: [], loading: true })).toEqual(waiting);
    expect(await set({ names: ['Ada', 'Bob', 'Cy'], loading: false })).toEqual(there);
    expect(await set({ names: [] })).toEqual(waiting);
    expect(await set({ names: ['Bob', 'Cy', 'Ada'] })).toMatchObject({ keys: 'ada,cy', bar: '2 selected', said: [] });
  });

  test('a key goes, and the app hears it, when the whole list comes without a row it had', async () => {
    await people();
    await set({ names: ['Ada', 'Bob', 'Cy'] });
    // Zoe is not in the list: a key of the app's that has no row is kept, and not counted.
    expect(await set({ picked: ['ada', 'cy', 'zoe'] })).toEqual({ keys: 'ada,cy,zoe', ticked: 'ada,cy', bar: '2 selected', said: [] });
    // Half a list is no reason, the same list when it is whole is.
    expect(await set({ names: ['Ada'], loading: true })).toMatchObject({ keys: 'ada,cy,zoe', bar: '1 selected', said: [] });
    expect(await set({ loading: false })).toEqual({ keys: 'ada,zoe', ticked: 'ada', bar: '1 selected', said: ['ada,zoe'] });
    // After an empty list too: Ada was in the last one that had rows.
    await set({ names: [] });
    expect(await set({ names: ['Bob'] })).toEqual({ keys: 'zoe', ticked: '', bar: '', said: ['zoe'] });
  });

  test('the bar says how many of the selected are not shown, and the export has them', async () => {
    await people('page-size="2" searchable');
    await set({ names: ['Ada', 'Bob', 'Cy', 'Di', 'Eve'] });
    await tick('Ada');
    await tick('Bob');
    expect(await set()).toMatchObject({ bar: '2 selected' });
    await page.locator('pm-data-table').getByRole('button', { name: 'Next' }).click();
    expect(await set()).toMatchObject({ ticked: '', bar: '2 selected · 2 not shown' });
    await tick('Cy');
    await page.locator('pm-data-table').getByRole('searchbox').fill('bob');
    expect(await set()).toMatchObject({ keys: 'ada,bob,cy', ticked: 'bob', bar: '3 selected · 2 not shown' });
    await page.locator('pm-data-table').getByRole('button', { name: 'Export CSV' }).click();
    expect((await set()).said.at(-1)).toBe('export Ada,Bob,Cy, without ');
    // With nothing but a key without a row there is no selection to export: the button takes the list.
    await set({ picked: ['zoe'], filter: '' });
    await page.locator('pm-data-table').getByRole('button', { name: 'Export CSV' }).click();
    expect(await set()).toMatchObject({ bar: '', said: ['export Ada,Bob,Cy,Di,Eve, without '] });
  });

  test('"Select all" adds what the search finds to what is selected', async () => {
    await people('page-size="2" searchable');
    await set({ names: ['Ada', 'Adam', 'Adele', 'Bob', 'Eve'], picked: ['bob', 'eve'] });
    await page.locator('pm-data-table').getByRole('searchbox').fill('ad');
    await page.locator('pm-data-table').getByRole('checkbox', { name: 'Select all rows on this page' }).click();
    expect(await set()).toMatchObject({ keys: 'bob,eve,ada,adam', bar: '4 selected · 2 not shown' });
    const all = page.locator('pm-data-table').getByRole('button', { name: 'Select all 3' });
    await all.click();
    expect(await set()).toMatchObject({ keys: 'bob,eve,ada,adam,adele', bar: '5 selected · 3 not shown' });
    expect(await all.count()).toBe(0);
  });

  test('pages of a server: rows shown before are counted and exported, also when the app chose them', async () => {
    await people('manual total="6" page-size="2"');
    await set({ names: ['Ada', 'Bob'] });
    expect(await set({ picked: ['bob', 'di'] })).toMatchObject({ bar: '1 selected', said: [] });
    expect(await set({ names: ['Cy', 'Di'], page: 2 })).toEqual({ keys: 'bob,di', ticked: 'di', bar: '2 selected · 1 not shown', said: [] });
    expect(await set({ names: [], page: 3 })).toEqual({ keys: 'bob,di', ticked: '', bar: '2 selected · 2 not shown', said: [] });
    await page.locator('pm-data-table').getByRole('button', { name: 'Export CSV' }).click();
    expect((await set()).said).toEqual(['export Bob,Di, without ']);
  });
});

describe('the total row of a data table with server pages', () => {
  /** What the footer shows, cell by cell. */
  const footer = () => page.evaluate(async () => {
    const table = document.querySelector('pm-data-table');
    await table?.updateComplete;
    return [...table?.shadowRoot?.querySelectorAll('tfoot td') ?? []].map((td) => td.textContent?.replace(/\s+/g, ' ').trim());
  });
  /**
   * A table of 12 orders of $100, five to a page, from a loader. `sends`: what the server says about all 12; `first`:
   * a total for the first column too.
   */
  async function orders(sends?: Record<string, unknown>, first?: 'count' | 'words') {
    await mount('<pm-data-table label="Orders" page-size="5" locale="en-US"></pm-data-table>');
    await page.evaluate(async ({ sends, first }) => {
      const table = document.querySelector('pm-data-table');
      if (!table) return;
      table.columns = [
        { key: 'name', label: 'Order', aggregate: first === 'words' ? (rows) => `${rows.length} here` : first },
        { key: 'amount', label: 'Amount', type: 'currency', aggregate: 'sum' },
        { key: 'items', label: 'Items', type: 'number', aggregate: 'max' },
        // Its own function decides, and may read a row that an empty page does not have.
        { key: 'cost', label: 'Cost', type: 'number', format: (value, row) => `${row['name']}: ${value}`, aggregate: 'sum' },
      ];
      const all = Array.from({ length: 12 }, (_, i) => ({ id: i, name: `Order ${i}`, amount: 100, items: i, cost: 1 }));
      table.loader = async ({ page, pageSize, filter }) => {
        const found = filter ? [] : all;
        return { rows: found.slice((page - 1) * pageSize, page * pageSize), total: found.length, ...(sends && { aggregates: sends }) };
      };
      await new Promise((loaded) => table.addEventListener('pm-load', loaded, { once: true }));
    }, { sends, first });
  }
  const go = (props: { page?: number; filter?: string; pageSize?: number; loader?: undefined }) => page.evaluate(async ({ off, ...props }) => {
    const table = document.querySelector('pm-data-table');
    if (!table) return;
    if (off) { table.loader = undefined; return; }
    Object.assign(table, { debounce: 0 }, props);
    await new Promise((loaded) => table.addEventListener('pm-load', loaded, { once: true }));
  }, { ...props, off: 'loader' in props });

  test('it shows the totals the server sends, on every page', async () => {
    await orders({ amount: 1200, cost: '12' });
    // Items has a total to show, but the server sent none for it: empty, not the page's.
    expect(await footer()).toEqual(['Total', '$1,200.00', '', 'Order 0: 12']);
    await go({ page: 3 });
    expect(await footer()).toEqual(['Total', '$1,200.00', '', 'Order 10: 12']);
    await go({ filter: 'nothing' });
    expect(await footer()).toEqual(['Total', '$1,200.00', '', '12']);
    // The rows are the table's own again: so are the totals.
    await go({ filter: '' });
    await go({ loader: undefined });
    expect(await footer()).toEqual(['Total', '$500.00', '4', 'Order 0: 5']);
  });

  test('without them it says that it is the total of this page', async () => {
    await orders();
    expect(await footer()).toEqual(['Total of this page', '$500.00', '4', 'Order 0: 5']);
    await go({ page: 3 });
    expect(await footer()).toEqual(['Total of this page', '$200.00', '11', 'Order 10: 2']);
    // One page that holds every row has the real total.
    await go({ page: 1, pageSize: 20 });
    expect(await footer()).toEqual(['Total', '$1,200.00', '11', 'Order 0: 12']);
    // The first column has a total of its own, so the words stand before the first number that is the page's.
    await orders(undefined, 'count');
    expect(await footer()).toEqual(['Total of this page: 5', '$500.00', '4', 'Order 0: 5']);
    await orders(undefined, 'words');
    expect(await footer()).toEqual(['5 here', 'Total of this page: $500.00', '4', 'Order 0: 5']);
  });

  test('a group header adds up the rows on this page, and says so whatever the server sends for the footer', async () => {
    const sums = () => page.evaluate(async () => {
      const table = document.querySelector('pm-data-table');
      if (table) table.groupBy = 'amount';
      await table?.updateComplete;
      return [...table?.shadowRoot?.querySelectorAll('.pm-dt-group-agg') ?? []].map((sum) => sum.textContent?.replace(/\s+/g, ' ').trim());
    });
    for (const sends of [undefined, { amount: 1200 }]) {
      await orders(sends, 'words');
      expect(await sums()).toEqual(['Order: 5 here', 'Total of this page · Amount: $500.00', 'Items: 4', 'Cost: Order 0: 5']);
    }
    // One page that holds every row has the real sums.
    await go({ pageSize: 20 });
    expect(await sums()).toEqual(['Order: 12 here', 'Amount: $1,200.00', 'Items: 11', 'Cost: Order 0: 12']);
  });

  test('a total from a function is the app\'s, and is called the total', async () => {
    await mount('<pm-data-table label="Orders" manual total="12" page-size="1" row-key="id"></pm-data-table>');
    await page.evaluate(() => {
      const table = document.querySelector('pm-data-table');
      if (table) Object.assign(table, { columns: [{ key: 'id', label: 'Order' }, { key: 'amount', label: 'Amount', aggregate: () => '$1,200' }], rows: [{ id: 1, amount: 100 }] });
    });
    expect(await footer()).toEqual(['Total', '$1,200']);
  });
});

describe('an edit in a data table while its rows change', () => {
  /** Orders whose name, amount and stage can be edited. What is saved is kept until `state()` reads it. */
  async function orders(attrs = '') {
    await mount(`<button id="outside">Outside</button><pm-data-table label="Orders" ${attrs}></pm-data-table>`);
    await page.evaluate(() => {
      const saved: string[] = [];
      Object.assign(window, { saved });
      const table = document.querySelector('pm-data-table');
      if (!table) return;
      table.columnMenu = false;
      table.columns = [
        { key: 'name', label: 'Name', editable: true, sortable: true }, { key: 'amount', label: 'Amount', type: 'number', editable: true, sortable: true },
        { key: 'stage', label: 'Stage', editable: true, options: ['Open', 'Paid', 'Sent'] },
        ...['pm-button', 'button'].map((tag) => ({ key: tag, label: 'Action', render: (row: { id?: string }) => Object.assign(document.createElement(tag), { textContent: `Pay ${row.id}` }) })),
      ];
      table.addEventListener('pm-cell-edit', (e) => saved.push(`${e.detail.row['id']} ${e.detail.key} ${e.detail.value}`));
    });
  }
  /** The rows as an app that loads them again sets them: new objects, by id and amount. */
  const show = (amounts: Record<string, number>, props: Record<string, unknown> = {}) => page.evaluate(async ({ amounts, props }) => {
    const table = document.querySelector('pm-data-table');
    Object.assign(table ?? {}, props, { rows: Object.entries(amounts).map(([id, amount]) => ({ id, name: `Order ${id}`, amount, stage: 'Open' })) });
    await table?.updateComplete;
  }, { amounts, props });
  const cell = (id: string, column: string) => page.locator(`pm-data-table tr[data-key="${id}"] > td[data-col="${column}"]`);
  const type = (text: string) => page.keyboard.type(text);
  /** The ids of the rows as drawn, the cell with the focus and what is typed in it, and what was saved since the last look. */
  const state = () => page.evaluate(() => {
    const root = document.querySelector('pm-data-table')?.shadowRoot;
    const at = root?.activeElement;
    const td = at?.closest<HTMLElement>('td[data-c]');
    const typed = at instanceof HTMLInputElement ? ` "${at.value}"` : at === td || !at ? '' : ` ${at.localName}`;
    return {
      rows: [...root?.querySelectorAll<HTMLElement>('tbody tr[data-key]') ?? []].map((tr) => tr.dataset['key']).join(''),
      focus: td ? `${td.parentElement?.dataset['key']} ${td.dataset['col']}${typed}` : document.activeElement?.id || 'nothing',
      saved: (window as unknown as { saved: string[] }).saved.splice(0),
    };
  });

  test('a row arrives above it: the typing goes on, and one value is saved', async () => {
    await orders();
    await show({ a: 100, b: 200 });
    await cell('b', 'amount').dblclick();
    await type('12');
    await show({ n: 50, a: 100, b: 200 });
    expect(await state()).toEqual({ rows: 'nab', focus: 'b amount "12"', saved: [] });
    await type('50');
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'nab', focus: 'b amount', saved: ['b amount 1250'] });
  });

  test('its row moves in the page: value, focus and caret stay', async () => {
    await orders();
    const [up, down] = [{ a: 100, b: 200, c: 300, d: 400 }, { a: 900, b: 200, c: 50, d: 10 }];
    await show(up, { sorts: [{ key: 'amount', direction: 'asc' }] });
    await cell('b', 'amount').dblclick();
    await type('12');
    await show(down);
    expect(await state()).toEqual({ rows: 'dcba', focus: 'b amount "12"', saved: [] });
    await type('50');
    expect(await state()).toEqual({ rows: 'dcba', focus: 'b amount "1250"', saved: [] });
    await page.keyboard.press('Escape');
    expect(await state()).toEqual({ rows: 'dcba', focus: 'b amount', saved: [] });

    await cell('b', 'name').dblclick();
    await page.keyboard.press('Home');
    await type('My ');
    await show(up);
    await type('own ');
    expect(await state()).toEqual({ rows: 'abcd', focus: 'b name "My own Order b"', saved: [] });
    await page.locator('#outside').click();
    expect(await state()).toEqual({ rows: 'abcd', focus: 'outside', saved: ['b name My own Order b'] });
  });

  test('its row stays in sight when it would go to another page, or the list is away for a moment', async () => {
    await orders('page-size="2"');
    await show({ a: 1, b: 2, c: 3 });
    await cell('b', 'amount').dblclick();
    await type('12');
    await show({ n: 9, a: 1, b: 2, c: 3 });
    expect(await state()).toEqual({ rows: 'nab', focus: 'b amount "12"', saved: [] });
    await show({}, { loading: true });
    expect(await state()).toEqual({ rows: 'b', focus: 'b amount "12"', saved: [] });
    await show({ n: 9, a: 1, b: 2, c: 3 }, { loading: false, filter: 'order a' });
    expect(await state()).toEqual({ rows: 'ab', focus: 'b amount "12"', saved: [] });
    await show({ n: 9, a: 1, b: 2, c: 3 }, { filter: '' });
    await type('50');
    // Saved, the row goes where it belongs. The focus is on the cell that has its place now.
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'na', focus: 'a amount', saved: ['b amount 1250'] });
  });

  test('its row is gone from the whole list: the edit ends, and nothing is saved', async () => {
    await orders();
    await show({ a: 100, b: 200 });
    for (const column of ['amount', 'stage']) {
      await cell('b', column).dblclick();
      if (column === 'amount') await type('12');
      await show({ a: 100 });
      expect(await state()).toEqual({ rows: 'a', focus: `a ${column}`, saved: [] });
      await show({ a: 100, b: 200 });
      expect(await cell('b', column).innerText()).toBe(column === 'amount' ? '200' : 'Open');
    }
    // The arrows work, and so does the next edit.
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'ab', focus: 'b stage', saved: ['b stage Paid'] });
  });

  test('rows without a key: the edit follows the row itself, and ends when other rows come', async () => {
    await orders();
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) table.rows = [{ amount: 100 }, { amount: 200 }]; });
    await updated(page);
    await cell('1', 'amount').dblclick();
    await type('12');
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) table.rows = [{ amount: 50 }, ...table.rows]; });
    expect((await state()).focus).toBe('2 amount "12"');
    await type('50');
    await page.keyboard.press('Enter');
    expect(await page.locator('pm-data-table td[data-col="amount"]').allInnerTexts()).toEqual(['50', '100', '1,250']);
    await page.keyboard.press('Enter');
    await type('7');
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) table.rows = [{ amount: 1 }, { amount: 2 }, { amount: 3 }]; });
    expect(await state()).toEqual({ rows: '012', focus: '2 amount', saved: ['undefined amount 1250'] });
    expect(await page.locator('pm-data-table td[data-col="amount"]').allInnerTexts()).toEqual(['1', '2', '3']);
  });

  test('somebody else changes the cell: what is typed stays, and what is not typed is not saved', async () => {
    await orders();
    await show({ a: 100, b: 200 });
    await cell('b', 'amount').dblclick();
    await type('12');
    await show({ a: 100, b: 999 });
    expect(await state()).toEqual({ rows: 'ab', focus: 'b amount "12"', saved: [] });
    await page.keyboard.press('Escape');
    expect(await cell('b', 'amount').innerText()).toBe('999');
    await page.keyboard.press('Enter');
    await show({ a: 100, b: 555 });
    await page.keyboard.press('Enter');
    expect(await cell('b', 'amount').innerText()).toBe('555');
    expect((await state()).saved).toEqual([]);
  });

  test('a list of choices stays open beside its cell while rows arrive and move', async () => {
    await orders();
    await show({ a: 100, b: 200, c: 300 }, { sorts: [{ key: 'amount', direction: 'asc' }] });
    await cell('b', 'stage').dblclick();
    await page.keyboard.press('ArrowDown');
    const list = () => page.evaluate(() => {
      const root = document.querySelector('pm-data-table')?.shadowRoot;
      const [editor, popup] = [root?.querySelector('.pm-dt-editor'), root?.querySelector('td .pm-listbox-popup')];
      if (!editor || !popup) return 'closed';
      return `${popup.matches(':popover-open') ? 'open' : 'closed'}, ${Math.round(popup.getBoundingClientRect().top - editor.getBoundingClientRect().bottom)}px below, on ${popup.querySelector('[data-active]')?.textContent?.trim()}`;
    });
    const there = /^open, [345]px below, on Paid$/;
    await settle(page);
    expect(await list()).toMatch(there);
    await show({ n: 50, a: 100, b: 200, c: 300 });
    await settle(page);
    expect(await list()).toMatch(there);
    await show({ n: 5000, a: 900, b: 200, c: 50 });
    await settle(page);
    expect(await list()).toMatch(there);
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'cban', focus: 'b stage', saved: ['b stage Paid'] });
    // The choice it has already ends the edit too.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowUp');
    expect(await state()).toEqual({ rows: 'cban', focus: 'c stage', saved: [] });
  });

  test('a click outside closes the list of choices, and the focus stays where the click put it', async () => {
    await orders();
    await show({ a: 100 });
    await cell('a', 'stage').dblclick();
    await page.locator('#outside').click();
    await eventually(async () => expect(await page.locator('pm-data-table .pm-dt-editor').count()).toBe(0));
    expect(await state()).toEqual({ rows: 'a', focus: 'outside', saved: [] });
  });

  for (const how of ['hidden', 'inert', 'visibility'] as const) {
    test(`the app takes the table away for a moment (${how}): nothing half typed is saved, and the edit waits`, async () => {
      await orders();
      await show({ a: 100, b: 200 });
      const away = async () => {
        for (const gone of [true, false]) {
          await page.evaluate(({ how, gone }) => {
            const table = document.querySelector('pm-data-table');
            if (how === 'visibility') table?.style.setProperty(how, gone ? 'hidden' : 'visible');
            else table?.toggleAttribute(how, gone);
          }, { how, gone });
          await rendering(page);
        }
      };
      const field = page.locator('pm-data-table .pm-dt-editor');
      await cell('b', 'amount').dblclick();
      await type('12');
      await away();
      expect((await state()).saved).toEqual([]);
      expect(await field.inputValue()).toBe('12');
      await field.click();
      await page.keyboard.press('End');
      await type('50');
      expect(await state()).toEqual({ rows: 'ab', focus: 'b amount "1250"', saved: [] });
      // Going to another cell leaves the field, as ever, and the arrows work there.
      await away();
      await cell('a', 'name').click();
      expect(await field.count()).toBe(0);
      await page.keyboard.press('ArrowDown');
      expect(await state()).toEqual({ rows: 'ab', focus: 'b name', saved: ['b amount 1250'] });
    });
  }

  test('the app takes the table out of the page, or to another place in it: the edit ends, and nothing is saved', async () => {
    await orders();
    await show({ a: 100, b: 200 });
    await cell('b', 'amount').dblclick();
    await type('12');
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) document.getElementById('stage')?.prepend(table); });
    await updated(page);
    expect(await state()).toEqual({ rows: 'ab', focus: 'nothing', saved: [] });
    expect(await cell('b', 'amount').innerText()).toBe('200');
    await cell('b', 'amount').dblclick();
    await type('12');
    expect(await page.evaluate(async () => {
      document.querySelector('pm-data-table')?.remove();
      await Promise.resolve();
      return (window as unknown as { saved: string[] }).saved;
    })).toEqual([]);
  });

  test('a double click in the field selects a word, and does not start the edit again', async () => {
    await orders();
    await show({ a: 100 });
    await cell('a', 'name').dblclick();
    await type('Big order');
    await page.locator('pm-data-table .pm-dt-editor').dblclick({ position: { x: 20, y: 10 } });
    await type('Small');
    expect(await state()).toEqual({ rows: 'a', focus: 'a name "Small order"', saved: [] });
    await page.locator('pm-data-table .pm-dt-editor').dblclick({ position: { x: 20, y: 10 } });
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'a', focus: 'a name', saved: ['a name Small order'] });
  });

  test('the app moves or hides the column: the edit ends, and nothing is saved', async () => {
    await orders();
    await show({ a: 100, b: 200 });
    /** Show these columns, in this order. */
    const columns = (...keys: string[]) => page.evaluate(async (keys) => {
      const table = document.querySelector('pm-data-table');
      if (table) table.state = { ...table.state, order: keys, hidden: table.columns.map((c) => c.key).filter((key) => !keys.includes(key)) };
      await table?.updateComplete;
      await table?.updateComplete;
    }, keys);
    for (const column of ['amount', 'stage']) {
      await columns('name', column);
      await cell('b', column).dblclick();
      if (column === 'amount') await type('12');
      await columns(column, 'name');
      expect(await state()).toEqual({ rows: 'ab', focus: `b ${column}`, saved: [] });
      expect(await page.locator('pm-data-table .pm-dt-editor').count()).toBe(0);
      await cell('b', column).dblclick();
      await columns('name');
      expect(await state()).toEqual({ rows: 'ab', focus: 'b name', saved: [] });
      // The arrows work: no edit is left behind.
      await page.keyboard.press('ArrowUp');
      expect(await state()).toMatchObject({ focus: 'a name' });
    }
  });

  test('two rows with one key, or a frozen one: the edit is of the cell it began in, and it ends', async () => {
    await orders();
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) table.rows = [{ id: 'x', amount: 1 }, Object.freeze({ id: 'x', amount: 2 })]; });
    await updated(page);
    const amounts = page.locator('pm-data-table td[data-col="amount"]');
    for (const [i, saved] of [[1, ['1', '2']], [0, ['7', '2']]] as const) {
      await amounts.nth(i).dblclick();
      expect(await page.locator('pm-data-table .pm-dt-editor').count()).toBe(1);
      await type('7');
      await page.keyboard.press('Enter');
      expect((await state()).saved).toEqual(['x amount 7']);
      // The frozen row keeps its value until the app gives a new one.
      expect(await amounts.allInnerTexts()).toEqual([...saved]);
    }
  });

  test('another page of a server\'s comes: the edit stays, and is saved to its own row', async () => {
    await orders('manual total="4" page-size="2"');
    await show({ a: 1, b: 2 });
    await cell('b', 'amount').dblclick();
    await type('12');
    await show({ c: 3, d: 4 });
    expect(await state()).toEqual({ rows: 'cbd', focus: 'b amount "12"', saved: [] });
    await page.keyboard.press('Enter');
    expect(await state()).toEqual({ rows: 'cd', focus: 'd amount', saved: ['b amount 12'] });
  });

  test('without an edit too, the focus stays with its row, or with the place of a row that is gone', async () => {
    await orders();
    await show({ a: 100, b: 200, c: 300, d: 400 }, { sorts: [{ key: 'amount', direction: 'asc' }] });
    await cell('b', 'name').click();
    await show({ a: 900, b: 200, c: 50, d: 10 });
    expect(await state()).toMatchObject({ rows: 'dcba', focus: 'b name' });
    await show({ a: 900, b: 200, c: 50 });
    expect(await state()).toMatchObject({ rows: 'cba', focus: 'b name' });
    await show({ a: 900, c: 50 });
    expect(await state()).toMatchObject({ rows: 'ca', focus: 'a name' });
    // A button that the column draws anew each time; one that has not drawn itself yet leaves the focus to its cell.
    await cell('c', 'button').locator('button').focus();
    await show({ a: 900, c: 50, d: 10 });
    expect(await state()).toMatchObject({ rows: 'dca', focus: 'c button button' });
    await cell('c', 'pm-button').locator('pm-button').focus();
    await show({ a: 900, c: 50 });
    expect(await state()).toMatchObject({ rows: 'ca', focus: 'c pm-button' });
    await page.locator('#outside').focus();
    await show({ a: 1 });
    expect(await state()).toMatchObject({ rows: 'a', focus: 'outside' });
    // Tab comes back to the place it left, also in other rows.
    await show({ a: 1, b: 2 });
    await cell('b', 'amount').click();
    await page.locator('#outside').focus();
    await show({ x: 1, y: 2 });
    expect(await page.locator('pm-data-table').evaluate((el) => { const td = el.shadowRoot?.querySelector<HTMLElement>('tbody td[tabindex="0"]'); return `${td?.parentElement?.dataset['key']} ${td?.dataset['col']}`; })).toBe('y amount');
  });

  test('a sort and another page use the elements that are there, unless one is in use or holds content of the app', async () => {
    await orders();
    /** Changes the table: each element's row before and after. */
    const change = (props: Record<string, unknown>) => page.evaluate(async (props) => {
      const table = document.querySelector('pm-data-table');
      const before = [...table?.shadowRoot?.querySelectorAll<HTMLElement>('tbody tr[data-key]') ?? []].map((tr) => ({ tr, key: tr.dataset['key'] }));
      Object.assign(table ?? {}, props);
      await table?.updateComplete;
      return before.map(({ tr, key }) => `${key}${tr.isConnected ? tr.dataset['key'] : '-'}`).join(' ');
    }, props);
    const by = (direction: string) => ({ sorts: [{ key: 'amount', direction }] });
    await show({ a: 400, b: 300, c: 200, d: 100 }, by('desc'));
    // The app drew a button in each row.
    expect(await change(by('asc'))).toBe('aa bb cc dd');
    const columns = (own?: 'text' | 'badge') => page.evaluate((type) => {
      const table = document.querySelector('pm-data-table');
      if (table) table.columns = [...table.columns.slice(0, 3), ...(type ? [{ key: 'done', label: 'Done', type, format: () => Object.assign(document.createElement('input'), { type: 'checkbox' }) }] : [])];
      return table?.updateComplete;
    }, own);
    for (const type of ['text', 'badge'] as const) {
      await columns(type);
      expect(await change(by('desc')), type).toBe('dd cc bb aa');
      expect(await change(by('asc')), type).toBe('aa bb cc dd');
    }
    await columns();
    expect(await change(by('desc'))).toBe('da cb bc ad');
    expect(await cell('b', 'name').textContent()).toBe('Order b');
    await cell('b', 'name').click();
    expect(await change(by('asc'))).toBe('aa bb cc dd');
    expect(await state()).toMatchObject({ rows: 'dcba', focus: 'b name' });
    await page.locator('#outside').focus();
    await change({ pageSize: 2 });
    expect(await change({ page: 2 })).toBe('db ca');
    expect(await change({ page: 1 })).toBe('bd ac');
  });
});

describe('what a data table shows', () => {
  /** A data table with these properties. */
  async function grid(props: Record<string, unknown>, attrs = '', p = page) {
    await mount(`<pm-data-table label="Orders" ${attrs}></pm-data-table>`, p);
    await p.evaluate((given) => { Object.assign(document.querySelector('pm-data-table') ?? {}, given); }, props);
    await updated(p);
  }
  /** The rows as drawn: the key of each, and the name of a group in its place. */
  const lines = () => page.evaluate(() => [...document.querySelector('pm-data-table')?.shadowRoot?.querySelectorAll<HTMLElement>('tbody tr') ?? []]
    .map((tr) => tr.dataset['key'] ?? tr.querySelector('strong')?.textContent));

  test('each group stands once, in the order its column is sorted', async () => {
    await grid({ groupBy: 'team', columns: [{ key: 'team', label: 'Team', sortable: true }], rows: ['Core', 'core', 'Web', 'Core', 'core'].map((team, id) => ({ id, team })) });
    expect(await lines()).toEqual(['Core', '0', '3', 'core', '1', '4', 'Web', '2']);
    const sort = page.locator('pm-data-table .pm-sort');
    await sort.click();
    await sort.click();
    expect(await lines()).toEqual(['Web', '2', 'Core', '0', '3', 'core', '1', '4']);
  });

  /** Set properties of the table that stands there. */
  const set = async (props: Record<string, unknown>) => {
    await page.evaluate((given) => { Object.assign(document.querySelector('pm-data-table') ?? {}, given); }, props);
    await updated(page);
  };
  /** A property of the table, as JSON gives it. */
  const get = (name: string) => page.evaluate((key) => JSON.parse(JSON.stringify(Reflect.get(document.querySelector('pm-data-table') ?? {}, key) ?? null)) as unknown, name);

  test('a number filter is typed as the cells show the numbers, and means the same in every language', async () => {
    const typed = (label: string) => page.locator('pm-data-table').getByLabel(`Filter ${label}`);
    await grid({
      locale: 'de-DE',
      columns: [{ key: 'price', label: 'Price', type: 'currency', currency: 'EUR', filter: 'number' }, { key: 'rate', label: 'Rate', type: 'percent', filter: 'number' }],
      rows: [{ id: 'a', price: 1000.5, rate: 0.011 }, { id: 'b', price: 1.5, rate: 0.25 }, { id: 'c', price: 15, rate: 0.3 }],
    });
    await typed('Price').pressSequentially('>= 1.000,50 €');
    expect(await lines()).toEqual(['a']);
    expect(await typed('Price').inputValue()).toBe('>= 1.000,50 €');
    expect(await get('filters')).toEqual({ price: '>=1000.50' });
    await set({ filters: {} });
    await typed('Rate').pressSequentially('20..30 %');
    expect(await lines()).toEqual(['b', 'c']);
    expect(await get('filters')).toEqual({ rate: '0.2..0.3' });
    // What the app sets, or a link or a colleague's view brings, is read as it stands. The field shows it in the page's language.
    await set({ filters: { price: '1.5' } });
    expect(await lines()).toEqual(['b']);
    expect(await typed('Price').inputValue()).toBe('1,5');
    await typed('Price').press('End');
    await typed('Price').press('0');
    expect(await lines()).toEqual(['b']);
    const view = await get('state');
    await set({ locale: 'en-US', filters: {} });
    await set({ state: view });
    expect(await lines()).toEqual(['b']);
    await typed('Price').fill('$1,000.50');
    expect(await lines()).toEqual(['a']);
  });

  test('a number or a date that the browser cannot read is not saved: Enter says so, and leaving the field keeps the old value', async () => {
    await grid({
      columns: [{ key: 'seats', label: 'Seats', type: 'number', editable: true }, { key: 'due', label: 'Due', type: 'date', editable: true }],
      rows: [{ id: 'a', seats: 12, due: '2026-12-24' }, { id: 'b', seats: 30, due: '2026-12-31' }],
    });
    await page.evaluate(() => {
      const saved: unknown[] = [];
      Object.assign(window, { saved });
      document.querySelector('pm-data-table')?.addEventListener('pm-cell-edit', (e) => saved.push(e.detail.value));
    });
    const saved = () => page.evaluate(() => (window as unknown as { saved: unknown[] }).saved);
    const cell = (key: string, col: string) => page.locator(`pm-data-table tr[data-key="${key}"] > [data-col="${col}"]`);
    const field = page.locator('pm-data-table .pm-dt-editor');
    await cell('a', 'seats').dblclick();
    await page.keyboard.type('5e');
    await page.keyboard.press('Enter');
    expect(await field.getAttribute('aria-invalid')).toBe('true');
    await page.keyboard.press('Backspace');
    expect(await field.getAttribute('aria-invalid')).toBeNull();
    await page.keyboard.press('Enter');
    expect(await field.count()).toBe(0);
    expect(await saved()).toEqual([5]);
    await cell('b', 'seats').dblclick();
    await page.keyboard.type('1e');
    await cell('a', 'seats').click();
    expect(await cell('b', 'seats').textContent()).toBe('30');
    // An empty field is an empty cell, as before; a day that is typed in part is none.
    await cell('b', 'seats').dblclick();
    await page.keyboard.press('Delete');
    await page.keyboard.press('Enter');
    expect(await saved()).toEqual([5, null]);
    await cell('a', 'due').dblclick();
    await page.keyboard.press('Delete');
    await cell('a', 'seats').click();
    expect(await cell('a', 'due').textContent()).toBe('24 Dec 2026');
    expect(await saved()).toEqual([5, null]);
  });

  test('a saved view keeps what the user did, whenever the properties come: a column that they showed, no groups any more', async () => {
    const table = { columns: [{ key: 'name', label: 'Name' }, { key: 'team', label: 'Team' }, { key: 'cost', label: 'Cost', hidden: true }], rows: [{ id: 'a', name: 'Ada', team: 'Core', cost: 5 }], groupBy: 'team' };
    const heads = () => page.locator('pm-data-table th .pm-dt-label').allTextContents();
    const key = 'saved-view';
    await grid({ ...table, persist: key }, 'column-picker');
    expect(await heads()).toEqual(['Name', 'Team']);
    await page.locator('pm-data-table').evaluate((el: HTMLElementTagNameMap['pm-data-table']) => el.setColumnVisible('cost', true));
    await page.locator('pm-data-table').getByRole('button', { name: 'Team column actions' }).click();
    await page.locator('pm-data-table').getByRole('menuitem', { name: 'Remove grouping' }).click();
    // The next visit: the name in the markup and the rest later, or everything as a property, as a framework gives it.
    for (const [attrs, props] of [[`persist="${key}"`, table], ['', { ...table, persist: key }]] as const) {
      await grid(props, attrs);
      expect(await heads(), attrs).toEqual(['Name', 'Team', 'Cost']);
      expect(await lines(), attrs).toEqual(['a']);
    }
    // A column that the app adds later is as the app defines it.
    await grid({ ...table, columns: [...table.columns, { key: 'note', label: 'Note' }, { key: 'code', label: 'Code', hidden: true }], persist: key });
    expect(await heads()).toEqual(['Name', 'Team', 'Cost', 'Note']);
    // Nothing changed while there are no columns takes anything from the view.
    await grid({ persist: key });
    await page.locator('pm-data-table').evaluate((el: HTMLElementTagNameMap['pm-data-table']) => el.pinColumn('name', 'start'));
    await grid({ ...table, persist: key });
    expect(await heads()).toEqual(['Name', 'Team', 'Cost']);
  });

  test('a number filter means what it meant when it was saved, also in a view of an older version', async () => {
    const key = 'saved-filter';
    const visit = async (filters: Record<string, string> | undefined, locale: string, props: Record<string, unknown> = {}) => {
      if (filters) await page.evaluate(([key, view]) => localStorage.setItem(key ?? '', view ?? ''), [`pm-data-table:${key}`, JSON.stringify({ filters })]);
      await grid({ persist: key, locale, columns: [{ key: 'price', label: 'Price', type: 'number', filter: 'number' }], rows: [{ id: 'a', price: 1000.5 }, { id: 'b', price: 1 }, { id: 'c', price: 2000 }], ...props });
      return lines();
    };
    for (const [locale, typed, found] of [['de-DE', '>1.000', ['a', 'c']], ['de-DE', '1.000,5', ['a']], ['en-US', '1,000.5', ['a']], ['fr-FR', '1 000,5', ['a']]] as const) {
      expect(await visit({ price: typed }, locale), `${typed} in ${locale}`).toEqual([...found]);
      // The view is saved again after a change, and read once more.
      await page.locator('pm-data-table').evaluate((el: HTMLElementTagNameMap['pm-data-table']) => el.setColumnVisible('price', true));
      expect(await visit(undefined, locale), `${typed} in ${locale}, saved again`).toEqual([...found]);
    }
    // One that the app sets as a person types it, and the plain number of an app or of this version: 1.000 is one.
    expect(await visit(undefined, 'de-DE', { persist: '', filters: { price: '1.000,5' } })).toEqual(['a']);
    expect(await visit(undefined, 'de-DE', { persist: '', filters: { price: '1.000' } })).toEqual(['b']);
  });

  /** A table whose rows come from a loader made anew at each `draw`, as a framework does it; `asked` has the queries. */
  const remote = (props: Record<string, unknown> = {}) => page.evaluate(async (given) => {
    const table = document.createElement('pm-data-table');
    const asked: string[] = [];
    let last = {};
    const draw = (props: Record<string, unknown> = last) => {
      last = props;
      const loader = async (query: DataTableQuery) => {
        asked.push(`${query.page} ${JSON.stringify(query.filters)}`);
        return { rows: Array.from({ length: query.page === 10 ? 5 : 10 }, (_, i) => ({ id: (query.page - 1) * 10 + i + 1 })), total: 95 };
      };
      Object.assign(table, { label: 'Orders', columns: [{ key: 'id', label: 'Order', sortable: true, filter: 'text' }], pageSize: 10, filters: {}, loader, ...given, ...props });
    };
    Object.assign(window, { asked, draw });
    draw();
    document.getElementById('stage')?.replaceChildren(table);
    await table.updateComplete;
  }, props);
  const asked = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked);
  const draw = (props?: Record<string, unknown>) => page.evaluate(async (props) => {
    (window as unknown as { draw(props?: Record<string, unknown>): void }).draw(props);
    await document.querySelector('pm-data-table')?.updateComplete;
  }, props);

  test('a loader written inline is asked when the query changes, not each time the app draws', async () => {
    await remote();
    await updated(page);
    // The app counts what was loaded and draws again.
    await page.evaluate(() => document.querySelector('pm-data-table')?.addEventListener('pm-load', () => (window as unknown as { draw(): void }).draw()));
    for (let i = 0; i < 3; i++) await draw();
    expect(await asked()).toEqual(['1 {}']);
    await set({ page: 3 });
    for (let i = 0; i < 3; i++) await draw();
    expect(await asked()).toEqual(['1 {}', '3 {}']);
    expect(await get('page')).toBe(3);
    await draw({ filters: { id: '2' }, debounce: 0 });
    await updated(page);
    expect(await asked()).toEqual(['1 {}', '3 {}', '1 {"id":"2"}']);
    // Asked again by the app, and another function.
    await remote();
    await page.locator('pm-data-table').evaluate((el: HTMLElementTagNameMap['pm-data-table']) => {
      el.reload();
      el.loader = async () => { (window as unknown as { asked: string[] }).asked.push('another'); return []; };
      return el.updateComplete;
    });
    // Once, and the loader that the table has now, also when its text is the one it had.
    expect(await asked()).toEqual(['1 {}', 'another']);
    await page.locator('pm-data-table').evaluate(async (el: HTMLElementTagNameMap['pm-data-table']) => {
      const { asked } = window as unknown as { asked: string[] };
      for (const name of ['two', 'three']) { el.reload(); el.loader = async () => { asked.push(name); return []; }; await el.updateComplete; }
    });
    expect(await asked()).toEqual(['1 {}', 'another', 'two', 'three']);
  });

  test("the pages of a server are counted on: the range in the footer and each row's place in the whole list", async () => {
    await remote();
    const place = () => page.evaluate(() => {
      const root = document.querySelector('pm-data-table')?.shadowRoot;
      return [root?.querySelector('[part="footer"] .count')?.textContent, root?.querySelector('tbody tr')?.getAttribute('aria-rowindex'), root?.querySelector('table')?.getAttribute('aria-rowcount')];
    });
    expect(await place()).toEqual(['1–10 of 95', '3', '97']);
    for (const [name, range, row] of [['2', '11–20 of 95', '13'], ['10', '91–95 of 95', '93']] as const) {
      await page.locator('pm-data-table pm-pagination').getByText(name, { exact: true }).click();
      await updated(page);
      expect(await place()).toEqual([range, row, '97']);
    }
    // Without a total, as far as the rows go; without rows, none.
    await grid({ manual: true, pageSize: 10, pageSizes: [10, 20], page: 3, columns: [{ key: 'id', label: 'Order' }], rows: [{ id: 21 }, { id: 22 }] });
    expect((await place())[0]).toBe('21–22 of 22');
    await set({ rows: [] });
    expect((await place())[0]).toBe('0–0 of 0');
  });

  test('the page that the app opens stays when the rows or the loader come later', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => ({ id: i + 1 }));
    const columns = [{ key: 'id', label: 'Order' }];
    await grid({ columns, loading: true }, 'page="3" page-size="10"');
    await set({ rows, loading: false });
    expect(await lines()).toEqual(['21', '22', '23', '24', '25']);
    // A page that is not there is the last one, once the rows are.
    await set({ page: 9 });
    expect(await get('page')).toBe(3);
    await set({ rows: rows.slice(0, 12) });
    expect(await lines()).toEqual(['11', '12']);
    await grid({ columns }, 'page="3" page-size="10"');
    await page.evaluate(() => {
      const asked: string[] = [];
      Object.assign(window, { asked });
      const table = document.querySelector('pm-data-table');
      if (table) table.loader = async ({ page }) => { asked.push(String(page)); return { rows: [{ id: `on ${page}` }], total: 25 }; };
    });
    await updated(page);
    expect(await asked()).toEqual(['3']);
    expect(await lines()).toEqual(['on 3']);
  });

  test('on a phone no value makes the cards wider than the screen: an address, a long word, a badge, columns with widths', async () => {
    const long = 'christopher.montgomery-featherstone@example.com';
    for (const width of [390, 320]) {
      await phone.setViewportSize({ width, height: 700 });
      for (const [name, extra] of [['as they are', {}], ['with widths', { state: { widths: { name: 300, mail: 400, state: 200, at: 300 } } }]] as const) {
        await grid({
          selectable: true, rows: [{ id: 'a', name: long.replace(/\W/g, ''), mail: long, state: long, at: '2026-12-24T14:30:00Z' }],
          columns: [{ key: 'name', label: 'Name', stack: 'title' }, { key: 'mail', label: 'Rechnungsempfängeradresse', sortable: true }, { key: 'state', label: 'State', type: 'badge' }, { key: 'at', label: 'Created', type: 'datetime', wrap: false }], ...extra,
        }, '', phone);
        const box = await phone.evaluate(() => {
          const root = document.querySelector('pm-data-table')?.shadowRoot;
          const scroller = root?.querySelector('[part="scroll"]');
          const parts = [...root?.querySelectorAll('tbody td, tbody input, tbody .pm-badge') ?? []].map((el) => el.getBoundingClientRect().right);
          const cut = [...root?.querySelectorAll('tbody td:not(.pm-select-cell)') ?? []].filter((td) => td.scrollWidth > td.clientWidth).map((td) => td.getAttribute('data-col'));
          return { over: (scroller?.scrollWidth ?? 0) - (scroller?.clientWidth ?? 0), right: Math.max(...parts) <= innerWidth, cut };
        });
        expect(box, `${width} px, ${name}`).toEqual({ over: 0, right: true, cut: [] });
      }
    }
    await phone.setViewportSize({ width: 390, height: 700 });
  });

  test('the bar above the rows is there only where something stands in it', async () => {
    const bar = () => page.evaluate(() => {
      const bar = document.querySelector('pm-data-table')?.shadowRoot?.querySelector('[part="toolbar"]');
      return [!!bar?.checkVisibility(), !!bar?.querySelector('.pm-dt-tools')?.checkVisibility()];
    });
    const sortable = { rows: [{ id: 1, name: 'Ada' }], columns: [{ key: 'name', label: 'Name', sortable: true }] };
    // The head of a wide table sorts and filters itself.
    await grid(sortable);
    expect(await bar()).toEqual([false, false]);
    await grid({ ...sortable, searchable: true });
    expect(await bar()).toEqual([true, false]);
    // Cards have no head.
    await open(phone);
    await grid(sortable, '', phone);
    expect(await phone.locator('pm-data-table .pm-dt-tools').isVisible()).toBe(true);
  });

  test.each(['ltr', 'rtl'])('the menu of a column moves it to the side that it names (%s)', async (dir) => {
    await grid({ columns: ['a', 'b', 'c'].map((key) => ({ key, label: key.toUpperCase() })), rows: [{ id: 1, a: 1, b: 2, c: 3 }] }, `dir="${dir}"`);
    const table = page.locator('pm-data-table');
    /** The columns from left to right, as they are seen. */
    const seen = () => page.evaluate(() => [...document.querySelector('pm-data-table')?.shadowRoot?.querySelectorAll('thead th[data-col]') ?? []]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((th) => th.getAttribute('data-col')).join(''));
    const open = (label: string) => table.getByRole('button', { name: `${label} column actions` }).click();
    const [left, , right] = await seen();
    await open('B');
    await table.getByRole('menuitem', { name: 'Move left' }).click();
    expect(await seen()).toBe(`b${left}${right}`);
    await open('B');
    expect(await table.getByRole('menuitem', { name: 'Move left' }).isDisabled()).toBe(true);
    await table.getByRole('menuitem', { name: 'Move right' }).click();
    expect(await seen()).toBe(`${left}b${right}`);
  });

  test('a cell template takes a value as text, also in an address, a srcdoc and a script', async () => {
    // The picture is hidden and lazy, so nothing asks for the addresses.
    await mount('<pm-table label="Files"><template data-cell="act"><a href="{{to}}">Open</a><p hidden><img loading="lazy" src="{{to}}" alt=""></p><iframe srcdoc="<b>{{name}}</b>"></iframe><script type="text/plain">{{name}}</script></template></pm-table>');
    const cell = (to: string) => page.evaluate(async (to) => {
      const table = document.querySelector<HTMLElement & { columns: object[]; rows: object[]; updateComplete: Promise<boolean> }>('pm-table')!;
      Object.assign(table, { columns: [{ key: 'act', label: 'Do' }], rows: [{ to, name: '<i>"a" & b</i>' }] });
      await table.updateComplete;
      const get = (tag: string) => (table.shadowRoot ?? table).querySelector(`td ${tag}`) ?? table.querySelector(`td ${tag}`)!;
      return [get('a').getAttribute('href'), get('img').getAttribute('src'), get('iframe').getAttribute('srcdoc'), get('script').textContent];
    }, to);
    // The page of a `srcdoc` is read before it is filled, so it is written out whole.
    const rest = ['<html><head></head><body><b>&lt;i&gt;"a" &amp; b&lt;/i&gt;</b></body></html>', '{{name}}'];
    for (const to of ['/files/1', 'javascript-guide.html', 'https://example.com/?a=1&b=2', 'mailto:ann@example.com', '#top']) expect(await cell(to)).toEqual([to, to, ...rest]);
    const picture = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E';
    expect(await cell(picture)).toEqual([null, picture, ...rest]);
    expect(await cell('java\tscript:void 0')).toEqual([null, null, ...rest]);
  });

  test.each(['pm-data-table', 'pm-table'])('what a cell template of %s made stays while it says the same: the focus, what is typed, an open part', async (tag) => {
    await mount(`<${tag} label="Bills"><template data-cell="act"><button id="pay-{{id}}">Pay {{amount}}</button><input aria-label="Note for {{id}}"></template><template data-header="act"><button id="help">?</button></template></${tag}>`);
    const change = (what: string) => page.evaluate(({ tag, what }) => {
      const table = document.querySelector<HTMLElement & { rows: object[]; loading: boolean; updateComplete: Promise<boolean> }>(tag);
      if (!table) return;
      const rows = (amount: number) => [{ id: 'a', amount: 10 }, { id: 'b', amount }];
      if (what === 'draw') Object.assign(table, { columns: [{ key: 'amount', label: 'Amount' }, { key: 'act', label: 'Do' }], rows: rows(20) });
      if (what === 'load') table.loading = true;
      if (what === 'poll') table.rows = rows(20);
      if (what === 'pay') table.rows = rows(0);
      return table.updateComplete;
    }, { tag, what });
    await change('draw');
    await page.locator(tag).getByLabel('Note for b').fill('soon');
    for (const part of ['#help', '#pay-b']) {
      await page.locator(tag).locator(part).focus();
      for (const what of ['load', 'poll']) {
        await change(what);
        expect(await focused(), what).toBe(part.slice(1));
      }
    }
    expect(await page.locator(tag).getByLabel('Note for b').inputValue()).toBe('soon');
    await change('pay');
    expect(await page.locator(tag).locator('#pay-b').textContent()).toBe('Pay 0');
    expect(await page.locator(tag).locator('#pay-a').textContent()).toBe('Pay 10');
  });

  test('a column gets another width from its menu, by single clicks, and as wide as its longest value', async () => {
    const note = 'A note that is longer than the column it stands in';
    await grid({ columns: [{ key: 'id', label: 'No.' }, { key: 'note', label: 'Note' }, { key: 'last', label: 'Last' }], rows: [{ id: 1, note, last: 'x' }], state: { widths: { id: 300, note: 120, last: 400 } } });
    const table = page.locator('pm-data-table');
    await table.evaluate((el: HTMLElementTagNameMap['pm-data-table']) => { Object.assign(window, { sent: [] }); el.addEventListener('pm-column-resize', ({ detail }) => (window as unknown as { sent: string[] }).sent.push(`${detail.key} ${detail.width}`)); });
    const sent = () => page.evaluate(() => (window as unknown as { sent: string[] }).sent);
    const width = (key: string) => table.locator(`th[data-col="${key}"]`).evaluate((th) => th.getBoundingClientRect().width);
    const item = (name: string) => table.getByRole('menuitem', { name });
    await table.getByRole('button', { name: 'Note column actions' }).click();
    for (const [name, now] of [['Make wider', 168], ['Make wider', 216], ['Make narrower', 168]] as const) {
      await item(name).click();
      expect(await width('note')).toBe(now);
    }
    expect(await focused()).toBe('Make narrower');
    await item('Fit to content').click();
    expect(await item('Fit to content').isVisible()).toBe(false);
    const fits = await width('note');
    expect(await table.locator('td[data-col="note"]').evaluate((td) => { const text = document.createRange(); text.selectNodeContents(td); const room = td.getBoundingClientRect(); return text.getBoundingClientRect().right <= room.right && td.scrollWidth <= td.clientWidth; })).toBe(true);
    expect(fits).toBeGreaterThan(200);
    expect(fits).toBeLessThan(600);
    // A double click at the edge of a header does the same, also for a column that has too much room.
    const edge = await table.locator('th[data-col="id"] .pm-dt-resizer').boundingBox();
    await page.mouse.dblclick((edge?.x ?? 0) + 3, (edge?.y ?? 0) + 10);
    await updated(page);
    expect(await width('id')).toBeLessThan(130);
    expect((await sent()).map((line) => line.split(' ')[0])).toEqual(['note', 'note', 'note', 'note', 'id']);
  });

  test('a fitted column is as wide as in a table that takes all the room it wants, and few cells are laid out for it', async () => {
    const people = ['Ada', 'Grace Brewster Murray Hopper of the United States Navy', 'Alan'];
    const rows = Array.from({ length: 60 }, (_, id) => ({ id, name: `${people[id % 3]} ${id}`, note: id % 7 ? '' : 'Two words', amount: id * 1234.5, team: id < 30 ? 'Core' : 'Web', tag: `T${id}` }));
    const columns = [
      { key: 'id', label: 'A long name for a number' }, { key: 'name', label: 'Name', sortable: true, filter: 'text' }, { key: 'note', label: 'Note', cellClass: 'pm-badge' },
      { key: 'amount', label: 'Amount', type: 'currency', sortable: true, filter: 'number', aggregate: 'sum' }, { key: 'team', label: 'Team', merge: true }, { key: 'tag', label: 'Tag', type: 'badge', width: '20rem' },
    ];
    const cases: [name: string, props: Record<string, unknown>, attrs: string, most: number][] = [
      ['plain', {}, '', 8], ['with boxes, pins and pinned rows', { pinnedRows: ['1'], state: { pins: { name: 'start', tag: 'end' }, sorts: [{ key: 'name', direction: 'desc' }] } }, 'selectable expandable column-menu', 8],
      ['widths given before', { state: { widths: { id: 60, name: 80, note: 400, amount: 60, team: 300, tag: 60 } } }, 'column-menu', 8],
      ['groups', { groupBy: 'team' }, '', 100], ['a head over two', { columns: columns.map((c, i) => (i < 2 ? { ...c, group: 'A head that is a good deal longer than what stands under it' } : c)) }, '', 100],
    ];
    for (const [name, props, attrs, most] of cases) for (const dir of ['ltr', 'rtl']) {
      await grid({ columns, rows, pageSize: 0, ...props }, `${attrs} dir="${dir}"`);
      for (const { key } of columns) {
        const got = await page.evaluate(async ({ key, all }) => {
          const el = document.querySelector('pm-data-table')!;
          const root = el.shadowRoot!;
          const [table, head] = [root.querySelector('table')!, root.querySelector<HTMLElement>(`thead th[data-col="${key}"]`)!];
          // The whole table, laid out as wide as it wants.
          const col = [...root.querySelectorAll('col')].at(all.indexOf(key) - all.length);
          const were = [table, head, ...(col ? [col] : [])].map((part) => [part, part.style.cssText] as const);
          for (const [part] of were) part.style.cssText = part === table ? 'inline-size: max-content' : '';
          const wanted = Math.min(640, Math.max(56, Math.ceil(head.getBoundingClientRect().width)));
          for (const [part, was] of were) part.style.cssText = was;
          // What the element changes to find out: its own draw comes after this step.
          const seen = new MutationObserver(() => {});
          seen.observe(root, { attributes: true, subtree: true });
          let fits = 0;
          el.addEventListener('pm-column-resize', ({ detail }) => { fits = detail.width ?? 0; }, { once: true });
          head.querySelector('.pm-dt-resizer')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
          const touched = new Set(seen.takeRecords().map(({ target }) => target)).size;
          await el.updateComplete;
          return { fits, wanted, touched, left: root.querySelectorAll('td[style*="block"], th[style*="block"]').length };
        }, { key, all: columns.map((c) => c.key) });
        expect([name, dir, key, got.fits, got.left]).toEqual([name, dir, key, got.wanted, 0]);
        // The cells with a class of the app or an element in them each say it themselves.
        if (key !== 'note' && key !== 'tag') expect([name, key, got.touched <= most ? most : got.touched]).toEqual([name, key, most]);
      }
    }
  });

  test('a screen reader is told what a search found, which row a box ticks and which column a head names', async () => {
    await grid({
      columns: [{ key: 'pic', label: 'Picture' }, { key: 'name', label: 'Name', sortable: true, filter: 'text' }, { key: 'seats', label: 'Seats', sortable: true }],
      rows: ['Ada Lovelace', 'Grace Hopper', 'Alan Turing'].map((name, id) => ({ id, name, seats: id })),
    }, 'selectable expandable searchable');
    const table = page.locator('pm-data-table');
    const found = () => table.locator('[data-found]').textContent();
    expect(await found()).toBe('');
    for (const [text, says] of [['a', 'Results: 3'], ['ada', 'Results: 1'], ['zzz', 'No results'], ['', '']] as const) {
      await table.getByPlaceholder('Search').fill(text);
      expect(await found(), text).toBe(says);
    }
    await table.getByLabel('Filter Name').fill('al');
    expect(await found()).toBe('Results: 1');
    await table.getByLabel('Filter Name').fill('');
    for (const [role, name] of [['checkbox', 'Select row Ada Lovelace'], ['button', 'Show details Grace Hopper'], ['columnheader', 'Name'], ['columnheader', 'Picture']] as const) {
      expect(await table.getByRole(role, { name, exact: true }).count(), name).toBe(1);
    }
    // Between the search and the rows: for each column its menu, which has the widths too, and what sorts and filters it.
    await table.getByPlaceholder('Search').focus();
    expect(await press(...Array<string>(7).fill('Tab'))).toEqual(['Select all rows on this page', 'Picture column actions', 'Name', 'Name column actions', 'Seats', 'Seats column actions', 'Filter Name']);
  });

  test('a search on the server is told when its rows are there', async () => {
    await page.evaluate(() => {
      const table = document.createElement('pm-data-table');
      const waiting: VoidFunction[] = [];
      Object.assign(window, { answer: () => waiting.shift()?.() });
      Object.assign(table, { label: 'Orders', debounce: 0, columns: [{ key: 'id', label: 'Order' }], loader: async ({ filter }: DataTableQuery) => {
        await new Promise<void>((resolve) => { waiting.push(resolve); });
        return { rows: [{ id: 1 }], total: filter ? 7 : 95 };
      } });
      document.getElementById('stage')?.replaceChildren(table);
    });
    const answer = async () => { await page.evaluate(() => (window as unknown as { answer: VoidFunction }).answer()); await updated(page); };
    const found = () => page.locator('pm-data-table [data-found]').textContent();
    await updated(page);
    await answer();
    await set({ filter: 'x' });
    expect(await found()).toBe('');
    await answer();
    expect(await found()).toBe('Results: 7');
  });

  test('how many rows a search found is said once: by the footer where it stays, and else by a line of its own', async () => {
    await grid({ columns: [{ key: 'name', label: 'Name' }], rows: Array.from({ length: 30 }, (_, i) => ({ id: i, name: i < 12 ? `Ada ${i}` : `Bo ${i}` })), pageSize: 5 }, 'searchable');
    await page.evaluate(() => { const told: string[] = []; Object.assign(window, { told }); Object.assign(document, { ariaNotify: (text: string) => { told.push(text); } }); });
    const says = () => page.evaluate(() => { const root = document.querySelector('pm-data-table')?.shadowRoot; return [root?.querySelector('[part="footer"] .count')?.textContent, root?.querySelector('[data-found]')?.textContent]; });
    for (const [filter, range, found] of [['Ada', '1–5 of 12', ''], ['Bo', '1–5 of 18', ''], ['Bo 29', undefined, 'Results: 1'], ['Bo', '1–5 of 18', 'Results: 18'], ['none', undefined, 'No results'], ['', '1–5 of 30', '']] as const) {
      await set({ filter });
      expect(await says(), filter).toEqual([range, found]);
    }
    // The page says none of it as well, but for the last: a footer that comes with its words is often not read.
    expect(await page.evaluate(() => (window as unknown as { told: string[] }).told)).toEqual(['Orders. Results: 30']);
  });

  test('what came of a wait for the server is said once each time, also when it is as many rows as before', async () => {
    for (const pageSize of [0, 5]) {
      await page.evaluate(async (pageSize) => {
        const table = document.createElement('pm-data-table');
        const told: string[] = [];
        // What the page is told, and each new text in a live region of the table that was there before it.
        Object.assign(document, { ariaNotify: (text: string) => { told.push(text); } });
        Object.assign(window, { told });
        const names = Array.from({ length: 30 }, (_, i) => (i < 12 ? `Ada ${i}` : `Bo ${i}`));
        Object.assign(table, { label: 'Names', debounce: 0, pageSize, columns: [{ key: 'name', label: 'Name' }], loader: async ({ filter, page, sorts }: DataTableQuery) => {
          await new Promise((soon) => setTimeout(soon));
          if (sorts[0]?.key === 'none') throw new Error('No such column');
          const rows = names.filter((name) => name.includes(filter)).map((name) => ({ name }));
          return { rows: pageSize ? rows.slice((page - 1) * pageSize, page * pageSize) : rows, total: rows.length };
        } });
        document.getElementById('stage')?.replaceChildren(table);
        const read = (part: string) => table.shadowRoot?.querySelector(part)?.textContent ?? '';
        const parts = ['[data-found]', '[part="footer"] .count'];
        let before = parts.map(read);
        new MutationObserver(() => {
          const now = parts.map(read);
          now.forEach((text, i) => { if (text && text !== before[i] && (i === 0 || before[i])) told.push(text); });
          before = now;
        }).observe(table.shadowRoot!, { subtree: true, childList: true, characterData: true });
      }, pageSize);
      const answered = () => eventually(async () => expect(await page.locator('pm-data-table table').getAttribute('aria-busy')).toBe('false'));
      const told = () => page.evaluate(() => (window as unknown as { told: string[] }).told.splice(0));
      await answered();
      await told();
      const footer = pageSize > 0;
      const steps: [props: Record<string, unknown>, says: string[]][] = [
        [{ filter: 'Ada' }, [footer ? '1–5 of 12' : 'Results: 12']],
        [{ filter: 'Ad' }, ['Names. Results: 12']],
        [{ sorts: [{ key: 'name', direction: 'desc' }] }, ['Names. Results: 12']],
        [{ filter: 'Bo 29' }, ['Results: 1']],
        [{ filter: 'zz' }, ['No results']],
        [{ filter: 'zzz' }, ['Names. No results']],
        [{ filter: '' }, ['Names. Results: 30']],
        ...(footer ? [[{ page: 2 }, ['6–10 of 30']] as [Record<string, unknown>, string[]]] : []),
        // The table has an alert for this.
        [{ sorts: [{ key: 'none', direction: 'asc' }] }, []],
      ];
      for (const [props, says] of steps) {
        await set(props);
        await answered();
        expect([props, await told()]).toEqual([props, ['Names. Loading…', ...says]]);
      }
    }
  });

  test('a tick draws its own row and leaves the others alone; anything else draws them all', async () => {
    await mount('<pm-data-table label="Orders" selectable></pm-data-table>');
    const drawn = (what: string) => page.evaluate(async (what) => {
      const table = document.querySelector('pm-data-table');
      if (!table) return '';
      const seen = new Set<unknown>();
      // A value that says when it is read, by nothing but the drawing of its row.
      const row = (id: string, n: unknown) => ({ id, get n() { (window as unknown as { seen?: Set<unknown> }).seen?.add(id); return `Order ${n}`; } });
      if (what === 'rows') Object.assign(table, { columns: [{ key: 'n', label: 'N' }], rows: ['a', 'b', 'c', 'd'].map(row) });
      if (what === 'the app reads the ticks') table.columns = [{ key: 'n', label: 'N', format: (value, row) => `${value}, ${table.selected.has(String(row['id'])) ? 'one' : 'none'} of ${table.selected.size}` }];
      Object.assign(window, { seen });
      if (what.includes('tick b')) table.shadowRoot?.querySelector<HTMLInputElement>('tr[data-key="b"] input')?.click();
      if (what.includes('app ticks')) table.selected = new Set(['a', 'c']);
      if (what.includes('new row')) table.rows.push(row('e', 4));
      if (what.includes('new value')) { table.rows[3] = row('d', 'new'); table.requestUpdate(); }
      await table.updateComplete;
      return [...seen].join('');
    }, what);
    const text = () => page.evaluate(() => [...document.querySelector('pm-data-table')?.shadowRoot?.querySelectorAll('tbody tr') ?? []].map((tr) => `${tr.querySelector('input')?.checked ? '*' : ''}${tr.querySelector('[data-col="n"]')?.textContent}`));
    expect(await drawn('rows')).toBe('abcd');
    expect(await drawn('tick b')).toBe('b');
    expect(await text()).toEqual(['Order 0', '*Order 1', 'Order 2', 'Order 3']);
    // The app sets the selection, and may have changed its rows before.
    expect(await drawn('app ticks')).toBe('abcd');
    expect(await text()).toEqual(['*Order 0', 'Order 1', '*Order 2', 'Order 3']);
    expect(await drawn('tick b, new value')).toBe('abcd');
    expect(await text()).toEqual(['*Order 0', '*Order 1', '*Order 2', 'Order new']);
    // A row that was never drawn is drawn, and a column of the app's own may show how many are selected.
    await drawn('tick b, new row');
    expect(await text()).toEqual(['*Order 0', 'Order 1', '*Order 2', 'Order new', 'Order 4']);
    await drawn('the app reads the ticks');
    await drawn('tick b');
    expect(await text()).toEqual(['*Order 0, one of 3', '*Order 1, one of 3', '*Order 2, one of 3', 'Order new, none of 3', 'Order 4, none of 3']);
  });

  test.each(['pm-data-table', 'pm-table'])('%s draws the arrow of a column that sorts, and another one for each direction', async (tag) => {
    await mount(`<${tag} label="Orders" columns='[{"key":"n","label":"Order","sortable":true}]' rows='[{"n":2},{"n":1}]'></${tag}>`);
    /** The arrow's own shape, and whether it is an image with a size. */
    const arrow = () => page.locator(tag).locator('.pm-sort svg path').evaluate((path) => (path instanceof SVGPathElement && path.getBBox().height > 0 && path.getBoundingClientRect().height > 0 ? path.getAttribute('d') : null));
    const seen = [await arrow()];
    for (let click = 0; click < 2; click++) {
      await page.locator(tag).locator('.pm-sort').click();
      seen.push(await arrow());
    }
    expect(seen).not.toContain(null);
    expect(new Set(seen).size).toBe(3);
  });

  test('a table that the app takes away while a cell is edited saves nothing', async () => {
    await mount('<button id="close">Close</button><div id="view"><pm-data-table label="Orders"></pm-data-table></div>');
    await page.evaluate(() => {
      const saved: unknown[] = [];
      Object.assign(window, { saved });
      const table = document.querySelector('pm-data-table');
      Object.assign(window, { table });
      Object.assign(table ?? {}, { columns: [{ key: 'n', label: 'Order', editable: true }], rows: [{ id: 'a', n: 'One' }] });
      table?.addEventListener('pm-cell-edit', (e) => saved.push(e.detail.value));
      document.getElementById('close')?.addEventListener('pointerdown', () => document.getElementById('view')?.replaceChildren());
    });
    await updated(page);
    await page.locator('pm-data-table td[data-col="n"]').dblclick();
    await page.keyboard.type('Two');
    await page.locator('#close').click();
    await updated(page);
    expect(await page.locator('pm-data-table').count()).toBe(0);
    const saved = () => page.evaluate(() => (window as unknown as { saved: unknown[] }).saved);
    expect(await saved()).toEqual([]);
    // Put back, the table shows the row as it was, and the edit is over.
    await page.evaluate(() => { document.getElementById('view')?.append((window as unknown as { table: Element }).table); });
    await updated(page);
    expect(await page.locator('pm-data-table .pm-dt-editor').count()).toBe(0);
    expect((await page.locator('pm-data-table td[data-col="n"]').innerText()).trim()).toBe('One');
    expect(await saved()).toEqual([]);
  });
});

describe('the bar of a selection, over the list it is for', () => {
  const ROWS = Array.from({ length: 40 }, (_, i) => `<label style="display: block; padding: 10px 0"><input type="checkbox" id="row-${i}"> Order ${i}</label>`).join('');
  const BAR = '<pm-bulk-bar count="3" sticky><pm-button size="sm">Archive</pm-button><pm-button size="sm">Delete</pm-button></pm-bulk-bar>';

  test('stands above the tab bar of a phone: each of its buttons can be pressed', async () => {
    await open(phone);
    await phone.evaluate((html) => {
      document.documentElement.setAttribute('mobile', '');
      document.body.style.padding = '0';
      document.body.replaceChildren(document.createRange().createContextualFragment(html));
    }, `<pm-app><aside class="pm-app-side"><pm-nav label="Menu"><pm-nav-item href="#a" label="Home"></pm-nav-item><pm-nav-item href="#b" label="Orders"></pm-nav-item></pm-nav></aside>
      <div class="pm-app-main"><main class="pm-app-content"><h1>Orders</h1><div>${ROWS}${BAR}</div></main></div></pm-app>`);
    await updated(phone);
    /** The buttons of the bar that something else lies over. */
    const covered = () => phone.evaluate(() => {
      const bar = document.querySelector('pm-bulk-bar');
      return [...bar?.querySelectorAll('pm-button') ?? [], ...bar?.shadowRoot?.querySelectorAll('[part="clear"]') ?? []].filter((button) => {
        const { x, y, width, height } = button.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return !top || !bar?.contains(top);
      }).map((button) => button.textContent?.trim() || button.getAttribute('aria-label'));
    });
    for (const y of [0, 300]) {
      await phone.evaluate((y) => scrollTo(0, y), y);
      await eventually(async () => expect(await covered()).toEqual([]));
    }
    await phone.evaluate(() => { document.documentElement.removeAttribute('mobile'); });
  });

  test.each([
    ['in a page', `<div>${ROWS}${BAR}</div>`],
    ['in a pm-app, which keeps room for its own bars', `<pm-app><div class="pm-app-main"><main class="pm-app-content"><div>${ROWS}${BAR}</div></main></div></pm-app>`],
  ])('hides no row that the focus goes to: %s', async (_, html) => {
    await mount(html);
    await page.focus('#row-0');
    const hidden: string[] = [];
    for (let i = 1; i < 40; i++) {
      await page.keyboard.press('Tab');
      hidden.push(...await page.evaluate(async () => {
        // WebKit scrolls to the focus with the next picture, or the one after it.
        for (let frame = 0; frame < 3; frame++) await new Promise((done) => requestAnimationFrame(done));
        const el = document.activeElement;
        const { x, y, width, height } = el?.getBoundingClientRect() ?? new DOMRect();
        return el && document.elementFromPoint(x + width / 2, y + height / 2) !== el ? [el.id] : [];
      }));
    }
    expect(await focused()).toBe('row-39');
    expect(hidden).toEqual([]);
  });
});

describe('pairs of a label and a value', () => {
  const PAIRS = ['Plan', 'Email', 'Address', 'Renews', 'Company'];
  const LISTS: Record<string, (columns: number) => string> = {
    'pm-description-list': (columns) => `<pm-description-list label="Order" divided columns="${columns}">${PAIRS.map((label) => `<pm-description-item label="${label}">Pro</pm-description-item>`).join('')}</pm-description-list>`,
    'a plain list': (columns) => `<dl class="pm-dl" data-divided style="--pm-dl-columns: ${columns}">${PAIRS.map((label) => `<div><dt>${label}</dt><dd>Pro</dd></div>`).join('')}</dl>`,
  };

  test.each(Object.keys(LISTS))('%s has as many columns as fit, labels over the values in a narrow one, and lines between its rows', async (name) => {
    /** For each column the lines down it, as they are painted, and where the labels stand. */
    const look = async (width: number, columns: number) => {
      // White past its edges too: the box may end at half a pixel.
      await mount(`<div id="box" style="box-sizing: border-box; inline-size: ${width}px; padding: 16px; background: white; box-shadow: 0 0 0 4px white">${LISTS[name]?.(columns)}</div>`);
      const { ends, label } = await page.locator('#box').evaluate((box) => {
        const pairs = [...box.querySelectorAll<HTMLElement>('pm-description-item, .pm-dl > div')];
        const [name, value] = [...(pairs[0]?.shadowRoot?.querySelector('.pm-dl-item') ?? pairs[0])?.children ?? []].map((el) => el.getBoundingClientRect());
        return {
          ends: [...new Set(pairs.map((el) => Math.round(el.getBoundingClientRect().right - box.getBoundingClientRect().left)))],
          label: (value?.top ?? 0) >= (name?.bottom ?? 0) ? 'above' : 'beside',
        };
      });
      const shot = PNG.sync.read(await page.locator('#box').screenshot());
      // Down the end of each column, where no text is.
      const lines = ends.map((x) => Array.from({ length: shot.height }, (_, y) => (shot.data[(y * shot.width + x - 4) * 4] ?? 255) < 250).filter((dark, y, all) => dark && !all[y - 1]).length);
      return { lines, label };
    };
    for (const phone of [320, 390]) for (const columns of [1, 2, 3]) expect(await look(phone, columns), `${phone} px, ${columns}`).toEqual({ lines: [4], label: 'above' });
    expect(await look(900, 1)).toEqual({ lines: [4], label: 'beside' });
    expect(await look(900, 2)).toEqual({ lines: [2, 1], label: 'beside' });
    expect(await look(900, 3)).toEqual({ lines: [1, 1, 0], label: 'above' });
    expect(await look(1300, 3)).toEqual({ lines: [1, 1, 0], label: 'beside' });
  });
});

describe('a virtual list', () => {
  /** A list of a hundred rows with a button in each; `log` has what was selected and which row's button was pressed. */
  async function rows(): Promise<void> {
    await mount('<div id="first"><pm-virtual-list label="People" height="200px"></pm-virtual-list></div><div id="second"></div>');
    await page.evaluate(() => {
      const list = document.querySelector('pm-virtual-list');
      const log: string[] = [];
      Object.assign(window, { log });
      list?.addEventListener('pm-select', (e) => log.push(`select ${e.detail.index + 1}`));
      list?.shadowRoot?.addEventListener('click', (e) => { const el = e.target as HTMLElement; if (el.localName === 'button') log.push(`button of ${el.textContent}`); });
      if (list) { list.items = Array.from({ length: 100 }, (_, i) => i + 1); list.renderItem = (item) => `Row ${item} <button>Delete ${item}</button>`; }
    });
    await updated(page);
  }
  const list = () => page.locator('pm-virtual-list');
  const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log.splice(0));
  /** The rows that a person sees whole. */
  const seen = () => list().evaluate((el) => {
    const box = el.shadowRoot?.querySelector('.pm-vlist')?.getBoundingClientRect();
    return [...el.shadowRoot?.querySelectorAll<HTMLElement>('.pm-vlist-row') ?? []].filter((row) => { const r = row.getBoundingClientRect(); return box && r.top >= box.top - 1 && r.bottom <= box.bottom + 1; }).map((row) => Number(row.dataset['index']) + 1);
  });
  /** Turn the wheel over the list until its first rows are gone. */
  const wheel = async () => {
    await list().hover();
    await page.mouse.wheel(0, 1600);
    await eventually(async () => expect((await seen())[0]).toBeGreaterThan(35));
  };

  test('the row that has the focus, and a button in it, are still there after the list was scrolled', async () => {
    await rows();
    await list().locator('.pm-vlist').focus();
    expect((await press('ArrowDown', 'ArrowDown', 'ArrowDown')).at(-1)).toContain('Row 3 ');
    await wheel();
    expect(await focused()).toContain('Row 3 ');
    await page.keyboard.press('Enter');
    expect(await log()).toEqual(['select 3']);
    await page.keyboard.press('ArrowDown');
    expect(await focused()).toContain('Row 4 ');
    expect(await seen()).toContain(4);
    await list().getByRole('button', { name: 'Delete 4', exact: true }).focus();
    await wheel();
    expect(await focused()).toBe('Delete 4');
    await page.keyboard.press('Enter');
    expect(await log()).toEqual(['button of Delete 4']);
  });

  test('a row that is taken out while it has the focus leaves it to the row in its place', async () => {
    await rows();
    const keep = async (count: number) => { await list().evaluate((el: HTMLElementTagNameMap['pm-virtual-list'], count) => { el.items = el.items.slice(0, count); }, count); await updated(page); };
    await list().locator('.pm-vlist').focus();
    await page.keyboard.press('End');
    await updated(page);
    expect(await focused()).toContain('Row 100 ');
    await keep(99);
    expect(await focused()).toContain('Row 99 ');
    await keep(3);
    expect(await focused()).toContain('Row 3 ');
    // A list that did not have the focus does not take it.
    await page.evaluate(() => { const el = document.querySelector('pm-virtual-list')?.shadowRoot?.activeElement; if (el instanceof HTMLElement) el.blur(); });
    await keep(2);
    expect(await list().evaluate((el) => el.shadowRoot?.activeElement ?? null)).toBeNull();
  });

  test('End, Home and the page keys take the focus along, and a click on a button does not select its row', async () => {
    await rows();
    await list().locator('.pm-vlist').focus();
    const row = async (key: string) => { await page.keyboard.press(key); await updated(page); return Number(/Row (\d+)/.exec(await focused())?.[1]); };
    expect(await row('End')).toBe(100);
    expect(await seen()).toContain(100);
    expect(await row('ArrowUp')).toBe(99);
    const down = await row('Home').then(() => row('PageDown'));
    expect(down).toBeGreaterThan(3);
    expect(await seen()).toContain(down);
    expect(await row('PageUp')).toBe(1);
    await list().getByRole('button', { name: 'Delete 2', exact: true }).click();
    expect(await log()).toEqual(['button of Delete 2']);
    await list().locator('[data-index="1"]').click({ position: { x: 4, y: 8 } });
    expect(await log()).toEqual(['select 2']);
  });

  test('one that is moved in the page while it is scrolled shows the rows it showed', async () => {
    await rows();
    await wheel();
    const before = await seen();
    await page.evaluate(() => document.getElementById('second')?.append(...document.getElementById('first')?.childNodes ?? []));
    await updated(page);
    expect(await seen()).toEqual(before);
  });
});

describe('the end of a list, where more is loaded', () => {
  /** An element with this many rows from a list of this name; `told` has how many it had each time it said that its end is in view. */
  const list = async (tag: 'pm-data-table' | 'pm-virtual-list', attrs = '') => {
    await mount(`<${tag} label="Log" ${attrs}></${tag}>`);
    await page.locator(tag).evaluate((el, tag) => {
      const told: number[] = [];
      Object.assign(window, { told, show: (name: string, count: number) => {
        const rows = Array.from({ length: count }, (_, i) => ({ id: `${name} ${i}`, label: `${name} ${i}` }));
        Object.assign(el, tag === 'pm-data-table' ? { rows } : { items: rows });
      } });
      if (tag === 'pm-data-table') Object.assign(el, { columns: [{ key: 'label', label: 'Line' }] });
      el.addEventListener(tag === 'pm-data-table' ? 'pm-end-reached' : 'pm-end', (e) => told.push((e as CustomEvent<{ rows?: number; count?: number }>).detail.rows ?? (e as CustomEvent<{ count: number }>).detail.count));
    }, tag);
  };
  const show = async (name: string, count: number) => {
    await page.evaluate(([name, count]) => (window as unknown as { show(name: string, count: number): void }).show(name, count), [name, count] as const);
    await updated(page);
  };
  const told = () => page.evaluate(() => (window as unknown as { told: number[] }).told.splice(0));
  const scroll = async (tag: string, to: 'top' | 'end') => {
    await page.locator(tag).evaluate((el, to) => { const box = el.shadowRoot?.querySelector('[part="scroll"], .pm-vlist'); if (box) box.scrollTop = to === 'top' ? 0 : box.scrollHeight; }, to);
    await updated(page);
  };

  test.each([['pm-data-table', 'max-height="300px"'], ['pm-virtual-list', 'height="300px"']] as const)('%s says it once for the rows it has, and again when the reader comes back', async (tag, attrs) => {
    await list(tag, attrs);
    await show('first', 50);
    expect(await told()).toEqual([]);
    await scroll(tag, 'end');
    expect(await told()).toEqual([50]);
    // The request failed, and the reader tries again.
    await scroll(tag, 'top');
    await scroll(tag, 'end');
    expect(await told()).toEqual([50]);
    await show('first', 100);
    expect(await told()).toEqual([]);
    await scroll(tag, 'end');
    expect(await told()).toEqual([100]);
    // Another search with as many rows as there were, whose end is in view at once; the same rows again are nothing new.
    await show('second', 100);
    expect(await told()).toEqual([100]);
    await show('second', 100);
    expect(await told()).toEqual([]);
    await scroll(tag, 'top');
    await scroll(tag, 'end');
    expect(await told()).toEqual([100]);
    // Little more than the box holds: scrolled a row at a time, it is said once.
    await scroll(tag, 'top');
    await show('third', tag === 'pm-data-table' ? 12 : 13);
    await page.locator(tag).evaluate(async (el) => {
      const box = el.shadowRoot?.querySelector('[part="scroll"], .pm-vlist');
      for (let top = 0; box && top <= box.scrollHeight - box.clientHeight; top += 20) { box.scrollTop = top; await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn))); }
    });
    expect((await told()).length).toBe(1);
  });

  test.each([['pm-data-table', 'max-height="300px"'], ['pm-virtual-list', 'height="300px"']] as const)('%s with rows that do not fill it has its end in view', async (tag, attrs) => {
    await list(tag, attrs);
    await show('first', 3);
    expect(await told()).toEqual([3]);
    // The same rows again are nothing new, or an app that has no more would be asked for ever.
    await show('first', 3);
    expect(await told()).toEqual([]);
    await show('second', 3);
    expect(await told()).toEqual([3]);
    await show('second', 60);
    expect(await told()).toEqual([]);
    await show('none', 0);
    expect(await told()).toEqual([]);
  });

  test.each([['pm-data-table', 'max-height="300px"'], ['pm-virtual-list', 'height="300px"']] as const)('%s says nothing for rows that come in above its end, and says it for more below', async (tag, attrs) => {
    await list(tag, attrs);
    /** The rows with these numbers, from one to another; downwards when the first is greater. */
    const lines = async (from: number, to: number) => {
      await page.locator(tag).evaluate((el, [from, to]) => {
        const rows = Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => { const n = from < to ? from + i : from - i; return { id: n, label: `Line ${n}` }; });
        Object.assign(el, el.localName === 'pm-data-table' ? { rows } : { items: rows });
      }, [from, to] as const);
      await updated(page);
    };
    // Three rows in view, and the end of fifty: the newest is the first, and the list grows or lets the last ones go.
    for (const count of [3, 50]) {
      await lines(count, 1);
      await scroll(tag, 'end');
      expect(await told(), `${count}`).toEqual([count]);
      for (let more = 1; more <= 3; more++) { await lines(count + more, 1); await scroll(tag, 'end'); }
      await lines(count + 4, 2);
      await scroll(tag, 'end');
      // The same rows the other way round are no others.
      await lines(2, count + 4);
      expect(await told(), `${count}, live`).toEqual([]);
      await scroll(tag, 'top');
      await told();
    }
    await lines(1, 3);
    await told();
    await lines(1, 4);
    expect(await told()).toEqual([4]);
  });

  test('a data table asks for nothing by itself while a search or a page keeps rows back, or without a height of its own', async () => {
    await list('pm-data-table', 'max-height="300px" searchable');
    await page.evaluate(() => { const table = document.querySelector('pm-data-table'); if (table) table.filter = 'zzz'; });
    await show('first', 50);
    expect(await told()).toEqual([]);
    await list('pm-data-table', 'max-height="300px" page-size="3"');
    await show('first', 9);
    expect(await told()).toEqual([]);
    await list('pm-data-table');
    await show('first', 3);
    expect(await told()).toEqual([]);
  });

  test('a scroll area whose content fits has its end in view', async () => {
    await mount('<pm-scroll-area id="area" label="Log" hidden></pm-scroll-area>');
    const area = page.locator('#area');
    await area.evaluate((el) => { Object.assign(window, { told: [] }); el.addEventListener('pm-scroll-end', () => (window as unknown as { told: number[] }).told.push(el.childElementCount)); });
    const fill = async (count: number) => { await area.evaluate((el, count) => { el.replaceChildren(...Array.from({ length: count }, () => Object.assign(document.createElement('p'), { textContent: 'Line' }))); }, count); await updated(page); };
    await fill(2);
    expect(await told()).toEqual([]);
    await area.evaluate((el) => { el.removeAttribute('hidden'); });
    await updated(page);
    expect(await told()).toEqual([2]);
    await fill(40);
    expect(await told()).toEqual([]);
    const end = async () => { await area.evaluate((el: HTMLElementTagNameMap['pm-scroll-area']) => el.scrollToEnd(false)); await updated(page); };
    await end();
    expect(await told()).toEqual([40]);
    // Text alone, without an element in it.
    await area.evaluate((el) => { el.textContent = 'Line '.repeat(4000); });
    await updated(page);
    expect(await told()).toEqual([]);
    await end();
    expect(await told()).toEqual([0]);
  });

  describe('a scroll area says again that its end is in view', () => {
    type Area = HTMLElementTagNameMap['pm-scroll-area'];
    /** An area with a list in it. `told` has how many lines the list had each time. */
    const area = async (attrs = '', before = '', after = '') => {
      await mount(`<pm-scroll-area id="area" label="Log" ${attrs}>${before}<div id="lines" class="pm-cluster"><b>1</b></div>${after}</pm-scroll-area>`);
      await page.evaluate(() => {
        const lines = document.getElementById('lines');
        const told: number[] = [];
        Object.assign(window, { told, add: (count: number, text = 'Line') => { for (let i = 0; i < count; i++) lines?.append(Object.assign(document.createElement('b'), { textContent: `${text} ${lines.childElementCount + 1}` })); } });
        document.getElementById('area')?.addEventListener('pm-scroll-end', (e) => { if (e.target === e.currentTarget) told.push(lines?.childElementCount ?? 0); });
      });
      await updated(page);
      await told();
    };
    /** Does something in the page, and gives how many lines there were each time the end was told of after it. */
    const after = async (does: (lines: HTMLElement, area: Area) => void) => {
      await page.evaluate((does) => { (0, eval)(`(${does})`)(document.getElementById('lines'), document.getElementById('area')); }, does.toString());
      await updated(page);
      await updated(page);
      return told();
    };
    const add = async (count: number) => { await page.evaluate((count) => (window as unknown as { add(count: number): void }).add(count), count); await updated(page); await updated(page); return told(); };

    test.each(['', 'orientation="horizontal"', 'orientation="horizontal" dir="rtl"', 'orientation="both"'])('for lines that were added and fit too, once each time (%s)', async (attrs) => {
      await area(attrs);
      expect(await add(1)).toEqual([2]);
      expect(await add(2)).toEqual([4]);
      // More than fit: only when the reader comes to the end.
      expect(await add(400)).toEqual([]);
      expect(await after((_, area) => { area.scrollToEnd(false); })).toEqual([404]);
      // Fewer, whose end is in view, is no more, nor is one added to them, until there are more than there were.
      expect(await after((lines) => { while (lines.childElementCount > 3) lines.lastElementChild?.remove(); })).toEqual([]);
      expect(await add(1)).toEqual([]);
    });

    test('until the box is full, for an app that adds a page each time', async () => {
      await area('style="--pm-scroll-height: 200px"');
      const count = await page.evaluate(async () => {
        const [area, lines] = [document.getElementById('area'), document.getElementById('lines')];
        if (lines) lines.style.display = 'block';
        const more = () => { for (let i = 0; i < 2; i++) lines?.append(Object.assign(document.createElement('div'), { textContent: `Row ${lines.childElementCount}` })); };
        area?.addEventListener('pm-scroll-end', more);
        more();
        for (let i = 0; i < 40; i++) await new Promise((drawn) => requestAnimationFrame(drawn));
        area?.removeEventListener('pm-scroll-end', more);
        const box = area?.shadowRoot?.querySelector('.pm-scroll-area');
        return [(box?.scrollHeight ?? 0) > (box?.clientHeight ?? 0), lines?.childElementCount ?? 0] as const;
      });
      expect(count[0]).toBe(true);
      expect(count[1]).toBeLessThan(20);
    });

    test('not for what is no new content', async () => {
      await area('', '<p id="state"></p>', '<button id="more"><i class="plus">+</i></button>');
      expect(await add(3)).toEqual([4]);
      // Moved, drawn again as it was, taller than it was, a comment, an empty text, and an attribute.
      expect(await after((lines) => { lines.append(lines.firstElementChild!); })).toEqual([]);
      expect(await after((lines) => { lines.innerHTML = String(lines.innerHTML); })).toEqual([]);
      expect(await after((lines) => { (lines.firstElementChild as HTMLElement).style.cssText = 'display: block; height: 40px'; })).toEqual([]);
      expect(await after((lines) => { lines.append(document.createComment('row'), ' '); })).toEqual([]);
      // A text that changes, as a clock does.
      expect(await after((lines) => { lines.lastElementChild!.textContent = '12:01'; })).toEqual([]);
      // That it loads, or did not.
      expect(await after((lines) => { lines.append(document.createElement('pm-spinner'), document.createElement('pm-skeleton')); })).toEqual([]);
      expect(await after((lines) => { lines.querySelectorAll('pm-spinner, pm-skeleton').forEach((el) => { el.remove(); }); lines.insertAdjacentHTML('beforeend', '<p role="alert">Not loaded.</p>'); })).toEqual([]);
      // Also in a box of its own.
      expect(await after((lines) => { lines.insertAdjacentHTML('beforeend', '<div><div> <pm-spinner></pm-spinner> </div></div>'); })).toEqual([]);
      // A box that says something of its own is content.
      expect(await after((lines) => { lines.insertAdjacentHTML('beforeend', '<div>Line <pm-spinner></pm-spinner></div>'); })).toHaveLength(1);
    });

    // What an app does each time that it is asked for more, and finds none. `again` is how often it may be asked after the first time.
    test.each([
      { what: 'hides "No results" while it looks', lines: '<p>No results</p>', begin: "lines.replaceChildren()", end: "lines.innerHTML = '<p>No results</p>'", again: 0 },
      { what: 'hides its button while it looks', lines: '<p>Row</p><button>Load more</button>', begin: 'lines.lastElementChild.remove()', end: "lines.insertAdjacentHTML('beforeend', '<button>Load more</button>')", again: 0 },
      { what: 'hides its error while it tries again', lines: '<p>Row</p>', begin: "lines.querySelector('.error')?.remove()", end: `lines.insertAdjacentHTML('beforeend', '<p class="error">Not loaded.</p>')`, again: 1 },
      { what: 'puts a spinner in a box', lines: '<p>Row</p>', begin: "lines.insertAdjacentHTML('beforeend', '<div><pm-spinner></pm-spinner></div>')", end: 'lines.lastElementChild.remove()', again: 0 },
      { what: 'says when it looked', lines: '<p>Row</p><div></div>', begin: '', end: "lines.lastElementChild.innerHTML = '<small>Checked ' + asked + '</small>'", again: 1 },
      { what: 'draws its lines again with another text', lines: '<p>Row</p>', begin: '', end: "lines.innerHTML = '<p>Row, ' + asked + ' s ago</p>'", again: 0 },
      { what: 'turns the sign of its button and says that there is no more', lines: '<p>Row</p><button><i>+</i></button><p></p>', begin: "lines.children[1].innerHTML = '<i>…</i>'; lines.children[2].textContent = ''", end: "lines.children[1].innerHTML = '<i>+</i>'; lines.children[2].textContent = 'No more.'", again: 0 },
    ])('not for ever, for an app that $what', async ({ lines, begin, end, again }) => {
      await mount('<div id="host"></div>');
      const asked = await page.evaluate(async ({ html, begin, end }) => {
        const area = document.createElement('pm-scroll-area');
        area.innerHTML = `<div>${html}</div>`;
        const lines = area.firstElementChild;
        const [first, then] = [begin, end].map((code) => new Function('lines', 'asked', code));
        let asked = 0;
        let busy = false;
        area.addEventListener('pm-scroll-end', async () => {
          asked++;
          if (busy) return;
          busy = true;
          first?.(lines, asked);
          await new Promise((done) => setTimeout(done, 40));
          then?.(lines, asked);
          busy = false;
        });
        document.getElementById('host')?.append(area);
        await new Promise((done) => setTimeout(done, 1000));
        area.remove();
        return asked;
      }, { html: lines, begin, end });
      expect(asked).toBeGreaterThanOrEqual(1);
      expect(asked).toBeLessThanOrEqual(1 + again);
    });

    test('not for ever, for an app that adds a line that it loads each time, also while it does', async () => {
      await area();
      const asked = await page.evaluate(async () => {
        const [area, lines] = [document.getElementById('area'), document.getElementById('lines')];
        let asked = 0;
        const load = async () => {
          asked++;
          const line = Object.assign(document.createElement('p'), { textContent: 'Loading' });
          lines?.append(line);
          await new Promise((done) => setTimeout(done, 100));
          line.remove();
        };
        area?.addEventListener('pm-scroll-end', load);
        (window as unknown as { add(count: number): void }).add(1);
        await new Promise((done) => setTimeout(done, 600));
        const before = asked;
        await new Promise((done) => setTimeout(done, 600));
        area?.removeEventListener('pm-scroll-end', load);
        return [before > 0, asked - before] as const;
      });
      // Asked for every line it adds, until the first of them goes.
      expect(asked).toEqual([true, 0]);
    });

    test('not for lines in the place of others, or the same ones when they come back, only for more than there were', async () => {
      await area();
      expect(await add(3)).toEqual([4]);
      const put = (...numbers: number[]) => after(new Function('lines', `lines.replaceChildren(...${JSON.stringify(numbers)}.map((n) => Object.assign(document.createElement('b'), { textContent: 'Line ' + n })))`) as (lines: HTMLElement) => void);
      expect(await put(5, 6, 7, 8)).toEqual([]);
      expect(await put()).toEqual([]);
      expect(await put(5, 6)).toEqual([]);
      expect(await put(5, 6, 7, 8)).toEqual([]);
      expect(await put(5, 6, 7, 8, 9)).toEqual([5]);
    });

    test('for what was added while the area was out of the page', async () => {
      await area();
      expect(await after((lines, area) => { const place = area.parentElement; area.remove(); lines.append(document.createElement('b')); place?.append(area); })).toEqual([2]);
    });

    test('without keeping the texts of its content, or reading them', async () => {
      await area('', '<p id="clock">0</p>');
      const [kept, read] = await page.evaluate(async () => {
        const kept = new Set<unknown>();
        let read = 0;
        const add = Set.prototype.add;
        const outer = Object.getOwnPropertyDescriptor(Element.prototype, 'outerHTML')!;
        Set.prototype.add = function (value) { if (typeof value === 'string' && value.includes('Tick')) add.call(kept, value); return add.call(this, value); };
        Object.defineProperty(Element.prototype, 'outerHTML', { ...outer, get() { read++; return outer.get?.call(this); } });
        for (let i = 0; i < 50; i++) { document.getElementById('clock')!.innerHTML = `<i>Tick ${i}</i>`; await Promise.resolve(); }
        await new Promise((done) => setTimeout(done, 100));
        Set.prototype.add = add;
        Object.defineProperty(Element.prototype, 'outerHTML', outer);
        return [kept.size, read] as const;
      });
      expect([kept, read]).toEqual([0, 0]);
    });

    test('for its own content, not for that of an area inside it', async () => {
      await area('', '<pm-scroll-area id="inner" orientation="horizontal" label="Row"><div id="row"><b>1</b></div></pm-scroll-area>');
      await page.evaluate(() => { document.getElementById('inner')?.addEventListener('pm-scroll-end', (e) => { if (e.target === e.currentTarget) (window as unknown as { told: number[] }).told.push(-1); }); });
      expect(await after(() => { document.getElementById('row')?.append(Object.assign(document.createElement('b'), { textContent: '2' })); })).toEqual([-1]);
      expect(await add(1)).toEqual([2]);
    });
  });
});

test('no errors were logged', () => { expect(errors).toEqual([]); });
