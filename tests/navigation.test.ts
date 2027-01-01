/**
 * Finding one's way, in a real browser (standalone build + prismora.css): the navigation and its filter, tabs, steps
 * and the wizard, pages, the list of contents, and the app shell around them. Real mouse and keys; every test writes
 * its own markup into an empty page. Runs in Chrome, Firefox and WebKit.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { eventually, launch, serve, updated } from './serve';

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
  page = await (await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' })).newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

beforeEach(async () => {
  await page.setViewportSize({ width: 1000, height: 800 });
  // A fresh document every time: going to the same address with another fragment would keep the page.
  await page.goto('about:blank');
  errors.length = 0;
  await page.goto(url);
  await page.waitForFunction(() => !!customElements.get('pm-wizard') && !!customElements.get('pm-nav-filter'));
});

/** Write markup into the page (`all`: in place of everything in it) and wait until every element in it has drawn. */
async function mount(html: string, all = false): Promise<void> {
  await page.evaluate(({ html, all }) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    if (all) document.body.style.padding = '0';
    (all ? document.body : document.getElementById('stage'))?.replaceChildren(tpl.content);
  }, { html, all });
  await updated(page);
}

/** Every test here ends the same way: nothing the page threw or logged as an error. */
const quiet = () => expect(errors.splice(0)).toEqual([]);
const press = async (...keys: string[]) => { for (const key of keys) await page.keyboard.press(key); };
/** The id of what has the focus: of the element, where it is a control in its shadow tree. */
const focus = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.localName);
const focused = (id: string) => eventually(async () => expect(await focus()).toBe(id));
/** The page never scrolls sideways. */
const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
const hash = () => page.evaluate(() => location.hash);
/** Set properties of an element, as a framework does. */
const set = (id: string, props: Record<string, unknown>) => page.evaluate(({ id, props }) => { Object.assign(document.getElementById(id) ?? {}, props); }, { id, props });

