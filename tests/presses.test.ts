/**
 * What a press does, and what it leaves alone, in a real browser (standalone build + prismora.css): a button that is
 * busy, a toolbar with menus, fields and selects in it, a bar and what is open in it, a sheet on a phone and the page
 * behind it. Real mouse, touch and keys; every test writes its own markup into an empty page. Runs in Chrome, Firefox
 * and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Locator, Page } from 'playwright-core';
import { arrived, BROWSER, eventually, launch, rendering, serve, settle, tap, updated } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];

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
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-toolbar') && !!customElements.get('pm-button'));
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

describe('a button that is loading', () => {
  /** The app's side: a handler on the button, one for the whole form, and the form's own submit. */
  const listen = () => page.evaluate(() => {
    const did: string[] = [];
    Object.assign(window, { did });
    for (const b of document.querySelectorAll('#stage pm-button')) b.addEventListener('click', () => did.push('button'));
    const form = document.querySelector('#stage form');
    form?.addEventListener('click', (e) => { if (e.target instanceof Element && e.target.closest('pm-button')) did.push('form'); });
    form?.addEventListener('submit', (e) => { e.preventDefault(); did.push('submit'); });
  });
  const did = () => page.evaluate(() => [...new Set((window as unknown as { did: string[] }).did.splice(0))]);
  const load = (on: boolean) => page.evaluate(async (on) => {
    for (const b of document.querySelectorAll('pm-button')) { b.loading = on; await b.updateComplete; }
  }, on);

  const button = () => page.locator('#b');
  const presses: Record<string, () => Promise<unknown>> = {
    'the mouse': () => button().click({ force: true }),
    'a finger': () => tap(button()),
    'Enter': async () => { await button().focus(); await page.keyboard.press('Enter'); },
    'Space': async () => { await button().focus(); await page.keyboard.press('Space'); },
    'its label': () => page.locator('label').click(),
    'click()': () => button().evaluate((el) => (el as HTMLElement).click()),
  };

  for (const [by, press] of Object.entries(presses)) {
    test(`pressed with ${by}: no handler runs and nothing is sent; when it is done it works again`, async () => {
      await mount('<form><label for="b">Save the order</label><pm-button id="b" type="submit" loading>Save</pm-button></form>');
      await listen();
      await press();
      expect(await did()).toEqual([]);
      await load(false);
      await press();
      // A label's press and click() reach the element itself, not the button drawn in it: the app hears of them.
      expect(await did()).toEqual(by === 'its label' || by === 'click()' ? ['button', 'form'] : ['submit', 'button', 'form']);
      quiet();
    });

    if (by !== 'its label') test(`a link pressed with ${by} is not followed while it is loading`, async () => {
      await mount('<form><pm-button id="b" href="#gone" loading>Open the report</pm-button></form>');
      await listen();
      await press();
      expect([await did(), new URL(page.url()).hash]).toEqual([[], '']);
      await load(false);
      await press();
      // Space presses no link (it scrolls the page), and click() reaches the element, not the link drawn in it.
      expect(await did()).toEqual(by === 'Space' ? [] : ['button', 'form']);
      expect(new URL(page.url()).hash).toBe(by === 'Space' || by === 'click()' ? '' : '#gone');
      quiet();
    });
  }

  test('it opens nothing: not its popover, not its dialog', async () => {
    await mount(`<pm-button id="b" popovertarget="pop" loading>More</pm-button><div popover id="pop">Text</div>
      <pm-button id="c" commandfor="dlg" command="show-modal" loading>Edit</pm-button><dialog id="dlg">Text</dialog>`);
    const open = () => page.evaluate(() => [...document.querySelectorAll('#stage :popover-open, #stage dialog[open]')].map((el) => el.id));
    for (const id of ['#b', '#c']) { await page.locator(id).focus(); await page.keyboard.press('Enter'); await page.locator(id).click({ force: true }); }
    expect(await open()).toEqual([]);
    await load(false);
    await page.locator('#b').click();
    expect(await open()).toEqual(['pop']);
    quiet();
  });

  test('it keeps the focus and its place in the Tab order, says that it is busy, and looks as before', async () => {
    for (const attrs of ['', 'href="#gone"']) {
      await mount(`<button id="before">Before</button><pm-button id="b" ${attrs}>Save</pm-button><button>After</button>`);
      const base = page.locator('#b [part="base"]');
      const look = () => base.evaluate((el) => { const s = getComputedStyle(el); return [s.opacity, s.boxShadow, s.cursor, el.getBoundingClientRect().width]; });
      const at = () => page.evaluate(() => document.activeElement?.id);
      await page.locator('#b').focus();
      const plain = await look();
      expect(await base.evaluate((el) => [el.ariaBusy, el.ariaDisabled])).toEqual([null, null]);
      await load(true);
      expect(await at()).toBe('b');
      expect(await base.evaluate((el) => [el.ariaBusy, el.ariaDisabled])).toEqual(['true', 'true']);
      expect(await look()).toEqual(plain);
      expect(await base.evaluate((el) => getComputedStyle(el, '::after').content)).toBe('""');
      await page.locator('#before').focus();
      await page.keyboard.press('Tab');
      expect(await at()).toBe('b');
      // Disabled as well, it is faded as every disabled button is.
      await page.locator('#b').evaluate((el) => { el.setAttribute('disabled', ''); });
      await eventually(async () => expect((await look())[0]).toBe('0.55'));
    }
    quiet();
  });
});

