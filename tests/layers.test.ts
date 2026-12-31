/**
 * What lies over the page and how it gives way, in a real browser (standalone build + prismora.css): dialogs, drawers
 * and the command palette, menus, tooltips, tours and messages. Real mouse, touch and keys; every test writes its own
 * markup into an empty page. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { BROWSER, eventually, launch, serve, tap, updated } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];
const chromium = BROWSER === 'chromium';

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1000, height: 800 }, hasTouch: true, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

beforeEach(async () => {
  // A fresh document every time: going to the same address with another fragment would keep the page.
  await page.goto('about:blank');
  errors.length = 0;
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-tour') && !!customElements.get('pm-button'));
});

/** Write markup into the page and wait until every element in it has drawn. */
async function mount(html: string): Promise<void> {
  await page.evaluate((markup) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    document.getElementById('stage')?.replaceChildren(tpl.content);
  }, html);
  await updated(page);
}

/** Every test here ends the same way: nothing the page threw or logged as an error. */
const quiet = () => expect(errors.splice(0)).toEqual([]);

/** The control that has the focus, in shadow trees too: its id, or that of the element it is in. */
const focus = () => page.evaluate(() => {
  let el = document.activeElement;
  let id = el?.id;
  while (el?.shadowRoot?.activeElement) { el = el.shadowRoot.activeElement; id = el.id || id; }
  return id || el?.localName;
});
const focused = (id: string) => eventually(async () => expect(await focus()).toBe(id));
const isOpen = (id: string) => page.locator(`#${id}`).evaluate((el) => el.matches(':popover-open, [open]'));
const press = async (...keys: string[]) => { for (const key of keys) await page.keyboard.press(key); };

type Point = [x: number, y: number];
/** A finger goes down, moves to each point and lifts; a function in between runs while it is down. Only Chromium takes real touches that move. */
const finger = async (from: Point, ...to: (Point | (() => Promise<unknown>))[]) => {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
  await touch('touchStart', from);
  for (const next of to) if (typeof next === 'function') await next(); else await touch('touchMove', next);
  await touch('touchEnd');
  await cdp.detach();
};

/** What a screen reader is told of a control; `within` is the control in the shadow root of the element. Only Chromium says. */
const told = async (selector: string, within?: string) => {
  const cdp = await page.context().newCDPSession(page);
  const { result } = await cdp.send('Runtime.evaluate', { expression: `document.querySelector('${selector}')${within ? `.shadowRoot.querySelector('${within}')` : ''}` });
  const { nodes: [node] } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId ?? '', fetchRelatives: false });
  await cdp.detach();
  const state = Object.fromEntries((node?.properties ?? []).map((p) => [p.name, p.value.value]));
  return { name: node?.name?.value, description: node?.description?.value ?? '', expanded: state['expanded'], popup: state['hasPopup'], pressed: state['pressed'] };
};