describe('navigation', () => {
  const BAR = `<pm-nav id="nav" presentation="bar" label="Main">
    <pm-nav-item id="one" href="/one" label="One"></pm-nav-item>
    <pm-nav-item id="projects" label="Projects"><pm-nav-item id="web" href="/web" label="Web"></pm-nav-item></pm-nav-item>
    <pm-nav-item id="three" href="/three" label="Three"></pm-nav-item>
    <pm-nav-item id="four" href="/four" label="Four"></pm-nav-item>
    <pm-nav-item id="five" href="/five" label="Five"></pm-nav-item>
    <pm-nav-item id="six" href="/six" label="Six"></pm-nav-item></pm-nav>`;
  /** The tabs that are seen, with what they say of the open page, and what lies under More. */
  const bar = () => page.evaluate(() => {
    const nav = document.getElementById('nav');
    const link = (el?: Element | null) => el?.shadowRoot?.querySelector('.pm-nav-link');
    const tabs = [...nav?.querySelectorAll('pm-nav-item:not(pm-nav-item *)') ?? []].filter((el) => el.checkVisibility());
    const more = nav?.shadowRoot?.querySelector('[part=more]');
    return {
      tabs: tabs.map((el) => el.id), here: [...tabs.map((el) => [el.id, link(el)?.getAttribute('aria-current')]), ['more', more?.getAttribute('aria-current')]].filter(([, is]) => is),
      more: [...nav?.shadowRoot?.querySelectorAll('#more .pm-nav-link') ?? []].map((el) => [el.querySelector('.pm-nav-label')?.textContent, el.getAttribute('href'), el.querySelector('.pm-nav-count')?.textContent ?? '']),
    };
  });

  test('the entry of the open page is marked when it comes after the address was read, too', async () => {
    await mount('<pm-nav id="nav" auto-current label="Main"><pm-nav-item id="a" href="/a" label="A"></pm-nav-item></pm-nav>');
    await page.evaluate(() => document.getElementById('nav')?.append(Object.assign(document.createElement('pm-nav-item'), { id: 'late', href: location.pathname, label: 'Here' })));
    await eventually(async () => expect(await page.evaluate(() => [...document.querySelectorAll('pm-nav-item[current]')].map((el) => el.id))).toEqual(['late']));
    quiet();
  });

  test('a tab bar follows the open page to a parent and to More, and More follows its entries', async () => {
    await mount(BAR);
    const open = async (path: string) => {
      await page.evaluate((path) => document.querySelector<HTMLElement & { syncCurrent(url: string): void }>('#nav')?.syncCurrent(path), path);
      await updated(page);
      return (await bar()).here;
    };
    expect(await open('/six')).toEqual([['more', 'true']]);
    expect(await open('/web')).toEqual([['projects', 'true']]);
    expect(await open('/one')).toEqual([['one', 'page']]);
    // An app that marks the entry itself.
    await set('one', { current: false });
    await set('five', { current: true, label: 'Reports', href: '/reports', count: 7 });
    await updated(page);
    expect(await bar()).toEqual({ tabs: ['one', 'projects', 'three', 'four'], here: [['more', 'true']], more: [['Reports', '/reports', '7'], ['Six', '/six', '']] });
    quiet();
  });

  test('an entry that the app hides is no tab and not under More', async () => {
    await mount(BAR.replace('id="three"', 'id="three" hidden'));
    expect((await bar()).tabs).toEqual(['one', 'projects', 'four', 'five', 'six']);
    expect((await bar()).more).toEqual([]);
    // Shown again later, and another one hidden, which has a place under More then.
    await set('three', { hidden: false });
    await set('six', { hidden: true });
    await eventually(async () => expect((await bar()).tabs).toEqual(['one', 'projects', 'three', 'four', 'five']));
    await set('six', { hidden: false });
    await eventually(async () => expect((await bar()).more.map(([name]) => name)).toEqual(['Five', 'Six']));
    // A group that is hidden takes its entries along.
    await mount(BAR.replace('<pm-nav-item id="one"', '<pm-nav-group hidden label="Old"><pm-nav-item id="zero" href="/zero" label="Zero"></pm-nav-item></pm-nav-group><pm-nav-item id="one"').replace(/<pm-nav-item id="six".*?<\/pm-nav-item>/, ''));
    expect((await bar()).tabs).toEqual(['one', 'projects', 'three', 'four', 'five']);
    quiet();
  });

  for (const form of ['icons', 'rail', 'top', 'bar']) {
    test(`a third level opens in one go (presentation="${form}")`, async () => {
      await mount(`<pm-nav id="nav" presentation="${form}" label="Main"><pm-nav-item id="projects" icon="box" label="Projects">
        <pm-nav-item id="site" href="#site" label="Website"></pm-nav-item>
        <pm-nav-item id="archive" label="Archive"><pm-nav-item id="year" href="#year" label="Year 2025"></pm-nav-item></pm-nav-item></pm-nav-item></pm-nav>`);
      const link = (id: string) => page.locator(`#${id} .pm-nav-link`).first();
      await link('projects').click();
      await link('archive').click();
      await link('year').click();
      expect(await hash()).toBe('#year');
      await link('site').waitFor({ state: 'hidden' });
      quiet();
    });
  }

  test('a top row with more entries than fit scrolls in itself, to the page that is open', async () => {
    const items = Array.from({ length: 18 }, (_, i) => `<pm-nav-item id="n${i}" href="#n${i}" label="Entry ${i}"${i === 14 ? ' current' : ''}></pm-nav-item>`).join('');
    await mount(`<pm-app layout="top"><aside class="pm-app-side" aria-label="Site"><pm-nav id="nav" label="Main">${items}</pm-nav></aside>
      <div class="pm-app-main"><main class="pm-app-content"><h1>Orders</h1></main></div></pm-app>`, true);
    const seen = (id: string) => page.evaluate((id) => {
      const at = document.getElementById(id)?.getBoundingClientRect();
      return !!at && at.width > 0 && at.left >= 0 && at.right <= innerWidth + 1;
    }, id);
    for (const width of [768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await eventually(async () => expect(await page.locator('#nav').getAttribute('data-top')).not.toBeNull());
      await fits();
    }
    await eventually(async () => expect(await seen('n14')).toBe(true));
    // The keyboard gets to every one of them, and sees it.
    await page.locator('#n17').focus();
    expect(await seen('n17')).toBe(true);
    // The classes alone do the same.
    const links = Array.from({ length: 18 }, (_, i) => `<div class="pm-nav-item"><a class="pm-nav-link" data-top id="l${i}" href="#l${i}"><span class="pm-nav-label">Entry ${i}</span></a></div>`).join('');
    await mount(`<nav class="pm-nav" data-top aria-label="Main"><div class="pm-nav-list" role="list">${links}</div></nav>`, true);
    await fits();
    await page.locator('#l17').focus();
    expect([await seen('l17'), await page.locator('#l17 .pm-nav-label').evaluate((el) => el.scrollWidth - el.clientWidth)]).toEqual([true, 0]);
    quiet();
  });

  test('an entry without an address is a button, in every form', async () => {
    const out = '<pm-nav-item id="out" icon="x" label="Log out"></pm-nav-item>';
    const clicks = () => page.evaluate(() => (window as unknown as { clicks: number }).clicks);
    const count = () => page.evaluate(() => { Object.assign(window, { clicks: 0 }); document.getElementById('out')?.addEventListener('click', () => { (window as unknown as { clicks: number }).clicks++; }); });
    for (const form of ['list', 'icons', 'rail', 'top', 'bar']) {
      await mount(`<a id="before" href="#x">Before</a><pm-nav id="nav" presentation="${form}" label="Main">${out}</pm-nav>`);
      await count();
      expect([form, await page.getByRole('button', { name: 'Log out' }).count()]).toEqual([form, 1]);
      await page.locator('#before').focus();
      await press('Tab');
      expect([form, await focus()]).toEqual([form, 'out']);
      await press('Enter', 'Space');
      expect([form, await clicks()]).toEqual([form, 2]);
    }
    // Under More it is drawn a second time: a press there is one on the entry.
    await mount(BAR.replace('</pm-nav>', `${out}</pm-nav>`));
    await count();
    await page.getByRole('button', { name: 'More' }).click();
    await page.getByRole('button', { name: 'Log out' }).click();
    expect(await clicks()).toBe(1);
    quiet();
  });
});

describe('a filter around a navigation', () => {
  const field = () => page.locator('#filter input');
  const shown = () => page.evaluate(() => [...document.querySelectorAll('pm-nav-item')].filter((el) => el.checkVisibility()).map((el) => el.id));

  test('it finds entries that got their name as a property', async () => {
    await page.evaluate(() => {
      const item = (id: string, label: string) => Object.assign(document.createElement('pm-nav-item'), { id, label, href: `#${id}` });
      const nav = document.createElement('pm-nav');
      nav.append(item('frameworks', 'Frameworks'), item('install', 'Install'));
      const filter = Object.assign(document.createElement('pm-nav-filter'), { id: 'filter', label: 'Filter pages' });
      filter.append(nav);
      document.getElementById('stage')?.append(filter);
    });
    await updated(page);
    await field().fill('frame');
    await eventually(async () => expect(await shown()).toEqual(['frameworks']));
    await field().fill('nothing like it');
    await eventually(async () => expect(await shown()).toEqual([]));
    quiet();
  });

  test('the arrow keys go through the entries that are seen; a match in a closed parent is seen; Enter opens the first that can be opened', async () => {
    await mount(`<pm-nav-filter id="filter" label="Filter pages"><pm-nav label="Docs">
      <pm-nav-item id="start" href="#start" label="Start"></pm-nav-item>
      <pm-nav-item id="old" href="#old" label="Cloud (old)" disabled></pm-nav-item>
      <pm-nav-item id="deploy" label="Deploy"><pm-nav-item id="cloudflare" href="#cloudflare" label="Cloudflare"></pm-nav-item><pm-nav-item id="vercel" href="#vercel" label="Vercel"></pm-nav-item></pm-nav-item>
      <pm-nav-item id="theme" href="#theme" label="Theme"></pm-nav-item></pm-nav></pm-nav-filter>`);
    await field().focus();
    for (const [key, id] of [['ArrowDown', 'start'], ['ArrowDown', 'deploy'], ['ArrowDown', 'theme'], ['ArrowUp', 'deploy'], ['ArrowUp', 'start']] as const) {
      await press(key);
      expect(await focus()).toBe(id);
    }
    await field().fill('cloud');
    await eventually(async () => expect(await shown()).toEqual(['deploy', 'cloudflare']));
    await field().press('Enter');
    expect(await hash()).toBe('#cloudflare');
    // The parent is closed again without the text, as it was.
    await field().fill('');
    await eventually(async () => expect(await shown()).toEqual(['start', 'old', 'deploy', 'theme']));
    quiet();
  });
});

describe('tabs', () => {
  const NAMES = ['one', 'two', 'three', 'four'];
  const tab = (name: string, more = '') => `<pm-tab id="${name}"${more}>${name}</pm-tab>`;
  const panel = (name: string) => `<pm-tab-panel id="${name}-panel">Panel ${name}</pm-tab-panel>`;
  /** The tab on show, its number, the panel that is seen, and the numbers the app was told. */
  const open = () => page.evaluate(() => {
    const tabs = document.querySelector<HTMLElement & { selected: number }>('#tabs');
    return {
      tab: tabs?.querySelector('pm-tab[aria-selected="true"]')?.id, selected: tabs?.selected,
      panel: [...tabs?.querySelectorAll('pm-tab-panel:not([hidden])') ?? []].map((el) => el.id).join(),
      told: (window as unknown as { told?: number[] }).told ?? [],
    };
  });
  /** Note what the app is told from now on. */
  const listen = () => page.evaluate(() => {
    const told: number[] = [];
    Object.assign(window, { told });
    document.getElementById('tabs')?.addEventListener('pm-change', (e) => { if (e instanceof CustomEvent) told.push(e.detail.index); });
  });
  /** `keeps`: who takes the tab away. The element, the app at once, or the app when it has drawn its list anew. */
  const files = async (selected: number, keeps: string) => {
    await mount(`<pm-tabs id="tabs" label="Files" selected="${selected}">${NAMES.map((n) => tab(n, ' closable')).join('')}${NAMES.map(panel).join('')}</pm-tabs>`);
    await listen();
    await page.evaluate((keeps) => {
      document.getElementById('tabs')?.addEventListener('pm-close', (e) => {
        if (keeps === 'element' || !(e instanceof CustomEvent)) return;
        e.preventDefault();
        const { id } = e.detail.tab;
        const drop = () => { for (const el of [id, `${id}-panel`]) document.getElementById(el)?.remove(); };
        if (keeps === 'app') drop(); else setTimeout(drop);
      });
    }, keeps);
  };

  for (const keeps of ['element', 'app', 'app, later']) {
    test(`closing a tab leaves the open one open, and the focus on a tab (taken away by the ${keeps})`, async () => {
      await files(2, keeps);
      await page.locator('#one .pm-tab-close').click();
      await eventually(async () => expect(await open()).toEqual({ tab: 'three', selected: 1, panel: 'three-panel', told: [1] }));
      // The open one is closed, and it is the last: the one before it opens and has the focus.
      await files(3, keeps);
      await page.locator('#four').focus();
      await press('Delete');
      await eventually(async () => expect(await open()).toEqual({ tab: 'three', selected: 2, panel: 'three-panel', told: [2] }));
      await focused('three');
      quiet();
    });
  }

  test('a tab with another text keeps its count and its close button, and what is wide in a panel scrolls there', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount(`<pm-tabs id="tabs" label="Files">${tab('one', ' closable count="3"')}<pm-tab-panel><div style="overflow: auto"><pre style="inline-size: 3000px">Code</pre></div></pm-tab-panel></pm-tabs>`);
    await fits();
    // As a framework writes the one text of an element.
    await page.evaluate(() => { const el = document.getElementById('one'); if (el) el.textContent = 'Report.md'; });
    const parts = page.locator('#one').locator('.pm-tab-count, .pm-tab-close');
    expect([await parts.count(), await parts.first().isVisible(), await parts.last().isVisible()]).toEqual([2, true, true]);
    quiet();
  });

  test('a tab that is asked for opens when it comes', async () => {
    await mount(`<pm-tabs id="tabs" label="Files" selected="2">${tab('one')}${panel('one')}</pm-tabs>`);
    expect((await open()).tab).toBe('one');
    await page.evaluate(({ tabs, panels }) => {
      document.getElementById('one')?.insertAdjacentHTML('afterend', tabs);
      document.getElementById('tabs')?.insertAdjacentHTML('beforeend', panels);
    }, { tabs: tab('two') + tab('three'), panels: panel('two') + panel('three') });
    await eventually(async () => expect(await open()).toEqual({ tab: 'three', selected: 2, panel: 'three-panel', told: [] }));
    quiet();
  });

  test('a form over two tabs opens the one with the field that is missing', async () => {
    const TABS = `<pm-tabs id="tabs" label="Account">${tab('one')}${tab('two')}
      <pm-tab-panel id="one-panel"><pm-input id="name" name="name" label="Name" value="Ada"></pm-input></pm-tab-panel>
      <pm-tab-panel id="two-panel"><label>IBAN <input id="iban" name="iban" required></label><pm-input id="city" name="city" label="City" required></pm-input></pm-tab-panel></pm-tabs>`;
    for (const first of ['iban', 'city']) {
      await mount(`<form action="#sent">${TABS}<button id="save">Save</button></form>`);
      if (first === 'city') await page.evaluate(() => { document.getElementById('iban')?.removeAttribute('required'); });
      await listen();
      // A script that only asks whether all is there, as some do at each key, leaves the person where they are.
      await page.locator('#name input').focus();
      expect(await page.evaluate(() => [document.forms[0]?.checkValidity(), document.getElementById('two-panel')?.hasAttribute('hidden')])).toEqual([false, true]);
      await updated(page);
      expect([await open(), await focus()]).toEqual([{ tab: 'one', selected: 0, panel: 'one-panel', told: [] }, 'name']);
      await page.locator('#save').click();
      await eventually(async () => expect(await open()).toEqual({ tab: 'two', selected: 1, panel: 'two-panel', told: [1] }));
      await focused(first);
    }
    // In a pm-form the links of its summary lead there, too.
    await mount(`<pm-form><form action="#sent">${TABS}<pm-button id="save" type="submit">Save</pm-button></form></pm-form>`);
    await page.locator('#save').click();
    await page.getByRole('link', { name: /City/ }).click();
    await eventually(async () => expect((await open()).tab).toBe('two'));
    await focused('city');
    expect(await hash()).not.toBe('#sent');
    quiet();
  });
});

