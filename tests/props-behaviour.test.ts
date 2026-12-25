/**
 * What the attributes a picture cannot show do. `props.test.ts` sets every attribute of every element and looks for
 * a difference; the ones in `props-unseen.ts` change what an element does when someone uses it (a key, a click, a
 * search, the next visit), so each of them has a check here that does that and looks at the result, and where it
 * is cheap also that leaving the attribute out gives the other result.
 *
 * One check per `pm-tag.attribute`, on the component's own preview page, with markup the check adds to it. A star
 * entry of the list (`*.label-key`) is every element of the manifest that has the attribute. The two tests at the
 * end keep the list and this file the same: an unseen attribute without a check fails, and so does a check for an
 * attribute the list no longer has. What another suite already tests is in ELSEWHERE, with the title of that test.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { MANIFEST } from '../packages/elements/src/manifest';
import { unseenKeys } from './props-unseen';
import { elementDefined, eventually, launch, serve } from './serve';
import { SITE_BUILD } from '../tools/browser';

setDefaultTimeout(90_000);

/** Tested by another suite: the file and the title of the test, which must still be there. */
const ELSEWHERE: Record<string, [file: string, title: string]> = {
  '*.name': ['props.test.ts', 'a form control is submitted under its name'],
  '*.mobile': ['props.test.ts', '`mobile="false"` keeps an element out of the phone patterns'],
  '*.keep-open': ['layers.test.ts', 'a dialog, a drawer and the palette close when the page stays and the address becomes that of another one, unless they have keep-open'],
  'pm-app.tablet-nav': ['app.test.ts', 'tablet-nav="sidebar" and "drawer" choose other navigation'],
  'pm-app.detail-open': ['app.test.ts', 'the detail pane is a third column and keeps focus where it was'],
  'pm-app.transition': ['transitions.test.ts', 'a page change moves by the transition of the app, unless it names its own; none changes it at once'],
  'pm-toaster.transition': ['transitions.test.ts', 'the transition of a toaster is that of every toast it shows, and the one a toast names wins'],
  'pm-block-editor.transition': ['components.test.ts', 'block editor: clean value, Markdown shortcuts, slash menu in its transition, marks, alignment, undo, reorder, JSON and Markdown, form'],
  'pm-composer.transition': ['components.test.ts', 'composer mentions: @ opens the people in its transition, keys choose, the name is written in, pm-send reports the ids'],
  'pm-file-upload.transition': ['components.test.ts', 'file upload crop: a picture opens in the crop dialog in its transition, keys and zoom move it, Apply adds the cropped picture'],
  'pm-carousel.autoplay': ['components.test.ts', 'carousel autoplay: moves on, Play / Pause with icons, stops on keyboard focus, Home / End, off with reduced motion'],
  'pm-carousel.paused': ['components.test.ts', 'carousel autoplay: moves on, Play / Pause with icons, stops on keyboard focus, Home / End, off with reduced motion'],
  'pm-carousel.pause-label': ['components.test.ts', 'carousel autoplay: moves on, Play / Pause with icons, stops on keyboard focus, Home / End, off with reduced motion'],
  'pm-carousel.play-label': ['components.test.ts', 'carousel autoplay: moves on, Play / Pause with icons, stops on keyboard focus, Home / End, off with reduced motion'],
};

type Setting = 'still' | 'moving' | 'phone';
type Run = (page: Page) => Promise<void>;
/** A check, and the setting it needs: `moving` is a browser that does not ask for reduced motion, `phone` a phone. */
type Check = Run | { on: Setting; run: Run };
const on = (setting: Setting, run: Run): Check => ({ on: setting, run });

/** An element with the properties a check reads or sets. */
type El = HTMLElement & { [key: string]: unknown };
type Seen = { id: string; at: number; detail: Record<string, unknown> | null };
type Probe = Window & { pmSeen?: Record<string, Seen[]>; pmCancel?: Record<string, boolean>; pmSent?: [string, string][]; pmCopied?: string; pmShared?: ShareData };

const pause = (page: Page, ms = 350) => page.waitForTimeout(ms);
const attrs = (all: Record<string, string>, drop?: string) => Object.entries(all).filter(([name]) => name !== drop).map(([name, value]) => `${name}="${value}"`).join(' ');
const digits = (text: string | null) => Number((text ?? '').replace(/\D/g, ''));

/** Put markup at the top of the page and wait until every element in it is registered and drawn. */
async function mount(page: Page, html: string): Promise<void> {
  await page.evaluate(async (html) => {
    document.getElementById('probe')?.remove();
    const box = Object.assign(document.createElement('div'), { id: 'probe' });
    box.style.cssText = 'padding: 16px';
    box.innerHTML = html;
    document.body.prepend(box);
    scrollTo(0, 0);
    const all = [...box.querySelectorAll('*')];
    await Promise.all([...new Set(all.map((el) => el.localName).filter((tag) => tag.startsWith('pm-')))].map((tag) => customElements.whenDefined(tag)));
    await Promise.all(all.map((el) => (el as Element & { updateComplete?: Promise<unknown> }).updateComplete));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }, html);
}

/** Record an event from now on (`cancel` also stops what it would do, such as following a link). */
const listen = (page: Page, event: string, cancel = false) => page.evaluate(({ event, cancel }) => {
  const w = window as Probe;
  w.pmSeen ??= {};
  w.pmSeen[event] = [];
  // Asked for again on the same page, it starts a new list: one listener per event.
  w.pmCancel ??= {};
  const listening = event in w.pmCancel;
  w.pmCancel[event] = cancel;
  if (listening) return;
  document.addEventListener(event, (e) => {
    if (w.pmCancel![event]) e.preventDefault();
    const detail = (e as CustomEvent).detail;
    // Elements and functions in a detail cannot leave the page: the rest can.
    const plain = detail == null ? null : JSON.parse(JSON.stringify(detail, (_key, value) => (value instanceof Node || typeof value === 'function' ? undefined : value)) ?? 'null');
    w.pmSeen![event]!.push({ id: (e.target as Element).id, at: performance.now(), detail: plain });
  }, true);
}, { event, cancel });
const seen = (page: Page, event: string): Promise<Seen[]> => page.evaluate((event) => (window as Probe).pmSeen?.[event] ?? [], event);
/** Wait until the event was seen `count` times. */
const heard = (page: Page, event: string, count = 1, timeout = 8000) => page.waitForFunction(({ event, count }) => ((window as Probe).pmSeen?.[event]?.length ?? 0) >= count, { event, count }, { timeout });

/** Answer every request to `/probe-api/…` with `data`; the addresses asked for are returned as they arrive. */
async function api(page: Page, data: unknown): Promise<string[]> {
  const calls: string[] = [];
  await page.route('**/probe-api/**', (route) => {
    const url = new URL(route.request().url());
    calls.push(url.pathname + url.search);
    return route.fulfill({ json: data });
  });
  return calls;
}
/** Wait until `calls` has `count` entries; false when it does not within `ms`. */
async function called(page: Page, calls: string[], count: number, ms = 5000): Promise<boolean> {
  for (let waited = 0; calls.length < count && waited < ms; waited += 50) await page.waitForTimeout(50);
  return calls.length >= count;
}

const stored = (page: Page, key: string) => page.evaluate((key) => localStorage.getItem(key), key);
const prop = <T>(page: Page, selector: string, name: string) => page.locator(selector).first().evaluate((el: El, name) => el[name], name) as Promise<T>;
const texts = (page: Page, selector: string) => page.locator(selector).allTextContents().then((all) => all.map((t) => t.trim()));