describe('a toolbar', () => {
  const bar = (inside: string, attrs = '') => mount(`<button id="before">Before</button><pm-toolbar id="bar" label="Tools" ${attrs}>${inside}</pm-toolbar><button id="after">After</button>`);
  /** What has the focus: its id, or what it says. */
  const at = () => page.evaluate(() => {
    const el = document.activeElement;
    return el?.id || el?.getAttribute('label') || el?.textContent?.trim() || '';
  });
  /** Where each key takes the focus, one after the other. */
  const press = async (...keys: string[]) => {
    const went: string[] = [];
    for (const key of keys) { await page.keyboard.press(key); went.push(await at()); }
    return went;
  };
  const focus = (id: string) => page.locator(`#${id}`).focus();
  const caret = (id: string, to: number, end = to) => page.locator(`#${id}`).evaluate((el, [a, b]) => {
    const field = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el : el.shadowRoot?.querySelector('input');
    field?.focus();
    field?.setSelectionRange(a ?? 0, b ?? 0);
  }, [to, end]);
  /** The bar is one stop of the Tab key, `stop`, from both sides, and Tab leaves it again. */
  const oneStop = async (stop: string) => {
    await focus('before');
    expect(await press('Tab', 'Tab'), 'Tab from before the bar').toEqual([stop, 'after']);
    expect(await press('Shift+Tab', 'Shift+Tab'), 'Shift+Tab from after it').toEqual([stop, 'before']);
  };

  for (const [what, more] of Object.entries({
    'a menu': '<pm-button id="more" popovertarget="pop">More</pm-button><pm-menu id="pop"><button role="menuitem">Copy</button><a role="menuitem" href="#p">Paste</a></pm-menu>',
    'a popover': '<pm-button id="more" popovertarget="pop">More</pm-button><pm-popover id="pop"><pm-button>Apply</pm-button><button>Clear</button></pm-popover>',
    'a native popover': '<button id="more" popovertarget="pop">More</button><div popover id="pop"><button>Apply</button></div>',
    'a dialog': '<pm-button id="more" commandfor="pop" command="--open">More</pm-button><pm-dialog id="pop" heading="Sure?"><button>Yes</button></pm-dialog>',
    'a native dialog': '<button id="more" commandfor="pop" command="show-modal">More</button><dialog id="pop"><button>Yes</button></dialog>',
  })) {
    test(`with ${what} beside its button is one Tab stop, and the arrow keys reach every button and nothing in it`, async () => {
      await bar(`<pm-button id="bold">Bold</pm-button>${more}<pm-button id="italic">Italic</pm-button><button id="link">Link</button>`);
      await oneStop('bold');
      await focus('bold');
      expect(await press('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight')).toEqual(['more', 'italic', 'link', 'bold']);
      expect(await press('ArrowLeft', 'Home', 'End')).toEqual(['link', 'bold', 'link']);
      // Used last, it is the one Tab comes back to.
      await focus('italic');
      await oneStop('italic');
      quiet();
    });
  }

  test('what is open in it keeps its keys: the bar does not move under a menu', async () => {
    await bar(`<pm-button id="bold">Bold</pm-button><pm-button id="more" popovertarget="pop">More</pm-button>
      <pm-menu id="pop"><button id="copy" role="menuitem">Copy</button><button id="paste" role="menuitem">Paste</button></pm-menu><pm-button id="italic">Italic</pm-button>`);
    await focus('more');
    await page.keyboard.press('Enter');
    await eventually(async () => expect(await at()).toBe('copy'));
    expect(await press('ArrowDown', 'ArrowRight', 'ArrowLeft', 'End', 'Home')).toEqual(['paste', 'paste', 'paste', 'paste', 'copy']);
    await page.keyboard.press('Escape');
    await eventually(async () => expect(await at()).toBe('more'));
    expect(await press('ArrowRight')).toEqual(['italic']);
    quiet();
  });

  test('only what is shown takes part, whatever hides it, and the bar can always be reached', async () => {
    await bar('<pm-button id="play">Play</pm-button><pm-button id="pause" hidden>Pause</pm-button><pm-button id="stop">Stop</pm-button><button id="next">Next</button>');
    const show = (css: Record<string, string>) => page.evaluate(async (css) => {
      for (const [id, style] of Object.entries(css)) { const el = document.getElementById(id); el?.removeAttribute('hidden'); el?.setAttribute('style', style); }
      // The bar hears of it when the browser has laid the page out.
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, css);
    await focus('before');
    expect(await press('Tab', 'ArrowRight', 'ArrowRight', 'ArrowRight')).toEqual(['play', 'stop', 'next', 'play']);
    // Play was used, and is replaced by Pause: the stop goes to the first control there is, never to nothing.
    for (const gone of ['display: none', 'visibility: hidden']) {
      await show({ play: gone, pause: '' });
      await oneStop('pause');
      await show({ play: '', pause: gone });
      await focus('play');
      await oneStop('play');
    }
    // Hidden by a style sheet in a narrow window: the stop goes elsewhere, and comes back with it to where it was.
    const stops = () => page.evaluate(() => [...document.querySelectorAll('#bar [tabindex="0"]')].filter((el) => el.checkVisibility()).map((el) => el.id));
    await focus('next');
    await page.evaluate(() => { const css = document.createElement('style'); css.textContent = '@media (width < 700px) { #next { display: none } }'; document.head.append(css); });
    expect(await stops()).toEqual(['next']);
    await page.setViewportSize({ width: 600, height: 800 });
    await eventually(async () => expect(await stops()).toEqual(['play']));
    await page.setViewportSize({ width: 1000, height: 800 });
    await eventually(async () => expect(await stops()).toEqual(['next']));
    quiet();
  });

  test('from a control that was switched off under the focus the keys go on', async () => {
    await bar('<pm-button id="undo">Undo</pm-button><button id="redo">Redo</button><pm-button id="last">Last</pm-button>');
    await focus('redo');
    await page.locator('#redo').evaluate((el) => el.setAttribute('aria-disabled', 'true'));
    await oneStop('undo');
    await focus('redo');
    expect(await press('ArrowRight', 'ArrowLeft')).toEqual(['last', 'undo']);
    quiet();
  });

  test('scrolled sideways it is still one Tab stop', async () => {
    await bar(Array.from({ length: 30 }, (_, i) => `<pm-button id="b${i}">Button ${i}</pm-button>`).join(''));
    expect(await page.locator('#bar').evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await oneStop('b0');
    quiet();
  });

  test('a copy and a share button in it are reached and pressed like every other button', async () => {
    await bar('<pm-button id="new">New</pm-button><pm-copy-button id="copy" value="text"></pm-copy-button><pm-share-button id="share" url="https://example.com/"></pm-share-button><pm-button id="last">Last</pm-button>');
    await page.evaluate(() => { Object.assign(window, { did: [] }); document.addEventListener('click', (e) => (window as unknown as { did: string[] }).did.push((e.target as Element).id)); });
    await oneStop('new');
    await focus('new');
    expect(await press('ArrowRight', 'Enter', 'ArrowRight', 'Enter', 'ArrowRight')).toEqual(['copy', 'copy', 'share', 'share', 'last']);
    expect(await page.evaluate(() => (window as unknown as { did: string[] }).did)).toEqual(['copy', 'share']);
    quiet();
  });

  test('groups of choices are passed through: the arrow keys leave them at both ends, and choose nothing on the way', async () => {
    await bar(`<pm-toggle-group id="style" label="Style" multiple><pm-toggle value="b" label="Bold">B</pm-toggle><pm-toggle value="i" label="Italic">I</pm-toggle></pm-toggle-group>
      <pm-button id="link">Link</pm-button>
      <pm-segmented id="view" label="View" value="day"><pm-segment value="day" label="Day">Day</pm-segment><pm-segment value="week" label="Week">Week</pm-segment></pm-segmented>
      <pm-button id="save">Save</pm-button>`);
    const chosen = () => page.evaluate(() => [document.querySelector('pm-toggle-group')?.value, document.querySelector('pm-segmented')?.value]);
    await focus('before');
    expect(await press('Tab', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight')).toEqual(['Bold', 'Italic', 'link', 'Day', 'Week', 'save', 'Bold']);
    expect(await press('End', 'ArrowLeft', 'Home')).toEqual(['save', 'Week', 'Bold']);
    expect(await chosen()).toEqual(['', 'day']);
    // Space chooses, and the bar stays one stop: the group does not take the stop back for what is chosen in it.
    await press('ArrowRight', 'Space', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Space');
    expect(await chosen()).toEqual(['i', 'week']);
    await updated(page);
    await oneStop('Week');
    quiet();
  });

  test('a text field keeps the arrow keys until the caret is at its end, then they go on; Home and End too', async () => {
    for (const field of ['<input id="find" aria-label="Find" value="ab">', '<textarea id="find" aria-label="Find">ab</textarea>', '<pm-input id="find" label="Find" hide-label value="ab"></pm-input>']) {
      await bar(`<pm-button id="new">New</pm-button>${field}<pm-button id="open">Open</pm-button><pm-button id="last">Last</pm-button>`);
      // The first control is the stop, not the first native one.
      await oneStop('new');
      await caret('find', 0);
      expect(await press('ArrowRight', 'ArrowRight', 'ArrowRight'), field).toEqual(['find', 'find', 'open']);
      await caret('find', 2);
      expect(await press('ArrowLeft', 'ArrowLeft', 'ArrowLeft'), field).toEqual(['find', 'find', 'new']);
      await caret('find', 1);
      expect(await press('End', 'End'), field).toEqual(['find', 'last']);
      await caret('find', 1);
      expect(await press('Home', 'Home'), field).toEqual(['find', 'new']);
      // Marked text is unmarked first, and the keys that mark or jump over it are the field's.
      await caret('find', 0, 2);
      expect(await press('ArrowRight', 'ArrowRight'), field).toEqual(['find', 'open']);
      await caret('find', 2);
      expect(await press('Shift+ArrowRight', 'Control+ArrowRight', 'Alt+ArrowUp', 'Shift+End'), field).toEqual(['find', 'find', 'find', 'find']);
      await caret('find', 2);
      expect(await press('x', 'ArrowRight'), field).toEqual(['find', 'open']);
      // Held down it runs to the end and stays there.
      await caret('find', 0);
      for (let i = 0; i < 5; i++) await page.keyboard.down('ArrowRight');
      await page.keyboard.up('ArrowRight');
      expect(await at(), field).toBe('find');
      expect(await press('ArrowRight'), field).toEqual(['open']);
      await oneStop('open');
    }
    quiet();
  });

  test('a select, a number and a slider are passed too, and keep the keys that change them', async () => {
    await bar(`<pm-button id="new">New</pm-button><select id="size" aria-label="Size"><option>12</option><option>14</option></select>
      <input id="zoom" type="number" aria-label="Zoom" value="100"><input id="volume" type="range" aria-label="Volume" value="50">
      <pm-select id="font" label="Font" hide-label><option>Serif</option><option>Mono</option></pm-select><pm-button id="last">Last</pm-button>`);
    await oneStop('new');
    await focus('new');
    expect(await press('ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight')).toEqual(['size', 'zoom', 'volume', 'font', 'last']);
    expect(await press('ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowLeft', 'ArrowUp', 'Home')).toEqual(['font', 'volume', 'volume', 'zoom', 'zoom', 'new']);
    expect(await page.evaluate(() => ['zoom', 'volume'].map((id) => (document.getElementById(id) as HTMLInputElement).value))).toEqual(['101', '51']);
    await focus('zoom');
    await oneStop('zoom');
    quiet();
  });

  test('right to left the arrow keys are mirrored, and text of either direction is read to its end first', async () => {
    await bar(`<pm-button id="new">New</pm-button><input id="find" aria-label="Find" value="אב"><input id="url" dir="ltr" aria-label="Address" value="ab"><pm-button id="last">Last</pm-button>`, 'dir="rtl"');
    await focus('before');
    expect(await press('Tab', 'ArrowLeft')).toEqual(['new', 'find']);
    // The text runs right to left as well: its end is on the left.
    await caret('find', 1);
    expect(await press('ArrowLeft', 'ArrowLeft')).toEqual(['find', 'url']);
    await caret('find', 1);
    expect(await press('ArrowRight', 'ArrowRight')).toEqual(['find', 'new']);
    // This one runs left to right: its start is on the left, and what is on the left of it comes next in the bar.
    await caret('url', 1);
    expect(await press('ArrowLeft', 'ArrowLeft')).toEqual(['url', 'last']);
    await caret('url', 1);
    expect(await press('ArrowRight', 'ArrowRight')).toEqual(['url', 'find']);
    // Latin text and numbers in a field that runs right to left: browsers go through them each their own way, and all get out.
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      await page.locator('#find').fill('100 %');
      await caret('find', 2);
      const went = await press(key, key, key, key, key, key);
      expect(went[0], key).toBe('find');
      expect(went, key).toContain(key === 'ArrowLeft' ? 'url' : 'new');
    }
    quiet();
  });

  test('vertical: Up and Down move, Left and Right stay with the control', async () => {
    await bar('<pm-button id="new">New</pm-button><input id="find" aria-label="Find" value="ab"><pm-button id="last">Last</pm-button>', 'orientation="vertical"');
    await focus('before');
    expect(await press('Tab', 'ArrowRight', 'ArrowDown')).toEqual(['new', 'new', 'find']);
    await caret('find', 1);
    expect(await press('ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'ArrowUp')).toEqual(['find', 'find', 'last', 'find', 'new']);
    quiet();
  });
});

describe('Escape belongs to what was opened last', () => {
  /** What can be open: how it looks, how it is opened, and what says that it is open. */
  const OPEN: Record<string, { html: string; by?: 'click' | 'Enter' | 'Space' | 'focus'; open?: string }> = {
    'a menu': { html: '<pm-button id="more" popovertarget="pop">More</pm-button><pm-menu id="pop"><button role="menuitem">Copy</button></pm-menu>', by: 'Enter' },
    'a popover': { html: '<pm-button id="more" popovertarget="pop">More</pm-button><pm-popover id="pop"><button>Apply</button></pm-popover>' },
    'a native popover': { html: '<button id="more" popovertarget="pop">More</button><div popover id="pop"><button>Apply</button></div>' },
    'a dialog': { html: '<pm-button id="more" commandfor="pop" command="--open">More</pm-button><pm-dialog id="pop" heading="Sure?"><button>Yes</button></pm-dialog>', open: 'pm-dialog[open]' },
    'a native dialog': { html: '<button id="more" commandfor="pop" command="show-modal">More</button><dialog id="pop"><button>Yes</button></dialog>', open: 'dialog[open]' },
    'a list': { html: '<pm-select id="more" label="Move to" hide-label><option>Done</option><option>Later</option></pm-select>', by: 'Space', open: 'list' },
    'a menu elsewhere on the page': { html: '<pm-button id="more" popovertarget="far">More</pm-button>', by: 'Enter', open: '#far:popover-open' },
    'a popover elsewhere on the page': { html: '<pm-button id="more" popovertarget="card">More</pm-button>', open: '#card:popover-open' },
    'a tooltip': { html: '<button id="more" aria-label="More">…</button><pm-tooltip id="pop" for="more">More actions</pm-tooltip>', by: 'focus' },
    'a card that opens on hover': { html: '<button id="more">Ada</button><pm-popover id="pop" for="more" trigger="hover">Engineer</pm-popover>', by: 'focus' },
  };
  const isOpen = (what: string) => page.evaluate((what) => {
    if (what !== 'list') return !!document.querySelector(what);
    // The browser's own list where it can be styled, else one that Prismora draws.
    const root = document.getElementById('more')?.shadowRoot;
    return !!root?.querySelector(CSS.supports('selector(:open)') ? 'select:open, :popover-open' : ':popover-open');
  }, what);
  const opened = async ({ by = 'click', open = '#pop:popover-open' }: (typeof OPEN)[string]) => {
    // From where the keyboard is on the page: a tooltip shows for the focus of the keyboard.
    if (by === 'click') await page.locator('#more').click();
    else { await page.locator('#more').focus(); if (by !== 'focus') await page.keyboard.press(by); }
    await eventually(async () => expect(await isOpen(open)).toBe(true));
  };
  const closed = async (open = '#pop:popover-open') => {
    // Firefox draws the list of a select outside the page, where the keys of a test do not come.
    if (open !== 'list' || BROWSER !== 'firefox') await eventually(async () => expect(await isOpen(open)).toBe(false));
  };
  const ELSEWHERE = '<pm-menu id="far"><button role="menuitem">Copy</button></pm-menu><pm-popover id="card"><button>Apply</button></pm-popover>';

  for (const [what, it] of Object.entries(OPEN)) {
    test(`${what} closes before the bar of actions it is in clears the selection`, async () => {
      await mount(`<pm-bulk-bar count="3">${it.html}<button id="last">Archive</button></pm-bulk-bar>${ELSEWHERE}`);
      const count = () => page.evaluate(() => document.querySelector('pm-bulk-bar')?.count);
      await opened(it);
      await page.keyboard.press('Escape');
      await closed(it.open);
      expect(await count()).toBe(3);
      await page.locator('#last').focus();
      await page.keyboard.press('Escape');
      expect(await count()).toBe(0);
      quiet();
    });

    test(`${what} closes before the detail pane it is in`, async () => {
      await page.setViewportSize({ width: 600, height: 800 });
      try {
        await mount(`<pm-app><main>List</main><aside id="pane" slot="detail" class="pm-app-detail">${it.html}<button id="last">Archive</button></aside></pm-app>${ELSEWHERE}`);
        const pane = () => page.evaluate(() => document.querySelector('pm-app')?.detailOpen);
        await page.evaluate(() => document.querySelector('pm-app')?.showDetail());
        await opened(it);
        await page.keyboard.press('Escape');
        await closed(it.open);
        expect(await pane()).toBe(true);
        await page.locator('#last').focus();
        await page.keyboard.press('Escape');
        expect(await pane()).toBe(false);
      } finally { await page.setViewportSize({ width: 1000, height: 800 }); }
      quiet();
    });
  }

  test("a row's menu closes before the keys go from it to its cell", async () => {
    await mount('<pm-data-table id="rows" label="Orders"></pm-data-table>');
    await page.evaluate(() => {
      const table = document.querySelector('pm-data-table');
      const actions = document.createElement('div');
      actions.innerHTML = '<button id="more" popovertarget="pop">More</button><pm-menu id="pop"><button role="menuitem">Copy</button></pm-menu>';
      if (table) Object.assign(table, { columns: [{ key: 'id', label: 'Order' }, { key: 'more', label: 'Actions', render: () => actions }], rows: [{ id: 1 }] });
    });
    const seen = () => page.evaluate(() => {
      const root = document.querySelector('pm-data-table')?.shadowRoot;
      return { open: !!root?.querySelector('#pop:popover-open'), focus: root?.activeElement?.id || root?.activeElement?.localName };
    });
    await page.locator('#more').focus();
    await page.keyboard.press('Enter');
    // The focus goes to the first item, and Chrome does not give it back by itself in a shadow tree.
    await eventually(async () => expect(await seen()).toEqual({ open: true, focus: 'button' }));
    await page.keyboard.press('Escape');
    await eventually(async () => expect(await seen()).toEqual({ open: false, focus: 'more' }));
    await page.keyboard.press('Escape');
    expect(await seen()).toEqual({ open: false, focus: 'td' });
    quiet();
  });

  const nav = (presentation: string) => `<pm-nav label="App" presentation="${presentation}" max-tabs="3">${['Home', 'Orders', 'Stock', 'Team'].map((l) => `<pm-nav-item href="#${l}">${l}</pm-nav-item>`).join('')}
    <pm-nav-item id="shop" label="Shop">Shop<pm-nav-item href="#open">Open</pm-nav-item></pm-nav-item></pm-nav>`;
  const TABLE = { html: '<pm-data-table id="rows" label="Orders" column-menu column-picker></pm-data-table>', set: { columns: [{ key: 'id', label: 'Order' }, { key: 'by', label: 'By' }], rows: [{ id: 1, by: 'Ada' }] } };
  /** What an element opens in its own shadow tree, and its button. */
  const WITHIN: Record<string, { html: string; opener: string; set?: object }> = {
    "the menu of a table's column": { ...TABLE, opener: '#rows th button[aria-haspopup]' },
    'the list of columns': { ...TABLE, opener: '#rows [popovertarget="col-picker"]' },
    'the notifications': { html: '<pm-notification-center id="bell"></pm-notification-center>', opener: '#bell button', set: { notifications: [{ id: '1', title: 'Paid', href: '#paid' }] } },
    'the pages under one of a row': { html: nav('top'), opener: '#shop [popovertarget]' },
    'the pages under a tab': { html: nav('bar').replace('max-tabs="3"', ''), opener: '#shop [popovertarget]' },
    'the rest of a tab bar': { html: nav('bar'), opener: 'pm-nav [popovertarget="more"]' },
  };
  for (const [what, { html, opener, set }] of Object.entries(WITHIN)) {
    test(`${what} closes and gives the focus back to its button`, async () => {
      await mount(html);
      if (set) { await page.locator(html.includes('id="rows"') ? '#rows' : '#bell').evaluate((el, set) => { Object.assign(el, set); }, set); await updated(page); }
      /** Whether the focus is in something open, or on the button. */
      const at = () => page.locator(opener).first().evaluate((button) => {
        let el = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        if (el === button) return 'its button';
        for (let up = el; up; up = up.assignedSlot ?? up.parentElement ?? (up.getRootNode() as ShadowRoot).host ?? null) if (up.matches(':popover-open')) return 'in it';
        return el?.localName;
      });
      const isOpen = () => page.evaluate(() => [...document.querySelectorAll('#stage *')].some((el) => el.shadowRoot?.querySelector(':popover-open')));
      await page.locator(opener).first().focus();
      await page.keyboard.press('Enter');
      await eventually(async () => expect(await isOpen()).toBe(true));
      await rendering(page, 2);
      if (await at() === 'its button') await page.keyboard.press('Tab');
      await eventually(async () => expect(await at()).toBe('in it'));
      await page.keyboard.press('Escape');
      await eventually(async () => expect([await isOpen(), await at()]).toEqual([false, 'its button']));
      quiet();
    });
  }

  for (const what of ['a tooltip', 'a card that opens on hover']) {
    test(`${what} closes before the dialog it is in`, async () => {
      const it = OPEN[what];
      if (!it) throw new Error(`no ${what}`);
      await mount(`<pm-dialog id="around" heading="Share">${it.html}</pm-dialog>`);
      const asked = () => page.evaluate(() => document.querySelector('pm-dialog')?.dataset['asked']);
      await page.evaluate(() => {
        const dialog = document.querySelector('pm-dialog');
        dialog?.addEventListener('pm-request-close', (e) => { dialog.dataset['asked'] = e.detail.reason; });
        dialog?.show();
      });
      await opened(it);
      await page.keyboard.press('Escape');
      await closed(it.open);
      expect(await asked()).toBeUndefined();
      await page.keyboard.press('Escape');
      expect(await asked()).toBe('escape');
      quiet();
    });
  }
});

describe('on a phone in native mode', () => {
  beforeEach(async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.evaluate(() => document.documentElement.setAttribute('mobile', ''));
  });
  afterAll(() => page.setViewportSize({ width: 1000, height: 800 }));

  type Point = [x: number, y: number];
  /** A finger goes down, moves to each point and lifts; a function in between runs while it is down. Only Chromium takes real touches that move. */
  const finger = async (from: Point, ...to: (Point | (() => Promise<void>))[]) => {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: Point) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1] }] : [] });
    await touch('touchStart', from);
    let [x, y] = from;
    for (const next of to) {
      if (typeof next === 'function') { await next(); continue; }
      const [toX, toY] = next;
      const steps = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / 15));
      for (let i = 1; i <= steps; i++) await touch('touchMove', [x + ((toX - x) * i) / steps, y + ((toY - y) * i) / steps]);
      [x, y] = [toX, toY];
    }
    await touch('touchEnd');
    await cdp.detach();
  };

  /** What lies on the page under the dimmed part: a button and a link, which note every press they get. */
  const PAGE = '<button id="under" style="block-size: 12rem">Delete account</button><a id="link" href="#gone" style="display: block; block-size: 6rem">Leave</a>';
  const BUTTON: Point = [195, 180];
  const LINK: Point = [195, 340];
  const LONG = '<div style="block-size: 200rem"></div>';
  const watch = () => page.evaluate(() => {
    const pressed: string[] = [];
    Object.assign(window, { pressed });
    for (const id of ['under', 'link']) for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click']) document.getElementById(id)?.addEventListener(type, () => pressed.push(`${id} ${type}`));
  });
  /** What the page noticed, where it went and how far it scrolled: nothing, nowhere and not at all. */
  const reached = () => page.evaluate(() => [...(window as unknown as { pressed: string[] }).pressed.splice(0), location.hash, scrollY + (document.querySelector('main main')?.scrollTop ?? 0)].filter(Boolean));
  const isOpen = (sheet: string) => page.locator(sheet).evaluate((el) => el.matches(':popover-open'));
  const opened = async (opener: string, sheet: string, by?: 'right button') => {
    if (by) await page.locator(opener).click({ button: 'right' }); else await tap(page.locator(opener).first());
    await eventually(async () => expect(await isOpen(sheet)).toBe(true));
    expect(await page.locator(sheet).evaluate((el) => el.hasAttribute('data-sheet'))).toBe(true);
    // Nobody presses again before the sheet is drawn.
    await rendering(page, 2);
  };
  const closed = (sheet: string) => eventually(async () => expect(await isOpen(sheet)).toBe(false));

  const MANUAL = 'a popover that only the app closes';
  const tree = [{ value: 'a', label: 'Asia', children: [{ value: 'j', label: 'Japan' }] }, { value: 'e', label: 'Europe' }];
  /** Everything that opens as a sheet: its markup, what opens it, the sheet, and what goes into its properties. */
  const SHEETS: Record<string, { html: string; opener?: string; by?: 'right button'; sheet?: string; set?: Record<string, unknown> }> = {
    'a menu': { html: '<pm-button id="opener" popovertarget="sheet">Actions</pm-button><pm-menu id="sheet"><button role="menuitem">Copy</button></pm-menu>' },
    'a context menu': { html: '<pm-context-menu menu="sheet"><button id="opener">Photo</button></pm-context-menu><pm-menu id="sheet"><button role="menuitem">Copy</button></pm-menu>', by: 'right button' },
    'a popover': { html: '<button id="opener" popovertarget="sheet">Filter</button><pm-popover id="sheet"><button>Apply</button></pm-popover>' },
    [MANUAL]: { html: '<button id="opener" popovertarget="sheet">Filter</button><pm-popover id="sheet" popover="manual"><button>Apply</button></pm-popover>' },
    'the notifications': { html: '<pm-notification-center id="box"></pm-notification-center>', opener: '#box button', sheet: '#box .pm-notify', set: { notifications: [{ id: '1', title: 'Paid' }] } },
    'a select': { html: '<pm-select id="box" label="Size"><option>12</option><option>14</option></pm-select>', opener: '#box [role="combobox"]', sheet: '#box .pm-listbox-popup' },
    'the countries of a phone number': { html: '<pm-phone-input id="box" label="Phone"></pm-phone-input>', opener: '#box button', sheet: '#box .pm-listbox-popup' },
    'a tree select': { html: '<pm-tree-select id="box" label="Place"></pm-tree-select>', opener: '#box button', sheet: '#box .pm-listbox-popup', set: { options: tree } },
    'a cascader': { html: '<pm-cascader id="box" label="Place"></pm-cascader>', opener: '#box button', sheet: '#box .pm-listbox-popup', set: { options: tree } },
    'a date picker': { html: '<pm-date-picker id="box" label="Day"></pm-date-picker>', opener: '#box .pm-input-group button', sheet: '#box .popup' },
    'a time picker': { html: '<pm-time-picker id="box" label="At"></pm-time-picker>', opener: '#box .pm-input-group button', sheet: '#box .popup' },
    'a colour picker': { html: '<pm-color-picker id="box" label="Ink"></pm-color-picker>', opener: '#box .pm-input-group button', sheet: '#box .popup' },
    'the rest of a tab bar': { html: `<pm-nav id="box" label="App" max-tabs="3">${['Home', 'Orders', 'Stock', 'Team', 'Help'].map((l) => `<pm-nav-item href="#${l}">${l}</pm-nav-item>`).join('')}</pm-nav>`, opener: '#box [popovertarget="more"]', sheet: '#box #more' },
    'the pages under a tab': { html: '<pm-nav label="App"><pm-nav-item href="#home">Home</pm-nav-item><pm-nav-item id="box" label="Orders">Orders<pm-nav-item href="#open">Open</pm-nav-item></pm-nav-item></pm-nav>', opener: '#box [popovertarget="children"]', sheet: '#box #children' },
  };

  for (const [what, { html, opener = '#opener', by, sheet = '#sheet', set }] of Object.entries(SHEETS)) {
    test(`a press beside ${what} closes it and does nothing else, and the page behind it does not scroll`, async () => {
      await mount(`${PAGE}${html}${LONG}`);
      if (set) { await page.locator('#box').evaluate((el, set) => { Object.assign(el, set); }, set); await updated(page); }
      await watch();
      const focus = () => page.evaluate(() => document.activeElement?.localName);
      for (const [press, at] of [['tap', BUTTON], ['click', LINK]] as const) {
        await opened(opener, sheet, by);
        if (press === 'tap') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
        await closed(sheet);
        expect(await reached(), press).toEqual([]);
        // The focus goes back to what opened it, not to the page.
        expect(await focus(), press).not.toBe('body');
      }
      await opened(opener, sheet, by);
      await page.mouse.move(...BUTTON);
      await page.mouse.wheel(0, 300);
      if (BROWSER === 'chromium') await finger(LINK, [195, 60]);
      expect(await reached()).toEqual([]);
      expect(await isOpen(sheet)).toBe(true);
      if (what === MANUAL) await page.evaluate(() => document.getElementById('sheet')?.hidePopover()); else await page.keyboard.press('Escape');
      await closed(sheet);
      await rendering(page, 2);
      // With the sheet gone the page takes presses again.
      await page.mouse.click(...BUTTON);
      expect(await reached()).toEqual(['under pointerdown', 'under mousedown', 'under click']);
      quiet();
    });
  }

  test('the drawer of an app: a press beside it closes it and does nothing else, and the page behind it does not scroll', async () => {
    await mount(`<pm-app mobile-nav="drawer"><aside class="pm-app-side" aria-label="Shop"><pm-nav label="Shop"><pm-nav-item href="#home">Home</pm-nav-item></pm-nav></aside>
      <div class="pm-app-main"><pm-app-bar nav-toggle></pm-app-bar><main class="pm-app-content">${PAGE.replaceAll('style="', 'style="inline-size: 100%; ')}${LONG}</main></div></pm-app>`);
    await watch();
    const drawer = '.pm-app-side';
    const open = async () => {
      await tap(page.locator('pm-app-bar [part="nav-toggle"]'));
      await eventually(async () => expect(await isOpen(drawer)).toBe(true));
      await arrived(page.locator(drawer));
    };
    // At the end of the line, where the drawer does not reach.
    const [button, link] = await page.evaluate(() => ['under', 'link'].map((id) => { const r = document.getElementById(id)!.getBoundingClientRect(); return [r.right - 12, r.top + r.height / 2] as [number, number]; }));
    if (!button || !link) throw new Error('nothing under the drawer');
    for (const press of [() => page.touchscreen.tap(...link), () => page.mouse.click(...button)]) {
      await open();
      await press();
      await closed(drawer);
      expect(await reached()).toEqual([]);
    }
    await open();
    await page.mouse.move(...button);
    await page.mouse.wheel(0, 300);
    if (BROWSER === 'chromium') await finger(link, [link[0], 60]);
    expect(await reached()).toEqual([]);
    expect(await isOpen(drawer)).toBe(true);
    await page.keyboard.press('Escape');
    await closed(drawer);
    await rendering(page, 2);
    await page.mouse.click(...button);
    expect(await reached()).toEqual(['under pointerdown', 'under mousedown', 'under click']);
    quiet();
  });

  // Only Chromium takes real touches that move.
  if (BROWSER !== 'chromium') return;
  const boxOf = async (part: Locator) => {
    const box = await part.boundingBox();
    if (!box) throw new Error('it is not shown');
    return box;
  };
  /** What is in a sheet and follows the finger itself: the part the finger goes down in, and how far it followed. */
  const FOLLOWS: Record<string, { html: string; part: string; followed: () => Promise<number>; first?: () => Promise<void> }> = {
    'a signature': {
      html: '<pm-signature label="Signature"></pm-signature>', part: 'pm-signature canvas',
      // The strokes are there once the finger lifts: while it draws, the ink on the pad says how far.
      followed: () => page.evaluate(() => {
        const pad = document.querySelector('pm-signature')?.shadowRoot?.querySelector('canvas');
        const px = pad?.getContext('2d')?.getImageData(0, 0, pad.width, pad.height).data ?? [];
        const rows = new Set<number>();
        for (let i = 3; i < px.length; i += 4) if (px[i]) rows.add(Math.floor(i / 4 / (pad?.width ?? 1)));
        return rows.size / devicePixelRatio;
      }),
    },
    'the area of a colour picker': {
      html: '<pm-color-picker label="Ink" inline value="#3366cc"></pm-color-picker>', part: 'pm-color-picker .pm-color-area',
      followed: async () => (await boxOf(page.locator('pm-color-picker .pm-color-area-thumb'))).y - (await boxOf(page.locator('pm-color-picker .pm-color-area'))).y,
    },
    'a picture that is cropped': {
      html: '<pm-file-upload label="Photo" crop="1"></pm-file-upload>', part: 'pm-file-upload .pm-crop-frame',
      first: async () => {
        await page.evaluate(async () => {
          // Taller than the frame: it starts in the middle, and there is more of it to pull down.
          const picture = Object.assign(document.createElement('canvas'), { width: 300, height: 1500 });
          picture.getContext('2d')?.fillRect(0, 0, 300, 1500);
          const blob = await new Promise<Blob | null>((done) => picture.toBlob(done));
          if (blob) document.querySelector('pm-file-upload')?.addFiles([new File([blob], 'me.png', { type: 'image/png' })]);
        });
        await page.locator('pm-file-upload dialog.pm-crop').waitFor();
        await arrived(page.locator('pm-file-upload dialog.pm-crop'));
        cropped = (await boxOf(page.locator('pm-file-upload .pm-crop-img'))).y;
      },
      followed: async () => (await boxOf(page.locator('pm-file-upload .pm-crop-img'))).y - cropped,
    },
  };
  let cropped = 0;
  for (const [what, { html, part, followed, first }] of Object.entries(FOLLOWS)) for (const around of ['pm-dialog', 'pm-drawer'] as const) {
    test(`${what} in a ${around}: a finger that moves down in it does not drag the sheet`, async () => {
      await mount(`<${around} id="sheet" heading="Edit" ${around === 'pm-drawer' ? 'placement="bottom"' : ''}>${html}</${around}>`);
      await page.evaluate((around) => { document.querySelector(around)?.show(); }, around);
      const dialog = page.locator('#sheet dialog').first();
      await arrived(dialog);
      await first?.();
      const top = async () => Math.round((await boxOf(dialog)).y);
      const before = await top();
      const { x, y, width, height } = await boxOf(page.locator(part));
      const way = height - 24;
      await finger([x + width / 2, y + 12], [x + width / 2 + 10, y + 12 + way], async () => {
        expect(await top()).toBe(before);
        expect(await followed()).toBeGreaterThan(way * 0.8);
      });
      await rendering(page, 2);
      expect(await dialog.evaluate((el: HTMLDialogElement) => el.open)).toBe(true);
      quiet();
    });
  }

  const LINES = '<p style="margin: 0; block-size: 60rem">A long text</p>';
  /** Everything below the heading: where the content of a dialog scrolls. */
  const scrolled = () => page.evaluate(() => { const body = document.querySelector('pm-dialog')?.shadowRoot?.querySelector('[part="body"]'); return Math.round(body?.scrollTop ?? -1); });
  for (const [where, at] of [['its handle', 8], ['its heading', 50], ['its text', 160]] as const) {
    test(`a finger on ${where} swipes a dialog down to close it`, async () => {
      await mount(`<pm-dialog id="sheet" heading="Edit">${LINES}</pm-dialog>`);
      await page.evaluate(() => { document.querySelector('pm-dialog')?.show(); });
      const dialog = page.locator('#sheet dialog');
      await arrived(dialog);
      const { x, y, width, height } = await boxOf(dialog);
      const middle = x + width / 2;
      // It goes along with the finger, and leaves when that lifts far enough down.
      await finger([middle, y + at], [middle, y + at + 60], async () => expect((await boxOf(dialog)).y).toBeWithin(y + 40, y + 61), [middle, y + height - 10]);
      await eventually(async () => expect(await dialog.evaluate((el: HTMLDialogElement) => el.open)).toBe(false));
      quiet();
    });
  }

  test('a finger scrolls the text of a dialog, and drags the dialog only from the top of it', async () => {
    await mount(`<pm-dialog id="sheet" heading="Edit">${LINES}</pm-dialog>`);
    await page.evaluate(() => { document.querySelector('pm-dialog')?.show(); });
    const dialog = page.locator('#sheet dialog');
    await arrived(dialog);
    const { x, y, width, height } = await boxOf(dialog);
    const middle = x + width / 2;
    await finger([middle, y + height - 40], [middle, y + 120]);
    const down = await scrolled();
    expect(down).toBeGreaterThan(100);
    await finger([middle, y + 120], [middle, y + 200]);
    await rendering(page, 2);
    expect(await scrolled()).toBeLessThan(down);
    expect(await dialog.evaluate((el: HTMLDialogElement) => el.open)).toBe(true);
    quiet();
  });

  test("the area in the colour picker's own sheet does not drag it, and its handle does", async () => {
    await mount('<pm-color-picker id="box" label="Ink" value="#3366cc"></pm-color-picker>');
    const sheet = '#box .popup';
    await opened('#box .pm-input-group button', sheet);
    await arrived(page.locator(sheet));
    const box = await boxOf(page.locator(sheet));
    const { x, y, width, height } = await boxOf(page.locator('#box .pm-color-area'));
    await finger([x + width / 2, y + 12], [x + width / 2, y + height - 12], async () => {
      expect((await boxOf(page.locator(sheet))).y).toBe(box.y);
      expect(await page.evaluate(() => document.querySelector('pm-color-picker')?.value)).not.toBe('#3366cc');
    });
    await finger([box.x + box.width / 2, box.y + 10], [box.x + box.width / 2, box.y + box.height - 20]);
    await closed(sheet);
    quiet();
  });
});