describe('steps and the wizard', () => {
  const GERMAN = ['Rechnungsadresse', 'Zahlungsinformationen', 'Zusammenfassung', 'Bestellbestätigung'];
  const LONG = ['Rechnungsadresse und abweichende Lieferadresse', 'Zahlungsinformationen und Gutscheine', 'Zusammenfassung', 'Bestellbestätigung und Versand'];

  /** The names that are seen, and what lies over the next one: a name, or the number of a marker. */
  const names = () => page.evaluate(() => {
    const steps = document.querySelector('pm-steps') ?? document.querySelector('pm-wizard')?.shadowRoot?.querySelector('pm-steps');
    const seen = [...steps?.querySelectorAll('pm-step') ?? []].flatMap((el) => {
      const text = el.shadowRoot?.querySelector('.pm-step-label')?.firstChild;
      const range = document.createRange();
      if (text) range.selectNodeContents(text.parentElement ?? text);
      if (text) range.setEndAfter(text.parentElement?.childNodes[1] ?? text);
      const at = range.getBoundingClientRect();
      return at.width > 2 && !el.shadowRoot?.querySelector('.pm-step-text.pm-visually-hidden') ? [{ name: el.getAttribute('label') ?? '', left: Math.round(at.left), right: Math.round(at.right) }] : [];
    });
    const markers = [...steps?.querySelectorAll('pm-step') ?? []].map((el) => el.shadowRoot?.querySelector('.pm-step-marker')?.getBoundingClientRect());
    return {
      seen: seen.map((n) => n.name),
      over: [...seen.filter((n, i) => seen.some((m, j) => j > i && m.left < n.right)).map((n) => n.name), ...markers.flatMap((m, i) => ((markers[i + 1]?.left ?? 1e6) < (m?.right ?? 0) - 1 ? [i] : []))],
    };
  });

  test('names with one long word are never printed over each other, and the page does not get wider', async () => {
    // As wide as the window: at 900 px there is room for every name, whatever font an engine draws.
    await page.evaluate(() => { document.getElementById('stage')?.style.setProperty('max-inline-size', 'none'); });
    for (const [width, all] of [[320, GERMAN], [320, LONG], [390, GERMAN], [480, GERMAN], [900, GERMAN], [900, LONG]] as const) {
      await page.setViewportSize({ width, height: 800 });
      const list = all.map((label) => `<pm-step label="${label}"></pm-step>`).join('');
      const wizard = all.map((label) => `<pm-wizard-step label="${label}">${label}</pm-wizard-step>`).join('');
      for (let current = 0; current < 4; current++) {
        for (const html of [`<pm-steps current="${current}">${list}</pm-steps>`, `<pm-wizard current="${current}" label="Order">${wizard}</pm-wizard>`]) {
          await mount(html);
          await eventually(async () => expect((await names()).seen).toEqual(width === 900 ? all : [all[current] ?? '']));
          expect([width, current, (await names()).over]).toEqual([width, current, []]);
          await fits();
        }
      }
    }
    // Text twice as large takes twice the room.
    await page.setViewportSize({ width: 480, height: 800 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    await mount(`<pm-wizard label="Order">${['Shipping address', 'Payment method', 'Summary', 'Confirmation'].map((n) => `<pm-wizard-step label="${n}">${n}</pm-wizard-step>`).join('')}</pm-wizard>`);
    await eventually(async () => expect(await names()).toEqual({ seen: ['Shipping address'], over: [] }));
    await fits();
    quiet();
  });

  test('a step that can be pressed shows that it has the focus', async () => {
    await mount('<a id="before" href="#x">Before</a><pm-steps clickable current="1"><pm-step label="Cart"></pm-step><pm-step label="Pay"></pm-step></pm-steps>');
    await page.locator('#before').focus();
    await press('Tab');
    const ring = await page.evaluate(() => {
      const el = document.querySelector('pm-step')?.shadowRoot?.activeElement;
      const css = el && getComputedStyle(el);
      return [el?.getAttribute('aria-label'), css?.outlineStyle, Number.parseFloat(css?.outlineWidth ?? '')];
    });
    expect(ring).toEqual(['Go to step 1: Cart', 'solid', 2]);
    quiet();
  });

  test('a longer name that comes later is given its room, too', async () => {
    await page.setViewportSize({ width: 600, height: 800 });
    await mount('<pm-steps current="1"><pm-step label="Address"></pm-step><pm-step id="pay" label="Payment"></pm-step><pm-step label="Summary"></pm-step><pm-step label="Done"></pm-step></pm-steps>');
    const seen = (n: number) => eventually(async () => {
      const now = await names();
      expect([now.seen.length, now.over]).toEqual([n, []]);
    });
    await seen(4);
    await set('pay', { label: 'Donaudampfschifffahrtsgesellschaftskapitänsrechnung' });
    await seen(1);
    await set('pay', { label: 'Payment' });
    await seen(4);
    // Eight names have no room there, and four have it again.
    await page.evaluate(() => { document.querySelector('pm-steps')?.insertAdjacentHTML('beforeend', ['Gift', 'Voucher', 'Cover', 'Delivery'].map((name) => `<pm-step class="late" label="${name}"></pm-step>`).join('')); });
    await seen(1);
    await page.evaluate(() => { for (const el of document.querySelectorAll('.late')) el.remove(); });
    await seen(4);
    quiet();
  });

  test('the wizard stays on the step that is open, and an error on its own step, when others come and go', async () => {
    const step = (name: string, html = name) => `<pm-wizard-step id="${name}" label="${name}">${html}</pm-wizard-step>`;
    const state = () => page.evaluate(() => {
      const wizard = document.querySelector<HTMLElement & { current: number }>('#wizard');
      return {
        shown: [...wizard?.querySelectorAll('pm-wizard-step') ?? []].filter((el) => el.checkVisibility()).map((el) => el.id), current: wizard?.current,
        wrong: [...wizard?.shadowRoot?.querySelectorAll('pm-step[status=error]') ?? []].map((el) => el.getAttribute('label')),
        told: (window as unknown as { told: unknown[] }).told,
      };
    });
    const before = [{ index: 1, previous: 0 }, { index: 2, previous: 1 }];
    await mount(`<pm-wizard id="wizard" label="Order">${step('account')}${step('address')}${step('billing', '<pm-input label="IBAN" required></pm-input>')}${step('review')}</pm-wizard>`);
    await page.evaluate(() => {
      const told: unknown[] = [];
      Object.assign(window, { told });
      document.getElementById('wizard')?.addEventListener('pm-change', (e) => { if (e instanceof CustomEvent) told.push(e.detail); });
    });
    const next = page.locator('#wizard .pm-wizard-next');
    await next.click();
    await next.click();
    await next.click();
    expect(await state()).toEqual({ shown: ['billing'], current: 2, wrong: ['billing'], told: before });
    // One before it goes and comes back: the open step has another number, and it is no news.
    await page.evaluate(() => { const el = document.getElementById('account'); el?.remove(); Object.assign(window, { account: el }); });
    await eventually(async () => expect(await state()).toEqual({ shown: ['billing'], current: 1, wrong: ['billing'], told: before }));
    await page.evaluate(() => { document.getElementById('wizard')?.prepend((window as unknown as { account: Node }).account); });
    await eventually(async () => expect(await state()).toEqual({ shown: ['billing'], current: 2, wrong: ['billing'], told: before }));
    // One after it.
    await page.evaluate(() => { document.getElementById('review')?.remove(); });
    await eventually(async () => expect(await page.locator('#wizard .pm-wizard-next').textContent()).toBe('Finish'));
    expect(await state()).toEqual({ shown: ['billing'], current: 2, wrong: ['billing'], told: before });
    // The open one itself: the app hears which one is there now.
    await page.evaluate(() => { document.getElementById('billing')?.remove(); });
    await eventually(async () => expect(await state()).toEqual({ shown: ['address'], current: 1, wrong: [], told: [...before, { index: 1, previous: 2 }] }));
    // An app that takes a step in and says which one is to be seen has its way.
    await page.evaluate(() => {
      const wizard = document.querySelector<HTMLElement & { current: number }>('#wizard');
      wizard?.prepend(Object.assign(document.createElement('pm-wizard-step'), { id: 'first', label: 'first' }));
      if (wizard) wizard.current = 0;
    });
    await eventually(async () => expect(await state()).toMatchObject({ shown: ['first'], current: 0 }));
    quiet();
  });
});

describe('pages', () => {
  test('a narrow screen says which page it is and of how many, and says it again after a press', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount('<pm-pagination id="pages" page="7" pages="24"></pm-pagination>');
    expect(await page.locator('#pages').ariaSnapshot()).toContain('Page 7 of 24');
    const status = page.locator('#pages .pm-page-compact');
    expect(await status.getAttribute('aria-live')).toBe('polite');
    await page.getByRole('button', { name: 'Next page' }).click();
    expect(await page.locator('#pages').ariaSnapshot()).toContain('Page 8 of 24');
    quiet();
  });

  test('the focus stays in it when the arrow that was pressed is off at the end', async () => {
    const at = () => page.evaluate(() => document.getElementById('pages')?.shadowRoot?.activeElement?.getAttribute('aria-label'));
    for (const [width, end] of [[390, 'Previous page'], [1000, 'Page 24']] as const) {
      await page.setViewportSize({ width, height: 800 });
      await mount('<pm-pagination id="pages" page="22" pages="24"></pm-pagination>');
      await page.getByRole('button', { name: 'Next page' }).focus();
      await press('Enter');
      expect([width, await at()]).toEqual([width, 'Next page']);
      await press('Enter');
      await eventually(async () => expect([width, await at()]).toEqual([width, end]));
    }
    // Or where the app puts it, on the first of the new rows.
    await mount('<h2 id="rows" tabindex="-1">Rows</h2><pm-pagination id="pages" page="2" pages="24"></pm-pagination>');
    await page.evaluate(() => { document.getElementById('pages')?.addEventListener('pm-change', () => document.getElementById('rows')?.focus()); });
    await page.getByRole('button', { name: 'Next page' }).focus();
    await press('Enter');
    await updated(page);
    expect([await page.locator('#pages').getAttribute('page'), await focus()]).toEqual(['3', 'rows']);
    quiet();
  });
});

describe('a list of contents', () => {
  const article = (title: string) => ['install', 'usage', 'options'].map((id) => `<h2 id="${id}">${title}: ${id}</h2><p style="block-size: 60rem">Text</p>`).join('');
  const marked = () => page.evaluate(() => [...document.querySelectorAll('#toc a[aria-current]')].map((a) => a.textContent).join());
  const list = (to = '') => `<pm-toc id="toc" style="position: fixed; inset: 0 0 auto auto"><nav class="pm-toc" aria-label="On this page">
    <a href="${to}#install">Install</a><a href="${to}#usage">Usage</a><a href="${to}#options">Options</a></nav></pm-toc>`;
  const read = (id: string) => page.evaluate((id) => { document.getElementById(id)?.scrollIntoView(); }, id);

  test('it marks an article that comes after it, and the next one with sections of the same names', async () => {
    await mount(`${list()}<div id="article"></div>`);
    await page.evaluate((html) => document.getElementById('article')?.insertAdjacentHTML('beforeend', html), article('One'));
    await eventually(async () => expect(await marked()).toBe('Install'));
    await read('usage');
    await eventually(async () => expect(await marked()).toBe('Usage'));
    // Another article in its place, read from the top.
    await page.evaluate((html) => { const el = document.getElementById('article'); if (el) el.innerHTML = html; scrollTo(0, 0); }, article('Two'));
    await eventually(async () => expect(await marked()).toBe('Install'));
    await read('options');
    await eventually(async () => expect(await marked()).toBe('Options'));
    quiet();
  });

  test("it takes links with the page's own address, and marks the section when its view is shown", async () => {
    await mount(`${list('/tests/fixtures/workflows.html')}<div id="article" hidden>${article('One')}</div>`);
    expect(await marked()).toBe('');
    await page.evaluate(() => { document.getElementById('article')?.removeAttribute('hidden'); });
    await eventually(async () => expect(await marked()).toBe('Install'));
    await read('usage');
    await eventually(async () => expect(await marked()).toBe('Usage'));
    // A link to a section of another page has none here.
    await mount(`${list('/elsewhere')}${article('One')}`);
    await read('usage');
    // A mark comes with the frame after the scroll.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
    expect(await marked()).toBe('');
    quiet();
  });
});

describe('the app shell', () => {
  const shell = (content: string, bar = '', app = '') => `<pm-app id="app" ${app}>
    <aside class="pm-app-side" aria-label="Site"><pm-nav id="nav" label="Main"><pm-nav-item id="home" href="#home" label="Home"></pm-nav-item><pm-nav-item id="orders" href="#orders" label="Orders"></pm-nav-item></pm-nav></aside>
    <div class="pm-app-main"><pm-app-bar id="bar" nav-toggle ${bar}></pm-app-bar><main class="pm-app-content">${content}</main></div>
    <aside class="pm-app-detail" id="detail" aria-label="Details"><button id="edit" type="button">Edit</button><button id="done" type="button">Done</button></aside></pm-app>`;
  const inert = () => page.evaluate(() => ['.pm-app-side', '.pm-app-main', '.pm-app-detail'].filter((of) => document.querySelector<HTMLElement>(of)?.inert));

  test('the bar has the title of the page that is open', async () => {
    const title = () => page.locator('#bar .pm-app-bar-title').textContent();
    for (const mobile of [false, true]) {
      await page.setViewportSize({ width: 390, height: 800 });
      await page.evaluate((on) => document.documentElement.toggleAttribute('mobile', on), mobile);
      await mount(shell('<h1 id="title">Home</h1>', 'title-mode="inline"'), true);
      expect(await title()).toBe('Home');
      // The text changes in place, as a router does that keeps the element.
      await page.evaluate(() => { const text = document.getElementById('title')?.firstChild; if (text) text.nodeValue = 'Orders'; });
      await eventually(async () => expect(await title()).toBe('Orders'));
      // The whole page is another one.
      await page.evaluate(() => { const main = document.querySelector('main'); if (main) main.innerHTML = '<h1>Team</h1>'; });
      await eventually(async () => expect(await title()).toBe('Team'));
    }
    quiet();
  });

  test('the drawer has the focus while it is open, and the page behind it waits', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount(shell('<h1>Orders</h1><a id="first" href="#first">First link</a>'), true);
    await page.getByRole('button', { name: 'Menu' }).focus();
    await press('Enter');
    await eventually(async () => expect(await inert()).toEqual(['.pm-app-main', '.pm-app-detail']));
    await press('Tab');
    expect(await focus()).toBe('home');
    await press('Escape');
    await focused('bar');
    expect(await inert()).toEqual([]);
    // What the app has made inert itself stays so.
    await page.evaluate(() => { const main = document.querySelector<HTMLElement>('.pm-app-main'); if (main) main.inert = true; });
    await page.evaluate(() => { const app = document.querySelector<HTMLElement & { toggleNav(): void }>('#app'); app?.toggleNav(); app?.toggleNav(); });
    await updated(page);
    expect(await inert()).toEqual(['.pm-app-main']);
    quiet();
  });

  test('a detail pane that fills a phone is all there is for the keyboard, until Escape closes it', async () => {
    await page.setViewportSize({ width: 390, height: 800 });
    await mount(shell('<h1>Orders</h1><button id="more" type="button">More</button>'), true);
    await page.locator('#more').focus();
    await page.evaluate(() => { document.querySelector<HTMLElement & { showDetail(): void }>('#app')?.showDetail(); });
    await focused('detail');
    await press('Tab');
    expect(await focus()).toBe('edit');
    await press('Shift+Tab');
    expect(['more', 'bar', 'home', 'orders']).not.toContain(await focus() ?? '');
    expect(await inert()).toEqual(['.pm-app-side', '.pm-app-main']);
    await page.locator('#edit').focus();
    await press('Escape');
    await focused('more');
    expect(await inert()).toEqual([]);
    quiet();
  });

  test('what has the focus, or a link leads to, is seen between the bars', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => `<p style="block-size: 3.3rem; margin: 0"><a id="l${i}" href="#l${i}">Link ${i}</a></p>`).join('');
    /** The middle of what has the focus is what a mouse would hit there. (WebKit scrolls to it in the frame after the key.) */
    const covered = () => page.evaluate(async () => {
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      const el = document.activeElement;
      const at = el?.getBoundingClientRect();
      if (!el || !at || !/^l\d+$/.test(el.id)) return [];
      const hit = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2);
      return hit && (el === hit || el.contains(hit)) ? [] : [el.id];
    });
    await page.setViewportSize({ width: 390, height: 600 });
    for (const [mobile, key, from] of [[false, 'Shift+Tab', 'l39'], [true, 'Tab', 'l0']] as const) {
      await page.evaluate((on) => document.documentElement.toggleAttribute('mobile', on), mobile);
      await mount(shell(`<h1>Orders</h1>${rows}<h2 id="part">Part</h2><p style="block-size: 60rem"></p>`), true);
      await page.locator(`#${from}`).focus();
      const hidden: string[] = [];
      for (let i = 0; i < 30; i++) { await press(key); hidden.push(...await covered()); }
      expect([key, hidden]).toEqual([key, []]);
    }
    await page.evaluate(() => { location.hash = '#part'; });
    const [top = 0, under = 0] = await page.evaluate(() => [document.getElementById('part')?.getBoundingClientRect().top, document.getElementById('bar')?.getBoundingClientRect().bottom]);
    expect(top).toBeGreaterThanOrEqual(under);
    quiet();
  });

  test('on paper a table is as wide as the sheet, and what floats over the page is not there', async () => {
    const row = '<tr><td>Ada Lovelace</td><td>ada@example.com</td><td>12 December</td><td class="pm-num">120</td></tr>';
    await page.setViewportSize({ width: 703, height: 900 });
    await mount(shell(`<h1>Orders</h1><pm-table id="table"><table><thead><tr><th>Name</th><th>Address</th><th>Date</th><th>Total</th></tr></thead><tbody>${row.repeat(4)}</tbody></table></pm-table><pm-fab id="fab" label="New" icon="plus"></pm-fab>`), true);
    await page.emulateMedia({ media: 'print' });
    try {
      const { table, sheet, fab } = await page.evaluate(() => {
        const wide = (of: string) => document.querySelector(of)?.getBoundingClientRect().width ?? 0;
        return { table: wide('#table'), sheet: innerWidth, fab: wide('#fab') };
      });
      expect(table).toBeGreaterThan(sheet * 0.9);
      expect(fab).toBe(0);
    } finally { await page.emulateMedia({ media: null }); }
    quiet();
  });
});

test('a menu is called as what opens it, unless it has a name of its own', async () => {
  await mount(`<button id="a" popovertarget="m" aria-haspopup="menu">Actions</button> <button id="b" popovertarget="m" aria-haspopup="menu">More</button>
    <pm-menu id="m"><button role="menuitem">Rename</button></pm-menu>
    <button id="c" popovertarget="n" aria-haspopup="menu">File</button><pm-menu id="n" aria-label="Of this file"><button role="menuitem">Open</button></pm-menu>`);
  for (const [button, name] of [['a', 'Actions'], ['b', 'More'], ['c', 'Of this file']] as const) {
    await page.locator(`#${button}`).click();
    await eventually(async () => expect(await page.getByRole('menu', { name, exact: true }).count()).toBe(1));
    await press('Escape');
  }
  quiet();
});