// What a server answers: the list is two levels down, and no field has the name an element looks for by itself.
const LIST = [
  { code: 'de', title2: 'Germany', area: 'Europe', note: 'Berlin', link: '#germany', more: true, glyph: 'folder', flag: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', capital: 'EU', kids: [{ code: 'de-by', title2: 'Bavaria' }] },
  { code: 'jp', title2: 'Japan', area: 'Asia', note: 'Tokyo', link: '#japan' },
];
const ANSWER = { data: { list: LIST }, meta: { count: 57 } };

/** A zoom view with something to zoom in it. */
const zoomView = (extra: string) => `<pm-zoom label="Plan" ${extra} style="inline-size: 300px"><div style="inline-size: 300px; block-size: 200px; background: linear-gradient(135deg, #ccc, #888)"></div></pm-zoom>`;

const SELECT = { src: '/probe-api/options', 'options-path': 'data.list', 'value-key': 'code', 'label-key': 'title2', 'group-key': 'area' };
async function select(page: Page, drop?: string) {
  const calls = await api(page, ANSWER);
  await mount(page, `<pm-select label="Country" ${attrs(SELECT, drop)}></pm-select>`);
  await pause(page);
  const read = await page.locator('#probe pm-select select').evaluate((el) => {
    const s = el as HTMLSelectElement;
    return { labels: [...s.options].map((o) => o.text.trim()), values: [...s.options].map((o) => o.value), groups: [...s.querySelectorAll('optgroup')].map((g) => g.label) };
  });
  return { calls, ...read };
}

const COMBOBOX = { src: '/probe-api/search?q={query}', 'options-path': 'data.list', 'value-key': 'code', 'label-key': 'title2', 'description-key': 'note', 'group-key': 'area', debounce: '0' };
const comboboxInput = (page: Page) => page.locator('#probe pm-combobox input[role="combobox"]');
const comboboxRead = async (page: Page) => ({
  labels: await texts(page, '#probe pm-combobox .pm-option-label'),
  hints: await texts(page, '#probe pm-combobox .pm-option-hint'),
  groups: await texts(page, '#probe pm-combobox .pm-listbox-group'),
  status: (await texts(page, '#probe pm-combobox .pm-listbox-empty')).join(' '),
});
async function combobox(page: Page, drop?: string, extra = '', query = 'ger') {
  const calls = await api(page, ANSWER);
  await mount(page, `<pm-combobox label="Country" ${attrs(COMBOBOX, drop)} ${extra}></pm-combobox>`);
  await comboboxInput(page).click();
  await comboboxInput(page).pressSequentially(query);
  await pause(page);
  return { calls, ...(await comboboxRead(page)) };
}
const PEOPLE = '<option value="an">Anna</option><option value="jo">Joanna</option><option value="bo">Bob</option>';
async function localCombobox(page: Page, extra: string, query: string) {
  await mount(page, `<pm-combobox label="Person" ${extra}>${PEOPLE}</pm-combobox>`);
  await comboboxInput(page).click();
  await comboboxInput(page).pressSequentially(query);
  await pause(page, 150);
  return comboboxRead(page);
}

const COMMAND = { src: '/probe-api/search?q={query}', 'items-path': 'data.list', 'value-key': 'code', 'label-key': 'title2', 'description-key': 'note', 'group-key': 'area', 'href-key': 'link', 'icon-key': 'glyph', 'image-key': 'flag', 'meta-key': 'capital', debounce: '0' };
const commandInput = (page: Page) => page.locator('#probe pm-command input[role="combobox"]');
const commandRead = async (page: Page) => ({
  labels: await texts(page, '#probe pm-command .pm-option-label'),
  descriptions: await texts(page, '#probe pm-command .pm-command-description'),
  icons: await page.locator('#probe pm-command .pm-command-icon pm-icon').evaluateAll((els) => els.map((e) => e.getAttribute('name'))),
  images: await page.locator('#probe pm-command img.pm-command-image').count(),
  metas: await texts(page, '#probe pm-command .pm-command-meta'),
  groups: await texts(page, '#probe pm-command .pm-listbox-group'),
  status: (await texts(page, '#probe pm-command .pm-listbox-empty')).join(' '),
});
/** A command palette, opened, with `query` typed. `all` are its server attributes ({} for a palette of its own items). */
async function command(page: Page, o: { all?: Record<string, string>; drop?: string; extra?: string; items?: string; query?: string } = {}) {
  const calls = await api(page, ANSWER);
  await listen(page, 'pm-select', true);
  await mount(page, `<pm-command label="Search" ${attrs(o.all ?? COMMAND, o.drop)} ${o.extra ?? ''}>${o.items ?? ''}</pm-command>`);
  await page.locator('#probe pm-command').evaluate((el: El) => (el.show as () => void)());
  await commandInput(page).click();
  if (o.query !== '') await commandInput(page).pressSequentially(o.query ?? 'ger');
  await pause(page);
  return { calls, ...(await commandRead(page)) };
}
/** Choose the first result and return what `pm-select` reported. */
async function chosen(page: Page): Promise<Record<string, unknown>> {
  await page.locator('#probe pm-command [role="option"]').first().click();
  await heard(page, 'pm-select');
  return (await seen(page, 'pm-select'))[0]!.detail!;
}

const TREE = { src: '/probe-api/children/{value}', 'children-path': 'data.list', 'label-key': 'title2', 'value-key': 'code', 'lazy-key': 'more', 'icon-key': 'glyph', 'children-key': 'kids' };
/** A tree whose one item loads its children when it is opened: what was asked for and what the tree built. */
async function tree(page: Page, drop?: string, item = '<pm-tree-item label="Root" value="root" lazy></pm-tree-item>') {
  const calls = await api(page, ANSWER);
  await listen(page, 'pm-load-error');
  await mount(page, `<pm-tree label="Files" ${attrs(TREE, drop)}>${item}</pm-tree>`);
  await page.locator('#probe pm-tree > pm-tree-item [part="toggle"]').first().click({ force: true });
  await pause(page);
  const children = await page.locator('#probe pm-tree > pm-tree-item').first().evaluate((root) => [...root.children].filter((c) => c.localName === 'pm-tree-item').map((c) => {
    const it = c as El;
    return { label: it.label as string, value: it.itemValue as string, lazy: it.lazy as boolean, icon: (it.icon as string | undefined) ?? null, kids: it.querySelectorAll('pm-tree-item').length };
  }));
  return { calls, children, failed: (await seen(page, 'pm-load-error')).length, expanded: await prop<boolean>(page, '#probe pm-tree > pm-tree-item', 'expanded') };
}

const COLUMNS = `columns='[{"key":"code","label":"Code","sortable":true},{"key":"title2","label":"Name","sortable":true}]'`;
const ROWS = `rows='[{"code":"de","title2":"Germany"},{"code":"jp","title2":"Japan"},{"code":"br","title2":"Brazil"}]'`;
async function table(page: Page, extra: string) {
  const calls = await api(page, ANSWER);
  await listen(page, 'pm-load-error');
  await mount(page, `<pm-data-table label="Countries" ${COLUMNS} ${extra}></pm-data-table>`);
  await pause(page);
  return { calls, cells: await texts(page, '#probe pm-data-table tbody td'), count: (await texts(page, '#probe pm-data-table .count')).join(' '), failed: (await seen(page, 'pm-load-error')).length };
}

/** Two typewriters that differ in one setting: how long after the first the second has typed its next phrase. */
async function typewriters(page: Page, words: string, first: string, second: string): Promise<number> {
  await listen(page, 'pm-change');
  await mount(page, `<p><pm-typewriter id="tw-a" words="${words}" ${first}></pm-typewriter></p><p><pm-typewriter id="tw-b" words="${words}" ${second}></pm-typewriter></p>`);
  await page.waitForFunction(() => ['tw-a', 'tw-b'].every((id) => (window as Probe).pmSeen?.['pm-change']?.some((e) => e.id === id)), undefined, { timeout: 15_000 });
  const all = await seen(page, 'pm-change');
  return all.find((e) => e.id === 'tw-b')!.at - all.find((e) => e.id === 'tw-a')!.at;
}

/** A form with one element in it, submitted by `press`: the entries it sent. */
async function submitted(page: Page, html: string, press: (page: Page) => Promise<void>): Promise<[string, string][]> {
  await mount(page, `<form id="probe-form">${html}</form>`);
  await page.evaluate(() => {
    const form = document.getElementById('probe-form') as HTMLFormElement;
    delete (window as Probe).pmSent;
    form.addEventListener('submit', (e) => { e.preventDefault(); (window as Probe).pmSent = [...new FormData(form)].map(([k, v]) => [k, String(v)]); });
  });
  await press(page);
  await pause(page, 100);
  return page.evaluate(() => (window as Probe).pmSent ?? []);
}

/** Draw one line across a signature pad and count the pixels it left. */
async function signed(page: Page, extra: string): Promise<number> {
  await mount(page, `<pm-signature label="Signature" ${extra} style="inline-size: 20rem"></pm-signature>`);
  const box = (await page.locator('#probe pm-signature canvas').boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await pause(page, 100);
  return page.locator('#probe pm-signature canvas').evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let inked = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 0) inked++;
    return inked;
  });
}

/** Pull a `pm-pull-refresh` down by `distance` pixels with a finger and let go. */
const pull = (page: Page, distance: number) => page.locator('#probe pm-pull-refresh').evaluate((el, distance) => {
  const touch = (type: string, y: number) => el.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { touches: type === 'touchend' ? [] : [{ clientX: 100, clientY: y }] }));
  touch('touchstart', 100);
  for (let y = 110; y <= 100 + distance; y += 10) touch('touchmove', y);
  touch('touchend', 0);
}, distance);

const OPTIONS_TREE = `options='[{"value":"docs","label":"Documents","children":[{"value":"invoices","label":"Invoices"},{"value":"contracts","label":"Contracts"}]},{"value":"media","label":"Media"}]'`;
const STEPS = `steps='[{"target":"#probe-target","title":"Probe title","text":"Probe step text"}]'`;

