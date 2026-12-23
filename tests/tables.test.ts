/**
 * Tables, trees and lists that a person works in, with real keys, a real wheel and real touches (standalone build +
 * prismora.css): Tab into a tree, a record opened from a table, an edit while rows arrive, a selection while they are
 * away, a row dragged by finger, a page that scrolls on. Each test starts from an empty page and writes its own markup.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { BROWSER, eventually, launch, rendering, serve, settle, updated } from './serve';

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
    const [plain, opens] = [[], []] as [Buffer[], Buffer[]];
    for (const [attrs, shot] of [['', plain], ['row-clickable', opens]] as const) {
      await mount(`<pm-table ${attrs} columns='[{"key":"name","label":"Name"},{"key":"city","label":"City"}]' rows='[{"name":"Ada","city":"London"}]'></pm-table>`, forced);
      shot.push((await picture('pm-table tbody')).data);
    }
    expect(opens).toEqual(plain);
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

test('no errors were logged', () => { expect(errors).toEqual([]); });
