/**
 * What opens over the page, from the first key to the first focus, in a real browser (standalone build + prismora.css):
 * what an app opens on Enter or Space stays open, whichever element the key was pressed in, and the focus goes to what
 * asks for it with `autofocus`. Real keys, in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { eventually, launch, serve, updated } from './serve';

setDefaultTimeout(120_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
let url = '';
const errors: string[] = [];

/** Write markup into the page and wait until every element in it has drawn. */
async function mount(html: string): Promise<void> {
  await page.locator('#stage').evaluate((stage, html) => { stage.innerHTML = html; }, html);
  await updated(page);
}

/** What a page of the first part keeps. `install` makes it. */
interface Keys {
  /** Write the markup into the page. */
  mount(html: string): Promise<void>;
  /** One place of each kind that takes the focus, by number, and what each is called. */
  stops(): string[];
  focus(stop: number): boolean;
  /** Where the keys go now: what has the focus and what is open or chosen there. */
  state(): string;
  /** From here on the app opens its dialog with the first event it hears. */
  arm(): void;
  /** What became of that: the event that it was opened with, and what went wrong. */
  result(): { by: string; wrong: string[] };
}
declare global { interface Window { keys: Keys } }

function install(): void {
  const all = (root: ParentNode = document): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const deep = () => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; return el; };
  const hostOf = (el: Element) => { const root = el.getRootNode(); return root instanceof ShadowRoot ? root.host : undefined; };
  const inForm = (el: Element): boolean => { const host = hostOf(el); return !!el.closest('form') || (!!host && inForm(host)); };
  const name = (el: Element) => `${inForm(el) ? 'in a form: ' : ''}${hostOf(el) ? `${hostOf(el)?.localName} >> ` : ''}${el.localName}${[...el.classList].slice(0, 2).map((c) => `.${c}`).join('')}${['type', 'role', 'aria-haspopup'].map((a) => (el.hasAttribute(a) ? `[${a}=${el.getAttribute(a)}]` : '')).join('')}`;
  const stage = document.getElementById('stage') ?? document.body;
  let stops: HTMLElement[] = [];
  let armed = false;
  let by = '';
  let wrong: string[] = [];
  let down: KeyboardEvent | undefined;
  const opened = document.createElement('pm-dialog');
  opened.heading = 'Opened by the app';
  opened.append('Something to read');
  opened.addEventListener('pm-request-close', () => { if (by) wrong.push('the rest of the key press closed what it had opened'); });

  window.addEventListener('keydown', (e) => { down = e; setTimeout(() => { down = undefined; }); }, true);
  const hear = (e: Event) => {
    if (!armed || by || e.composedPath().includes(opened)) return;
    by = e.type;
    const during = down;
    const at = during?.composedPath()[0];
    // In a text the key goes on to the form, and the wizard around it.
    if (during && e.type.startsWith('pm-') && at instanceof HTMLElement && !at.matches('input, textarea, [contenteditable]')) {
      const key = during.key;
      setTimeout(() => { if (!during.defaultPrevented) wrong.push(`${key} fires ${e.type}, and the browser is not told that it was used`); });
    }
    opened.show();
  };
  // Every event of the elements goes through here: the manifest names them, and a new one is heard too.
  const dispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (e: Event) {
    const heard = e.type.startsWith('pm-') && this instanceof Element && !this.contains(opened);
    const answer = dispatch.call(this, e);
    if (heard && this !== opened) hear(e);
    return answer;
  };
  for (const type of ['click', 'submit']) addEventListener(type, (e) => { if (!e.composedPath().includes(opened)) { e.preventDefault(); hear(e); } });

  window.keys = {
    async mount(html) {
      armed = false; by = ''; wrong = []; stops = [];
      opened.remove();
      opened.open = false;
      const tpl = document.createElement('template');
      tpl.innerHTML = html;
      stage.replaceChildren(tpl.content);
      document.body.append(opened);
      for (let round = 0; round < 2; round++) {
        await Promise.all(all().map((el) => ('updateComplete' in el ? el.updateComplete : undefined)));
        await new Promise((frame) => requestAnimationFrame(frame));
      }
    },
    stops() {
      const seen = new Set<string>();
      stops = all(stage).filter((el): el is HTMLElement => {
        if (!(el instanceof HTMLElement) || el.tabIndex < 0 || el.shadowRoot || el.matches(':disabled, [aria-disabled="true"], iframe') || !el.checkVisibility({ visibilityProperty: true })) return false;
        const kind = name(el);
        return !seen.has(kind) && !!seen.add(kind);
      });
      return stops.map(name);
    },
    focus(stop) { stops[stop]?.focus(); return deep() === stops[stop]; },
    state() {
      const at = deep();
      const open = all(stage).filter((el) => el.matches(':popover-open, dialog[open], [aria-expanded="true"]')).length;
      return [at ? all().indexOf(at) : '', at?.getAttribute('aria-activedescendant'), open].join(' ');
    },
    arm() { armed = true; },
    result() { return { by, wrong: [...wrong, ...(by && !opened.open && !wrong.length ? ['it is closed'] : [])] }; },
  };
}

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  url = `http://localhost:${server.port}/tests/fixtures/workflows.html`;
  browser = await launch();
  page = await (await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

beforeEach(async () => {
  await page.goto('about:blank');
  errors.length = 0;
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-dialog') && !!customElements.get('pm-kanban'));
});

describe('what an app opens on Enter or Space stays open', () => {
  /** The keys up to the one that the app answers. The first ones open a list, or go to a row. */
  const PRESSES = [['Enter'], ['Space'], ['ArrowDown', 'Enter'], ['ArrowDown', 'Space'], ['Enter', 'Enter']];
  /** What a demo of the docs does not show. */
  const MORE: Record<string, string> = {
    'pm-data-table': `<pm-data-table label="Orders" row-clickable selectable columns='[{"key":"id","label":"Order","sortable":true}]' rows='[{"id":"A1"},{"id":"A2"}]'></pm-data-table>`,
    'pm-table': `<pm-table label="Orders" row-clickable columns='[{"key":"id","label":"Order","sortable":true}]' rows='[{"id":"A1"},{"id":"A2"}]'></pm-table>`,
    'pm-input': '<form><pm-input label="Name" value="Ada"></pm-input><button>Send</button></form>',
    'pm-image': '<pm-image src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="A map" width="80" height="60" preview></pm-image>',
  };
  const demos = CATALOG.filter((c) => !c.childOf).map(({ tag, demo }) => ({ tag, html: demo + (MORE[tag] ?? '') }));
  /** Elements that have been seen to fire something on a key, so that this test cannot come to look at nothing. */
  const answered = new Set<string>();

  test.each(demos)('$tag', async ({ tag, html }) => {
    await page.evaluate(install);
    const anew = () => page.evaluate((html) => window.keys.mount(html), html);
    await anew();
    const stops = await page.evaluate(() => window.keys.stops());
    const wrong: string[] = [];
    for (const [i, stop] of stops.entries()) for (const keys of PRESSES) {
      await anew();
      if (!await page.evaluate((i) => { window.keys.stops(); return window.keys.focus(i); }, i)) continue;
      const before = await page.evaluate(() => window.keys.state());
      for (const key of keys.slice(0, -1)) await page.keyboard.press(key);
      // A key that led nowhere: what follows was pressed there already.
      if (keys.length > 1 && await page.evaluate(() => new Promise((frame) => requestAnimationFrame(frame)).then(() => window.keys.state())) === before) continue;
      await page.evaluate(() => window.keys.arm());
      await page.keyboard.press(keys.at(-1) ?? '');
      const { by, wrong: what } = await page.evaluate(() => new Promise((frame) => requestAnimationFrame(frame)).then(() => window.keys.result()));
      if (by) answered.add(tag);
      wrong.push(...what.map((w) => `${stop}, ${keys.join(' ')} (${by}): ${w}`));
    }
    expect(wrong).toEqual([]);
    expect(errors.splice(0)).toEqual([]);
  });

  test('and the elements that answer a key were all asked', () => {
    expect(['pm-button', 'pm-calendar', 'pm-command', 'pm-data-table', 'pm-image', 'pm-input', 'pm-kanban', 'pm-menu', 'pm-table', 'pm-tree', 'pm-virtual-list'].filter((tag) => !answered.has(tag))).toEqual([]);
  });

  /** A page that opens its dialog with an event of `from`, and what became of the dialog. */
  const opens = (from: string, type: string, content = 'Something to read') => page.evaluate(([from = '', type = '', content = '']) => {
    const dialog = document.createElement('pm-dialog');
    dialog.id = 'answer';
    dialog.heading = 'Sent';
    dialog.innerHTML = content;
    document.body.append(dialog);
    // A dialog that closes is open until its exit has run: what counts is that nobody asked.
    dialog.addEventListener('pm-request-close', () => { dialog.id = 'asked-to-close'; });
    document.querySelector(from)?.addEventListener(type, (e) => {
      if (e instanceof KeyboardEvent && e.key !== 'Enter' && e.key !== ' ') return;
      dialog.show();
    });
  }, [from, type, content]);
  const open = () => page.evaluate(() => !!document.querySelector<HTMLElementTagNameMap['pm-dialog']>('#answer')?.open);
  /** The rest of a press comes within it. Some frames more, for a dialog that opens or an engine that tells of it late. */
  const stays = async () => { await updated(page); expect(await open()).toBe(true); };

  test.each([
    ['a date that was typed', '<pm-date-picker label="Day"></pm-date-picker>', '2026-12-24', 'pm-change'],
    ['a time that was typed', '<pm-time-picker label="Time"></pm-time-picker>', '10:30', 'pm-change'],
    ['a colour that was typed', '<pm-color-picker label="Colour"></pm-color-picker>', '#336699', 'pm-change'],
    ['a number that was typed', '<form><pm-number-input label="Seats"></pm-number-input><button>Send</button></form>', '4', 'pm-change'],
    ['a form that Enter sends', '<form><pm-input label="Name"></pm-input><pm-input label="Town"></pm-input><button>Send</button></form>', 'Ada', 'submit'],
    ["a form of the browser's own fields", '<form><input aria-label="Name"><button>Send</button></form>', 'Ada', 'submit'],
  ])('with %s', async (_, html, text, type) => {
    await mount(html);
    await opens('#stage', type);
    await page.locator('#stage').evaluate((stage) => stage.addEventListener('submit', (e) => e.preventDefault()));
    await page.locator('#stage input').first().focus();
    await page.keyboard.type(text);
    expect(await open()).toBe(false);
    await page.keyboard.press('Enter');
    await stays();
  });

  test.each(['Enter', 'Space'])("%s in a part of the app's own: no button of the dialog is pressed, no field typed in, and the next press counts", async (key) => {
    await mount('<div id="own" role="button" tabindex="0">Open</div>');
    await opens('#own', 'keydown', '<form><input id="field" autofocus><button id="send">Send</button></form>');
    await page.evaluate(() => {
      document.title = '';
      document.querySelector('#answer form')?.addEventListener('submit', (e) => { e.preventDefault(); document.title += 'sent'; });
    });
    await page.locator('#own').focus();
    await page.keyboard.press(key);
    await stays();
    expect([await page.locator('#field').inputValue(), await page.title()]).toEqual(['', '']);
    await page.locator('#send').focus();
    await page.keyboard.press(key);
    expect(await page.title()).toBe('sent');
  });

  test('held, it goes on to press nothing in what has opened', async () => {
    for (const key of ['Enter', 'Space']) {
      await page.goto(url);
      await page.waitForFunction(() => !!customElements.get('pm-dialog'));
      await mount('<div id="own" role="button" tabindex="0">Open</div>');
      await opens('#own', 'keydown');
      await page.locator('#own').focus();
      for (let i = 0; i < 4; i++) { await page.keyboard.down(key); await updated(page); }
      await page.keyboard.up(key);
      await stays();
    }
  });

  test('and what Enter closes stays closed: the button that has the focus again is not pressed', async () => {
    await mount('<button id="open">Rename</button><dialog><form><pm-input label="Name"></pm-input><button>Save</button></form></dialog>');
    const dialog = page.locator('#stage dialog').first();
    const isOpen = () => dialog.evaluate((el) => el.matches('[open]'));
    await page.evaluate(() => {
      const dialog = document.querySelector('dialog');
      document.getElementById('open')?.addEventListener('click', () => dialog?.showModal());
      dialog?.addEventListener('submit', (e) => { e.preventDefault(); dialog.close(); });
    });
    await page.locator('#open').focus();
    await page.keyboard.press('Enter');
    await dialog.locator('input').fill('Ada');
    await page.keyboard.press('Enter');
    await updated(page);
    expect(await isOpen()).toBe(false);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('open');
    // It is a new press that opens it again.
    await page.keyboard.press('Enter');
    expect(await isOpen()).toBe(true);
  });

  test('and a button beside the board, that the app gives the focus to, is not pressed either', async () => {
    await mount('<div id="own" role="button" tabindex="0">Next</div><pm-button id="beside">Delete</pm-button>');
    await page.evaluate(() => {
      const beside = document.getElementById('beside');
      document.getElementById('own')?.addEventListener('keydown', () => beside?.focus());
      beside?.addEventListener('click', () => { beside.textContent = 'Deleted'; });
    });
    for (const key of ['Enter', 'Space']) {
      await page.locator('#own').focus();
      await page.keyboard.press(key);
      expect([key, await page.locator('#beside').textContent()]).toEqual([key, 'Delete']);
    }
  });

  test('Space scrolls the page and Enter sends a form, where nothing else took them', async () => {
    await mount('<div style="block-size: 300vh">Long</div><form><input aria-label="Name"></form>');
    await page.locator('#stage form').evaluate((form) => form.addEventListener('submit', (e) => { e.preventDefault(); document.title = 'sent'; }));
    await page.locator('body').press('Space');
    await eventually(async () => expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100));
    await page.locator('#stage input').press('Enter');
    expect(await page.title()).toBe('sent');
  });
});