describe('a dialog that is asked to close', () => {
  const BOXES = {
    'pm-dialog': '<pm-dialog id="box" heading="Edit"><p id="text">Plain text</p><input id="field" aria-label="Name"></pm-dialog>',
    'pm-drawer': '<pm-drawer id="box" heading="Edit"><p id="text">Plain text</p><input id="field" aria-label="Name"></pm-drawer>',
    'pm-command': '<pm-command id="box" shortcut=""><pm-command-item value="a">Alpha</pm-command-item></pm-command>',
  };
  /** Open it; it says no while `window.no`. */
  const open = (no: boolean) => page.evaluate((no) => {
    const asked: string[] = [];
    Object.assign(window, { asked, no });
    const box = document.querySelector<HTMLElement & { show(): void }>('#box');
    box?.addEventListener('pm-request-close', (e) => {
      if (e instanceof CustomEvent) asked.push(e.detail.reason);
      if ((window as unknown as { no: boolean }).no) e.preventDefault();
    });
    box?.show();
  }, no);
  const asked = () => page.evaluate(() => (window as unknown as { asked: string[] }).asked.splice(0));
  /** The app writes an address, or its router does after a press on a link. */
  const goTo = (to: string) => page.evaluate((to) => { history.pushState(null, '', to); }, to);
  const follow = (to: string) => page.evaluate((to) => {
    document.body.append(Object.assign(document.createElement('a'), { onclick: () => { history.pushState(null, '', to); return false; } }));
    if (document.body.lastElementChild instanceof HTMLElement) document.body.lastElementChild.click();
    document.body.lastElementChild?.remove();
  }, to);
  /** It is still open, and nobody was asked, when an address that is another page's would have closed it. */
  const stays = async (...ids: string[]) => {
    await page.waitForTimeout(300); // nothing closes by itself
    expect([await Promise.all(ids.map(isOpen)), await asked()]).toEqual([ids.map(() => true), []]);
  };
  const closes = async (id: string, ...why: string[]) => {
    await eventually(async () => expect(await isOpen(id)).toBe(false));
    expect(await asked()).toEqual(why);
  };

  for (const [tag, html] of Object.entries(BOXES)) {
    test(`${tag}: an app that says no to Escape is asked each time, and it stays open`, async () => {
      await mount(html);
      await open(true);
      await press(...Array(5).fill('Escape'));
      expect([await isOpen('box'), await asked()]).toEqual([true, Array(5).fill('escape')]);
      // The focus is on nothing after a press on plain text.
      if (tag !== 'pm-command') { await page.locator('#text').click(); await press(...Array(5).fill('Escape')); expect([await isOpen('box'), await asked()]).toEqual([true, Array(5).fill('escape')]); }
      // Held down, it asks once.
      for (let i = 0; i < 4; i++) await page.keyboard.down('Escape');
      await page.keyboard.up('Escape');
      expect([await isOpen('box'), await asked()]).toEqual([true, ['escape']]);
      await page.evaluate(() => { Object.assign(window, { no: false }); });
      await press('Escape');
      await eventually(async () => expect(await isOpen('box')).toBe(false));
      quiet();
    });
  }

  test('a dialog, a drawer and the palette close when the page stays and the address becomes that of another one, unless they have keep-open', async () => {
    for (const html of Object.values(BOXES)) {
      await mount(html);
      await goTo('/orders');
      await open(false);
      // A filter, a tab or a place in the same page is no other page.
      for (const to of ['?view=list', '#part']) await follow(to);
      await stays('box');
      await follow('/orders/17');
      await closes('box', 'navigation');
      // A router that keeps the path after the hash.
      await page.evaluate(() => { document.querySelector<HTMLElement & { show(): void }>('#box')?.show(); });
      await follow('#/customers');
      await closes('box', 'navigation');
      await page.evaluate(() => { const box = document.querySelector<HTMLElement & { show(): void }>('#box'); box?.setAttribute('keep-open', ''); box?.show(); });
      await follow('/orders/18');
      await stays('box');
    }
    quiet();
  });

  // Safari before 26.2 and Firefox before 147 have no Navigation API.
  for (const api of [true, false]) test(`an address that the app writes for a dialog as it opens is the dialog's own${api ? '' : ', without the Navigation API'}`, async () => {
    if (!api) await page.evaluate(() => { Reflect.deleteProperty(window, 'navigation'); });
    await mount(BOXES['pm-dialog']);
    await goTo('/photos');
    // In the same handler; and later, when the router has loaded something and somebody has typed already.
    for (const late of [false, true]) {
      await open(false);
      if (late) { await page.locator('#field').click(); await press('a'); await page.waitForFunction((from) => performance.now() - from > 600, await page.evaluate(() => performance.now())); }
      await goTo('/photos/7');
      await stays('box');
      // Back from it, or on to another page by a link in it.
      if (late) await follow('/people/3'); else await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 1000; history.back(); });
      await closes('box', 'navigation');
      if (late) await page.evaluate(() => { history.go(-2); });
      await eventually(async () => expect(await page.evaluate(() => location.pathname)).toBe('/photos'));
    }
    quiet();
  });

  test('close() of a dialog or a banner that is closing already is done when that is', async () => {
    await mount(`${BOXES['pm-dialog']}<pm-banner id="bar">Maintenance tonight</pm-banner>`);
    expect(await page.evaluate(async () => {
      const box = document.querySelector<HTMLElementTagNameMap['pm-dialog']>('#box'), bar = document.querySelector<HTMLElementTagNameMap['pm-banner']>('#bar');
      if (!box || !bar) return undefined;
      box.show();
      await box.updateComplete;
      const shown = () => [!!box.dialog?.open, !bar.hidden];
      const before = shown();
      void box.close();
      void bar.hide();
      await box.close();
      const [dialog] = shown();
      await bar.hide();
      return { before, after: [dialog, !bar.hidden] };
    })).toEqual({ before: [true, true], after: [false, false] });
    quiet();
  });

  test('a dialog that opens over another one with an address of its own does not close that one', async () => {
    await mount(`<pm-dialog id="box" heading="Order"><p>Order 7</p><pm-dialog id="over" heading="Edit"><p>Edit order 7</p></pm-dialog></pm-dialog>`);
    await goTo('/orders/7');
    await open(false);
    // Pressed in the first: what comes now is not its own address.
    await page.getByText('Order 7', { exact: true }).click();
    await page.evaluate(() => { document.querySelector<HTMLElement & { show(): void }>('#over')?.show(); });
    await goTo('/orders/7/edit');
    await stays('box', 'over');
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 1000; history.back(); });
    await eventually(async () => expect(await isOpen('over')).toBe(false));
    expect(await isOpen('box')).toBe(true);
    await follow('/people');
    await closes('box', 'navigation', 'navigation');
    quiet();
  });

  test('a dialog with work in it is not asked when the router takes the step back, and one that goes with its page says nothing', async () => {
    await mount(BOXES['pm-drawer']);
    await goTo('/edit');
    await open(false);
    await page.evaluate(() => {
      const now = Date.now;
      Date.now = () => now() + 1000;
      addEventListener('popstate', () => { history.forward(); }, { once: true });
      history.back();
    });
    await stays('box');
    expect(await page.evaluate(() => location.pathname)).toBe('/edit');
    // A router that draws the next page.
    await page.evaluate(() => {
      const box = document.querySelector('pm-drawer');
      box?.addEventListener('pm-close', () => { (window as unknown as { asked: string[] }).asked.push('closed'); });
      addEventListener('popstate', () => { setTimeout(() => box?.remove()); }, { once: true });
      history.back();
    });
    await page.locator('#box').waitFor({ state: 'detached' });
    await updated(page);
    expect(await asked()).toEqual([]);
    quiet();
  });

  test('one that the app keeps over another page is asked for each page after it, and goes on as before', async () => {
    await mount(BOXES['pm-dialog']);
    await goTo('/edit');
    await open(true);
    await page.locator('#field').focus();
    await follow('/one');
    await eventually(async () => expect(await asked()).toEqual(['navigation']));
    expect([await isOpen('box'), await focus()]).toEqual([true, 'field']);
    await press('Escape');
    expect(await asked()).toEqual(['escape']);
    await follow('/two');
    await eventually(async () => expect(await asked()).toEqual(['navigation']));
    // Its own page again.
    await follow('/edit');
    await stays('box');
    quiet();
  });

  test('Escape is for a dialog of the page that opened over one of these, also when the focus is on nothing', async () => {
    // The page's own stands before the other in the page. The button that had the focus goes, as one does that was used.
    await mount(`<dialog id="own"><p>Plain text</p><button id="once">Once</button></dialog>${BOXES['pm-dialog']}`);
    await open(false);
    await page.evaluate(() => { document.querySelector<HTMLDialogElement>('#own')?.showModal(); });
    await page.locator('#once').focus();
    await page.evaluate(() => { document.getElementById('once')?.remove(); });
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
    await press('Escape');
    await eventually(async () => expect(await isOpen('own')).toBe(false));
    expect([await isOpen('box'), await asked()]).toEqual([true, []]);
    await press('Escape');
    await closes('box', 'escape');
    quiet();
  });

  test('one that asks on Back whether to leave stays while the router puts the address back', async () => {
    const path = () => page.evaluate(() => location.pathname);
    await mount('<pm-dialog id="box" heading="Leave without saving?"></pm-dialog>');
    await goTo('/orders/16');
    await page.evaluate(() => {
      addEventListener('popstate', () => { history.forward(); document.querySelector<HTMLElement & { show(): void }>('#box')?.show(); }, { once: true });
      history.back();
    });
    await eventually(async () => expect([await path(), await isOpen('box')]).toEqual(['/orders/16', true]));
    await updated(page);
    expect(await isOpen('box')).toBe(true);
    // Whoever goes back later leaves the dialog behind, too.
    await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 1000; history.back(); });
    await eventually(async () => expect(await isOpen('box')).toBe(false));
    quiet();
  });

  test('what is open in it closes first', async () => {
    await mount('<pm-dialog id="box" heading="Edit"><button id="more" popovertarget="menu">More</button><pm-menu id="menu"><button role="menuitem" id="one">One</button></pm-menu></pm-dialog>');
    await open(false);
    await page.locator('#more').click();
    await focused('one');
    await press('Escape');
    expect([await isOpen('menu'), await isOpen('box'), await asked()]).toEqual([false, true, []]);
    await focused('more');
    await press('Escape');
    await eventually(async () => expect(await isOpen('box')).toBe(false));
    expect(await asked()).toEqual(['escape']);
    // The actions of a speed dial.
    await mount('<pm-dialog id="box" heading="Edit"><pm-fab id="dial" label="Create" icon="plus"><pm-button>Document</pm-button></pm-fab></pm-dialog>');
    await open(false);
    await page.evaluate(() => { document.querySelector('pm-fab')?.show(); });
    await page.getByRole('button', { name: 'Document' }).focus();
    await press('Escape');
    expect([await page.evaluate(() => document.querySelector('pm-fab')?.open), await isOpen('box'), await asked()]).toEqual([false, true, []]);
    quiet();
  });

  test('one that a menu item opens gives the focus back to the button of the menu', async () => {
    await mount(`<button id="more" popovertarget="menu">More</button><pm-menu id="menu"><button role="menuitem" id="edit">Edit</button></pm-menu>${BOXES['pm-dialog']}`);
    await page.evaluate(() => { document.getElementById('edit')?.addEventListener('click', () => document.querySelector('pm-dialog')?.show()); });
    await page.locator('#more').focus();
    await press('Enter');
    await focused('edit');
    await press('Enter');
    await eventually(async () => expect(await isOpen('box')).toBe(true));
    await press('Escape');
    await eventually(async () => expect(await isOpen('box')).toBe(false));
    await focused('more');
    quiet();
  });

  test('one that opens while another is on its way out gives the focus back to where that one came from', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    const kinds = ['pm-dialog', 'pm-drawer', 'pm-command'] as const;
    const lost: string[] = [];
    // Long enough that a slow machine is still in the middle of it two frames later.
    const slow = '<style>:root { --pm-motion-scale: 4 }</style>';
    for (const first of kinds) for (const second of kinds) {
      await mount(`${slow}<button id="opener">Open</button>${BOXES[first].replace('id="box"', 'id="first"')}${BOXES[second].replace('id="box"', 'id="second"')}`);
      const was = await page.evaluate(async () => {
        const [one, two] = document.querySelectorAll<HTMLElement & { show(): void; hide(): void }>('#first, #second');
        const frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
        const gone = (el?: Element) => new Promise((on) => el?.addEventListener('pm-close', on, { once: true }));
        document.getElementById('opener')?.focus();
        one?.show();
        await frames(3);
        const both = [gone(one), gone(two)];
        one?.hide();
        await frames(2);
        const closing = !!one?.shadowRoot?.querySelector('dialog[data-closing]');
        two?.show();
        await both[0];
        two?.hide();
        await both[1];
        await frames(3);
        return `${closing ? '' : 'the first was gone already, '}${document.activeElement?.id || 'nothing'}`;
      });
      if (was !== 'opener') lost.push(`${second} over ${first}: ${was}`);
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(lost).toEqual([]);
    quiet();
  });

  test('the palette that is opened again while it closes begins anew', async () => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await mount(BOXES['pm-command']);
    const typed = await page.evaluate(async () => {
      const box = document.querySelector('pm-command');
      const field = () => box?.shadowRoot?.querySelector('input');
      const frames = async (n: number) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); };
      box?.show();
      await frames(3);
      const input = field();
      if (input) { input.value = 'old'; input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true })); }
      await frames(2);
      box?.hide();
      await frames(2);
      const closing = !!box?.shadowRoot?.querySelector('dialog[data-closing]');
      box?.show();
      await frames(3);
      return [closing, box?.open, field()?.value];
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(typed).toEqual([true, true, '']);
    quiet();
  });

  test('the palette gives the focus back before the app hears that it has closed, and leaves it where the app puts it', async () => {
    await mount(`<button id="opener">Open</button><input id="field" aria-label="Name">${BOXES['pm-command']}`);
    await page.evaluate(() => {
      const box = document.querySelector('pm-command');
      const seen: (string | undefined)[] = [];
      Object.assign(window, { seen });
      box?.addEventListener('pm-close', () => { seen.push(document.activeElement?.id); document.getElementById('field')?.focus(); });
    });
    await page.locator('#opener').focus();
    await page.evaluate(() => { document.querySelector('pm-command')?.show(); });
    await press('Enter');
    await focused('field');
    expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(['opener']);
    quiet();
  });
});