const CHECKS: Record<string, Check> = {
  // Server data (`remote.ts`): where it comes from and which fields are read.
  'pm-select.src': async (page) => {
    const got = await select(page);
    expect(got.calls).toEqual(['/probe-api/options']);
    expect(got.labels).toEqual(['Germany', 'Japan']);
    expect((await select(page, 'src')).labels).toEqual([]);
  },
  'pm-select.options-path': async (page) => {
    expect((await select(page)).labels).toEqual(['Germany', 'Japan']);
    expect((await select(page, 'options-path')).labels).toEqual(["Couldn't load options"]);
  },
  'pm-select.value-key': async (page) => {
    expect((await select(page)).values).toEqual(['de', 'jp']);
    expect((await select(page, 'value-key')).values).toEqual(['', '']);
  },
  'pm-select.label-key': async (page) => {
    expect((await select(page)).labels).toEqual(['Germany', 'Japan']);
    expect((await select(page, 'label-key')).labels).toEqual(['de', 'jp']);
  },
  'pm-select.group-key': async (page) => {
    expect((await select(page)).groups).toEqual(['Europe', 'Asia']);
    expect((await select(page, 'group-key')).groups).toEqual([]);
  },

  'pm-combobox.src': async (page) => {
    const got = await combobox(page);
    expect(got.calls.at(-1)).toBe('/probe-api/search?q=ger');
    expect(got.labels).toEqual(['Germany', 'Japan']);
    const none = await combobox(page, 'src');
    expect(none.calls).toEqual([]);
    expect(none.labels).toEqual([]);
  },
  'pm-combobox.options-path': async (page) => {
    expect((await combobox(page)).status).toBe('');
    const bad = await combobox(page, 'options-path');
    expect(bad.labels).toEqual([]);
    expect(bad.status).toContain("Couldn't load results.");
  },
  'pm-combobox.value-key': async (page) => {
    for (const [drop, value] of [[undefined, 'de'], ['value-key', '']] as const) {
      await combobox(page, drop);
      await page.locator('#probe pm-combobox [role="option"]').first().click();
      expect(await prop<string>(page, '#probe pm-combobox', 'value')).toBe(value);
    }
  },
  'pm-combobox.label-key': async (page) => {
    expect((await combobox(page)).labels).toEqual(['Germany', 'Japan']);
    expect((await combobox(page, 'label-key')).labels).toEqual(['de', 'jp']);
  },
  'pm-combobox.description-key': async (page) => {
    expect((await combobox(page)).hints).toEqual(['Berlin', 'Tokyo']);
    expect((await combobox(page, 'description-key')).hints).toEqual([]);
  },
  'pm-combobox.group-key': async (page) => {
    expect((await combobox(page)).groups).toEqual(['Europe', 'Asia']);
    expect((await combobox(page, 'group-key')).groups).toEqual([]);
  },
  'pm-combobox.debounce': async (page) => {
    // The fast one (0 ms) has asked long before the slow one (1.5 s after the last key) does.
    const slow = await combobox(page, 'debounce', 'debounce="1500"');
    expect(slow.calls).toEqual([]);
    expect(await called(page, slow.calls, 1)).toBe(true);
    expect(slow.calls).toEqual(['/probe-api/search?q=ger']);
    expect((await combobox(page)).calls.at(-1)).toBe('/probe-api/search?q=ger');
  },
  'pm-combobox.min-chars': async (page) => {
    const got = await combobox(page, undefined, 'min-chars="3"', 'ge');
    expect(got.calls).toEqual([]);
    expect(got.status).toBe('Type at least 3 characters to search');
    await comboboxInput(page).pressSequentially('r');
    expect(await called(page, got.calls, 1)).toBe(true);
    // Left out, the first letter already searches.
    expect((await combobox(page, undefined, '', 'g')).calls.at(-1)).toBe('/probe-api/search?q=g');
  },
  'pm-phone-input.countries': async (page) => {
    const offered = async (extra: string) => {
      await mount(page, `<pm-phone-input label="Phone" country="DE" ${extra}></pm-phone-input>`);
      await page.locator('#probe pm-phone-input .pm-phone-country').click();
      await page.waitForFunction(() => document.querySelector('#probe pm-phone-input')!.shadowRoot!.querySelector('[popover]:popover-open'));
      const n = await page.evaluate(() => document.querySelector('#probe pm-phone-input')!.shadowRoot!.querySelectorAll('[role="option"]').length);
      await page.keyboard.press('Escape');
      return n;
    };
    expect(await offered('countries="DE,FR,JP"')).toBe(3);
    expect(await offered('')).toBeGreaterThan(100);
  },
  'pm-combobox.filter': async (page) => {
    expect((await localCombobox(page, '', 'an')).labels).toEqual(['Anna', 'Joanna']);
    expect((await localCombobox(page, 'filter="starts-with"', 'an')).labels).toEqual(['Anna']);
    expect((await localCombobox(page, 'filter="none"', 'an')).labels).toEqual(['Anna', 'Joanna', 'Bob']);
  },
  'pm-combobox.empty-text': async (page) => {
    expect((await localCombobox(page, 'empty-text="Nobody by that name"', 'zzz')).status).toBe('Nobody by that name');
    expect((await localCombobox(page, '', 'zzz')).status).toBe('No results');
  },

  'pm-command.src': async (page) => {
    const got = await command(page);
    expect(got.calls.at(-1)).toBe('/probe-api/search?q=ger');
    expect(got.labels).toEqual(['Germany', 'Japan']);
    const none = await command(page, { drop: 'src' });
    expect(none.calls).toEqual([]);
    expect(none.labels).toEqual([]);
  },
  'pm-command.items-path': async (page) => {
    expect((await command(page)).status).toBe('');
    expect((await command(page, { drop: 'items-path' })).status).toContain("Couldn't load results.");
  },
  'pm-command.value-key': async (page) => {
    await command(page);
    expect((await chosen(page)).value).toBe('de');
    await command(page, { drop: 'value-key' });
    expect((await chosen(page)).value).toBe('');
  },
  'pm-command.label-key': async (page) => {
    expect((await command(page)).labels).toEqual(['Germany', 'Japan']);
    expect((await command(page, { drop: 'label-key' })).labels).toEqual(['de', 'jp']);
  },
  'pm-command.description-key': async (page) => {
    expect((await command(page)).descriptions).toEqual(['Berlin', 'Tokyo']);
    expect((await command(page, { drop: 'description-key' })).descriptions).toEqual([]);
  },
  'pm-command.icon-key': async (page) => {
    // An image takes the place of an icon: Japan has neither, Germany's flag stands where its icon would.
    expect((await command(page, { drop: 'image-key' })).icons).toEqual(['folder']);
    expect((await command(page, { drop: 'icon-key' })).icons).toEqual([]);
  },
  'pm-command.image-key': async (page) => {
    expect((await command(page)).images).toBe(1);
    expect((await command(page, { drop: 'image-key' })).images).toBe(0);
  },
  'pm-command.meta-key': async (page) => {
    expect((await command(page)).metas).toEqual(['EU']);
    expect((await command(page, { drop: 'meta-key' })).metas).toEqual([]);
  },
  'pm-command.group-key': async (page) => {
    expect((await command(page)).groups).toEqual(['Europe', 'Asia']);
    expect((await command(page, { drop: 'group-key' })).groups).toEqual(['Results']);
    expect((await command(page, { drop: 'group-key', extra: 'results-group="Found on the server"' })).groups).toEqual(['Found on the server']);
  },
  'pm-command.href-key': async (page) => {
    await command(page);
    expect(((await chosen(page)).item as { href?: string }).href).toBe('#germany');
    await command(page, { drop: 'href-key' });
    expect(((await chosen(page)).item as { href?: string }).href).toBeUndefined();
  },
  'pm-command.debounce': async (page) => {
    const slow = await command(page, { drop: 'debounce', extra: 'debounce="1500"' });
    expect(slow.calls).toEqual([]);
    expect(await called(page, slow.calls, 1)).toBe(true);
    expect(slow.calls).toEqual(['/probe-api/search?q=ger']);
  },
  'pm-command.min-chars': async (page) => {
    const got = await command(page, { extra: 'min-chars="3"', query: 'ge' });
    expect(got.calls).toEqual([]);
    await commandInput(page).pressSequentially('r');
    expect(await called(page, got.calls, 1)).toBe(true);
    expect((await command(page, { query: 'g' })).calls.at(-1)).toBe('/probe-api/search?q=g');
  },
  'pm-command.empty-text': async (page) => {
    const items = '<pm-command-item value="new">New project</pm-command-item>';
    expect((await command(page, { all: {}, items, extra: 'empty-text="No such command"', query: 'zzz' })).status).toBe('No such command');
    expect((await command(page, { all: {}, items, query: 'zzz' })).status).toBe('No results');
  },
  'pm-command-item.value': async (page) => {
    await command(page, { all: {}, items: '<pm-command-item value="new">New project</pm-command-item>', query: 'new' });
    expect((await chosen(page)).value).toBe('new');
    // Left out, the item's text is its value.
    await command(page, { all: {}, items: '<pm-command-item>Open settings</pm-command-item>', query: 'settings' });
    expect((await chosen(page)).value).toBe('Open settings');
  },
  'pm-command-item.keywords': async (page) => {
    expect((await command(page, { all: {}, items: '<pm-command-item value="logout" keywords="sign out">Log out</pm-command-item>', query: 'sign' })).labels).toEqual(['Log out']);
    expect((await command(page, { all: {}, items: '<pm-command-item value="logout">Log out</pm-command-item>', query: 'sign' })).labels).toEqual([]);
  },
  'pm-command-item.href': async (page) => {
    const items = '<pm-command-item value="go" href="#probe-went">Go there</pm-command-item>';
    // `command()` cancels pm-select, which keeps the link from opening: the item still reports where it leads.
    await command(page, { all: {}, items, query: 'go' });
    expect(((await chosen(page)).item as { href?: string }).href).toBe('#probe-went');
    expect(await page.evaluate(() => location.hash)).toBe('');
    // Not cancelled, choosing the item goes there.
    await listen(page, 'pm-select');
    await mount(page, `<pm-command label="Search">${items}</pm-command>`);
    await page.locator('#probe pm-command').evaluate((el: El) => (el.show as () => void)());
    await commandInput(page).click();
    await commandInput(page).pressSequentially('go');
    await page.locator('#probe pm-command [role="option"]').first().click();
    await page.waitForFunction(() => location.hash === '#probe-went');
  },

  'pm-code-block.variant': async (page) => {
    const shown = () => page.locator('#probe pm-code-block > pre').evaluateAll((pres) => pres.filter((p) => p.getBoundingClientRect().height > 0).map((p) => (p as HTMLElement).dataset.variant));
    const pres = '<pre data-variant="npm">npm i x</pre><pre data-variant="bun">bun add x</pre>';
    await mount(page, `<pm-code-block variant="bun">${pres}</pm-code-block>`);
    expect(await shown()).toEqual(['bun']);
    await mount(page, `<pm-code-block>${pres}</pm-code-block>`);
    expect(await shown()).toEqual(['npm']);
  },
  'pm-code-block.sync': async (page) => {
    const pres = '<pre data-variant="npm">npm i x</pre><pre data-variant="bun">bun add x</pre>';
    const shown = () => page.locator('#probe pm-code-block').evaluateAll((blocks) => blocks.map((b) => [...b.querySelectorAll(':scope > pre')].filter((p) => p.getBoundingClientRect().height > 0).map((p) => (p as HTMLElement).dataset.variant).join()));
    const choose = () => page.locator('#probe pm-code-block').first().evaluate(async (el) => {
      (el.shadowRoot!.querySelectorAll('.pm-code-switch button')[1] as HTMLElement).click();
      await new Promise(requestAnimationFrame);
    });
    await page.evaluate(() => localStorage.removeItem('pm-code-variants'));
    await mount(page, `<pm-code-block sync="pm">${pres}</pm-code-block><pm-code-block sync="pm">${pres}</pm-code-block>`);
    await choose();
    expect(await shown()).toEqual(['bun', 'bun']);
    // The next visit shows it too.
    expect(await stored(page, 'pm-code-variants')).toBe('{"pm":"bun"}');
    await mount(page, `<pm-code-block sync="pm">${pres}</pm-code-block>`);
    expect(await shown()).toEqual(['bun']);
    // Without a key each block keeps its own choice.
    await page.evaluate(() => localStorage.removeItem('pm-code-variants'));
    await mount(page, `<pm-code-block>${pres}</pm-code-block><pm-code-block>${pres}</pm-code-block>`);
    await choose();
    expect(await shown()).toEqual(['bun', 'npm']);
    expect(await stored(page, 'pm-code-variants')).toBeNull();
  },
  'pm-tree.src': async (page) => {
    const got = await tree(page);
    expect(got.calls).toEqual(['/probe-api/children/root']);
    expect(got.children.map((c) => c.label)).toEqual(['Germany', 'Japan']);
    const none = await tree(page, 'src');
    expect(none.calls).toEqual([]);
    expect(none.children).toEqual([]);
  },
  'pm-tree-item.lazy': async (page) => {
    // A lazy item can be opened although it has no children yet, and asks for them; one that is not is a leaf.
    expect((await tree(page)).calls.length).toBe(1);
    const leaf = await tree(page, undefined, '<pm-tree-item label="Root" value="root"></pm-tree-item>');
    expect(leaf.calls).toEqual([]);
    expect(leaf.expanded).toBe(false);
  },
  'pm-tree.children-path': async (page) => {
    expect((await tree(page)).failed).toBe(0);
    const bad = await tree(page, 'children-path');
    expect(bad.children).toEqual([]);
    expect(bad.failed).toBe(1);
    expect(bad.expanded).toBe(false);
  },
  'pm-tree.label-key': async (page) => {
    expect((await tree(page)).children.map((c) => c.label)).toEqual(['Germany', 'Japan']);
    expect((await tree(page, 'label-key')).children.map((c) => c.label)).toEqual(['', '']);
  },
  'pm-tree.value-key': async (page) => {
    expect((await tree(page)).children.map((c) => c.value)).toEqual(['de', 'jp']);
    expect((await tree(page, 'value-key')).children.map((c) => c.value)).toEqual(['Germany', 'Japan']);
  },
  'pm-tree.lazy-key': async (page) => {
    expect((await tree(page)).children.map((c) => c.lazy)).toEqual([true, false]);
    expect((await tree(page, 'lazy-key')).children.map((c) => c.lazy)).toEqual([false, false]);
  },
  'pm-tree.icon-key': async (page) => {
    expect((await tree(page)).children.map((c) => c.icon)).toEqual(['folder', null]);
    expect((await tree(page, 'icon-key')).children.map((c) => c.icon)).toEqual([null, null]);
  },
  'pm-tree.children-key': async (page) => {
    expect((await tree(page)).children.map((c) => c.kids)).toEqual([1, 0]);
    expect((await tree(page, 'children-key')).children.map((c) => c.kids)).toEqual([0, 0]);
  },
  'pm-tree.empty-text': async (page) => {
    const items = '<pm-tree-item label="src"></pm-tree-item><pm-tree-item label="README.md"></pm-tree-item>';
    await mount(page, `<pm-tree label="Files" filter="zzz" empty-text="No such file">${items}</pm-tree>`);
    expect(await texts(page, '#probe pm-tree .pm-tree-empty')).toEqual(['No such file']);
    await mount(page, `<pm-tree label="Files" filter="zzz">${items}</pm-tree>`);
    expect(await texts(page, '#probe pm-tree .pm-tree-empty')).toEqual(['No results']);
  },
  'pm-nav-filter.count-label': async (page) => {
    const nav = '<nav class="pm-nav" aria-label="Guides"><a class="pm-nav-link" href="#a">Theming</a><a class="pm-nav-link" href="#b">Themes</a><a class="pm-nav-link" href="#c">Motion</a></nav>';
    const status = async (extra: string) => {
      await mount(page, `<pm-nav-filter label="Filter" ${extra}>${nav}</pm-nav-filter>`);
      await page.locator('#probe pm-nav-filter input').fill('them');
      await page.waitForFunction(() => document.querySelector('#probe pm-nav-filter')?.shadowRoot?.querySelector('[part="status"]')?.textContent?.trim());
      return page.evaluate(() => document.querySelector('#probe pm-nav-filter')?.shadowRoot?.querySelector('[part="status"]')?.textContent?.trim());
    };
    expect(await status('count-label="{count} of {total} guides"')).toBe('2 of 3 guides');
    expect(await status('')).toBe('2 of 3');
  },

  'pm-data-table.rows-path': async (page) => {
    const got = await table(page, 'src="/probe-api/rows" rows-path="data.list"');
    expect(got.cells).toContain('Germany');
    expect(got.failed).toBe(0);
    const bad = await table(page, 'src="/probe-api/rows"');
    expect(bad.cells).not.toContain('Germany');
    expect(bad.failed).toBe(1);
  },
  'pm-data-table.total-path': async (page) => {
    expect((await table(page, 'src="/probe-api/rows" rows-path="data.list" total-path="meta.count" page-size="1"')).count).toContain('57');
    expect((await table(page, 'src="/probe-api/rows" rows-path="data.list" page-size="1"')).count).not.toContain('57');
  },
  'pm-data-table.total': async (page) => {
    // A server's page of rows (`manual`) is one page of `total`.
    expect((await table(page, `manual ${ROWS} page-size="2" total="300"`)).count).toContain('300');
    expect((await table(page, `manual ${ROWS} page-size="2"`)).count).not.toContain('300');
  },
  'pm-data-table.debounce': async (page) => {
    for (const [debounce, waits] of [['1500', true], ['0', false]] as const) {
      const got = await table(page, `src="/probe-api/rows" rows-path="data.list" searchable debounce="${debounce}"`);
      expect(got.calls.length).toBe(1);
      await page.locator('#probe pm-data-table .pm-dt-search input').pressSequentially('ger');
      await pause(page, 500);
      expect(got.calls.length === 1).toBe(waits);
      expect(await called(page, got.calls, 2)).toBe(true);
      expect(got.calls.at(-1)).toContain('ger');
    }
  },

  // How fast or how long something moves.
  'pm-typewriter.speed': on('moving', async (page) => {
    // Six letters at 250 ms each against six at 10 ms.
    expect(await typewriters(page, 'ab|cdefgh', 'speed="10" delete-speed="5" hold="20"', 'speed="250" delete-speed="5" hold="20"')).toBeGreaterThan(800);
  }),
  'pm-typewriter.delete-speed': on('moving', async (page) => {
    // Eight letters taken away at 200 ms each against eight at 5 ms.
    expect(await typewriters(page, 'abcdefgh|x', 'speed="10" delete-speed="5" hold="20"', 'speed="10" delete-speed="200" hold="20"')).toBeGreaterThan(800);
  }),
  'pm-typewriter.hold': on('moving', async (page) => {
    expect(await typewriters(page, 'ab|cd', 'speed="10" delete-speed="5" hold="20"', 'speed="10" delete-speed="5" hold="1500"')).toBeGreaterThan(900);
  }),
  'pm-typewriter.once': on('moving', async (page) => {
    await listen(page, 'pm-change');
    await listen(page, 'pm-finish');
    const fast = 'words="ab|cd" speed="10" delete-speed="5" hold="20"';
    await mount(page, `<p><pm-typewriter id="tw-a" ${fast} once></pm-typewriter></p><p><pm-typewriter id="tw-b" ${fast}></pm-typewriter></p>`);
    await page.waitForFunction(() => ((window as Probe).pmSeen?.['pm-change']?.filter((e) => e.id === 'tw-b').length ?? 0) >= 3, undefined, { timeout: 15_000 });
    // The one that types once stopped at the last phrase and said so; the other started over.
    expect((await seen(page, 'pm-change')).filter((e) => e.id === 'tw-a').length).toBe(1);
    expect((await seen(page, 'pm-finish')).map((e) => e.id)).toEqual(['tw-a']);
    expect(await texts(page, '#tw-a span[aria-hidden="true"]:not(.pm-typewriter-cursor)')).toEqual(['cd']);
  }),
  'pm-typewriter.paused': on('moving', async (page) => {
    await listen(page, 'pm-change');
    const fast = 'words="ab|cd" speed="10" delete-speed="5" hold="20"';
    await mount(page, `<p><pm-typewriter id="tw-a" ${fast} paused></pm-typewriter></p><p><pm-typewriter id="tw-b" ${fast}></pm-typewriter></p>`);
    await page.waitForFunction(() => ((window as Probe).pmSeen?.['pm-change']?.filter((e) => e.id === 'tw-b').length ?? 0) >= 2, undefined, { timeout: 15_000 });
    expect((await seen(page, 'pm-change')).filter((e) => e.id === 'tw-a').length).toBe(0);
    await page.locator('#tw-a').evaluate((el) => el.removeAttribute('paused'));
    await page.waitForFunction(() => (window as Probe).pmSeen?.['pm-change']?.some((e) => e.id === 'tw-a'), undefined, { timeout: 15_000 });
  }),
  'pm-marquee.speed': on('moving', async (page) => {
    const words = Array.from({ length: 8 }, (_, i) => `<span class="pm-tag">Customer ${i}</span>`).join('');
    await mount(page, `<pm-marquee id="mq-a" label="A" speed="20" style="inline-size: 20rem">${words}</pm-marquee><pm-marquee id="mq-b" label="B" speed="40" style="inline-size: 20rem">${words}</pm-marquee>`);
    await page.waitForFunction(() => ['mq-a', 'mq-b'].every((id) => Number.parseFloat(document.getElementById(id)!.shadowRoot!.querySelector<HTMLElement>('.pm-marquee-view')!.style.getPropertyValue('--_time')) > 0));
    const time = (id: string) => page.locator(`#${id} .pm-marquee-view`).evaluate((el) => Number.parseFloat((el as HTMLElement).style.getPropertyValue('--_time')));
    // The same row at half the pixels per second takes twice as long to pass.
    expect((await time('mq-a')) / (await time('mq-b'))).toBeCloseTo(2, 1);
  }),
  'pm-format-number.count-up': on('moving', async (page) => {
    const shown = (id: string) => page.locator(`#${id} span[aria-hidden="true"]`).textContent().then(digits);
    await mount(page, '<pm-format-number id="n-a" value="48210" count-up duration="3000"></pm-format-number> <pm-format-number id="n-b" value="48210"></pm-format-number>');
    expect(await shown('n-b')).toBe(48210);
    expect(await shown('n-a')).toBeLessThan(48210);
    await page.waitForFunction(() => document.getElementById('n-a')!.shadowRoot!.querySelector('span[aria-hidden="true"]')!.textContent!.replace(/\D/g, '') === '48210', undefined, { timeout: 15_000 });
  }),
  'pm-format-number.duration': on('moving', async (page) => {
    const shown = (id: string) => page.locator(`#${id} span[aria-hidden="true"]`).textContent().then(digits);
    await mount(page, '<pm-format-number id="n-a" value="48210" count-up duration="100"></pm-format-number> <pm-format-number id="n-b" value="48210" count-up duration="20000"></pm-format-number>');
    await page.waitForFunction(() => document.getElementById('n-a')!.shadowRoot!.querySelector('span[aria-hidden="true"]')!.textContent!.replace(/\D/g, '') === '48210', undefined, { timeout: 15_000 });
    expect(await shown('n-b')).toBeLessThan(48210);
  }),

  // What is remembered in the browser, and under which key.
  'pm-banner.storage-key': async (page) => {
    await mount(page, '<pm-banner id="b-plain" dismissible>Plain</pm-banner><pm-banner id="b-kept" dismissible storage-key="probe-banner">Kept</pm-banner>');
    await page.locator('#b-plain button[aria-label="Dismiss"]').click();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pm-banner:')))).toEqual([]);
    await page.locator('#b-kept button[aria-label="Dismiss"]').click();
    expect(await stored(page, 'pm-banner:probe-banner')).toBe('1');
    // The next visit: the dismissed one stays away, one under another key shows.
    await mount(page, '<pm-banner id="b-kept" dismissible storage-key="probe-banner">Kept</pm-banner><pm-banner id="b-other" dismissible storage-key="probe-other">Other</pm-banner>');
    expect(await prop<boolean>(page, '#b-kept', 'hidden')).toBe(true);
    expect(await prop<boolean>(page, '#b-other', 'hidden')).toBe(false);
  },
  'pm-cookie-consent.storage-key': async (page) => {
    await mount(page, '<pm-cookie-consent storage-key="probe-consent"></pm-cookie-consent>');
    await page.locator('#probe pm-cookie-consent button[data-action="accept"]').click();
    expect(await stored(page, 'pm-consent:probe-consent')).toContain('"choice"');
    expect(await stored(page, 'pm-consent:consent')).toBeNull();
    await mount(page, '<pm-cookie-consent id="c-same" storage-key="probe-consent"></pm-cookie-consent><pm-cookie-consent id="c-other" storage-key="probe-other"></pm-cookie-consent>');
    expect(await page.locator('#c-same .pm-consent').count()).toBe(0);
    expect(await page.locator('#c-other .pm-consent').count()).toBe(1);
  },
  'pm-cookie-consent.version': async (page) => {
    await mount(page, '<pm-cookie-consent storage-key="probe-consent" version="1"></pm-cookie-consent>');
    await page.locator('#probe pm-cookie-consent button[data-action="accept"]').click();
    // The same policy is not asked about again; a new version of it is.
    await mount(page, '<pm-cookie-consent id="c-same" storage-key="probe-consent" version="1"></pm-cookie-consent>');
    expect(await page.locator('#c-same .pm-consent').count()).toBe(0);
    await mount(page, '<pm-cookie-consent id="c-new" storage-key="probe-consent" version="2"></pm-cookie-consent>');
    expect(await page.locator('#c-new .pm-consent').count()).toBe(1);
  },
  'pm-app.persist': async (page) => {
    const shell = (extra: string) => `<pm-app id="probe-app" collapsible ${extra} style="min-block-size: 12rem"><aside class="pm-app-side" aria-label="Side"><pm-nav label="Main"><pm-nav-item href="#a" label="Home" icon="home"></pm-nav-item></pm-nav></aside><main class="pm-app-content">Page</main></pm-app>`;
    await mount(page, shell('persist="probe-app"'));
    await page.locator('#probe-app').evaluate((el: El) => (el.toggleNav as () => void)());
    expect(await page.locator('#probe-app').getAttribute('collapsed')).toBe('');
    expect(await stored(page, 'pm-app:probe-app')).toBe('1');
    // The next visit starts folded under the same name, and open under another or none.
    await mount(page, shell('persist="probe-app"'));
    expect(await page.locator('#probe-app').getAttribute('collapsed')).toBe('');
    await mount(page, shell('persist="probe-other"'));
    expect(await page.locator('#probe-app').getAttribute('collapsed')).toBeNull();
    await mount(page, shell(''));
    expect(await page.locator('#probe-app').getAttribute('collapsed')).toBeNull();
  },
  'pm-data-table.persist': async (page) => {
    const sortOf = () => page.locator('#probe pm-data-table th[aria-sort]').first().getAttribute('aria-sort');
    await table(page, ROWS);
    await page.locator('#probe pm-data-table button.pm-sort').first().click();
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pm-data-table:')))).toEqual([]);
    await table(page, `${ROWS} persist="probe-table"`);
    await page.locator('#probe pm-data-table button.pm-sort').first().click();
    expect(await sortOf()).toBe('ascending');
    expect(await stored(page, 'pm-data-table:probe-table')).toContain('code');
    // The next visit has the saved view under the same key, and the table's own under another.
    await table(page, `${ROWS} persist="probe-table"`);
    expect(await sortOf()).toBe('ascending');
    await table(page, `${ROWS} persist="probe-other"`);
    expect(await sortOf()).toBe('none');
  },

  // How an element answers a key, a pointer or typing.
  'pm-tabs.activation': async (page) => {
    const tabs = (extra: string) => `<pm-tabs label="Account" ${extra}><pm-tab>One</pm-tab><pm-tab>Two</pm-tab><pm-tab-panel>First</pm-tab-panel><pm-tab-panel>Second</pm-tab-panel></pm-tabs>`;
    const selected = () => prop<number>(page, '#probe pm-tabs', 'selected');
    await mount(page, tabs(''));
    await page.locator('#probe pm-tab').first().focus();
    await page.keyboard.press('ArrowRight');
    expect(await selected()).toBe(1);
    // Manual: the arrow moves focus only, Enter selects.
    await mount(page, tabs('activation="manual"'));
    await page.locator('#probe pm-tab').first().focus();
    await page.keyboard.press('ArrowRight');
    expect(await selected()).toBe(0);
    expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Two');
    await page.keyboard.press('Enter');
    expect(await selected()).toBe(1);
  },
  'pm-cascader.any-level': async (page) => {
    const options = `options='[{"value":"de","label":"Germany","children":[{"value":"berlin","label":"Berlin"}]},{"value":"jp","label":"Japan","children":[{"value":"tokyo","label":"Tokyo"}]}]'`;
    for (const [extra, value] of [['any-level', 'jp'], ['', '']] as const) {
      await mount(page, `<pm-cascader label="Location" ${options} ${extra}></pm-cascader>`);
      await page.locator('#probe pm-cascader [role="combobox"]').click();
      // The first click on a country shows its cities. A second one makes the country the answer where a parent
      // may be one, and does nothing where only the last level counts.
      const japan = page.locator('#probe pm-cascader [role="treeitem"]', { hasText: 'Japan' });
      await japan.click();
      await japan.click();
      expect(await prop<string>(page, '#probe pm-cascader', 'value')).toBe(value);
    }
  },
  'pm-rating.clearable': async (page) => {
    for (const [extra, value] of [['clearable', 0], ['', 3]] as const) {
      await mount(page, `<pm-rating label="Quality" value="3" ${extra}></pm-rating>`);
      await page.locator('#probe pm-rating [role="radio"]').nth(2).click();
      expect(await prop<number>(page, '#probe pm-rating', 'value')).toBe(value);
    }
  },
  'pm-toggle-group.multiple': async (page) => {
    await listen(page, 'pm-change');
    const group = (extra: string) => `<pm-toggle-group label="Style" ${extra}><pm-toggle value="bold">Bold</pm-toggle><pm-toggle value="italic">Italic</pm-toggle></pm-toggle-group>`;
    for (const [extra, value] of [['multiple', 'bold,italic'], ['', 'italic']] as const) {
      await mount(page, group(extra));
      await page.locator('#probe pm-toggle').nth(0).click();
      await page.locator('#probe pm-toggle').nth(1).click();
      expect(await prop<string>(page, '#probe pm-toggle-group', 'value')).toBe(value);
      expect((await seen(page, 'pm-change')).at(-1)!.detail).toEqual({ value, values: value.split(',') });
    }
  },
  'pm-toggle-group.required': async (page) => {
    // Pressing the pressed one again takes it back, unless one must stay chosen.
    for (const [extra, value] of [['required', 'bold'], ['', '']] as const) {
      await mount(page, `<pm-toggle-group label="Style" value="bold" ${extra}><pm-toggle value="bold">Bold</pm-toggle><pm-toggle value="italic">Italic</pm-toggle></pm-toggle-group>`);
      await page.locator('#probe pm-toggle').nth(0).click();
      expect(await prop<string>(page, '#probe pm-toggle-group', 'value')).toBe(value);
    }
  },
  'pm-accordion.single': async (page) => {
    for (const [extra, open] of [['single', [false, true]], ['', [true, true]]] as const) {
      await mount(page, `<pm-accordion ${extra}><pm-accordion-item heading="Shipping" open>Two days.</pm-accordion-item><pm-accordion-item heading="Returns">Thirty days.</pm-accordion-item></pm-accordion>`);
      await page.locator('#probe pm-accordion-item').nth(1).locator('summary').click();
      await pause(page, 150);
      expect(await page.locator('#probe pm-accordion-item').evaluateAll((items) => items.map((it) => (it as unknown as El).open as boolean))).toEqual([...open]);
    }
  },
  'pm-range-slider.min-gap': async (page) => {
    // The low thumb pushed all the way up stops `min-gap` below the high one.
    for (const [extra, value] of [['min-gap="30"', '50,80'], ['', '80,80']] as const) {
      await mount(page, `<pm-range-slider label="Price" value="20,80" ${extra}></pm-range-slider>`);
      await page.locator('#probe pm-range-slider input[part="thumb-low"]').focus();
      await page.keyboard.press('End');
      expect(await prop<string>(page, '#probe pm-range-slider', 'value')).toBe(value);
    }
  },
  'pm-filter-bar.debounce': async (page) => {
    // The fast bar (0 ms) reports each key at once; the slow one (1.5 s) waits until typing has stopped that long.
    await listen(page, 'pm-search');
    await mount(page, `<pm-filter-bar id="fb-slow" label="Slow" debounce="1500"></pm-filter-bar><pm-filter-bar id="fb-fast" label="Fast" debounce="0"></pm-filter-bar>`);
    await page.locator('#fb-slow input').pressSequentially('ab');
    await page.locator('#fb-fast input').pressSequentially('ab');
    await pause(page, 300);
    const early = await seen(page, 'pm-search');
    expect(early.length).toBeGreaterThan(0);
    expect(early.every((e) => e.id === 'fb-fast')).toBe(true);
    expect(early.at(-1)?.detail).toEqual({ value: 'ab' });
    await heard(page, 'pm-search', early.length + 1);
    expect((await seen(page, 'pm-search')).at(-1)).toMatchObject({ id: 'fb-slow', detail: { value: 'ab' } });
  },
  'pm-zoom.step': async (page) => {
    // One press of + zooms by the step: to twice the size with step="2", to one and a half times without.
    for (const [extra, scale] of [['step="2"', 2], ['', 1.5]] as const) {
      await mount(page, zoomView(extra));
      await page.locator('#probe pm-zoom .pm-zoom').focus();
      await page.keyboard.press('+');
      expect(await prop<number>(page, '#probe pm-zoom', 'scale')).toBe(scale);
    }
  },
  'pm-zoom.wheel': async (page) => {
    // The wheel alone zooms with wheel="zoom"; without, it is left to the page (Ctrl or ⌘ with the wheel zooms).
    for (const [extra, zooms] of [['wheel="zoom"', true], ['', false]] as const) {
      await mount(page, zoomView(extra));
      await page.locator('#probe pm-zoom').hover();
      await page.mouse.wheel(0, -200);
      if (zooms) await page.waitForFunction(() => document.querySelector<HTMLElement & { scale: number }>('#probe pm-zoom')!.scale > 1);
      else await pause(page);
      expect(await prop<number>(page, '#probe pm-zoom', 'scale') > 1).toBe(zooms);
    }
  },
  'pm-file-upload.max-files': async (page) => {
    const files = ['a', 'b', 'c'].map((name) => ({ name: `${name}.txt`, mimeType: 'text/plain', buffer: Buffer.from(name) }));
    for (const [extra, kept, refused] of [['max-files="2"', 2, ['count']], ['', 3, []]] as const) {
      await listen(page, 'pm-reject');
      await mount(page, `<pm-file-upload label="Files" multiple ${extra}></pm-file-upload>`);
      await page.locator('#probe pm-file-upload input[type="file"]').setInputFiles(files);
      await pause(page, 150);
      expect(await page.locator('#probe pm-file-upload').evaluate((el: El) => (el.files as File[]).length)).toBe(kept);
      expect((await seen(page, 'pm-reject')).map((e) => e.detail?.reason)).toEqual([...refused]);
    }
  },
  'pm-signature.line-width': async (page) => {
    const thin = await signed(page, 'line-width="2"');
    const thick = await signed(page, 'line-width="12"');
    expect(thin).toBeGreaterThan(0);
    expect(thick).toBeGreaterThan(thin * 3);
  },
  'pm-signature.clear-label': async (page) => {
    await signed(page, 'clear-label="Start over"');
    expect((await texts(page, '#probe pm-signature [part="clear"]')).join()).toContain('Start over');
    await signed(page, '');
    expect((await texts(page, '#probe pm-signature [part="clear"]')).join()).toContain('Clear');
  },
  'pm-context-menu.disabled': async (page) => {
    const region = (extra: string) => `<pm-context-menu menu="probe-menu" ${extra}><div id="probe-region" style="padding: 2rem">Right-click here</div></pm-context-menu><pm-menu id="probe-menu"><button role="menuitem">Rename</button></pm-menu>`;
    for (const [extra, opens] of [['', true], ['disabled', false]] as const) {
      await mount(page, region(extra));
      await page.locator('#probe-region').click({ button: 'right' });
      await pause(page, 150);
      expect(await page.locator('#probe-menu').evaluate((el) => el.matches(':popover-open'))).toBe(opens);
    }
  },
  'pm-context-menu.menu': async (page) => {
    await mount(page, '<pm-context-menu menu="probe-b"><div id="probe-region" style="padding: 2rem">Right-click here</div></pm-context-menu><pm-menu id="probe-a"><button role="menuitem">A</button></pm-menu><pm-menu id="probe-b"><button role="menuitem">B</button></pm-menu>');
    await page.locator('#probe-region').click({ button: 'right' });
    await pause(page, 150);
    expect(await page.locator('#probe pm-menu').evaluateAll((menus) => menus.filter((m) => m.matches(':popover-open')).map((m) => m.id))).toEqual(['probe-b']);
  },
  'pm-sortable.disabled': async (page) => {
    const order = () => page.locator('#probe pm-sortable > [data-value]').evaluateAll((rows) => rows.map((r) => r.getAttribute('data-value')));
    for (const [extra, moved] of [['', ['b', 'a', 'c']], ['disabled', ['a', 'b', 'c']]] as const) {
      await mount(page, `<pm-sortable label="Priorities" ${extra}><div data-value="a">First</div><div data-value="b">Second</div><div data-value="c">Third</div></pm-sortable>`);
      // Space picks a row up, the arrow moves it, Space puts it down.
      await page.locator('#probe pm-sortable > [data-value="a"]').focus();
      await page.keyboard.press('Space');
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Space');
      expect(await order()).toEqual([...moved]);
    }
  },
  'pm-pull-refresh.disabled': async (page) => {
    for (const [extra, refreshed] of [['', 1], ['disabled', 0]] as const) {
      await listen(page, 'pm-refresh');
      await mount(page, `<pm-pull-refresh ${extra}><p>Latest orders</p></pm-pull-refresh>`);
      await pull(page, 400);
      expect((await seen(page, 'pm-refresh')).length).toBe(refreshed);
    }
  },
  'pm-pull-refresh.threshold': async (page) => {
    // Content moves half as far as the finger: 100 of 200 pixels.
    for (const [threshold, refreshed] of [['60', 1], ['90', 1], ['110', 0]] as const) {
      await listen(page, 'pm-refresh');
      await mount(page, `<pm-pull-refresh threshold="${threshold}"><p>Latest orders</p></pm-pull-refresh>`);
      await pull(page, 200);
      expect((await seen(page, 'pm-refresh')).length).toBe(refreshed);
    }
  },
  'pm-pull-refresh.label': async (page) => {
    for (const [extra, said] of [['label="Loading the latest orders"', 'Loading the latest orders'], ['', 'Refreshing…']] as const) {
      await mount(page, `<pm-pull-refresh ${extra}><p>Latest orders</p></pm-pull-refresh>`);
      expect(await texts(page, '#probe pm-pull-refresh [role="status"]')).toEqual(['']);
      await pull(page, 400);
      await pause(page, 50);
      expect(await texts(page, '#probe pm-pull-refresh [role="status"]')).toEqual([said]);
    }
  },
  'pm-toc.offset': async (page) => {
    // The page is scrolled so the second heading is 50px below the top: it is the section being read only when the
    // offset lets a heading that far down count.
    const current = () => page.locator('#probe pm-toc a[aria-current="location"]').getAttribute('href');
    for (const [offset, id] of [['0', '#probe-a'], ['100', '#probe-b']] as const) {
      await mount(page, `<pm-toc offset="${offset}"><nav class="pm-toc"><a href="#probe-a">A</a><a href="#probe-b">B</a></nav></pm-toc><h2 id="probe-a" style="block-size: 2000px">A</h2><h2 id="probe-b" style="block-size: 2000px">B</h2>`);
      await page.evaluate(() => scrollTo(0, document.getElementById('probe-b')!.getBoundingClientRect().top + scrollY - 50));
      await page.waitForFunction((want) => document.querySelector('#probe pm-toc a[aria-current="location"]')?.getAttribute('href') === want, id);
      expect(await current()).toBe(id);
    }
    await page.evaluate(() => scrollTo(0, 0));
  },
  'pm-back-to-top.threshold': async (page) => {
    const hidden = () => page.locator('#probe pm-back-to-top button').evaluate((b) => b.hasAttribute('data-hidden'));
    for (const [threshold, shows] of [['100', true], ['2000', false]] as const) {
      await mount(page, `<div style="block-size: 4000px">Long page</div><pm-back-to-top threshold="${threshold}"></pm-back-to-top>`);
      expect(await hidden()).toBe(true);
      await page.evaluate(() => scrollTo(0, 600));
      await pause(page, 150);
      expect(await hidden()).toBe(!shows);
    }
  },
  'pm-back-to-top.target': async (page) => {
    const hidden = () => page.locator('#probe pm-back-to-top button').evaluate((b) => b.hasAttribute('data-hidden'));
    await mount(page, '<div id="probe-panel" style="block-size: 10rem; overflow: auto"><div style="block-size: 3000px">Long panel</div><pm-back-to-top threshold="100" target="probe-panel"></pm-back-to-top></div><div style="block-size: 4000px"></div>');
    // The page scrolling does not count, the panel it names does; the button then takes that panel back up.
    await page.evaluate(() => scrollTo(0, 600));
    await pause(page, 150);
    expect(await hidden()).toBe(true);
    await page.evaluate(() => { scrollTo(0, 0); document.getElementById('probe-panel')!.scrollTop = 600; });
    await pause(page, 150);
    expect(await hidden()).toBe(false);
    await page.locator('#probe pm-back-to-top button').click();
    await page.waitForFunction(() => document.getElementById('probe-panel')!.scrollTop === 0);
  },
  'pm-calendar.range': async (page) => {
    const days = page.locator('#probe pm-calendar .pm-day:not([data-outside]):not([data-blank])');
    await mount(page, '<pm-calendar label="Dates" value="2031-03-10" range></pm-calendar>');
    await days.nth(4).click();
    await days.nth(8).click();
    expect(await prop<string>(page, '#probe pm-calendar', 'value')).toBe('2031-03-05/2031-03-09');
    await mount(page, '<pm-calendar label="Dates" value="2031-03-10"></pm-calendar>');
    await days.nth(4).click();
    await days.nth(8).click();
    expect(await prop<string>(page, '#probe pm-calendar', 'value')).toBe('2031-03-09');
  },
  'pm-list-item.open': async (page) => {
    // The row is moved aside by the width of the actions on the side that is open.
    const shift = () => page.locator('#probe pm-list-item .pm-list-swipe').evaluate((el) => Number.parseFloat((el as HTMLElement).style.getPropertyValue('--_x')));
    for (const [extra, moved] of [['open="end"', -1], ['open="start"', 1], ['', 0]] as const) {
      await mount(page, `<pm-list label="Mail"><pm-list-item heading="Invoice" ${extra}><button slot="swipe-start" class="pm-button">Read</button><button slot="swipe-end" class="pm-button">Delete</button></pm-list-item></pm-list>`);
      expect(Math.sign(await shift())).toBe(moved);
      if (moved) {
        const first = Math.abs(await shift());
        const action = page.locator('#probe pm-list-item').locator(moved === 1 ? '[slot="swipe-start"]' : '[slot="swipe-end"]');
        await action.evaluate((el) => { el.textContent = 'Longer action label'; });
        await eventually(async () => expect(Math.abs(await shift())).toBeGreaterThan(first));
      }
    }
  },
  'pm-popover.trigger': async (page) => {
    const card = (extra: string) => `<a id="probe-link" href="#x">Ada</a><pm-popover id="probe-card" for="probe-link" ${extra}>About Ada</pm-popover><p id="probe-away" style="margin-block-start: 12rem">Elsewhere</p>`;
    for (const [extra, opens] of [['trigger="hover"', true], ['', false]] as const) {
      await mount(page, card(extra));
      await page.locator('#probe-away').hover();
      await page.locator('#probe-link').hover();
      await pause(page, 600);
      expect(await page.locator('#probe-card').evaluate((el) => el.matches(':popover-open'))).toBe(opens);
    }
  },
  'pm-popover.for': async (page) => {
    await mount(page, '<a id="probe-a" href="#a">Ada</a> <a id="probe-b" href="#b">Grace</a><pm-popover id="probe-card" trigger="hover" for="probe-b">About Grace</pm-popover><p id="probe-away" style="margin-block-start: 12rem">Elsewhere</p>');
    const open = () => page.locator('#probe-card').evaluate((el) => el.matches(':popover-open'));
    await page.locator('#probe-a').hover();
    await pause(page, 600);
    expect(await open()).toBe(false);
    await page.locator('#probe-b').hover();
    await pause(page, 600);
    expect(await open()).toBe(true);
  },
  'pm-tree-select.expand-all': async (page) => {
    for (const [extra, shown] of [['expand-all', ['Documents', 'Invoices', 'Contracts', 'Media']], ['', ['Documents', 'Media']]] as const) {
      await mount(page, `<pm-tree-select label="Folder" ${OPTIONS_TREE} ${extra}></pm-tree-select>`);
      await page.locator('#probe pm-tree-select [part="base"]').click();
      await pause(page, 150);
      expect(await texts(page, '#probe pm-tree-select [role="treeitem"] .pm-option-label')).toEqual([...shown]);
    }
  },
  'pm-slider.required': async (page) => {
    // A slider always has a value, so a form takes it with and without `required`.
    for (const extra of ['required', '']) {
      const sent = await submitted(page, `<pm-slider label="Volume" name="volume" value="40" ${extra}></pm-slider><button id="probe-send">Send</button>`, (p) => p.locator('#probe-send').click());
      expect(sent).toEqual([['volume', '40']]);
    }
  },

  // What a click on the button does.
  'pm-button.type': async (page) => {
    const form = (type: string) => `<input name="note" value="kept"><pm-button id="probe-press" ${type}>Press</pm-button>`;
    const press = async (p: Page) => { await p.locator('#probe-form input').fill('typed'); await p.locator('#probe-press').click(); };
    expect(await submitted(page, form('type="submit"'), press)).toEqual([['note', 'typed']]);
    expect(await submitted(page, form('type="reset"'), press)).toEqual([]);
    expect(await page.locator('#probe-form input').inputValue()).toBe('kept');
    // Left out, it is a plain button: nothing is sent and nothing is put back.
    expect(await submitted(page, form(''), press)).toEqual([]);
    expect(await page.locator('#probe-form input').inputValue()).toBe('typed');
  },
  // A button that stands outside of its form sends it all the same.
  'pm-button.form': async (page) => {
    await mount(page, `<form id="probe-far"><input name="note" value="kept"></form><pm-button id="probe-with" type="submit" form="probe-far" name="action" value="save">Save</pm-button><pm-button id="probe-without" type="submit">Save</pm-button>`);
    await page.evaluate(() => {
      const form = document.querySelector<HTMLFormElement>('#probe-far')!;
      form.addEventListener('submit', (e) => { e.preventDefault(); form.dataset.sent = [...new FormData(form, e.submitter)].join(); });
    });
    const sent = () => page.locator('#probe-far').getAttribute('data-sent');
    await page.locator('#probe-without').click();
    expect(await sent()).toBeNull();
    await page.locator('#probe-with').click();
    expect(await sent()).toBe('note,kept,action,save');
  },
  'pm-button.value': async (page) => {
    const sent = await submitted(page, '<pm-button id="probe-save" type="submit" name="action" value="save">Save</pm-button><pm-button id="probe-draft" type="submit" name="action" value="draft">Draft</pm-button>', (p) => p.locator('#probe-draft').click());
    expect(sent).toEqual([['action', 'draft']]);
  },
  'pm-button.command': async (page) => {
    await mount(page, '<pm-button id="probe-show" commandfor="probe-dialog" command="show-modal">Open</pm-button><dialog id="probe-dialog"><pm-button id="probe-close" commandfor="probe-dialog" command="close">Close</pm-button></dialog>');
    const open = () => prop<boolean>(page, '#probe-dialog', 'open');
    await page.locator('#probe-show').click();
    expect(await open()).toBe(true);
    await page.locator('#probe-close').click();
    expect(await open()).toBe(false);
  },
  'pm-button.commandfor': async (page) => {
    await mount(page, '<pm-button id="probe-show" commandfor="probe-b" command="show-modal">Open</pm-button><dialog id="probe-a">A</dialog><dialog id="probe-b">B</dialog>');
    await page.locator('#probe-show').click();
    expect(await page.locator('#probe dialog').evaluateAll((all) => all.filter((d) => (d as HTMLDialogElement).open).map((d) => d.id))).toEqual(['probe-b']);
  },

  // The id or address of something else.
  'pm-tooltip.for': async (page) => {
    await mount(page, '<button id="probe-a">Bold</button> <button id="probe-b">Italic</button><pm-tooltip id="probe-tip" for="probe-b">Slanted text</pm-tooltip>');
    const open = () => page.locator('#probe-tip').evaluate((el) => el.matches(':popover-open'));
    expect(await page.locator('#probe-b').getAttribute('aria-describedby')).toBe('probe-tip');
    expect(await page.locator('#probe-a').getAttribute('aria-describedby')).toBeNull();
    await page.locator('#probe-a').focus();
    await pause(page, 100);
    expect(await open()).toBe(false);
    await page.locator('#probe-b').focus();
    await pause(page, 100);
    expect(await open()).toBe(true);
  },
  'pm-copy-button.for': async (page) => {
    await listen(page, 'pm-copy');
    await mount(page, '<code id="probe-code">bun add @prismora/elements</code><pm-copy-button for="probe-code" value="not this"></pm-copy-button>');
    await page.locator('#probe pm-copy-button button').click();
    await heard(page, 'pm-copy');
    expect((await seen(page, 'pm-copy'))[0]!.detail).toEqual({ value: 'bun add @prismora/elements' });
    expect(await page.evaluate(() => (window as Probe).pmCopied)).toBe('bun add @prismora/elements');
  },
  'pm-copy-button.value': async (page) => {
    await listen(page, 'pm-copy');
    await mount(page, '<pm-copy-button value="bun add @prismora/elements"></pm-copy-button>');
    await page.locator('#probe pm-copy-button button').click();
    await heard(page, 'pm-copy');
    expect(await page.evaluate(() => (window as Probe).pmCopied)).toBe('bun add @prismora/elements');
  },
  'pm-copy-button.copied-label': async (page) => {
    for (const [extra, said] of [['copied-label="On your clipboard"', 'On your clipboard'], ['', 'Copied']] as const) {
      await listen(page, 'pm-copy');
      await mount(page, `<pm-copy-button value="text" ${extra}></pm-copy-button>`);
      expect((await texts(page, '#probe pm-copy-button [aria-live]')).join()).toBe('');
      await page.locator('#probe pm-copy-button button').click();
      await heard(page, 'pm-copy');
      await pause(page, 50);
      expect((await texts(page, '#probe pm-copy-button [aria-live]')).join()).toBe(said);
    }
  },

  // Shown at another moment than a picture is taken.
  'pm-inline-edit.maxlength': async (page) => {
    for (const [extra, value] of [['maxlength="5"', 'abcde'], ['', 'abcdefgh']] as const) {
      await mount(page, `<pm-inline-edit label="Name" value="x" ${extra}></pm-inline-edit>`);
      await page.locator('#probe pm-inline-edit .text').click();
      await page.locator('#probe pm-inline-edit input').fill('');
      await page.locator('#probe pm-inline-edit input').pressSequentially('abcdefgh');
      await page.keyboard.press('Enter');
      expect(await prop<string>(page, '#probe pm-inline-edit', 'value')).toBe(value);
    }
  },
  // The names of the Save and Cancel buttons, shown only while editing.
  'pm-inline-edit.save-label': async (page) => {
    for (const [extra, name] of [['save-label="Guardar"', 'Guardar'], ['', 'Save']] as const) {
      await mount(page, `<pm-inline-edit label="Name" value="x" ${extra}></pm-inline-edit>`);
      await page.locator('#probe pm-inline-edit .text').click();
      expect(await page.locator('#probe pm-inline-edit button.pm-button').first().getAttribute('aria-label')).toBe(name);
    }
  },
  'pm-inline-edit.cancel-label': async (page) => {
    for (const [extra, name] of [['cancel-label="Cancelar"', 'Cancelar'], ['', 'Cancel']] as const) {
      await mount(page, `<pm-inline-edit label="Name" value="x" ${extra}></pm-inline-edit>`);
      await page.locator('#probe pm-inline-edit .text').click();
      expect(await page.locator('#probe pm-inline-edit button.pm-button').nth(1).getAttribute('aria-label')).toBe(name);
    }
  },
  'pm-inline-edit.required': async (page) => {
    for (const [extra, value, refused] of [['required', 'Website', ['Name cannot be empty.']], ['', '', []]] as const) {
      await mount(page, `<pm-inline-edit label="Name" value="Website" ${extra}></pm-inline-edit>`);
      await page.locator('#probe pm-inline-edit .text').click();
      await page.locator('#probe pm-inline-edit input').fill('');
      await page.keyboard.press('Enter');
      await pause(page, 50);
      expect(await texts(page, '#probe pm-inline-edit [role="alert"]')).toEqual([...refused]);
      expect(await prop<string>(page, '#probe pm-inline-edit', 'value')).toBe(value);
    }
  },
  'pm-form.summary-title': async (page) => {
    const form = (extra: string) => `<pm-form ${extra}><form><pm-input label="Work email" name="email" required></pm-input><pm-button id="probe-send" type="submit">Send</pm-button></form></pm-form>`;
    for (const [extra, title] of [['summary-title="Almost there"', 'Almost there'], ['', 'Please fix 1 field']] as const) {
      await mount(page, form(extra));
      await page.locator('#probe-send').click();
      expect(await texts(page, '#probe .pm-form-summary strong')).toEqual([title]);
    }
  },
  'pm-form.no-summary': async (page) => {
    const form = (extra: string) => `<pm-form ${extra}><form><pm-input label="Work email" name="email" required></pm-input><pm-button id="probe-send" type="submit">Send</pm-button></form></pm-form>`;
    await mount(page, form('no-summary'));
    await page.locator('#probe-send').click();
    // No list of problems: the first field that has one is focused instead.
    expect(await page.locator('#probe .pm-form-summary').count()).toBe(0);
    expect(await page.evaluate(() => document.activeElement?.localName)).toBe('pm-input');
    await mount(page, form(''));
    await page.locator('#probe-send').click();
    expect(await page.locator('#probe .pm-form-summary').count()).toBe(1);
  },
  'pm-toaster.position': async (page) => {
    for (const [extra, position] of [['position="top-start"', 'top-start'], ['', 'bottom-end']] as const) {
      await mount(page, `<pm-toaster ${extra}></pm-toaster><button id="probe-toast" data-toast="Saved">Save</button>`);
      await page.locator('#probe-toast').click();
      await page.locator('#probe pm-toaster .pm-toast').first().waitFor();
      expect(await page.locator('#probe pm-toaster .pm-toast').first().getAttribute('data-position')).toBe(position);
    }
  },
  'pm-toaster.max': async (page) => {
    const live = () => page.locator('#probe pm-toaster .pm-toast:not([data-closing])').count();
    for (const [extra, most] of [['max="2"', 2], ['', 4]] as const) {
      await mount(page, `<pm-toaster ${extra}></pm-toaster><button id="probe-toast" data-toast='{"title":"Saved","duration":60000}'>Save</button>`);
      for (let i = 0; i < 6; i++) await page.locator('#probe-toast').click();
      await pause(page, 200);
      expect(await live()).toBe(most);
    }
  },
  'pm-toaster.keep-position': on('phone', async (page) => {
    // On a phone toasts take the middle of the screen's width, unless the toaster keeps its corner.
    for (const [extra, position] of [['keep-position', 'bottom-end'], ['', 'bottom-center']] as const) {
      await mount(page, `<pm-toaster position="bottom-end" ${extra}></pm-toaster><button id="probe-toast" data-toast="Saved">Save</button>`);
      await page.locator('#probe-toast').click();
      await page.locator('#probe pm-toaster .pm-toast').first().waitFor();
      expect(await page.locator('#probe pm-toaster .pm-toast').first().getAttribute('data-position')).toBe(position);
    }
  }),
  'pm-tour.steps': async (page) => {
    await mount(page, `<button id="probe-target">New project</button><pm-tour id="probe-tour" ${STEPS}></pm-tour>`);
    await page.locator('#probe-tour').evaluate((el: El) => (el.start as () => void)());
    await page.locator('#probe-tour .pm-tour-card').waitFor();
    const card = (await texts(page, '#probe-tour .pm-tour-card')).join();
    expect(card).toContain('Probe title');
    expect(card).toContain('Probe step text');
    expect(card).toContain('1 of 1');
    // Without steps there is nothing to start.
    await mount(page, '<pm-tour id="probe-tour"></pm-tour>');
    await page.locator('#probe-tour').evaluate((el: El) => (el.start as () => void)());
    expect(await page.locator('#probe-tour .pm-tour-card').count()).toBe(0);
  },
  'pm-tour.label': async (page) => {
    for (const [extra, name] of [['label="Getting started"', 'Getting started'], ['', 'Tour']] as const) {
      await mount(page, `<button id="probe-target">New project</button><pm-tour id="probe-tour" ${STEPS} ${extra}></pm-tour>`);
      await page.locator('#probe-tour').evaluate((el: El) => (el.start as () => void)());
      expect(await page.locator('#probe-tour .pm-tour-card').getAttribute('aria-label')).toBe(name);
    }
  },
  'pm-share-button.url': async (page) => {
    const shared = async (extra: string) => {
      await mount(page, `<pm-share-button ${extra}></pm-share-button>`);
      await page.locator('#probe pm-share-button button').click();
      await pause(page, 100);
      return page.evaluate(() => (window as Probe).pmShared!);
    };
    expect((await shared('url="https://example.com/report"')).url).toBe('https://example.com/report');
    expect((await shared('')).url).toBe(page.url());
  },
  'pm-share-button.share-title': async (page) => {
    const shared = async (extra: string) => {
      await mount(page, `<pm-share-button ${extra}></pm-share-button>`);
      await page.locator('#probe pm-share-button button').click();
      await pause(page, 100);
      return page.evaluate(() => (window as Probe).pmShared!);
    };
    expect((await shared('share-title="Quarterly report"')).title).toBe('Quarterly report');
    expect((await shared('')).title).toBe(await page.title());
  },
  'pm-share-button.text': async (page) => {
    const shared = async (extra: string) => {
      await mount(page, `<pm-share-button ${extra}></pm-share-button>`);
      await page.locator('#probe pm-share-button button').click();
      await pause(page, 100);
      return page.evaluate(() => (window as Probe).pmShared!);
    };
    expect((await shared('text="Revenue grew 12%."')).text).toBe('Revenue grew 12%.');
    expect('text' in (await shared(''))).toBe(false);
  },
  'pm-cookie-consent.customize-label': async (page) => {
    for (const [extra, label] of [['customize-label="Let me choose"', 'Let me choose'], ['', 'Customize']] as const) {
      await mount(page, `<pm-cookie-consent storage-key="probe-consent" ${extra}></pm-cookie-consent>`);
      expect(await texts(page, '#probe pm-cookie-consent button[data-action="customize"]')).toEqual([label]);
    }
  },

  // The value an element stands for.
  'pm-checkbox.value': async (page) => {
    const press = (p: Page) => p.locator('#probe-send').click();
    expect(await submitted(page, '<pm-checkbox name="plan" value="pro" checked>Pro</pm-checkbox><button id="probe-send">Send</button>', press)).toEqual([['plan', 'pro']]);
    expect(await submitted(page, '<pm-checkbox name="plan" checked>Pro</pm-checkbox><button id="probe-send">Send</button>', press)).toEqual([['plan', 'on']]);
  },
  'pm-switch.value': async (page) => {
    const press = (p: Page) => p.locator('#probe-send').click();
    expect(await submitted(page, '<pm-switch name="alerts" value="email" checked>Alerts</pm-switch><button id="probe-send">Send</button>', press)).toEqual([['alerts', 'email']]);
    expect(await submitted(page, '<pm-switch name="alerts" checked>Alerts</pm-switch><button id="probe-send">Send</button>', press)).toEqual([['alerts', 'on']]);
  },
  'pm-segment.value': async (page) => {
    await listen(page, 'pm-change');
    await mount(page, '<pm-segmented label="View" value="list"><pm-segment value="list">List</pm-segment><pm-segment value="board">Board</pm-segment></pm-segmented>');
    await page.locator('#probe pm-segment').nth(1).click();
    expect(await prop<string>(page, '#probe pm-segmented', 'value')).toBe('board');
    expect((await seen(page, 'pm-change')).at(-1)!.detail).toEqual({ value: 'board' });
  },
  'pm-tag.value': async (page) => {
    await listen(page, 'pm-remove', true);
    await mount(page, '<pm-tag id="t-a" removable value="tag-7">Design</pm-tag> <pm-tag id="t-b" removable>Research</pm-tag>');
    await page.locator('#t-a [part="remove"]').click();
    await page.locator('#t-b [part="remove"]').click();
    // Left out, the tag's text is its value.
    expect((await seen(page, 'pm-remove')).map((e) => e.detail)).toEqual([{ value: 'tag-7' }, { value: 'Research' }]);
  },
  'pm-tree-item.value': async (page) => {
    await listen(page, 'pm-select');
    await mount(page, '<pm-tree label="Files"><pm-tree-item id="ti-a" label="index.ts" value="src/index.ts"></pm-tree-item><pm-tree-item id="ti-b" label="README.md"></pm-tree-item></pm-tree>');
    await page.locator('#ti-a [part="row"]').click();
    await page.locator('#ti-b [part="row"]').click();
    expect((await seen(page, 'pm-select')).map((e) => e.detail?.value)).toEqual(['src/index.ts', 'README.md']);
  },
  'pm-list-item.value': async (page) => {
    await listen(page, 'pm-select');
    await mount(page, '<pm-list label="Team"><pm-list-item id="li-a" heading="Ada Lovelace" value="user-1" interactive></pm-list-item><pm-list-item id="li-b" heading="Grace Hopper" interactive></pm-list-item></pm-list>');
    await page.locator('#li-a button').click();
    await page.locator('#li-b button').click();
    expect((await seen(page, 'pm-select')).map((e) => e.detail)).toEqual([{ value: 'user-1' }, { value: 'Grace Hopper' }]);
  },
};