describe('in forced colours, where fills and shadows are taken away', () => {
  // Safari has none.
  if (BROWSER === 'webkit') return;
  const ITEMS = ['Rename', 'Duplicate', 'Delete'].map((l) => `<button role="menuitem">${l}</button>`).join('');
  /** Everything that lists what Enter would run: what opens it, and the keys that go to an item and away from it. */
  const LISTS: Record<string, { html: string; open?: string; with?: string; keys?: [there: string, back: string]; set?: Record<string, unknown> }> = {
    'a menu': { html: `<button id="opener" popovertarget="list">Actions</button><pm-menu id="list">${ITEMS}</pm-menu>` },
    'a menubar': { html: `<pm-menubar label="Document"><button id="opener" popovertarget="list">File</button></pm-menubar><pm-menu id="list">${ITEMS}</pm-menu>`, with: 'ArrowDown' },
    'a context menu': { html: `<pm-context-menu menu="list"><button id="opener">Photo</button></pm-context-menu><pm-menu id="list">${ITEMS}</pm-menu>`, with: 'Shift+F10' },
    'a mega menu': { html: '<button id="opener" popovertarget="list">Products</button><pm-popover id="list" class="pm-mega"><div class="pm-mega-group"><a href="#1">Buttons</a><a href="#2">Fields</a><a href="#3">Tables</a></div></pm-popover>', keys: ['Tab', 'Shift+Tab'] },
    "a column's menu": { html: '<pm-data-table id="box" label="Orders" column-menu></pm-data-table>', open: '#box .pm-dt-colmenu', set: { columns: [{ key: 'id', label: 'Order', sortable: true }], rows: [{ id: 1 }] } },
    // Firefox draws the list of a select outside the page.
    ...(BROWSER === 'chromium' ? { 'a select': { html: '<pm-select id="box" label="Size"><option>12</option><option>14</option><option>16</option></pm-select>', open: '#box select', with: 'Space' } } : {}),
  };
  for (const [what, { html, open = '#opener', with: key = 'Enter', keys: [there, back] = ['ArrowDown', 'ArrowUp'], set }] of Object.entries(LISTS)) {
    test(`${what} shows the item the keyboard is on`, async () => {
      // A computer with a mouse: with a touch screen the items have the ring anyway.
      const context = await browser.newContext({ viewport: { width: 1000, height: 800 }, forcedColors: 'active', reducedMotion: 'reduce' });
      try {
        const page = await context.newPage();
        await page.goto(url);
        await page.waitForFunction(() => !!customElements.get('pm-menu') && !!customElements.get('pm-data-table'));
        expect(await page.evaluate(() => [matchMedia('(forced-colors: active)').matches, matchMedia('(hover: hover)').matches])).toEqual([true, true]);
        await page.evaluate(([markup, set]) => {
          const stage = document.getElementById('stage');
          if (stage) stage.innerHTML = markup;
          Object.assign(document.getElementById('box') ?? {}, set);
        }, [html, set ?? {}] as const);
        await updated(page);
        await page.locator(open).first().focus();
        await page.keyboard.press(key);
        // The list has faded in: the two pictures differ by nothing but the focus.
        await rendering(page, 2);
        await settle(page);
        await page.keyboard.press(there);
        await rendering(page, 2);
        const item = await page.evaluateHandle(() => {
          let el = document.activeElement;
          while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
          return el;
        });
        const { x, y, width, height } = await item.evaluate((el) => el?.getBoundingClientRect().toJSON() as DOMRect);
        const picture = () => page.screenshot({ clip: { x, y, width, height }, animations: 'disabled' });
        const on = await picture();
        await page.keyboard.press(back);
        await rendering(page, 2);
        expect(await item.evaluate((el) => !!el?.matches(':focus'))).toBe(false);
        expect(on.equals(await picture())).toBe(false);
      } finally { await context.close(); }
      quiet();
    });
  }
});