const item = (id: string, more = '') => `<button role="menuitem" id="${id}" ${more}>${id}</button>`;
const SUBMENU = `<button id="before">Before</button><button id="opener" popovertarget="menu">Actions</button>
  <pm-menu id="menu">${item('one')}${item('move', 'popovertarget="sub"')}<pm-menu id="sub">${item('archive')}</pm-menu></pm-menu><button id="after">After</button>`;

describe('a menu', () => {
  test('Escape in a submenu goes back to its item; Tab closes them all and goes on from the button', async () => {
    await mount(SUBMENU);
    await page.locator('#opener').focus();
    await press('Enter');
    await focused('one');
    await press('ArrowDown', 'ArrowRight');
    await focused('archive');
    await press('Escape');
    expect([await isOpen('menu'), await isOpen('sub'), await focus()]).toEqual([true, false, 'move']);
    await press('ArrowRight');
    await focused('archive');
    await press('Tab');
    expect([await isOpen('menu'), await isOpen('sub'), await focus()]).toEqual([false, false, 'after']);
    quiet();
  });

  test('one that was opened in a card gives the focus back to its button there, by a press too', async () => {
    await mount(`<button id="opener" popovertarget="card">Who</button><pm-popover id="card"><button id="more" popovertarget="menu">More</button><pm-menu id="menu">${item('one')}${item('two')}</pm-menu></pm-popover>`);
    await page.locator('#opener').click();
    for (const close of ['Escape', 'Enter']) {
      await page.locator('#more').click();
      await focused('one');
      await press(close);
      await eventually(async () => expect([await isOpen('card'), await isOpen('menu'), await focus()]).toEqual([true, false, 'more']));
    }
    quiet();
  });

  test('every item can be reached when there are more than the screen has room for', async () => {
    const seen = () => page.evaluate(() => { const r = document.activeElement?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight && r.height > 0; });
    try {
      for (const [width, height, count] of [[1000, 800, 40], [320, 200, 8]] as const) {
        await page.setViewportSize({ width, height });
        await mount(`<button id="opener" popovertarget="menu" style="position: fixed; inset-block-start: 40px">Move to</button><pm-menu id="menu" mobile="false">${Array.from({ length: count }, (_, i) => item(`item${i}`)).join('')}</pm-menu>`);
        await page.locator('#opener').click();
        await focused('item0');
        expect(await seen()).toBe(true);
        await press('End');
        await focused(`item${count - 1}`);
        await eventually(async () => expect(await seen()).toBe(true));
        await press('Escape');
      }
    } finally { await page.setViewportSize({ width: 1000, height: 800 }); }
    quiet();
  });

  test('one that opened at the pointer opens beside its button the next time', async () => {
    await mount(`<pm-context-menu menu="menu"><div id="region" style="block-size: 12rem">A file</div></pm-context-menu>
      <button id="opener" popovertarget="menu" style="justify-self: end">More</button><pm-menu id="menu">${item('one')}${item('two')}</pm-menu>`);
    const at = () => page.locator('#menu').evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left, r.top].map(Math.round); });
    await page.locator('#opener').click();
    await focused('one');
    const beside = await at();
    await press('Escape');
    await page.mouse.click(150, 200, { button: 'right' });
    await focused('one');
    expect(await at()).toEqual([150, 200]);
    await press('Escape');
    await page.locator('#opener').click();
    await focused('one');
    expect(await at()).toEqual(beside);
    // And at the pointer again, with the focus going back to nothing: no button opened it.
    await press('Escape');
    await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
    await page.mouse.click(180, 210, { button: 'right' });
    await focused('one');
    expect(await at()).toEqual([180, 210]);
    await press('Enter');
    await eventually(async () => expect([await isOpen('menu'), await focus()]).toEqual([false, 'body']));
    quiet();
  });

  const OPENED = {
    'pm-menu': `<button id="opener" popovertarget="layer">Open</button><pm-menu id="layer">${item('one')}</pm-menu>`,
    'pm-popover': '<button id="opener" popovertarget="layer">Open</button><pm-popover id="layer">Text</pm-popover>',
    'pm-notification-center': '<pm-notification-center id="opener" style="justify-self: start"></pm-notification-center>',
  };
  for (const [tag, html] of Object.entries(OPENED)) {
    test(`${tag}: the start and the end of its opening are told when a person opens it, by mouse, key or finger`, async () => {
      await mount(html);
      await page.evaluate(() => {
        const told: string[] = [];
        Object.assign(window, { told });
        for (const name of ['pm-open-start', 'pm-open-end', 'pm-close-end']) addEventListener(name, () => told.push(name));
      });
      const told = () => page.evaluate(() => (window as unknown as { told: string[] }).told);
      const opener = page.locator('#opener');
      let times = 0;
      for (const by of [() => opener.click(), async () => { await opener.focus(); await press('Enter'); }, () => tap(opener)]) {
        await by();
        const all = ['pm-open-start', 'pm-open-end', 'pm-close-end'];
        await eventually(async () => expect(await told()).toEqual([...Array(times).fill(all).flat(), ...all.slice(0, 2)]));
        await press('Escape');
        times++;
        await eventually(async () => expect(await told()).toEqual(Array(times).fill(all).flat()));
      }
      quiet();
    });
  }

  test.if(chromium)('a finger that trembles while it is held opens the context menu, which stays when the finger lifts', async () => {
    await mount(`<pm-context-menu menu="menu"><div id="region" style="block-size: 12rem"><button id="row">A file</button></div></pm-context-menu><pm-menu id="menu">${item('one')}</pm-menu>`);
    await page.evaluate(() => {
      const did: unknown[] = [];
      Object.assign(window, { did });
      document.getElementById('region')?.addEventListener('click', () => did.push('region clicked'));
      document.querySelector('pm-context-menu')?.addEventListener('pm-open', (e) => did.push(e.detail.target instanceof Element && e.detail.target.id));
    });
    const did = () => page.evaluate(() => (window as unknown as { did: unknown[] }).did.splice(0));
    const row = await page.locator('#row').boundingBox();
    const [x, y] = [row!.x + 5, row!.y + 5];
    await finger([x, y], [x + 1, y + 1], [x + 2, y], () => focused('one'), () => page.waitForTimeout(400)); // held on, it does not open again
    await updated(page);
    expect([await isOpen('menu'), await did()]).toEqual([true, ['row']]);
    await press('Escape');
    // A finger that goes somewhere is not held, and a short press is the region's own.
    await finger([x, y], [x + 20, y], () => page.waitForTimeout(700)); // longer than a press has to be held: it does not open
    expect([await isOpen('menu'), await did()]).toEqual([false, []]);
    await finger([x, y]);
    await eventually(async () => expect(await did()).toEqual(['region clicked']));
    quiet();
  });
});