/** Every unseen attribute as `pm-tag.attribute`: a star entry is every element that has the attribute. */
function unseenPairs(): string[] {
  const out: string[] = [];
  for (const key of unseenKeys().keys()) {
    if (ELSEWHERE[key] || !key.startsWith('*.')) { out.push(key); continue; }
    for (const c of MANIFEST.components) if (c.attributes.some((a) => a.name === key.slice(2))) out.push(`${c.tag}.${key.slice(2)}`);
  }
  return [...new Set(out)];
}

let browser: Browser;
let server: ReturnType<typeof serve>;
const contexts = {} as Record<Setting, BrowserContext>;

beforeAll(async () => {
  server = serve(SITE_BUILD);
  browser = await launch();
  // No service worker: the site's would answer the requests the checks answer themselves (`api()`).
  contexts.still = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  contexts.moving = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'no-preference', serviceWorkers: 'block' });
  contexts.phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', serviceWorkers: 'block' });
  for (const context of Object.values(contexts)) {
    // What leaves the page through the browser is kept where a check can read it: the clipboard and the share sheet.
    await context.addInitScript(() => {
      const w = window as Probe;
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text: string) => { w.pmCopied = text; } } });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async (data: ShareData) => { w.pmShared = data; } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
    });
  }
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => {
  await browser?.close();
  server?.stop(true);
});