describe('the focus goes to what asks for it', () => {
  /** What has the focus, and the elements that it is drawn in: their ids, and the names of their parts. */
  const at = () => page.evaluate(() => {
    const names: string[] = [];
    for (let el = document.activeElement; el; el = el.shadowRoot?.activeElement ?? null) names.push(el.id, el.getAttribute('part') ?? '');
    return names.filter(Boolean);
  });
  const show = () => page.evaluate(() => (document.querySelector('pm-dialog') ?? document.querySelector('pm-drawer'))?.show());
  const goes = (to: string) => eventually(async () => expect(await at()).toContain(to));

  /** An element of the app's own with a field in its shadow root. */
  const define = () => page.evaluate(() => {
    const element = (delegatesFocus: boolean, inner: string) => class extends HTMLElement {
      constructor() { super(); this.attachShadow({ mode: 'open', delegatesFocus }).innerHTML = inner; }
    };
    customElements.define('app-field', element(true, '<input>'));
    customElements.define('app-form', element(false, '<p>Text</p><pm-input id="inside" label="Name" autofocus></pm-input>'));
  });
  const ASKS: [string, string, string?][] = [
    ['a field of the browser', '<input id="first"><input id="it" autofocus>'],
    ['pm-input', '<pm-input label="Name"></pm-input><pm-input id="it" label="Town" autofocus></pm-input>'],
    ['pm-select', '<pm-select id="it" label="Size" autofocus><option>1</option></pm-select>'],
    ['a button in the footer', '<pm-input label="Name"></pm-input><pm-button id="it" slot="footer" autofocus>Save</pm-button>'],
    ['a field in a card in a form', '<form><pm-card><div><textarea id="it" autofocus></textarea></div></pm-card></form>'],
    ["an app's element that hands the focus on", '<app-field id="it" autofocus></app-field>'],
    ["a field in the shadow root of an app's element", '<app-form></app-form>', 'inside'],
    ['the first one that can take it', '<input autofocus disabled><input autofocus hidden><div hidden><input autofocus></div><input id="it" autofocus>'],
  ];
  const LAYERS: Record<string, (content: string) => string> = {
    'pm-dialog': (content) => `<pm-dialog id="layer" heading="Edit">${content}</pm-dialog>`,
    'pm-drawer': (content) => `<pm-drawer id="layer" heading="Edit">${content}</pm-drawer>`,
    'pm-popover': (content) => `<pm-popover id="layer"><button>Close</button>${content.replace(' slot="footer"', '')}</pm-popover>`,
  };
  for (const [layer, markup] of Object.entries(LAYERS)) {
    test.each(ASKS)(`in ${layer}: %s`, async (_, content, to = 'it') => {
      await define();
      await mount(`<button id="open" ${layer === 'pm-popover' ? 'popovertarget' : 'commandfor'}="layer" command="--open">Open</button>${markup(content)}`);
      await page.locator('#open').focus();
      if (layer === 'pm-popover') await page.locator('#open').evaluate((el) => { if (el instanceof HTMLElement) el.click(); }); else await show();
      await goes(to);
      await page.keyboard.press('Escape');
      await goes('open');
      expect(errors.splice(0)).toEqual([]);
    });
  }

  test('without one it goes where it went: the close button of a dialog, the first item of a menu, the button of a popover', async () => {
    await mount('<pm-dialog id="layer" heading="Edit"><pm-input label="Name"></pm-input></pm-dialog>');
    await show();
    await goes('close');
    await mount('<button id="open" popovertarget="layer">Open</button><pm-menu id="layer"><button role="menuitem" id="one">One</button><button role="menuitem" id="two">Two</button></pm-menu>');
    await page.locator('#open').press('Enter');
    await goes('one');
    await mount('<button id="open" popovertarget="layer">Open</button><pm-popover id="layer"><pm-input label="Name"></pm-input></pm-popover>');
    await page.locator('#open').press('Enter');
    await updated(page);
    expect(await at()).toEqual(['open']);
  });

  test('a menu starts at the item that asks', async () => {
    await mount('<button id="open" popovertarget="layer">Open</button><pm-menu id="layer"><button role="menuitem" id="one">One</button><button role="menuitem" id="two" autofocus>Two</button></pm-menu>');
    await page.locator('#open').press('Enter');
    await goes('two');
  });

  test('a detail pane that covers the page', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    try {
      await mount('<pm-app id="app"><main class="pm-app-main"><button id="open">Open</button></main><aside class="pm-app-detail"><button>Back</button><pm-input id="it" label="Name" autofocus></pm-input></aside></pm-app>');
      await page.locator('#open').focus();
      await page.evaluate(() => { document.getElementById('app')?.setAttribute('detail-open', ''); });
      await goes('it');
    } finally { await page.setViewportSize({ width: 1000, height: 800 }); }
  });

  test('a field that the browser has yet to be told of gets it once it is there, unless the reader went on', async () => {
    const late = async (tag: string) => {
      await mount(`<pm-dialog id="layer" heading="Edit"><button id="other">Other</button><${tag} id="it" autofocus></${tag}></pm-dialog>`);
      await show();
      await goes('close');
    };
    const come = (tag: string) => page.evaluate((tag) => customElements.define(tag, class extends HTMLElement {
      connectedCallback() { this.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<input>'; }
    }), tag);
    await late('late-one');
    await come('late-one');
    await goes('it');
    await late('late-two');
    await page.locator('#other').focus();
    await come('late-two');
    await updated(page);
    expect(await at()).toEqual(['other']);
  });

  test('a dialog that is open from the start, and one whose handler of `pm-open` chooses for itself', async () => {
    await mount('<pm-dialog id="layer" heading="Edit" open><pm-input id="it" label="Name" autofocus></pm-input></pm-dialog>');
    await goes('it');
    await mount('<pm-dialog id="layer" heading="Edit"><pm-input id="it" label="Name" autofocus></pm-input><button id="mine">Mine</button></pm-dialog>');
    await page.evaluate(() => {
      const layer = document.querySelector('pm-dialog');
      layer?.addEventListener('pm-open', () => document.getElementById('mine')?.focus());
      layer?.show();
    });
    await updated(page);
    expect(await at()).toEqual(['mine']);
  });
});