describe('a menu bar', () => {
  const BAR = `<button id="before">Before</button><pm-menubar label="Document"><button id="admin" popovertarget="m-admin">Admin</button><pm-menu id="m-admin">${item('users')}</pm-menu>
    <button id="file" popovertarget="m-file">File</button><pm-menu id="m-file">${item('new')}${item('recent', 'popovertarget="m-recent"')}<pm-menu id="m-recent">${item('letter')}</pm-menu></pm-menu>
    <button id="edit" popovertarget="m-edit">Edit</button><pm-menu id="m-edit">${item('undo')}</pm-menu></pm-menubar><button id="after">After</button>`;
  const HIDE: Record<string, (b: HTMLElement) => void> = {
    hidden: (b) => { b.hidden = true; }, 'display: none': (b) => { b.style.display = 'none'; }, 'taken out': (b) => { b.remove(); },
  };
  for (const [how, hide] of Object.entries(HIDE)) {
    test(`Tab comes to the bar when its first button is ${how}, and the arrows pass one in the middle that is`, async () => {
      await mount(BAR);
      const gone = (id: string) => page.locator(`#${id}`).evaluate(hide);
      await gone('admin');
      await updated(page);
      await page.locator('#before').focus();
      await press('Tab');
      expect(await focus()).toBe('file');
      await press('Tab');
      expect(await focus()).toBe('after');
      await mount(BAR);
      await gone('file');
      await updated(page);
      await page.locator('#admin').focus();
      await press('ArrowRight');
      expect(await focus()).toBe('edit');
      quiet();
    });
  }

  test('Escape gives the focus to the button of the menu that was open, and the arrow goes on from a submenu', async () => {
    await mount(BAR);
    await page.locator('#file').focus();
    await press('ArrowDown');
    await focused('new');
    await press('ArrowRight');
    await focused('undo');
    await press('Escape');
    expect(await focus()).toBe('edit');
    await page.locator('#file').focus();
    await press('ArrowDown');
    await focused('new');
    await press('ArrowDown', 'ArrowRight');
    await focused('letter');
    await press('ArrowRight');
    await focused('undo');
    expect([await isOpen('m-file'), await isOpen('m-edit')]).toEqual([false, true]);
    quiet();
  });
});