describe('what an attribute a picture cannot show does', () => {
  for (const [key, check] of Object.entries(CHECKS)) {
    test(key, async () => {
      const { on: setting, run } = typeof check === 'function' ? { on: 'still' as const, run: check } : check;
      const tag = key.slice(0, key.indexOf('.'));
      const page = await contexts[setting].newPage();
      page.setDefaultTimeout(10_000);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      try {
        await page.goto(`http://localhost:${server.port}/components/${(CATALOG.find((e) => e.tag === tag)?.childOf ?? tag).slice(3)}/preview`);
        await elementDefined(page, tag);
        // Nothing left from another check: what is remembered belongs to this one.
        await page.evaluate(() => localStorage.clear());
        await run(page);
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    });
  }

  test('every attribute a picture cannot show has a check', () => {
    const missing = unseenPairs().filter((key) => !CHECKS[key] && !ELSEWHERE[key]);
    // Write its check above (what a person does, and what then happens), or name the test that has it in ELSEWHERE.
    expect(missing, 'in props-unseen.ts, with no check of what it does').toEqual([]);
  });

  test('every check is for an attribute props-unseen.ts lists, and the tests named in ELSEWHERE exist', () => {
    const pairs = new Set(unseenPairs());
    const elements = new Map(MANIFEST.components.map((c) => [c.tag, c]));
    const stale = Object.keys(CHECKS).filter((key) => !pairs.has(key) || !elements.get(key.slice(0, key.indexOf('.')))?.attributes.some((a) => a.name === key.slice(key.indexOf('.') + 1)));
    // An attribute that shows in a picture now belongs to props.test.ts alone: take its check out.
    expect(stale, 'a check for an attribute that is not in props-unseen.ts').toEqual([]);
    const gone = Object.entries(ELSEWHERE).filter(([key, [file, title]]) => !unseenKeys().has(key) || !readFileSync(join(import.meta.dir, file), 'utf8').includes(`test('${title}'`));
    expect(gone.map(([key, [file, title]]) => `${key}: ${file} › ${title}`), 'ELSEWHERE names a test that is not there, or an attribute that is not unseen').toEqual([]);
  });
});