describe('a message that goes', () => {
  type Messages = { Prismora: typeof import('@prismora/elements'); did: string[]; focusOn: () => string };
  const did = () => page.evaluate(() => (window as unknown as Messages).did);
  const focusOn = () => page.evaluate(() => (window as unknown as Messages).focusOn());
  const undo = () => page.locator('.pm-toast-action');
  const gone = (text: string) => page.locator('.pm-toast', { hasText: text }).waitFor({ state: 'detached' });
  /** A page with a table and a button, and messages: these ones, and then one with an action, which notes where the focus is. */
  async function messages(...others: import('@prismora/elements').ToastOptions[]): Promise<void> {
    await mount(`<pm-data-table selectable columns='[{"key":"name","label":"Name"}]' rows='[{"id":1,"name":"Ada"},{"id":2,"name":"Bob"}]'></pm-data-table><button id="delete">Delete</button>`);
    await page.evaluate((others) => {
      const did: string[] = [];
      const focusOn = () => {
        let el = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        return !el || el === document.body ? 'nothing' : el.id || el.ariaLabel || el.textContent?.trim() || el.localName;
      };
      Object.assign(window, { did, focusOn });
      const { toast } = (window as unknown as Messages).Prismora;
      for (const other of others) toast(other);
      toast({ title: 'Deleted', action: { label: 'Undo', onClick: () => { did.push(focusOn()); } } });
    }, others);
  }

  test('gives the focus back to where it was, before its action runs, and that runs once', async () => {
    const row = () => page.locator('pm-data-table tbody [type="checkbox"]').nth(1);
    for (const from of [() => page.locator('#delete'), row]) {
      await messages();
      await from().click();
      const at = await focusOn();
      expect(at).not.toBe('nothing');
      await undo().click();
      expect(await did()).toEqual([at]);
      await gone('Deleted');
      expect(await focusOn()).toBe(at);
    }
    await messages();
    await undo().evaluate((button: HTMLElement) => { button.click(); button.click(); });
    expect(await did()).toHaveLength(1);
    // Nothing had it, so nothing gets it: a field would bring up the keyboard of a phone.
    expect(await focusOn()).toBe('nothing');
    quiet();
  });

  test('gives it back to a list that had it for the moment, and leaves a button that is switched off as it was', async () => {
    await messages();
    await page.evaluate(() => {
      const list = Object.assign(document.createElement('div'), { id: 'list', tabIndex: -1, textContent: 'Three rows' });
      // As `keepFocus` leaves it: the list has the focus until the person goes on.
      list.addEventListener('blur', () => list.removeAttribute('tabindex'), { once: true });
      document.body.append(list);
      list.focus();
    });
    await undo().click();
    expect(await did()).toEqual(['list']);
    await gone('Deleted');
    expect(await focusOn()).toBe('list');
    await page.locator('#delete').focus();
    expect(await page.locator('#list').getAttribute('tabindex')).toBeNull();

    await messages();
    await page.locator('#delete').focus();
    await undo().focus();
    await page.locator('#delete').evaluate((button) => { button.toggleAttribute('disabled', true); });
    await undo().click();
    await gone('Deleted');
    expect(await page.locator('#delete').getAttribute('tabindex')).toBeNull();
    quiet();
  });

  test('leaves the others their time after a press, and hands the focus on to them with the keyboard', async () => {
    await messages({ title: 'Saved', duration: 600 });
    await page.locator('#delete').click();
    await page.locator('.pm-toast', { hasText: 'Saved' }).hover();
    await undo().click();
    await page.mouse.move(0, 0);
    await gone('Deleted');
    expect(await focusOn()).toBe('delete');
    await gone('Saved');

    await messages({ title: 'Saved', duration: 0 });
    await page.locator('#delete').focus();
    for (let i = 0; i < 6 && await focusOn() !== 'Undo'; i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await gone('Deleted');
    expect(await focusOn()).toBe('Close');
    await page.keyboard.press('Enter');
    await gone('Saved');
    expect(await focusOn()).toBe('delete');
    quiet();
  });
});

describe('a list of choices under the mouse', () => {
  const options = '[{"value":"a","label":"One"},{"value":"b","label":"Two"},{"value":"c","label":"Three"}]';
  for (const [what, html, opener] of [
    ['a combobox', '<pm-combobox label="L"><option value="a">One</option><option value="b">Two</option><option value="c">Three</option></pm-combobox>', 'input[role="combobox"]'],
    ['a cascader', `<pm-cascader label="L" options='${options}'></pm-cascader>`, 'button'],
    ['a tree select', `<pm-tree-select label="L" options='${options}'></pm-tree-select>`, 'button'],
    ['a transfer', `<pm-transfer options='${options}'></pm-transfer>`, ''],
    ['the hours of a time picker', '<pm-time-picker label="L" value="03:30"></pm-time-picker>', 'button'],
  ] as const) test(`${what}: the row under the mouse is seen to be, and no other`, async () => {
    const touch = page;
    // A page with touch says that nothing hovers.
    page = await (await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' })).newPage();
    try {
      await page.goto(url);
      await page.waitForFunction(() => !!customElements.get('pm-time-picker') && !!customElements.get('pm-combobox'));
      await mount(html);
      if (opener) await page.locator(`#stage ${opener}`).first().click();
      const rows = page.locator('#stage .pm-option[aria-selected="false"]').filter({ visible: true });
      await rows.nth(1).hover({ timeout: 5_000 });
      const filled = () => rows.evaluateAll((all) => all.flatMap((e, i) => /^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(e).backgroundColor) ? [] : [i]));
      await eventually(async () => expect(await filled()).toEqual([1]));
    } finally {
      await page.context().close();
      page = touch;
    }
  });
});