describe('a tooltip', () => {
  test('one that stands in the page as it is read names or describes its button, and takes that away with it', async () => {
    await mount('<button id="bold" aria-label="Bold">B</button><pm-tooltip for="bold">Bold (Ctrl+B)</pm-tooltip><button id="del"><svg></svg></button><pm-tooltip for="del">Delete</pm-tooltip>');
    const named = () => page.evaluate(() => ['bold', 'del'].map((id) => ['aria-labelledby', 'aria-describedby'].map((name) => {
      const value = document.getElementById(id)?.getAttribute(name);
      return value === null || value === undefined ? null : document.getElementById(value)?.textContent;
    })));
    expect(await named()).toEqual([[null, 'Bold (Ctrl+B)'], ['Delete', null]]);
    if (chromium) expect([await told('#bold'), await told('#del')]).toMatchObject([{ name: 'Bold', description: 'Bold (Ctrl+B)' }, { name: 'Delete' }]);
    await page.evaluate(() => { for (const tip of document.querySelectorAll('pm-tooltip')) tip.remove(); });
    expect(await page.evaluate(() => [...document.querySelectorAll('#stage button')].flatMap((b) => b.getAttributeNames()))).toEqual(['id', 'aria-label', 'id']);
    quiet();
  });

  test.if(chromium)('it is read with the button inside a pm-button and a pm-copy-button too', async () => {
    await mount(`<pm-button id="save">Save</pm-button><pm-tooltip for="save">Saves the draft</pm-tooltip><pm-button id="bold" icon icon-start="check"></pm-button><pm-tooltip for="bold">Bold</pm-tooltip>
      <pm-button id="link" icon icon-start="link" label="Link"></pm-button><pm-tooltip for="link">Adds a link</pm-tooltip><pm-copy-button id="copy" value="a"></pm-copy-button><pm-tooltip for="copy">Copies the command</pm-tooltip>`);
    const all = async () => { const said: string[][] = []; for (const id of ['save', 'bold', 'link', 'copy']) { const { name, description } = await told(`#${id}`, 'button'); said.push([name, description]); } return said; };
    expect(await all()).toEqual([['Save', 'Saves the draft'], ['Bold', ''], ['Link', 'Adds a link'], ['Copy', 'Copies the command']]);
    // It says what the tooltip says now, and nothing once that has gone.
    await page.evaluate(() => { document.querySelector('pm-tooltip[for="bold"]')!.textContent = 'Bold (Ctrl+B)'; document.querySelector('pm-tooltip[for="save"]')?.remove(); });
    await updated(page);
    expect((await all()).slice(0, 2)).toEqual([['Save', ''], ['Bold (Ctrl+B)', '']]);
    quiet();
  });
});

test.if(chromium)('a pm-button says like a button of the browser that it opens something, whether that is open, and that it is pressed', async () => {
  await mount(`<pm-button id="actions" popovertarget="menu" aria-haspopup="menu">Actions</pm-button><pm-menu id="menu">${item('one')}</pm-menu><pm-button id="more" commandfor="card" command="toggle-popover">More</pm-button>
    <pm-popover id="card">Text</pm-popover><pm-button id="pin" aria-pressed="true">Pin</pm-button><pm-button id="plain">Plain</pm-button><button id="native" popovertarget="menu" aria-haspopup="menu">Native</button>`);
  const all = async () => { const said: unknown[] = []; for (const id of ['actions', 'more']) said.push((await told(`#${id}`, 'button')).expanded); return said; };
  const native = await told('#native');
  expect(await told('#actions', 'button')).toEqual({ ...native, name: 'Actions' });
  expect(await told('#pin', 'button')).toMatchObject({ name: 'Pin', pressed: 'true' });
  expect(await told('#plain', 'button')).toEqual({ name: 'Plain', description: '', expanded: undefined, popup: undefined, pressed: undefined });
  expect(await all()).toEqual([false, false]);
  await page.locator('#actions').click();
  await eventually(async () => expect(await all()).toEqual([true, false]));
  // A press beside it closes it.
  await page.locator('#more').click();
  await eventually(async () => expect(await all()).toEqual([false, true]));
  await press('Escape');
  await eventually(async () => expect(await all()).toEqual([false, false]));
  await page.locator('#pin').evaluate((el) => { el.setAttribute('aria-pressed', 'false'); });
  await updated(page);
  expect((await told('#pin', 'button')).pressed).toBe('false');
  quiet();
});

describe('a message', () => {
  type Told = { Prismora: typeof import('@prismora/elements'); did: string[]; say: (title: string) => void };
  beforeEach(() => page.evaluate(() => {
    const did: string[] = [];
    const { toast } = (window as unknown as Told).Prismora;
    Object.assign(window, { did, say: (title: string) => toast({ title, action: { label: 'Undo', onClick: () => { did.push(title); } } }) });
  }));
  const undo = async () => {
    await page.locator('.pm-toast-action').click();
    await eventually(async () => expect(await page.locator('.pm-toast').count()).toBe(0));
  };

  test('its action can be pressed over a drawer, wherever the focus is and whichever of the two came first', async () => {
    await mount('<pm-drawer id="box" heading="Rows"><button id="del">Delete</button></pm-drawer>');
    await page.evaluate(() => { (window as unknown as Told).say('first'); document.querySelector('pm-drawer')?.show(); });
    await undo();
    // The pressed button is off while the request runs, or it goes with its row, or the browser gave it no focus (Safari).
    await page.locator('#del').click();
    await page.evaluate(() => { document.querySelector<HTMLButtonElement>('#del')!.disabled = true; (window as unknown as Told).say('off'); });
    await undo();
    await page.evaluate(() => { document.getElementById('del')?.remove(); (window as unknown as Told).say('gone'); });
    await undo();
    // One that is left when the drawer closes is over the page.
    await page.evaluate(() => { (window as unknown as Told).say('left'); document.querySelector('pm-drawer')?.hide(); });
    await eventually(async () => expect(await isOpen('box')).toBe(false));
    await undo();
    expect(await page.evaluate(() => (window as unknown as Told).did)).toEqual(['first', 'off', 'gone', 'left']);
    quiet();
  });

  test('two at once are both there for a screen reader, also where the browser cannot be told directly', async () => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'ariaNotify', { value: undefined });
      const { toast } = (window as unknown as Told).Prismora;
      toast('Invoice sent');
      toast('Copy saved');
    });
    await eventually(async () => expect(await page.evaluate(() => [...document.querySelectorAll('[aria-live="polite"] > div')].map((line) => line.textContent))).toEqual(['Invoice sent', 'Copy saved']));
    quiet();
  });

  test('a new one in the notification center is read out, and the row with the focus stays the one it was', async () => {
    await page.evaluate(() => {
      const said: string[] = [];
      Object.defineProperty(document, 'ariaNotify', { value: (text: string) => { said.push(text); } });
      Object.assign(window, { did: said });
    });
    await mount('<pm-notification-center id="center" style="justify-self: start"></pm-notification-center>');
    const give = (...titles: string[]) => page.evaluate((titles) => {
      const now = new Date().toISOString();
      const el = document.querySelector('pm-notification-center');
      if (el) el.notifications = [...titles.map((title) => ({ id: title, title, time: now })), ...el.notifications];
    }, titles);
    const row = () => page.locator('pm-notification-center').evaluate((el) => el.shadowRoot?.activeElement?.querySelector('.pm-notify-item-title')?.textContent);
    // The list that the page loads is not news.
    await give('Payment failed', 'Report ready');
    await page.locator('#center').click();
    await eventually(async () => expect(await row()).toBe('Payment failed'));
    await give('Delete account?');
    await updated(page);
    expect([await row(), await page.evaluate(() => (window as unknown as Told).did)]).toEqual(['Payment failed', ['Delete account?']]);
    quiet();
  });

  test('the head of a row stands as the cells beside it do, in the last row and in the cards of a narrow table too', async () => {
    const row = (name: string) => `<tr><th scope="row">${name}</th><td data-label="Seats">4</td></tr>`;
    for (const width of [800, 320]) {
      await mount(`<div class="pm-table-wrap" data-stack="auto" style="inline-size: ${width}px"><table class="pm-table"><thead><tr><th>Team</th><th>Seats</th></tr></thead><tbody>${row('One')}${row('Two')}</tbody></table></div>`);
      const cells = await page.evaluate(() => [...document.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((el) => {
        const { borderBlockEndWidth, paddingBlockStart, paddingInlineStart, backgroundImage, color } = getComputedStyle(el);
        return { borderBlockEndWidth, paddingBlockStart, paddingInlineStart, backgroundImage, color };
      })));
      for (const [head, cell] of cells) expect(head).toEqual(cell);
      expect(cells[1]?.[0]?.borderBlockEndWidth).toBe('0px');
    }
  });

  test('what came of a search, a press or a wait is said, and the place for the words is there before them', async () => {
    await page.evaluate(() => {
      const said: string[] = [];
      Object.defineProperty(document, 'ariaNotify', { value: (text: string) => { said.push(text); } });
      Object.assign(window, { did: said });
    });
    await mount(`<pm-combobox id="city" label="City"><option>Paris</option></pm-combobox>
      <pm-transfer id="roles" label="Roles" options='["Admin", "Editor"]'></pm-transfer>
      <pm-carousel id="slides" label="Pictures"><p>One</p><p>Two</p></pm-carousel>
      <pm-slider id="volume" label="Volume" show-value></pm-slider><pm-range-slider id="price" label="Price" show-value></pm-range-slider>
      <pm-tree id="files" label="Files"><pm-tree-item label="src"></pm-tree-item></pm-tree>
      <pm-table id="orders" label="Orders"></pm-table><pm-data-table id="bills" label="Bills"></pm-data-table>`);
    await page.evaluate(() => {
      const places = ['city', 'roles', 'slides'].map((id) => document.getElementById(id)?.shadowRoot?.querySelector('[role="status"], [aria-live="polite"]'));
      Object.assign(window, { read: () => places.map((el) => (el?.isConnected ? el.textContent?.trim() : undefined)) });
    });
    const read = () => page.evaluate(() => (window as unknown as { read(): string[] }).read());
    expect(await read()).toEqual(['', 'Selected0', '']);
    await page.locator('#city input').fill('zz');
    await eventually(async () => expect(await read()).toEqual(['No results', 'Selected0', '']));
    await page.getByRole('button', { name: 'Add all to Selected' }).click();
    await page.getByRole('button', { name: 'Next slide' }).click();
    await eventually(async () => expect((await read()).slice(1)).toEqual(['Selected2', 'Slide 2 of 2']));
    // The value of a slider is read as its own, not a second time.
    expect(await page.evaluate(() => ['volume', 'price'].map((id) => document.getElementById(id)?.shadowRoot?.querySelector('output')?.ariaLive))).toEqual(['off', 'off']);

    const words = () => page.evaluate(() => (window as unknown as Told).did.splice(0));
    expect(await words()).toEqual([]);
    await page.evaluate(() => { document.querySelector('pm-tree')?.setAttribute('filter', 'zz'); });
    await updated(page);
    expect(await words()).toEqual(['No results']);
    for (const [tag, name] of [['pm-table', 'Orders'], ['pm-data-table', 'Bills']] as const) {
      const set = async (props: { loading: boolean; rows: { name: string }[] }) => {
        await page.locator(tag).evaluate((el, props) => { Object.assign(el, { columns: [{ key: 'name', label: 'Name' }] }, props); }, props);
        await updated(page);
        return words();
      };
      expect(await set({ loading: true, rows: [] })).toEqual([`${name}. Loading…`]);
      expect(await set({ loading: false, rows: [{ name: 'Ada' }, { name: 'Grace' }] })).toEqual([`${name}. Results: 2`]);
      expect(await set({ loading: false, rows: [] })).toEqual([`${name}. Nothing here`]);
    }
    await page.locator('pm-data-table').evaluate((el) => { Object.assign(el, { selectable: true, rows: [{ id: 1, name: 'Ada' }] }); });
    await updated(page);
    await words();
    await page.locator('pm-data-table').getByRole('checkbox', { name: 'Select row' }).click();
    await updated(page);
    expect(await words()).toEqual(['1 selected']);
    quiet();
  });
});

describe('in a small window', () => {
  beforeEach(() => page.setViewportSize({ width: 320, height: 200 }));
  afterEach(() => page.setViewportSize({ width: 1000, height: 800 }));
  const LONG = 'A long text that a person has to read. '.repeat(20);
  /** It is all in the window, and what does not fit is reached by scrolling. */
  const fits = (selector: string) => page.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    el.scrollTo(0, 1e6);
    return { inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth, scrolls: el.scrollTop > 0 };
  });

  test('a long message and the card of a tour are in it, and scroll', async () => {
    await page.evaluate((text) => { (window as unknown as { Prismora: typeof import('@prismora/elements') }).Prismora.toast({ title: 'Long', description: text, duration: 0 }); }, LONG);
    expect(await fits('.pm-toast')).toEqual({ inside: true, scrolls: true });
    await page.locator('.pm-toast-close').click();
    await mount(`<pm-tour steps='${JSON.stringify([{ title: 'Long', text: LONG }])}'></pm-tour>`);
    await page.evaluate(() => { document.querySelector('pm-tour')?.start(); });
    await eventually(async () => expect(await fits('.pm-tour-card')).toEqual({ inside: true, scrolls: true }));
    await page.locator('.pm-tour-card [data-act="next"]').click();
    expect(await page.locator('.pm-tour-card').count()).toBe(0);
    quiet();
  });
});

test('a field in a popover that opens gets the room for its buttons without a "ResizeObserver loop" error', async () => {
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    window.addEventListener('error', (e) => { seen.push(e.message); });
  });
  await mount('<button id="open" popovertarget="pop">Filter</button><pm-popover id="pop"><pm-input clearable label="Name" value="Ada Lovelace"></pm-input></pm-popover>');
  await page.locator('#open').click();
  await eventually(async () => expect(await page.locator('pm-popover input').evaluate((el) => Number.parseFloat(getComputedStyle(el).paddingInlineEnd))).toBeGreaterThan(24));
  expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([]);
  quiet();
});

test('a drawer at the bottom edge: a mouse marks its text, and moves it by its handle; what moves in a dialog in it is not the drawer', async () => {
  await mount(`<pm-drawer id="box" side="bottom" heading="Terms"><p id="text">${'Some words that a person copies. '.repeat(30)}</p>
    <pm-dialog id="inner" heading="Sure?"><p id="ask" style="block-size: 12rem">A question.</p></pm-dialog></pm-drawer>`);
  await page.evaluate(() => { document.querySelector('pm-drawer')?.show(); });
  const drag = async (y: number, to: number) => {
    await page.mouse.move(60, y);
    await page.mouse.down();
    await page.mouse.move(160, to, { steps: 8 });
    await page.mouse.up();
  };
  const text = (await page.locator('#text').boundingBox())!;
  await drag(text.y + 10, text.y + text.height - 10);
  expect(await isOpen('box')).toBe(true);
  expect(await page.evaluate(() => String(getSelection()).length)).toBeGreaterThan(300);
  await page.evaluate(() => { getSelection()?.empty(); });
  if (chromium) {
    await page.evaluate(() => { document.querySelector('pm-dialog')?.show(); });
    const { x, y } = (await page.locator('#ask').boundingBox())!;
    await finger([x + 40, y + 5], ...Array.from({ length: 12 }, (_, i): Point => [x + 40, y + 5 + 25 * (i + 1)]));
    expect([await isOpen('box'), await isOpen('inner')]).toEqual([true, true]);
    await press('Escape');
    await eventually(async () => expect(await isOpen('inner')).toBe(false));
  }
  await drag(await page.locator('#box').evaluate((el) => el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().top + 10), 795);
  await eventually(async () => expect(await isOpen('box')).toBe(false));
  quiet();
});

describe('a tour', () => {
  const STEPS = JSON.stringify([{ target: '#new', title: 'Create', text: 'Start a project here.' }, { target: '#name', title: 'Name', text: 'Give it a name.' }, { title: 'Done', text: 'That is all.' }]);
  const TOUR = `<button id="new">New project</button><pm-dialog id="box" heading="Project"><p style="block-size: 6rem">Text</p><input id="name" aria-label="Name"></pm-dialog><pm-tour id="tour" label="Welcome" steps='${STEPS}'></pm-tour>`;
  const start = () => page.evaluate(() => { document.querySelector('pm-tour')?.start(); });
  const act = (name: string) => page.locator(`.pm-tour-card [data-act="${name}"]`);
  const index = () => page.evaluate(() => document.querySelector('pm-tour')?.index);
  /** Whether the ring is around the target, as far as whole pixels go. */
  const ringed = (id: string) => page.evaluate((id) => {
    const parts = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? parts(el.shadowRoot) : [])]);
    const [ring, target] = [parts(document).find((el) => el.matches('.pm-tour-ring')), document.getElementById(id)].map((el) => el?.getBoundingClientRect());
    return !!ring && !!target && [ring.left - target.left + 6, ring.top - target.top + 6, ring.width - target.width - 12].every((d) => Math.abs(d) < 1.5);
  }, id);

  test('a step that points into an open dialog, or opens one, can be left with the mouse and the keys', async () => {
    await mount(TOUR);
    // The dialog opens with the second step: the card goes into it, and out of it when it closes.
    await page.evaluate(() => { document.querySelector('pm-tour')?.addEventListener('pm-step', (e) => { if (e.detail.index === 1) document.querySelector('pm-dialog')?.show(); }); });
    await page.locator('#new').focus();
    await start();
    await eventually(async () => expect(await ringed('new')).toBe(true));
    await act('next').click();
    await eventually(async () => expect([await isOpen('box'), await ringed('name')]).toEqual([true, true]));
    await act('back').click();
    expect(await index()).toBe(0);
    // The dialog is open already.
    await act('next').click();
    await eventually(async () => expect(await ringed('name')).toBe(true));
    expect(await focus()).toBe('box');
    await press('Enter');
    expect(await index()).toBe(2);
    await page.evaluate(() => { document.querySelector('pm-dialog')?.hide(); });
    await eventually(async () => expect([await isOpen('box'), await page.locator('#tour .pm-tour-card').count()]).toEqual([false, 1]));
    await act('next').click();
    expect([await index(), await page.locator('.pm-tour-card, .pm-tour-ring').count()]).toEqual([-1, 0]);
    quiet();
  });

  test('its card has the name of the tour, the title and the text of its step, and a step that follows is read out', async () => {
    await page.evaluate(() => {
      const did: string[] = [];
      Object.defineProperty(document, 'ariaNotify', { value: (text: string) => { did.push(text); } });
      Object.assign(window, { did });
    });
    await mount(TOUR);
    await start();
    if (chromium) expect(await told('.pm-tour-card')).toMatchObject({ name: 'Welcome Create', description: 'Start a project here.' });
    await act('next').click();
    await act('next').click();
    expect(await page.evaluate(() => (window as unknown as { did: string[] }).did)).toEqual(['2 of 3: Name. Give it a name.', '3 of 3: Done. That is all.']);
    quiet();
  });

  // Safari has no forced colours.
  test.if(BROWSER !== 'webkit')('in high contrast the ring is still around its target, and a tooltip has an edge', async () => {
    await page.emulateMedia({ forcedColors: 'active' });
    try {
      await mount(`${TOUR}<button id="bold" aria-label="Bold">B</button><pm-tooltip id="tip" for="bold">Bold (Ctrl+B)</pm-tooltip>`);
      await start();
      await page.evaluate(() => { document.getElementById('tip')?.showPopover(); });
      const edge = (selector: string) => page.locator(selector).evaluate((el) => { const s = getComputedStyle(el); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && !/^rgba.* 0\)$/.test(s.outlineColor); });
      expect([await edge('.pm-tour-ring'), await edge('#tip')]).toEqual([true, true]);
    } finally { await page.emulateMedia({ forcedColors: null }); }
    quiet();
  });
});
