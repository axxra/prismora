/**
 * Templates are meant to be used as they are, so they are tested like an app (against the built site's preview pages):
 *
 *   - no template is wider than the screen at 320, 820, 1280 and 1920 px;
 *   - every application page highlights its own item in the navigation (or its parent's: an order, Orders);
 *   - a template with a behaviour module works: each of its controls changes something, and its loading, empty and
 *     error states can be reached.
 *
 * To run with a generated project instead, use PRISMORA_TEMPLATE=react bun test tests/templates.test.ts.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Download, Page } from 'playwright-core';
import { PATTERNS, PATTERN_ROUTES } from '../packages/elements/src/patterns';
import { layoutProblems } from './layout-problems';
import { buildTemplates, templateTarget, templateTargets } from './template-app';
import { BROWSER, eventually, launch, serve, tap, updated } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
const errors: string[] = [];
let fixture: ReturnType<typeof buildTemplates> | undefined;
/** Dialogs that closed and left the focus on nothing, for each page. */
declare global { interface Window { focusLost?: Promise<string>[]; shifts?: number[]; shifted?: string[] } }
const route = (id: string) => Object.entries(PATTERN_ROUTES).find(([, value]) => value === id)?.[0];
const link = (id: string) => {
  if (!templateTarget) return `/examples/${id}/preview`;
  const path = route(id);
  if (!path) throw new Error(`Missing route for ${id}`);
  return path;
};

beforeAll(async () => {
  if (templateTarget) fixture = buildTemplates(templateTarget);
  server = serve(fixture?.path ?? join(import.meta.dir, '../apps/site/build'));
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); fixture?.clean(); });

// An application host such as Angular's app-dashboard is not a custom element.
const waitForTemplate = (page: Page) => page.waitForFunction((fyrqo) =>
  (!fyrqo || document.documentElement.hasAttribute('data-template-ready')) &&
  !!document.querySelector('pm-theme-switch') && ![...document.querySelectorAll(':not(:defined)')].some((el) => el.localName.startsWith('pm-')),
  templateTarget === 'fyrqo');

async function open(id: string, width: number, query = '', height = 800): Promise<Page> {
  const touch = width < 1024;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce', acceptDownloads: true });
  await ctx.addInitScript(watchFocus);
  const page = await ctx.newPage();
  page.setDefaultTimeout(5000);
  watch(page, id, width);
  await page.goto(`http://localhost:${server.port}/examples/${id}/preview${query ? `?${query}` : ''}`, { waitUntil: templateTarget ? 'load' : 'networkidle' });
  await waitForTemplate(page);
  if (templateTarget && query) {
    // Standalone apps do not have the gallery's preview toolbar. Place the same
    // state and mobile inputs on the generated markup before using its controls.
    await page.evaluate(() => {
      const params = new URLSearchParams(location.search);
      const state = params.get('state'), mobile = params.get('mobile');
      if (params.get('mode') === 'dark') document.documentElement.dataset.mode = 'dark';
      if (state) for (const el of document.querySelectorAll('[data-state]')) el.setAttribute('data-state', state);
      if (mobile) for (const el of [document.documentElement, ...document.querySelectorAll('[mobile]')]) el.setAttribute('mobile', mobile === 'native' ? '' : 'false');
    });
  }
  // Defined is not drawn: each element has rendered, and what observers of its size changed is drawn too.
  await updated(page);
  return page;
}

/**
 * In the page: a dialog that closes gives the focus back to what had it when it opened. If that is gone by then (its
 * row was deleted, its button gave way to another), the page has to put the focus somewhere else. Judged as long as the
 * test has pressed nothing else and no other dialog opened or closed: from then on that decides where the focus is.
 * The same for a press that takes its own button away (the last step of a form gives way to its result): lost when
 * nothing has the focus for some frames in a row. The buttons that an element takes away itself are its own matter.
 */
function watchFocus() {
  const lost: Promise<string>[] = window.focusLost = [];
  const { showModal, close } = HTMLDialogElement.prototype;
  const had = new WeakSet<HTMLDialogElement>();
  const nowhere = () => document.activeElement === null || document.activeElement === document.body;
  let turn = 0;
  /** The last press, and for how many frames in a row nothing has had the focus since. */
  let pressed = '';
  let frames = 0;
  const judge = () => { if (pressed && frames > 2) lost.push(Promise.resolve(`a press on ${pressed}`)); pressed = ''; };
  addEventListener('pointerdown', () => { turn++; judge(); }, true);
  addEventListener('click', (event) => {
    const { target } = event;
    if (nowhere() || !(target instanceof Element) || target.closest('pm-pagination, pm-data-table, pm-chat, pm-scheduler, pm-carousel')) return;
    // Nothing had the focus when this dialog opened (a test can open one without a press): there is nothing to give back.
    const dialog = event.composedPath().find((el) => el instanceof HTMLDialogElement);
    if (dialog && !had.has(dialog)) return;
    const text = target.textContent?.trim().slice(0, 40);
    pressed = `${target.closest('[data-ref]')?.getAttribute('data-ref') ?? target.localName} "${target.getAttribute('label') ?? text}"`;
    frames = 0;
  }, true);
  requestAnimationFrame(function look() {
    // On paper nothing has the focus.
    frames = nowhere() && !matchMedia('print').matches ? frames + 1 : 0;
    if (frames > 5) judge();
    requestAnimationFrame(look);
  });
  HTMLDialogElement.prototype.showModal = function () {
    turn++;
    if (nowhere()) had.delete(this); else had.add(this);
    showModal.call(this);
  };
  HTMLDialogElement.prototype.close = function (value) {
    const was = this.open;
    close.call(this, value);
    if (!was) return;
    const mine = ++turn;
    if (!had.has(this)) return;
    const root = this.getRootNode();
    const name = (root instanceof ShadowRoot ? root.host.getAttribute('data-ref') : this.textContent?.trim().slice(0, 60)) || 'a dialog';
    lost.push((async () => {
      await new Promise((r) => setTimeout(r, 100));
      // The page puts it there when the change is drawn, and on a busy machine a frame takes longer than that.
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
      return turn === mine && nowhere() ? name : '';
    })());
  };
}

/** Keeps the page's uncaught errors and console errors in `errors`, prefixed with the template and width it was opened at. */
function watch(page: Page, id: string, width: number) {
  page.on('pageerror', (e) => { if (BROWSER === 'chromium' || !/dynamically imported module|Importing a module script failed/.test(e.message)) errors.push(`${id} ${width}: ${e.message} (page ${new URL(page.url()).pathname})\n${e.stack ?? ''}`); });
  // Going to the next page while a script of the last one still loads is reported by Firefox and Safari; it is not a fault.
  // Safari says the same of the service worker's own file ("Fetch API cannot load …/sw.js due to access control
  // checks") when the page is left while it registers: about one run in ten on a slow machine.
  const left = BROWSER === 'chromium' ? /favicon|Failed to load resource/ : /favicon|Failed to load resource|dynamically imported module|Importing a module script failed|ServiceWorker intercepted|sw\.js due to access control checks|downloadable font: download failed.*status=2152398850|Skipped ViewTransition due to document being hidden/; // 2152398850: NS_BINDING_ABORTED, the font load was cut off by leaving the page (a missing font has another status)
  // "Skipped ViewTransition due to document being hidden": Firefox 162 (Playwright 1.66) crosses from one document to
  // the next with a view transition where the page asks for one (`@view-transition`), and says so when the page being
  // left is hidden by then, as it is when the test goes straight to the next address.
  // Where: a test that starts on one template may go through every other one, and Firefox gives some errors no
  // script location, so the page's address is the clue.
  page.on('console', (m) => {
    if (m.type() !== 'error' || left.test(m.text())) return;
    const at = m.location().url ? ` at ${m.location().url}:${m.location().lineNumber}` : '';
    errors.push(`${id} ${width}: ${m.text()}${at} (page ${new URL(page.url()).pathname})`);
  });
}
const done = async (page: Page) => {
  const lost = await page.evaluate(async () => {
    // One that is on its way out has not given the focus back yet.
    const closing = () => [document, ...[...document.querySelectorAll('*')].flatMap((el) => el.shadowRoot ?? [])].some((root) => root.querySelector('dialog[data-closing]'));
    while (closing()) await new Promise(requestAnimationFrame);
    // And the last press is judged after some frames.
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    return Promise.all(window.focusLost ?? []);
  });
  await page.context().close();
  expect(lost.filter(Boolean)).toEqual([]);
};
/** Until no dialog or drawer is open or on its way out: what a page changes when one has given the focus back is there then. */
const allClosed = (page: Page) => page.waitForFunction(() => ![...document.querySelectorAll('pm-dialog'), ...document.querySelectorAll('pm-drawer')].some((el) => el.open));

/** What a download holds, as text. */
const textOf = async (file: Download) => Bun.file(await file.path()).text();
/** The events of a calendar file (.ics): the value of each line by its name. */
const calendarFile = (text: string): Record<string, string>[] => text.split('BEGIN:VEVENT\r\n').slice(1).map((event) =>
  Object.fromEntries(event.split('\r\n').map((line) => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1)])));
/** A moment as such a file writes it. */
const utcStamp = (ms: number) => `${new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
/** The card brands' own test numbers: the number, its security code and what the page calls the card. */
const CARDS = [['4111111111111111', '123', 'Visa'], ['5555555555554444', '123', 'Mastercard'], ['378282246310005', '1234', 'American Express'], ['6205500000000000004', '123', 'Card']] as const;

/** Elements whose right edge is past the viewport (scroll lanes and their content do not count). */
const overflow = (page: Page) => page.evaluate(() => {
  // The layout width, not innerWidth: Chrome's phone emulation widens innerWidth to the content, which hides an overflow.
  const screen = document.documentElement.clientWidth;
  const wide = document.documentElement.scrollWidth - screen;
  if (wide <= 1) return [];
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('[data-pm-preview] *')) {
    const r = el.getBoundingClientRect();
    if (r.width && r.right > screen + 1 && !el.closest('.pm-scroll-x, .pm-table-scroll, [data-scroll], pm-segmented')) out.push(`${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''} +${Math.round(r.right - screen)}px`);
    if (out.length >= 4) break;
  }
  return out.length ? out : [`document is ${wide}px wider than the screen`];
});

// A framework writes the page into an empty one, with its elements finished: nothing jumps when they start. Chrome measures
// it, and calls 0.1 good. (The page of a server, whose script comes later: tests/layout-shift.test.ts.)
test.if(BROWSER === 'chromium')('a page stays where it is while its elements start', async () => {
  for (const id of ['dashboard', 'orders', 'settings']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.addInitScript(() => {
      window.shifts = [];
      window.shifted = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          window.shifts?.push(Number(Reflect.get(entry, 'value')));
          const sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[] = Reflect.get(entry, 'sources');
          const names = sources.map(({ node, previousRect: was, currentRect: is }) => `${node instanceof Element ? `${node.localName}.${node.className}` : node?.textContent?.slice(0, 30)} ${was.y}+${was.height} -> ${is.y}+${is.height}`);
          window.shifted?.push(`${Reflect.get(entry, 'value')}: ${names.join(', ')}`);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(`http://localhost:${server.port}/examples/${id}/preview`);
    await waitForTemplate(page);
    await updated(page);
    const moved = await page.evaluate(() => window.shifts?.reduce((sum, value) => sum + value, 0));
    expect(moved, `${id}: ${await page.evaluate(() => window.shifted?.join('; '))}`).toBeLessThanOrEqual(0.1);
    await page.close();
  }
});

describe('every template', () => {
  test('the controls workflow covers every generated project format', () => {
    const workflow = readFileSync(join(import.meta.dir, '../.github/workflows/template-controls.yml'), 'utf8');
    const jobs = workflow.match(/template: \[([^\]]+)\]/)?.[1]?.split(/,\s*/);
    expect(jobs?.sort()).toEqual([...templateTargets].sort());
  });

  test('has the colour mode and display settings in its header, as www.prismora.design has', async () => {
    const page = await open(PATTERNS[0]!.id, 1280);
    const missing: string[] = [];
    for (const p of PATTERNS) {
      await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
      await waitForTemplate(page);
      const has = await page.evaluate(() => [!!document.querySelector('pm-theme-switch'), [...document.querySelectorAll('pm-button')].some((el) => Reflect.get(el, 'label') === 'Display settings'), !!document.querySelector('pm-drawer#display-settings pm-theme-settings')]);
      if (has.includes(false)) missing.push(`${p.id}: ${has}`);
    }
    await done(page);
    expect(missing).toEqual([]);
  }, 120_000);

  // Which note breaks into a second line is up to the surface, which has its own gaps, and to the font.
  test('its figures in one row stand on one line, and so does the chart under each, whichever note breaks', async () => {
    const page = await open('dashboard', 1280);
    const uneven: string[] = [];
    let rows = 0, broken = 0;
    for (const p of PATTERNS.filter((x) => /<pm-stat[\s>]/.test(x.html) && (!templateTarget || route(x.id)))) {
      await page.goto(`http://localhost:${server.port}${link(p.id)}`, { waitUntil: 'load' });
      await waitForTemplate(page);
      for (const font of ['', 'monospace']) for (const surface of ['flat', 'neumorphic']) {
        await page.evaluate(([font, surface]) => {
          document.documentElement.dataset['surface'] = surface;
          document.documentElement.style.setProperty('--pm-font-sans', font ?? '');
          return document.fonts.ready.then(() => undefined);
        }, [font, surface] as const);
        await updated(page);
        const found = await page.evaluate(() => {
          const rows = new Map<number, { value: number; end: number; lines: number }[]>();
          for (const el of document.querySelectorAll('pm-stat')) {
            const box = el.getBoundingClientRect();
            const value = el.shadowRoot?.querySelector('.pm-stat-value')?.getBoundingClientRect();
            if (!box.height || !value) continue;
            const row = rows.get(Math.round(box.top)) ?? [];
            row.push({ value: Math.round(value.top), end: Math.round((el.lastElementChild ?? el).getBoundingClientRect().bottom), lines: [...el.shadowRoot?.querySelectorAll('.pm-stat-footer > span') ?? []].reduce((n, s, i, all) => n + (i && s.getBoundingClientRect().top > (all[i - 1]?.getBoundingClientRect().bottom ?? 0) ? 1 : 0), 1) });
            rows.set(Math.round(box.top), row);
          }
          const kinds = (all: number[]) => new Set(all).size;
          return [...rows.values()].map((row) => ({ says: JSON.stringify(row), even: kinds(row.map((x) => x.value)) === 1 && kinds(row.map((x) => x.end)) === 1, broken: kinds(row.map((x) => x.lines)) > 1 }));
        });
        rows += found.length;
        broken += found.filter((row) => row.broken).length;
        uneven.push(...found.filter((row) => !row.even).map((row) => `${p.id}, ${surface}, ${font || 'its own font'}: ${row.says}`));
      }
    }
    await done(page);
    expect(uneven).toEqual([]);
    expect(rows).toBeGreaterThan(20);
    // Some do have notes that break and notes that don't.
    expect(broken).toBeGreaterThan(0);
  }, 120_000);

  for (const id of ['dashboard', 'sign-in']) {
    test(`${id}: the settings drawer changes the page, is saved, survives a reload and resets`, async () => {
      const page = await open(id, 1280);
      // Mode and surface as the root's attributes; density as the parameter the slider sets on the root.
      const root = () => page.evaluate(() => [document.documentElement.dataset.mode ?? null, document.documentElement.dataset.surface ?? null, document.documentElement.style.getPropertyValue('--pm-density') || null]);
      const own = await root(); // a preview has a surface of its own
      const settings = page.locator('pm-theme-settings');
      await page.getByRole('button', { name: 'Display settings', exact: true }).click();
      await page.waitForFunction(() => (document.querySelector('#display-settings') as HTMLElement & { dialog: HTMLDialogElement }).dialog.open);
      // Its selects are Prismora fields, not bare browser selects.
      expect(await settings.locator('select#ts-surface').evaluate((el) => { const c = getComputedStyle(el); return c.backgroundColor !== 'rgba(0, 0, 0, 0)' && c.fontSize !== '16px'; })).toBe(true);
      await settings.locator('label', { hasText: 'Dark' }).click();
      await settings.locator('select#ts-surface').selectOption('glass');
      await settings.locator('input#ts-density').fill('0.8');
      expect(await root()).toEqual(['dark', 'glass', '0.8']);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pm-theme')!))).toMatchObject({ mode: 'dark', surface: 'glass', tune: { '--pm-density': '0.8' } });
      await page.reload({ waitUntil: 'networkidle' });
      expect(await root()).toEqual(['dark', 'glass', '0.8']);
      await page.getByRole('button', { name: 'Display settings', exact: true }).click();
      expect(await settings.locator('select#ts-surface').inputValue()).toBe('glass');
      await settings.locator('[part="reset"]').click();
      expect(await root()).toEqual(own);
      await done(page);
    });
  }

  for (const width of [320, 820, 1280, 1920]) {
    test(`fits a ${width}px screen`, async () => {
      const page = await open(PATTERNS[0]!.id, width);
      const wide: Record<string, string[]> = {};
      for (const p of PATTERNS) {
        await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
        await waitForTemplate(page);
        await updated(page);
        const o = await overflow(page);
        if (o.length) wide[p.id] = o;
      }
      await done(page);
      expect(wide).toEqual({});
    }, 240_000);
  }

  // A project loads the foundation, and a page the sheets of its classes: nothing it uses is in a sheet it left out.
  if (templateTarget) for (const width of [1280, 390]) {
    test(`looks the same at ${width}px with every component sheet as with the ones it brings`, async () => {
      const every = readFileSync(join(import.meta.dir, '../packages/elements/css/dist/core.css'), 'utf8');
      const changed: Record<string, string[]> = {};
      const page = await open(PATTERNS[0]!.id, width);
      for (const p of PATTERNS) {
        await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
        await waitForTemplate(page);
        await updated(page);
        const found = await page.evaluate((css) => {
          const add = (text: string) => document.head.append(Object.assign(document.createElement('style'), { textContent: text }));
          add('*, ::before, ::after { transition: none !important; animation: none !important; }');
          const names = [...getComputedStyle(document.body)].filter((name) => !name.startsWith('--'));
          const elements = [...document.querySelectorAll('[data-pm-preview] *')];
          const read = () => {
            // From a layout of the whole page: Chrome gives an automatic margin as 0px or as its length, by what it laid out last.
            document.body.style.display = 'none';
            document.body.getBoundingClientRect();
            document.body.style.removeProperty('display');
            return elements.map((el) => ['', '::before', '::after'].map((part) => {
              const style = getComputedStyle(el, part || null);
              return part && style.content === 'none' ? [] : names.map((name) => style.getPropertyValue(name));
            }));
          };
          const before = read();
          add(css);
          return read().flatMap((parts, i) => {
            const was = before[i] ?? [];
            const differ = parts.flatMap((now, j) => names.filter((_, k) => now[k] !== was[j]?.[k]).map((name) => `${['', '::before ', '::after '][j]}${name}`));
            const el = elements[i];
            return el && differ.length ? [`${el.localName}.${[...el.classList].join('.')}: ${differ.slice(0, 6).join(', ')}`] : [];
          });
        }, every);
        if (found.length) changed[p.id] = [...found.slice(0, 6), `${found.length} elements`];
      }
      await done(page);
      expect(changed).toEqual({});
    }, 240_000);
  }

  if (!templateTarget) test('leaving a page as soon as it has loaded logs nothing', async () => {
    // Each page registers the site's service worker on load. Left before that settles, Firefox rejects the registration
    // with an InvalidStateError, which is logged as uncaught (no location, the page is gone) unless the page handles it,
    // as Fyrqo's registration script does from 0.7.1. The one test that needs the worker: every other context blocks
    // it (tests/serve.ts).
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'allow' });
    const page = await ctx.newPage();
    const before = errors.length;
    watch(page, 'leaving', 1280);
    for (const p of PATTERNS.slice(0, 4)) await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
    // Once the worker is active, every registration the earlier pages started has settled, and any failure is logged.
    // WebKit does not always get there: left this fast, it can keep the worker "installing" without ever sending it
    // the install event (2 of 8 runs on 0.8.0's site, 9 of 13 with the templates of 0.9), and `ready` then never
    // comes. There the wait is for the registration to have its worker, which is when register() has settled, then
    // for the worker to be active, ten seconds at most.
    if (BROWSER === 'webkit') {
      await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then((r) => !!(r?.installing || r?.waiting || r?.active)));
      await page.evaluate(() => Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 10_000))]).then(() => undefined));
    } else {
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    }
    await done(page);
    expect(errors.slice(before)).toEqual([]);
  });

  test('an application page highlights its own item in the navigation', async () => {
    const page = await open(PATTERNS[0]!.id, 1280);
    const wrong: string[] = [];
    for (const p of PATTERNS.filter((x) => x.app)) {
      await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
      await waitForTemplate(page);
      const state = await page.evaluate((routes) => {
        // Framework wrappers can set the property without an attribute. The
        // gallery rewrites links, standalone projects keep the app routes.
        const idOf = (el: Element) => {
          const href = String(Reflect.get(el, 'href') ?? '');
          return href.match(/\/examples\/([^/]+)/)?.[1] ?? routes[href] ?? '';
        };
        const bar = document.querySelector('pm-app-bar');
        return {
          current: [...document.querySelectorAll('pm-nav-item[current]')].map(idOf),
          all: [...document.querySelectorAll('pm-nav-item')].map(idOf),
          back: bar ? String(Reflect.get(bar, 'back') ?? '') : '',
        };
      }, PATTERN_ROUTES);
      if (state.current.length > 1) wrong.push(`${p.id}: ${state.current.length} current items`);
      // A page that is in the navigation is the current item. A page that is not highlights its parent, the page its
      // back button leads to (an order, its Orders), when that is in the navigation; otherwise (profile) nothing.
      const parent = state.back.match(/\/examples\/([^/]+)/)?.[1] ?? PATTERN_ROUTES[state.back] ?? '';
      const expected = state.all.includes(p.id) ? p.id : state.all.includes(parent) ? parent : undefined;
      if (state.current[0] !== expected) wrong.push(`${p.id}: current is ${state.current[0] ?? 'nothing'}, not ${expected ?? 'nothing'} (route ${route(p.id)})`);
    }
    await done(page);
    expect(wrong).toEqual([]);
  });

  test('a template with states shows each of them', async () => {
    for (const p of PATTERNS.filter((x) => x.states?.length)) {
      for (const state of p.states!) {
        const page = await open(p.id, 1280, `state=${state}`);
        const shown = await page.evaluate((s) => {
          const region = document.querySelector<HTMLElement>('[data-pm-preview] [data-state]')!;
          const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0;
          const parts = [...region.querySelectorAll('[data-show]')];
          return { state: region.dataset.state, on: parts.filter(visible).map((e) => e.getAttribute('data-show')), has: parts.some((e) => e.getAttribute('data-show')!.split(' ').includes(s)) };
        }, state);
        expect(shown.has, `${p.id} has a part for "${state}"`).toBe(true);
        expect(shown.state, `${p.id} after setup`).toBe(state);
        expect(shown.on.length, `${p.id} ${state}: something is shown`).toBeGreaterThan(0);
        for (const on of shown.on) expect(on!.split(' ')).toContain(state);
        await done(page);
      }
    }
    // Its own limit: each state is a page opened and left idle, and there are four times as many states since the
    // templates of 0.9 (Firefox needed more than the default minute for them).
  }, 240_000);
});

describe('dashboard: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const read = (page: Page) => page.evaluate(() => {
    const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
    const chart = q<HTMLElement & { labels: string[]; values: number[]; valuePrefix: string }>('[data-ref="chart"]');
    return {
      revenue: q<HTMLElement & { value: string }>('[data-kpi="revenue"] pm-stat').value,
      spark: q<HTMLElement & { values: number[] }>('[data-kpi="revenue"] pm-sparkline').values.length,
      points: chart.labels.length, first: chart.values[0], prefix: chart.valuePrefix,
      channels: q<HTMLElement & { values: number[] }>('[data-ref="channels"]').values[0],
      product: q('[data-ref="products"] li .pm-tabular').textContent,
    };
  });

  test('the period switch recalculates the whole page, the metric switch changes the chart', async () => {
    const page = await open('dashboard', 1280);
    const month = await read(page);
    expect(month).toMatchObject({ revenue: '$48,210', points: 15, prefix: '$', channels: 24100, product: '$12,480' });
    expect(await text(page, 'chart-note')).toBe('Last 30 days');

    await page.locator('[data-ref="period"] pm-segment[value="7d"]').click();
    const week = await read(page);
    expect(week).toMatchObject({ revenue: '$11,480', points: 7, spark: 7, channels: 6420, product: '$3,360' });
    expect(await text(page, 'summary')).toContain('A steady week');
    expect(await text(page, 'chart-note')).toBe('Last 7 days');

    await page.locator('[data-ref="metric"] pm-segment[value="orders"]').click();
    const orders = await read(page);
    expect(orders.prefix).toBe('');
    expect(orders.first).not.toBe(week.first);
    expect(await text(page, 'chart-title')).toBe('Orders');
    // The chart really drew the new series: its table for screen readers has seven rows.
    expect(await page.evaluate(() => document.querySelector('[data-ref="chart"]')!.shadowRoot!.querySelectorAll('tbody tr').length)).toBe(7);

    await page.locator('[data-ref="period"] pm-segment[value="12m"]').click();
    expect(await read(page)).toMatchObject({ revenue: '$412,900', points: 12, prefix: '' });
    await done(page);
  });

  test('tasks can be ticked off, export saves a file, refresh shows the loading state', async () => {
    const page = await open('dashboard', 1280);
    expect(await text(page, 'task-count')).toBe('3');
    await page.locator('[data-action="done"]').first().click();
    expect(await text(page, 'task-count')).toBe('2');
    expect(await page.locator('[data-task="payout"]').isVisible()).toBe(false);
    for (const id of ['stock', 'reviews']) await page.locator(`[data-action="done"][data-id="${id}"]`).click();
    expect(await page.locator('[data-ref="task-count"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="tasks-clear"]').isVisible()).toBe(true);

    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('overview-30d.csv');

    await page.locator('[data-action="refresh"]').first().click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(page);

    const empty = await open('dashboard', 1280, 'state=empty');
    await empty.locator('[data-action="longer"]').click();
    await empty.locator('[data-ref="region"][data-state="ready"]').waitFor();
    expect(await empty.evaluate(() => document.querySelector<HTMLElement & { value: string }>('[data-ref="period"]')!.value)).toBe('12m');
    expect((await read(empty)).revenue).toBe('$412,900');
    await done(empty);
  });

  test('on a phone the cards stack and nothing is cut off', async () => {
    const page = await open('dashboard', 390, 'mobile=native', 844);
    const boxes = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-show="ready"] > pm-card')].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), c.scrollWidth - c.clientWidth]; }));
    expect(boxes.length).toBe(11);
    for (const [left, right, hidden] of boxes) { expect(left).toBeGreaterThanOrEqual(0); expect(right).toBeLessThanOrEqual(390); expect(hidden).toBeLessThanOrEqual(1); }
    // With the tab bar, nothing else of the sidebar is drawn (its brand used to show through at the screen edge).
    expect(await page.evaluate(() => [...document.querySelectorAll('.pm-app-side > :not(pm-nav)')].filter((e) => e.getClientRects().length).length)).toBe(0);
    // Rows are labelled cards, so a header with nothing to sort or select is left out.
    expect(await page.evaluate(() => getComputedStyle(document.querySelector('[data-ref="orders"]')!.shadowRoot!.querySelector('thead')!).display)).toBe('none');
    // The column marked as the card's heading comes first, without a label.
    expect(await page.evaluate(() => { const td = document.querySelector('[data-ref="orders"]')!.shadowRoot!.querySelector('td[data-stack="title"]')!; return [getComputedStyle(td, '::before').content, getComputedStyle(td).order, td.textContent!.trim()]; })).toEqual(['none', '-1', 'Grace Hopper']);
    // Every task's text stays inside its card.
    const out = await page.evaluate(() => { const card = document.querySelector('[data-ref="tasks"]')!.closest('pm-card')!.getBoundingClientRect(); return [...document.querySelectorAll('[data-task] span, [data-task] a')].filter((e) => e.getBoundingClientRect().right > card.right + 1).length; });
    expect(out).toBe(0);
    await done(page);
  });
});

describe('app shell: workspace switcher and command palette', () => {
  const checked = (page: Page) => page.locator('#workspace-menu [role="menuitemradio"]').evaluateAll((items) => items.filter((i) => i.getAttribute('aria-checked') === 'true').map((i) => i.getAttribute('data-workspace')));
  const paletteOpen = (page: Page) => page.evaluate(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);

  test('every application page has both, with the open workspace ticked', async () => {
    const page = await open('dashboard', 1280);
    const missing: string[] = [];
    // Phone apps (feed, wallet, food, grouped settings) have their own frame, with a tab bar instead of the shell.
    for (const p of PATTERNS.filter((x) => x.app && x.category !== 'Phone')) {
      await page.goto(`http://localhost:${server.port}/examples/${p.id}/preview`, { waitUntil: 'load' });
      await waitForTemplate(page);
      const has = await page.evaluate(() => [
        !!document.querySelector('.pm-app-side > pm-button.pm-workspace'), document.querySelectorAll('#workspace-menu [aria-checked="true"]').length === 1,
        [...document.querySelectorAll('#command-palette pm-command-item')].filter((el) => Reflect.get(el, 'group') === 'Pages').length >= 13,
        [...document.querySelectorAll('pm-button.pm-app-search')].some((el) => Reflect.get(el, 'commandfor') === 'command-palette'),
      ]);
      if (has.includes(false)) missing.push(`${p.id}: ${has}`);
    }
    await done(page);
    expect(missing).toEqual([]);
  }, 120_000);

  test('desktop: a workspace is picked from the menu; the button, the menu and the palette follow', async () => {
    const page = await open('dashboard', 1280);
    expect(await page.locator('.pm-app-side [data-ref="workspace-name"]').innerText()).toBe('Analytical Engines');
    await page.locator('.pm-app-side pm-button.pm-workspace').click();
    await page.waitForFunction(() => document.getElementById('workspace-menu')!.matches(':popover-open'));
    expect(await checked(page)).toEqual(['analytical']);
    // The menu opens next to its button, not as a sheet.
    expect(await page.evaluate(() => { const m = document.getElementById('workspace-menu')!.getBoundingClientRect(); const b = document.querySelector('.pm-app-side pm-button.pm-workspace')!.getBoundingClientRect(); return !document.getElementById('workspace-menu')!.hasAttribute('data-sheet') && m.top >= b.bottom - 1 && m.left < 260; })).toBe(true);
    await page.locator('#workspace-menu [data-workspace="northwind"]').click();
    expect(await page.locator('.pm-app-side [data-ref="workspace-name"]').innerText()).toBe('Northwind Traders');
    expect(await page.locator('.pm-app-side pm-button.pm-workspace pm-avatar').getAttribute('name')).toBe('Northwind Traders');
    expect(await checked(page)).toEqual(['northwind']);
    expect(await page.locator('pm-command-item[data-workspace]').evaluateAll((items) => items.filter((i) => i.hasAttribute('disabled')).map((i) => i.getAttribute('data-workspace')))).toEqual(['northwind']);
    await page.waitForSelector('text=Switched to Northwind Traders');
    // "Create workspace" leads to the onboarding template.
    expect(await page.locator('#workspace-menu a[role="menuitem"]').getAttribute('href')).toBe(link('onboarding'));
    await done(page);
  });

  test('the palette opens with the shortcut and from the search field, finds pages, runs actions and switches workspace', async () => {
    const page = await open('dashboard', 1280);
    // The shortcut as this keyboard writes it.
    expect(await page.locator('pm-button.pm-app-search [data-ref="shortcut"]').innerText()).toBe('Ctrl+K');
    await page.keyboard.press('Control+k');
    await page.waitForFunction(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);
    const groups = await page.evaluate(() => [...document.getElementById('command-palette')!.shadowRoot!.querySelectorAll('.pm-listbox-group')].map((g) => g.textContent));
    expect(groups).toEqual(['Recent', 'Pages', 'Actions', 'Workspaces']);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !(document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);

    // From the search field: an action runs once the palette has closed (display settings).
    await page.locator('pm-button.pm-app-search').click();
    await page.waitForFunction(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);
    await page.keyboard.type('display');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (document.getElementById('display-settings') as HTMLElement & { open: boolean }).open);
    expect(await paletteOpen(page)).toBe(false);
    await page.keyboard.press('Escape');

    // A workspace from the palette.
    await page.keyboard.press('Control+k');
    await page.waitForFunction(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);
    await page.keyboard.type('sandbox');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.querySelector('.pm-app-side [data-ref="workspace-name"]')!.textContent === 'Ada’s sandbox');
    expect(await checked(page)).toEqual(['sandbox']);

    // A page: the palette opens it.
    await page.keyboard.press('Control+k');
    await page.waitForFunction(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);
    await page.keyboard.type('billing');
    const billing = link('billing');
    await Promise.all([page.waitForURL((url) => url.pathname === billing), page.keyboard.press('Enter')]);
    await waitForTemplate(page);
    await done(page);
  });

  test('phone, native: the switcher is an avatar in the bar and its menu a bottom sheet; the search field opens the palette', async () => {
    const page = await open('dashboard', 390, 'mobile=native', 844);
    const shown = (sel: string) => page.locator(sel).evaluate((e) => e.getClientRects().length > 0);
    expect(await shown('.pm-app-side pm-button.pm-workspace')).toBe(false);
    expect(await shown('pm-app-bar pm-button.pm-workspace')).toBe(true);
    await tap(page.locator('pm-app-bar pm-button.pm-workspace'));
    await page.waitForFunction(() => document.getElementById('workspace-menu')!.matches(':popover-open'));
    expect(await page.evaluate(() => { const m = document.getElementById('workspace-menu')!; return m.hasAttribute('data-sheet') && Math.abs(m.getBoundingClientRect().bottom - innerHeight) <= 1; })).toBe(true);
    await tap(page.locator('#workspace-menu [data-workspace="northwind"]'));
    expect(await page.locator('pm-app-bar pm-button.pm-workspace [data-ref="workspace-name"]').textContent()).toBe('Northwind Traders');
    await tap(page.locator('pm-button.pm-app-search'));
    await page.waitForFunction(() => (document.getElementById('command-palette') as HTMLElement & { open: boolean }).open);
    expect(await page.evaluate(() => document.getElementById('command-palette')!.shadowRoot!.querySelector('dialog')!.getBoundingClientRect().width)).toBeLessThanOrEqual(390);
    await done(page);
  });

  test('tablet rail: only the avatar of the switcher, its name still read out', async () => {
    const page = await open('dashboard', 820, 'mobile=native', 1000);
    const box = await page.locator('.pm-app-side pm-button.pm-workspace').boundingBox();
    expect(box!.width).toBeLessThanOrEqual(48);
    expect(await page.getByRole('button', { name: 'Analytical Engines', exact: true }).count()).toBe(1);
    await done(page);
  });
});

describe('native phone layouts without the shell: "Step 2 of 4", a pinned action bar, plans in a lane', () => {
  const PHONE = 'mobile=native';
  /** What the flow shows on a phone: the step header or the step indicator, and where its action bar is. */
  const flow = (page: Page) => page.evaluate(() => {
    const visible = (el: Element | null) => !!el && el.getClientRects().length > 0;
    const bar = [...document.querySelectorAll<HTMLElement>('form:not([hidden]) .pm-action-bar')].find(visible);
    const b = bar?.getBoundingClientRect();
    return {
      header: visible(document.querySelector('.pm-step-header')), steps: visible(document.querySelector('pm-steps')),
      count: document.querySelector('[data-ref="step-count"]')!.textContent, next: document.querySelector('[data-ref="step-next"]')!.textContent,
      progress: (document.querySelector('[data-ref="step-progress"]') as HTMLElement & { value: number }).value,
      bar: b ? { position: getComputedStyle(bar!).position, bottom: Math.round(b.bottom) === innerHeight, width: Math.round(b.width) } : null,
      room: parseFloat(getComputedStyle(document.body).paddingBlockEnd),
    };
  });

  /** The flow has moved on: a tap's click comes after the touch, later in Firefox and Safari than in Chrome. */
  const atStep = (page: Page, count: string) => page.waitForFunction((c) => document.querySelector('[data-ref="step-count"]')?.textContent === c, count);

  test('checkout: the header counts the steps and the actions are pinned to the bottom edge', async () => {
    const page = await open('checkout', 390, PHONE, 844);
    expect(await flow(page)).toMatchObject({ header: true, steps: false, count: 'Step 1 of 3', next: 'Next: Delivery', progress: 1, bar: { position: 'fixed', bottom: true, width: 390 } });
    expect((await flow(page)).room).toBeGreaterThan(60);
    for (const [name, value] of [['email', 'ada@example.com'], ['name', 'Ada Lovelace'], ['address', '12 St James Square'], ['city', 'London'], ['postcode', 'SW1Y 4JH']]) {
      await page.locator(`[data-field="${name}"] input`).fill(value!);
    }
    await tap(page.locator('form[data-step="0"] pm-button[type="submit"]'));
    await atStep(page, 'Step 2 of 3');
    expect(await flow(page)).toMatchObject({ count: 'Step 2 of 3', next: 'Next: Payment', progress: 2, bar: { position: 'fixed', bottom: true } });
    // Back and Continue share the bar.
    const widths = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('form[data-step="1"] .pm-action-bar > pm-button')].map((b) => Math.round(b.getBoundingClientRect().width)));
    // One row across the bar (the longer label may take a little more of it).
    expect(widths.length).toBe(2);
    expect(widths[0]! + widths[1]!).toBeGreaterThan(330);
    expect(Math.min(...widths)).toBeGreaterThan(120);
    await tap(page.locator('form[data-step="1"] pm-button[type="submit"]'));
    await atStep(page, 'Step 3 of 3');
    expect(await flow(page)).toMatchObject({ count: 'Step 3 of 3', next: 'Last step', progress: 3 });
    // The last bit of the page is not under the bar.
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => document.querySelector('.pm-site-footer')!.getBoundingClientRect().bottom <= document.querySelector<HTMLElement>('form:not([hidden]) .pm-action-bar')!.getBoundingClientRect().top + 1)).toBe(true);
    await done(page);
  });

  test('checkout on the web and on a desktop: the step indicator, and the actions in the flow', async () => {
    for (const [width, query] of [[390, 'mobile=web'], [1280, PHONE]] as const) {
      const page = await open('checkout', width, query, 844);
      expect(await flow(page)).toMatchObject({ header: false, steps: true });
      expect((await flow(page)).bar!.position).toBe('static');
      expect((await flow(page)).room).toBe(0);
      await done(page);
    }
  });

  test('onboarding: "Step 1 of 4", and the bar is pinned though the form is in a card', async () => {
    const page = await open('onboarding', 390, PHONE, 844);
    expect(await flow(page)).toMatchObject({ header: true, steps: false, count: 'Step 1 of 4', next: 'Next: Team', bar: { position: 'fixed', bottom: true, width: 390 } });
    await done(page);
  });

  test('cart and product: the main action is pinned to the bottom edge', async () => {
    for (const [id, sel] of [['cart', '[data-ref="checkout"]'], ['product', '[data-ref="add"]']] as const) {
      const page = await open(id, 390, PHONE, 844);
      const bar = await page.evaluate((s) => { const b = document.querySelector(s)!.closest<HTMLElement>('.pm-action-bar')!; const r = b.getBoundingClientRect(); return { position: getComputedStyle(b).position, bottom: Math.round(r.bottom) === innerHeight, width: Math.round(r.width) }; }, sel);
      expect(bar, id).toEqual({ position: 'fixed', bottom: true, width: 390 });
      await done(page);
    }
  });

  test('pricing: the plans are a lane that snaps card by card and opens on the most popular plan', async () => {
    const page = await open('pricing', 390, PHONE, 844);
    const lane = (view: Page) => view.evaluate(() => {
      const l = document.querySelector<HTMLElement>('[data-ref="plans"]')!;
      const r = l.getBoundingClientRect();
      const pro = document.querySelector('[data-plan="pro"]')!.getBoundingClientRect();
      return { snap: getComputedStyle(l).scrollSnapType, scrolls: l.scrollWidth > l.clientWidth, left: Math.round(r.left), width: Math.round(r.width), centred: Math.abs(pro.left + pro.width / 2 - 195) <= 2 };
    });
    const centred = { snap: 'x mandatory', scrolls: true, left: 0, width: 390, centred: true };
    await eventually(async () => expect(await lane(page)).toEqual(centred));
    await done(page);
    const web = await open('pricing', 390, 'mobile=web', 844);
    expect((await lane(web)).scrolls).toBe(false);
    // Switching layout while the page is open should also initialise the lane.
    await web.evaluate(() => document.documentElement.setAttribute('mobile', ''));
    await eventually(async () => expect(await lane(web)).toEqual(centred));
    await done(web);
  });
});

describe('board: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  /** Cards per column, read from what the board drew. */
  const counts = (page: Page) => page.evaluate(() => [...document.querySelector('pm-kanban')!.shadowRoot!.querySelectorAll('.pm-kanban-column')].map((c) => c.querySelectorAll('.pm-kanban-card').length));
  const card = (page: Page, id: string) => page.locator(`pm-kanban .pm-kanban-card[data-id="${id}"]`);

  test('filters narrow the board, the view switch shows the same tasks as a list', async () => {
    const page = await open('board', 1280);
    expect(await counts(page)).toEqual([5, 4, 3, 6]);
    expect(await text(page, 'summary')).toBe('18 tasks');

    await page.evaluate(() => { const s = document.querySelector<HTMLElement & { value: string }>('[data-ref="owner"]')!; s.value = 'Katherine Johnson'; s.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await counts(page)).toEqual([1, 1, 1, 1]);
    expect(await text(page, 'summary')).toBe('4 of 18 tasks');
    await page.locator('[data-ref="search"]').locator('input').fill('hero');
    expect(await counts(page)).toEqual([0, 1, 0, 0]);

    await page.locator('[data-ref="view"] pm-segment[value="list"]').click();
    expect(await page.locator('pm-kanban').isVisible()).toBe(false);
    expect(await page.locator('pm-data-table tbody tr').count()).toBe(1);
    expect(await page.locator('pm-data-table tbody tr').first().innerText()).toContain('Hero illustration');

    await page.locator('[data-ref="search"]').locator('input').fill('nothing like this');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('pm-empty-state [data-action="clear"]').click();
    expect(await text(page, 'summary')).toBe('18 tasks');
    expect(await page.locator('pm-data-table tbody tr').count()).toBe(10);
    await done(page);
  });

  test('a card moves with the keyboard, and the sprint progress follows', async () => {
    const page = await open('board', 1280);
    expect(await text(page, 'progress-text')).toBe('6 of 18 tasks done · 23 of 76 points');
    // Blog templates (in review) → Done, with the keyboard: Space, right arrow, Space.
    await card(page, 'WEB-126').focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await page.waitForFunction(() => document.querySelector('[data-ref="progress-text"]')!.textContent!.startsWith('7 of 18'));
    expect(await counts(page)).toEqual([5, 4, 2, 7]);
    expect(await text(page, 'progress-text')).toBe('7 of 18 tasks done · 26 of 76 points');
    expect(await page.evaluate(() => (document.querySelector('[data-ref="progress"]') as HTMLElement & { value: number }).value)).toBe(39);
    await done(page);
  });

  test('the task pane changes the stage, ticks steps, finishes and deletes', async () => {
    const page = await open('board', 1280);
    await card(page, 'WEB-128').click();
    await page.waitForFunction(() => document.querySelector('pm-app')!.hasAttribute('detail-open'));
    expect(await text(page, 'detail-title')).toBe('Navigation and tab bar');
    expect(await page.locator('[data-ref="detail-steps"] pm-checkbox').count()).toBe(4);
    expect(await page.evaluate(() => (document.querySelector('[data-ref="detail-progress"]') as HTMLElement & { value: number }).value)).toBe(3);
    await page.locator('[data-ref="detail-steps"] pm-checkbox').last().getByRole('checkbox').click();
    expect(await page.evaluate(() => (document.querySelector('[data-ref="detail-progress"]') as HTMLElement & { value: number }).value)).toBe(4);

    await page.locator('[data-action="finish"]').click();
    expect(await counts(page)).toEqual([5, 3, 3, 7]);
    expect(await page.locator('[data-action="finish"]').isVisible()).toBe(false);
    expect(await page.evaluate(() => (document.querySelector('[data-ref="detail-stage"]') as HTMLElement & { value: string }).value)).toBe('done');

    // With the keyboard: the message about it lies over the end of the pane for a while.
    await page.locator('[data-action="delete"]').press('Enter');
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('pm-app')!.hasAttribute('detail-open'));
    expect(await counts(page)).toEqual([5, 3, 3, 6]);
    expect(await text(page, 'summary')).toBe('17 tasks');
    await done(page);
  });

  test('the + of a column opens the dialog with that stage, and the new task lands on top', async () => {
    const page = await open('board', 1280);
    await page.locator('pm-kanban').getByRole('button', { name: 'Add a card to' }).nth(2).click();
    await page.waitForFunction(() => document.querySelector<HTMLElement & { open: boolean }>('[data-ref="new-task"]')!.open);
    expect(await page.evaluate(() => (document.querySelector('[data-ref="new-stage"]') as HTMLElement & { value: string }).value)).toBe('review');
    await page.locator('pm-input[name="title"]').locator('input').fill('Release notes');
    await page.getByRole('button', { name: 'Add task', exact: true }).last().click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement & { open: boolean }>('[data-ref="new-task"]')!.open);
    expect(await counts(page)).toEqual([5, 4, 4, 6]);
    expect(await page.evaluate(() => document.querySelector('pm-kanban')!.shadowRoot!.querySelectorAll('.pm-kanban-column')[2]!.querySelector('.pm-kanban-title')!.textContent)).toBe('Release notes');
    expect(await text(page, 'summary')).toBe('19 tasks');
    await done(page);
  });

  test('on a phone the columns scroll sideways inside the page', async () => {
    const page = await open('board', 390, 'mobile=native', 844);
    const box = await page.evaluate(() => { const k = document.querySelector('pm-kanban')!.getBoundingClientRect(); return [Math.round(k.left), Math.round(k.right), document.documentElement.scrollWidth]; });
    expect(box[0]).toBeGreaterThanOrEqual(0);
    expect(box[1]).toBeLessThanOrEqual(390);
    expect(box[2]).toBeLessThanOrEqual(390);
    await done(page);
  });
});

describe('analytics: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const rows = (page: Page) => page.locator('pm-data-table tbody tr').count();
  const read = (page: Page) => page.evaluate(() => {
    const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
    const chart = q<HTMLElement & { labels: string[]; series: { name: string }[] }>('[data-ref="visitors"]');
    return {
      visitors: q<HTMLElement & { value: string }>('[data-kpi="visitors"] pm-stat').value,
      points: chart.labels.length, series: chart.series.map((s) => s.name),
      search: q<HTMLElement & { values: number[] }>('[data-ref="sources"]').values[0],
      funnel: q('[data-ref="funnel"] li .pm-tabular').textContent,
      country: q('[data-ref="countries"] li .pm-tabular').textContent,
    };
  });
  const ready = (page: Page) => page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');

  test('the period switch reloads every number, Compare swaps the series', async () => {
    const page = await open('analytics', 1280);
    expect(await read(page)).toMatchObject({ visitors: '24,812', points: 7, series: ['New visitors', 'Returning'], search: 11410, funnel: '24,812', country: '8,436' });
    await page.locator('[data-ref="period"] pm-segment[value="30d"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await ready(page);
    expect(await read(page)).toMatchObject({ visitors: '104,390', points: 15, search: 44890, funnel: '104,390' });
    expect(await text(page, 'summary')).toContain('busiest month');

    await page.locator('[data-ref="compare"]').getByRole('switch').click();
    expect((await read(page)).series).toEqual(['This period', 'Period before']);
    await done(page);
  });

  test('the pages table is filtered by source, by a slice of the chart and by search, and exports', async () => {
    const page = await open('analytics', 1280);
    expect(await text(page, 'page-count')).toBe('16 pages');
    expect(await rows(page)).toBe(6);
    await page.evaluate(() => { const s = document.querySelector<HTMLElement & { value: string }>('[data-ref="source"]')!; s.value = 'Social'; s.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await text(page, 'page-count')).toBe('3 of 16 pages');
    expect(await rows(page)).toBe(3);

    // A slice of the sources chart sets the same filter (index 3 is Referral); the same slice again clears it.
    const pick = () => page.evaluate(() => { document.querySelector('[data-ref="sources"]')!.dispatchEvent(new CustomEvent('pm-select', { detail: { index: 3 } })); });
    await pick();
    expect(await page.evaluate(() => document.querySelector<HTMLElement & { value: string }>('[data-ref="source"]')!.value)).toBe('Referral');
    expect(await text(page, 'page-count')).toBe('3 of 16 pages');
    await pick();
    expect(await text(page, 'page-count')).toBe('16 pages');

    await page.locator('[data-ref="search"]').locator('input').fill('docs');
    expect(await text(page, 'page-count')).toBe('4 of 16 pages');
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('top-pages-7d.csv');
    await done(page);

    const failed = await open('analytics', 1280, 'state=error');
    await failed.locator('pm-alert [data-action="retry"]').click();
    await ready(failed);
    expect(await failed.locator('[data-ref="visitors"]').isVisible()).toBe(true);
    await done(failed);
  });
});

describe('customer: every control works', () => {
  const stat = (page: Page, id: string) => page.evaluate((i) => document.querySelector<HTMLElement & { value: string }>(`[data-stat="${i}"] pm-stat`)!.value, id);
  const rows = (page: Page) => page.locator('[data-ref="orders"] tbody tr').count();
  const tab = (page: Page, name: string) => page.locator('pm-tabs').getByRole('tab', { name }).click();

  test('statistics come from the orders: a new order changes them, the status filter narrows the table', async () => {
    const page = await open('customer', 1280);
    expect(await stat(page, 'orders')).toBe('16');
    expect(await stat(page, 'value')).toBe('$6,419');
    await page.locator('[data-action="new-order"]').click();
    expect(await stat(page, 'orders')).toBe('16');
    await page.locator('[data-ref="new-form"] [name="items"] input').fill('2');
    await page.locator('[data-ref="new-form"] [name="total"] input').fill('120');
    await page.locator('[data-ref="new-form"] pm-button[type="submit"]').click();
    expect(await stat(page, 'orders')).toBe('17');
    // The new one waits for its payment, so nothing more is spent yet.
    expect(await stat(page, 'value')).toBe('$6,419');
    expect(await page.locator('[data-stat="orders"] pm-stat').evaluate((el) => (el as HTMLElement & { description: string }).description)).toBe('2 waiting for payment');
    expect(await page.locator('[data-ref="orders-tab"]').getAttribute('count')).toBe('17');
    expect(await page.locator('[data-ref="recent"] tbody tr').first().innerText()).toContain('#4863');

    await page.locator('[data-action="all-orders"]').click();
    expect(await page.locator('[data-ref="orders"]').isVisible()).toBe(true);
    expect(await rows(page)).toBe(10);
    await page.locator('[data-ref="status"] pm-segment[value="Pending"]').click();
    expect(await rows(page)).toBe(2);
    await page.locator('[data-ref="status"] pm-segment[value="Refunded"]').click();
    expect(await rows(page)).toBe(2);
    await done(page);
  });

  test('tags and notes can be added and removed', async () => {
    const page = await open('customer', 1280);
    const tags = () => page.locator('[data-ref="tags"] pm-tag').allInnerTexts();
    expect(await tags()).toEqual(['VIP', 'Wholesale', 'Net 30']);
    await page.locator('[data-ref="tag-form"] pm-input').locator('input').fill('Priority');
    await page.locator('[data-ref="tag-form"] pm-input').locator('input').press('Enter');
    expect(await tags()).toEqual(['VIP', 'Wholesale', 'Net 30', 'Priority']);
    await page.locator('[data-ref="tags"] pm-tag').nth(1).getByRole('button').click();
    expect(await tags()).toEqual(['VIP', 'Net 30', 'Priority']);

    await tab(page, 'Notes');
    await page.locator('[data-ref="note-form"] pm-textarea').locator('textarea').fill('Wants an invoice per order.');
    await page.locator('[data-ref="note-form"]').getByRole('button', { name: 'Add note' }).click();
    expect(await page.locator('[data-ref="notes"] pm-timeline-item').count()).toBe(4);
    expect(await page.locator('[data-ref="notes"] pm-timeline-item').first().innerText()).toContain('Wants an invoice per order.');
    expect(await page.locator('[data-ref="notes-tab"]').getAttribute('count')).toBe('4');
    await done(page);
  });

  test('editing changes the name everywhere; archiving blocks new orders until restored', async () => {
    const page = await open('customer', 1280);
    await page.locator('[data-action="edit"]').click();
    await page.waitForFunction(() => document.querySelector<HTMLElement & { open: boolean }>('[data-ref="edit"]')!.open);
    await page.locator('pm-input[name="name"]').locator('input').fill('Grace B. Hopper');
    await page.locator('pm-input[name="email"]').locator('input').fill('grace@hopper.example');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement & { open: boolean }>('[data-ref="edit"]')!.open);
    expect(await page.locator('h1.pm-page-title').innerText()).toBe('Grace B. Hopper');
    expect(await page.locator('a[data-field="email"]').getAttribute('href')).toBe('mailto:grace@hopper.example');
    expect(await page.evaluate(() => document.querySelector<HTMLElement & { value: string }>('[data-ref="copy-email"]')!.value)).toBe('grace@hopper.example');

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Archive customer' }).click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Archive', exact: true }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="archived"]')!.hidden);
    expect(await page.evaluate(() => document.querySelector<HTMLElement & { disabled: boolean }>('[data-action="new-order"]')!.disabled)).toBe(true);
    await page.locator('[data-action="restore"]').click();
    expect(await page.locator('[data-ref="archived"]').isVisible()).toBe(false);
    await done(page);
  });
});

describe('landing: every control works', () => {
  test('the sign-up form checks the address, confirms in place, and can start over', async () => {
    const page = await open('landing', 1280);
    const email = page.locator('[data-ref="email"]');
    await page.locator('[data-ref="signup"]').getByRole('button', { name: 'Start free' }).click();
    expect(await email.evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Enter your work email.');
    await email.locator('input').fill('ada@');
    await email.locator('input').press('Enter');
    expect(await email.evaluate((el) => (el as HTMLElement & { error: string }).error)).toContain('full email address');
    await email.locator('input').fill('ada@lumen.example');
    await email.locator('input').press('Enter');
    await page.locator('[data-ref="done"]').waitFor();
    expect(await page.locator('[data-ref="signup"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="done"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toContain('ada@lumen.example');
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="signup"]').isVisible()).toBe(true);
    expect(await email.locator('input').inputValue()).toBe('');
    await done(page);
  });

  test('the page lists come from the data; on a phone the links move into a menu', async () => {
    const page = await open('landing', 1280);
    expect(await page.locator('.pm-feature-icon').count()).toBe(9);
    expect(await page.locator('.pm-quote').count()).toBe(3);
    expect(await page.locator('pm-accordion-item').count()).toBe(4);
    expect(await page.locator('.pm-site-nav').isVisible()).toBe(true);
    expect(await page.locator('.pm-site-menu').isVisible()).toBe(false);
    await page.locator('pm-accordion-item').first().locator('summary').click();
    expect(await page.locator('pm-accordion-item').first().innerText()).toContain('Teams of up to five');
    await done(page);

    const phone = await open('landing', 390, '', 844);
    expect(await phone.locator('.pm-site-nav').isVisible()).toBe(false);
    await phone.locator('.pm-site-menu').click();
    expect(await phone.getByRole('menuitem', { name: 'Pricing' }).isVisible()).toBe(true);
    await done(phone);
  });
});

describe('pricing: every control works', () => {
  test('the billing period and the team size recalculate every plan', async () => {
    const page = await open('pricing', 1280);
    const plan = (id: string) => page.evaluate((i) => { const c = document.querySelector(`[data-plan="${i}"]`)!; return [c.querySelector('[data-price]')!.textContent, c.querySelector('[data-total]')!.textContent]; }, id);
    expect(await plan('pro')).toEqual(['$15', '$2,160 a year for 12 people']);
    expect(await plan('starter')).toEqual(['$0', 'For up to 5 people']);
    await page.locator('[data-ref="period"] pm-segment[value="monthly"]').click();
    expect(await plan('pro')).toEqual(['$19', '$228 a month for 12 people']);
    expect(await plan('business')).toEqual(['$39', '$468 a month for 12 people']);

    await page.locator('[data-ref="seats"]').getByRole('slider').focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowLeft');
    expect(await plan('pro')).toEqual(['$19', '$76 a month for 4 people']);
    expect(await plan('starter')).toEqual(['$0', '4 people, no cost']);
    expect(await page.locator('pm-table tbody tr').count()).toBe(10);
    await done(page);
  });
});

describe('sign-in: every control works', () => {
  const shown = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).isVisible();
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const type = (page: Page, ref: string, text: string) => page.locator(`[data-ref="${ref}"] input`).fill(text);
  /** What shows that the form waits for the company's sign-in page. */
  const busy = (page: Page) => page.evaluate(() => {
    const ref = <T extends HTMLElement>(name: string) => document.querySelector<T>(`[data-ref="${name}"]`)!;
    return {
      form: ref('form').getAttribute('aria-busy') === 'true',
      loading: ref<HTMLElement & { loading: boolean }>('submit').loading,
      readonly: ref<HTMLElement & { readonly: boolean }>('email').readonly,
      passkey: ref<HTMLElement & { disabled: boolean }>('passkey').disabled,
    };
  });

  test('fields are checked, a wrong password fails, a right one signs in', async () => {
    const page = await open('sign-in', 1280);
    expect(await page.locator('.pm-auth-aside').isVisible()).toBe(true);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'email')).toBe('Enter your email.');
    expect(await error(page, 'password')).toBe('Enter your password.');
    await type(page, 'email', 'ada@lumen.example');
    await type(page, 'password', 'password');
    await page.locator('[data-ref="password"] input').press('Enter');
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="error"]')!.hidden);
    expect(await page.locator('[data-ref="error-text"]').innerText()).toContain('ada@lumen.example');
    expect(await page.locator('[data-ref="password"] input').inputValue()).toBe('');

    await type(page, 'password', 'correct horse battery');
    await page.locator('[data-ref="submit"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    expect(await shown(page, 'form')).toBe(false);
    expect(await page.locator('[data-ref="done"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toBe('Signed in as ada@lumen.example.');
    await done(page);
  });

  test('single sign-on asks for the email only, refuses an unknown domain and hands a known one over without signing in; the passkey button reports on the device', async () => {
    const page = await open('sign-in', 1280);
    await page.locator('[data-action="sso"]').click();
    expect(await shown(page, 'password-part')).toBe(false);
    expect(await page.locator('[data-ref="submit"]').innerText()).toBe('Continue with single sign-on');
    await type(page, 'email', 'ada@elsewhere.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="error"]')!.hidden);
    expect(await page.locator('[data-ref="error-text"]').innerText()).toContain('elsewhere.example is not set up');
    expect(await busy(page)).toEqual({ form: false, loading: false, readonly: false, passkey: false });
    await page.locator('[data-action="sso"]').click();
    expect(await shown(page, 'password-part')).toBe(true);
    await page.locator('[data-action="passkey"]').click();
    await page.waitForFunction(() => /passkeys/.test(document.querySelector('[data-ref="notice-text"]')!.textContent ?? ''));
    await page.locator('[data-action="sso"]').click();
    await type(page, 'email', 'grace@northwind.example');
    await page.locator('[data-ref="submit"]').click();
    // An address is never proof: the page hands over to the company's sign-in page, busy, and never says "signed in".
    await page.waitForFunction(() => /Taking you to/.test(document.querySelector('[data-ref="notice-text"]')!.textContent ?? ''));
    expect(await page.locator('[data-ref="notice-text"]').innerText()).toBe('Taking you to northwind.example’s sign-in page…');
    expect(await shown(page, 'done')).toBe(false);
    expect(await shown(page, 'form')).toBe(true);
    expect(await busy(page)).toEqual({ form: true, loading: true, readonly: true, passkey: true });
    // The demo does not leave the page, and a second Enter does not start again.
    const url = page.url();
    await page.locator('[data-ref="email"] input').press('Enter');
    expect(page.url()).toBe(url);
    expect(await shown(page, 'error')).toBe(false);
    // "Use a password instead" brings the form back.
    expect(await page.locator('[data-action="sso"]').innerText()).toBe('Use a password instead');
    await page.locator('[data-action="sso"]').click();
    expect(await shown(page, 'password-part')).toBe(true);
    expect(await shown(page, 'notice')).toBe(false);
    expect(await shown(page, 'done')).toBe(false);
    expect(await busy(page)).toEqual({ form: false, loading: false, readonly: false, passkey: false });
    expect(await page.locator('[data-ref="submit"]').innerText()).toBe('Sign in');
    // An answer that arrives after the visitor went back to the password is dropped.
    await page.locator('[data-action="sso"]').click();
    await page.locator('[data-ref="submit"]').click();
    await page.locator('[data-action="sso"]').click();
    // A fixed wait, on purpose: this shows that nothing appears, and the dropped answer would have come in this time.
    await page.waitForTimeout(500);
    expect(await shown(page, 'notice')).toBe(false);
    expect(await busy(page)).toEqual({ form: false, loading: false, readonly: false, passkey: false });
    await done(page);

    const phone = await open('sign-in', 390, '', 844);
    expect(await phone.locator('.pm-auth-aside').isVisible()).toBe(false);
    expect(await phone.locator('[data-ref="form"]').isVisible()).toBe(true);
    await done(phone);
  });
});

describe('inbox: every control works', () => {
  const rows = (page: Page) => page.locator('[data-ref="list"] pm-list-item:not([hidden])').count();
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();

  test('folders, search and the unread switch narrow the list; a message opens, is read, starred, archived and restored', async () => {
    const page = await open('inbox', 1440);
    expect(await rows(page)).toBe(17);
    expect(await text(page, 'unread')).toBe('3 unread');
    // The message that is open at the start is read.
    expect(await page.locator('[data-ref="list"] pm-list-item:not([hidden]) [data-new]:not([hidden])').count()).toBe(3);
    await page.locator('[data-ref="list"] pm-list-item[data-id="m3"]').click();
    expect(await text(page, 'subject')).toBe('Question about our renewal');
    expect(await text(page, 'unread')).toBe('2 unread');
    expect(await page.locator('[data-id="m3"] [data-new]').isVisible()).toBe(false);

    await page.locator('[data-ref="star"]').click();
    await page.locator('[data-ref="folder"] pm-segment[value="starred"]').click();
    expect(await rows(page)).toBe(5);
    await page.locator('[data-ref="folder"] pm-segment[value="inbox"]').click();
    await page.locator('[data-ref="search"] input').fill('invoice');
    expect(await rows(page)).toBe(2);
    await page.locator('[data-ref="search"] input').fill('zzz');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear"]').click();
    expect(await rows(page)).toBe(17);
    await page.locator('[data-ref="only-unread"]').getByRole('switch').click();
    expect(await rows(page)).toBe(2);
    await page.locator('[data-ref="only-unread"]').getByRole('switch').click();

    await page.locator('pm-toolbar [data-action="archive"]').click();
    expect(await rows(page)).toBe(16);
    expect(await text(page, 'subject')).not.toBe('Question about our renewal');
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).click();
    expect(await rows(page)).toBe(17);
    await page.locator('pm-toolbar [data-action="unread"]').click();
    expect(await page.locator('[data-ref="no-reader"]').isVisible()).toBe(true);
    await done(page);
  });

  test('reply, compose and checking for mail add messages', async () => {
    const page = await open('inbox', 1440);
    await page.locator('[data-ref="reply-form"]').getByRole('button', { name: 'Send reply' }).click();
    expect(await page.locator('[data-ref="reply"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Write a reply first.');
    await page.locator('[data-ref="reply"] textarea').fill('Thursday works for me.');
    await page.locator('[data-ref="reply-form"]').getByRole('button', { name: 'Send reply' }).click();
    expect(await text(page, 'body')).toContain('Thursday works for me.');
    await page.locator('[data-ref="folder"] pm-segment[value="sent"]').click();
    expect(await rows(page)).toBe(4);

    await page.locator('[data-action="compose"]').click();
    await page.locator('pm-button[form="compose-form"]').click();
    expect(await page.locator('[data-ref="to"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Enter a full email address.');
    await page.locator('[data-ref="to"] input').fill('grace@lumen.example');
    await page.locator('[data-ref="new-subject"] input').fill('Agenda');
    await page.locator('[data-ref="new-body"] textarea').fill('Draft attached.');
    await page.locator('pm-button[form="compose-form"]').click();
    expect(await rows(page)).toBe(5);

    await page.locator('[data-ref="folder"] pm-segment[value="inbox"]').click();
    await page.locator('[data-action="refresh"]').click();
    await page.waitForFunction(() => !!document.querySelector('[data-id="m-new"]'));
    expect(await rows(page)).toBe(18);
    expect(await text(page, 'unread')).toBe('4 unread');
    await page.locator('[data-id="m-new"]').click();
    expect(await text(page, 'subject')).toBe('Capacity plan for January');
    await done(page);
  });

  test('on a phone the list and the message show one at a time', async () => {
    const page = await open('inbox', 390, '', 844);
    expect(await page.locator('[data-ref="reader"]').isVisible()).toBe(false);
    await page.locator('[data-ref="list"] pm-list-item[data-id="m2"]').click();
    expect(await page.locator('[data-ref="reader"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="list"]').isVisible()).toBe(false);
    await page.locator('[data-action="back"]').click();
    expect(await page.locator('[data-ref="list"]').isVisible()).toBe(true);
    await done(page);
  });
});

describe('settings: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const error = (page: Page, selector: string) => page.locator(selector).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const tab = (page: Page, name: string) => page.getByRole('tab', { name }).click();

  test('profile: unsaved changes, checks, save and discard', async () => {
    const page = await open('settings', 1280);
    const save = page.locator('[data-ref="save"]');
    expect(await save.evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await page.locator('[data-field="username"] input').fill('grace');
    expect(await text(page, 'profile-status')).toBe('Unsaved changes');
    await save.click();
    expect(await error(page, '[data-field="username"]')).toContain('taken');
    await page.locator('[data-action="discard"]').click();
    expect(await page.locator('[data-field="username"] input').inputValue()).toBe('ada');
    expect(await text(page, 'profile-status')).toBe('No changes');

    await page.locator('[data-field="name"] input').fill('Ada King');
    await page.locator('[data-field="email"] input').fill('ada.king@lumen.example');
    await page.locator('[data-field="username"] input').fill('ada-king');
    await page.locator('[data-field="username"] input').press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-ref="shown-name"]')!.textContent === 'Ada King');
    expect(await text(page, 'shown-address')).toBe('lumen.example/ada-king');
    // What a password manager reads in the password form.
    expect(await page.locator('[data-ref="account"]').inputValue()).toBe('ada.king@lumen.example');
    expect(await text(page, 'profile-status')).toBe('No changes');
    await done(page);
  });

  test('preferences change the date preview; notifications count and pause', async () => {
    const page = await open('settings', 1280);
    await tab(page, 'Preferences');
    const before = await text(page, 'preview');
    await page.locator('[data-pref="hour"] pm-segment[value="12"]').click();
    const after = await text(page, 'preview');
    expect(after).not.toBe(before);
    expect(after).toMatch(/am|pm/i);
    await page.locator('[data-pref="language"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'de-DE'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await text(page, 'preview')).toMatch(/Uhr|Dezember|um /);

    await tab(page, 'Notifications');
    expect(await text(page, 'events-status')).toContain('6 of 12 on');
    await page.locator('[data-event="news"][data-channel="email"]').getByRole('switch').click();
    expect(await text(page, 'events-status')).toContain('7 of 12 on');
    await page.locator('[data-ref="pause"]').getByRole('switch').click();
    expect(await text(page, 'events-status')).toContain('Paused');
    expect(await page.locator('[data-event="news"][data-channel="email"]').evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await done(page);
  });

  test('security: password checks, two-step asks first, passkeys and sessions can be removed', async () => {
    const page = await open('settings', 1280, '', 1000);
    await tab(page, 'Security');
    await page.locator('[data-ref="change"]').click();
    expect(await error(page, '[data-ref="current"]')).toBe('Enter your current password.');
    await page.locator('[data-ref="current"] input').fill('old password here');
    await page.locator('[data-ref="new"] input').fill('correct horse battery');
    await page.locator('[data-ref="repeat"] input').fill('correct horse');
    await page.locator('[data-ref="change"]').click();
    expect(await error(page, '[data-ref="repeat"]')).toBe('The two passwords are not the same.');
    await page.locator('[data-ref="repeat"] input').fill('correct horse battery');
    await page.locator('[data-ref="repeat"] input').press('Enter');
    await page.waitForFunction(() => document.querySelector('[data-ref="password-status"]')!.textContent === 'Changed just now');

    await page.locator('[data-ref="two-step"]').getByRole('switch').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Cancel' }).click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="two-step"]') as HTMLElement & { checked: boolean }).checked && !document.querySelector('dialog[role="alertdialog"]'));
    await page.locator('[data-ref="two-step"]').getByRole('switch').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Turn off' }).click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="two-step-note"]') as HTMLElement & { heading: string }).heading === 'Two-step verification is off');

    await page.locator('[data-action="add-passkey"]').click();
    expect(await page.locator('[data-ref="passkeys"] pm-list-item').count()).toBe(3);
    await page.locator('[data-ref="passkeys"] [data-id="k1"] [data-action="remove-passkey"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Remove' }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="passkeys"] pm-list-item').length === 2);

    await page.locator('[data-ref="sessions"] [data-id="s2"] [data-action="sign-out"]').click();
    expect(await page.locator('[data-ref="sessions"] pm-list-item').count()).toBe(3);
    await page.locator('[data-action="sign-out-others"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Sign out' }).click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="sessions"] pm-list-item').length === 1);
    expect(await page.locator('[data-ref="sign-out-others"]').evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await done(page);
  });

  test('on a phone the sections are a row of tabs, and wide switches go under the text', async () => {
    const page = await open('settings', 390, '', 844);
    expect(await page.locator('[data-ref="tabs"]').evaluate((el) => el.shadowRoot!.querySelector('[role="tablist"]')!.getAttribute('aria-orientation'))).toBe('horizontal');
    await tab(page, 'Notifications');
    const row = page.locator('[data-ref="events"] pm-list-item').first();
    const heading = await row.evaluate((el) => el.shadowRoot!.querySelector('.pm-list-heading')!.getBoundingClientRect().width);
    expect(heading).toBeGreaterThan(150);
    await done(page);
  });

  test('danger zone: the data downloads; delete needs the workspace name and can be taken back', async () => {
    const page = await open('settings', 1280);
    await tab(page, 'Danger zone');
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('my-data.json');
    await page.locator('[data-action="delete"]').click();
    const confirmDelete = page.locator('[data-ref="confirm-delete"]');
    expect(await confirmDelete.evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await page.locator('[data-ref="delete-name"] input').fill('Lumen');
    await confirmDelete.click();
    await allClosed(page);
    expect(await page.locator('[data-ref="deleting"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="delete"]').isVisible()).toBe(false);
    await page.locator('[data-action="keep"]').click();
    expect(await page.locator('[data-ref="delete"]').isVisible()).toBe(true);
    await done(page);
  });
});

describe('team: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const stat = (page: Page, id: string) => page.locator(`[data-count="${id}"] pm-stat`).evaluate((el) => (el as HTMLElement & { value: string }).value);
  const rows = (page: Page) => page.locator('[data-ref="table"]').evaluate((el) => (el as HTMLElement & { rows: unknown[] }).rows.length);

  test('search and the role filter narrow the members; a row opens the member, whose role can be changed or who can be removed', async () => {
    const page = await open('team', 1280);
    expect(await rows(page)).toBe(17);
    await page.locator('[data-ref="search"] input').fill('data');
    expect(await rows(page)).toBe(3);
    await page.locator('[data-ref="search"] input').fill('');
    await page.locator('[data-ref="role-filter"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'Viewer'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await rows(page)).toBe(5);

    await page.locator('[data-ref="table"] tbody tr').first().click();
    expect(await text(page, 'member-name')).toBe('Donald Knuth');
    await page.locator('[data-ref="member-role"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'Editor'; });
    await page.locator('[data-action="save-member"]').click();
    await allClosed(page);
    expect(await rows(page)).toBe(4);

    await page.locator('[data-ref="table"] tbody tr').first().click();
    await page.locator('[data-action="remove-member"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Remove' }).click();
    await page.waitForFunction(() => (document.querySelector('[data-count="members"] pm-stat') as HTMLElement & { value: string }).value === '16');
    expect(await text(page, 'seats')).toBe('18 of 20 seats used');
    expect(await stat(page, 'free')).toBe('2');
    await done(page);
  });

  test('invitations are checked against members and seats, and can be sent again or withdrawn', async () => {
    const page = await open('team', 1280);
    const error = () => page.locator('[data-ref="emails"]').evaluate((el) => (el as HTMLElement & { error: string }).error);
    await page.locator('.pm-page-header [data-action="invite"]').click();
    await page.locator('[data-action="send-invite"]').click();
    expect(await error()).toBe('Enter at least one email address.');
    await page.locator('[data-ref="emails"] textarea').fill('grace@lumen.example');
    await page.locator('[data-action="send-invite"]').click();
    expect(await error()).toContain('already a member');
    await page.locator('[data-ref="emails"] textarea').fill('one@lumen.example, two@lumen.example');
    await page.locator('[data-action="send-invite"]').click();
    expect(await error()).toContain('Only 1 seat is left');
    await page.locator('[data-ref="emails"] textarea').fill('one@lumen.example');
    await page.locator('[data-action="send-invite"]').click();
    expect(await stat(page, 'pending')).toBe('3');
    expect(await stat(page, 'free')).toBe('0');
    expect(await text(page, 'seats')).toBe('20 of 20 seats used');

    await page.getByRole('tab', { name: /Invitations/ }).click();
    expect(await page.locator('[data-ref="invites"] pm-list-item').count()).toBe(3);
    await page.locator('[data-ref="invites"] [data-id="i1"] [data-action="resend"]').click();
    expect(await page.locator('[data-ref="invites"] [data-id="i1"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toBe('Invited just now as Editor');
    for (let i = 0; i < 3; i++) await page.locator('[data-ref="invites"] [data-action="revoke"]').first().click();
    expect(await page.locator('[data-ref="no-invites"]').isVisible()).toBe(true);
    expect(await stat(page, 'free')).toBe('3');
    await page.getByRole('tab', { name: 'Roles' }).click();
    expect(await page.locator('pm-table tbody tr').count()).toBe(8);
    await done(page);
  });
});

describe('billing: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const set = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);

  test('the price follows the period, the seats and the plan; the plan can be cancelled and kept', async () => {
    const page = await open('billing', 1280);
    expect(await text(page, 'total')).toBe('$7,440.00 a year for 20 seats');
    await page.locator('[data-ref="period"] pm-segment[value="monthly"]').click();
    expect(await text(page, 'total')).toBe('$780.00 a month for 20 seats');
    await set(page, 'seats', '25');
    expect(await text(page, 'total')).toBe('$975.00 a month for 25 seats');
    expect(await page.locator('[data-usage="seats"]').evaluate((el) => (el as HTMLElement & { valueText: string }).valueText)).toBe('19 of 25');
    await set(page, 'seats', '3');
    expect(await text(page, 'total')).toBe('$741.00 a month for 19 seats');

    await page.locator('[data-action="plan"]').click();
    await page.locator('[data-ref="plan"]').getByRole('radio', { name: /Pro/ }).click();
    await page.locator('[data-action="save-plan"]').click();
    expect(await text(page, 'plan-name')).toBe('Pro');
    expect(await text(page, 'total')).toBe('$361.00 a month for 19 seats');

    await page.locator('[data-action="cancel-plan"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Cancel plan' }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="ending"]')!.hidden);
    expect(await text(page, 'plan-state')).toBe('Ends soon');
    await page.locator('[data-action="keep-plan"]').click();
    expect(await page.locator('[data-ref="ending"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="cancel-plan"]').isVisible()).toBe(true);
    await done(page);
  });

  test('the card form is checked and replaces the card; details are edited', async () => {
    const page = await open('billing', 1280);
    await page.locator('[data-ref="expiring"] [data-action="card"]').click();
    await page.locator('[data-ref="card-number"] input').fill('4111111111111112');
    await page.locator('[data-ref="card-exp"] input').fill('0120');
    await page.locator('[data-ref="card-code"] input').fill('12');
    await page.locator('pm-button[form="card-form"]').click();
    expect(await error(page, 'card-number')).toContain('not valid');
    expect(await error(page, 'card-exp')).toBe('This card has expired.');
    expect(await error(page, 'card-code')).toContain('3 digits');
    await page.locator('[data-ref="card-number"] input').fill('5555555555554444');
    expect(await page.locator('[data-ref="card-number"] input').inputValue()).toBe('5555 5555 5555 4444');
    await page.locator('[data-ref="card-exp"] input').fill('0931');
    await page.locator('[data-ref="card-code"] input').fill('123');
    await page.locator('[data-ref="card-code"] input').press('Enter');
    expect(await text(page, 'card-text')).toBe('Mastercard ending in 4444');
    expect(await text(page, 'card-expires')).toBe('Expires 09/31');
    await page.locator('[data-ref="expiring"]').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.matches('[data-action="card"]') && document.activeElement.checkVisibility());

    await page.locator('[data-action="details"]').click();
    await page.locator('[data-ref="edit-email"] input').fill('accounts');
    await page.locator('pm-button[form="details-form"]').click();
    expect(await error(page, 'edit-email')).toBe('Enter a full email address.');
    await page.locator('[data-ref="edit-email"] input').fill('accounts@lumen.example');
    await page.locator('pm-button[form="details-form"]').click();
    expect(await text(page, 'detail-email')).toBe('accounts@lumen.example');
    await done(page);
  });

  test('a card of each brand is taken, with the security code that brand has', async () => {
    const page = await open('billing', 1280);
    for (const [number, code, says] of CARDS) {
      await page.locator('[data-action="card"]').last().click();
      await page.locator('[data-ref="card-number"] input').fill(number);
      await page.locator('[data-ref="card-exp"] input').fill('0931');
      await page.locator('[data-ref="card-code"] input').fill(code === '1234' ? '123' : '12');
      await page.locator('pm-button[form="card-form"]').click();
      expect(await error(page, 'card-code'), number).toContain(`${code.length} digits`);
      await page.locator('[data-ref="card-code"] input').fill(code);
      await page.locator('pm-button[form="card-form"]').click();
      expect(await text(page, 'card-text')).toBe(`${says} ending in ${number.slice(-4)}`);
    }
    await done(page);
  });

  test('invoices are filtered by year, opened, paid and downloaded', async () => {
    const page = await open('billing', 1280, '', 1100);
    const rows = () => page.locator('[data-ref="invoices"]').evaluate((el) => (el as HTMLElement & { rows: unknown[] }).rows.length);
    expect(await rows()).toBe(17);
    await set(page, 'year', '2026');
    expect(await rows()).toBe(5);
    await page.locator('[data-ref="invoices"] tbody tr').first().click();
    expect(await text(page, 'invoice-id')).toBe('INV-2061');
    expect(await text(page, 'invoice-status')).toBe('Due');
    await page.locator('[data-action="pay"]').click();
    expect(await text(page, 'invoice-status')).toBe('Paid');
    expect(await page.locator('[data-ref="pay"]').isVisible()).toBe(false);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()]);
    expect(file.suggestedFilename()).toBe('INV-2061.txt');
    await page.locator('[data-action="close-invoice"]').click();
    const [list] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(list.suggestedFilename()).toBe('invoices.csv');
    await done(page);
  });
});

describe('profile and notifications: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();

  test('profile: follow, status, activity filter and older entries, edit and message dialogs', async () => {
    const page = await open('profile', 1280, '', 1000);
    await page.locator('[data-ref="follow"]').click();
    expect(await text(page, 'followers')).toBe('129 followers');
    expect(await text(page, 'follow')).toBe('Following');
    await page.locator('[data-ref="status"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'busy'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await text(page, 'status-tag')).toBe('In a meeting');
    expect(await page.locator('[data-ref="avatar"]').getAttribute('status')).toBe('busy');

    const items = () => page.locator('[data-ref="activity"] [data-kind]:not([hidden])').count();
    expect(await items()).toBe(6);
    await page.locator('[data-ref="kind"] pm-segment[value="review"]').click();
    expect(await items()).toBe(2);
    await page.locator('[data-action="older"]').click();
    expect(await items()).toBe(3);
    await page.locator('[data-ref="kind"] pm-segment[value="all"]').click();
    expect(await items()).toBe(12);
    expect(await page.locator('[data-ref="older"]').isVisible()).toBe(false);

    await page.locator('[data-action="edit"]').click();
    expect(await page.locator('[data-ref="edit-name"] input').inputValue()).toBe('Ada Lovelace');
    await page.locator('[data-ref="edit-name"] input').fill('');
    await page.locator('pm-button[form="edit-form"]').click();
    expect(await page.locator('[data-ref="edit-name"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Enter a name.');
    await page.locator('[data-ref="edit-name"] input').fill('Ada King');
    await page.locator('[data-ref="edit-role"] input').fill('Principal engineer');
    await page.locator('pm-button[form="edit-form"]').click();
    await page.waitForFunction(() => document.querySelector('h1')!.textContent === 'Ada King');
    expect(await page.locator('[data-field="role"]').innerText()).toBe('Principal engineer');

    await page.locator('pm-tab', { hasText: 'Team' }).click();
    await page.locator('[data-to="Grace Hopper"]').click();
    expect(await text(page, 'message-to')).toBe('Grace Hopper');
    await page.locator('[data-action="send"]').click();
    expect(await page.locator('[data-ref="message-text"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Write a message.');
    await page.locator('[data-ref="message-text"] textarea').fill('Lunch on Thursday?');
    await page.locator('[data-action="send"]').click();
    await page.locator('.pm-toast', { hasText: 'Message sent to Grace Hopper' }).waitFor();
    await done(page);
  });

  test('notifications: filters, topics, read state, dismiss and mark all with undo, pause, states', async () => {
    const page = await open('notifications', 1280, '', 1000);
    const rows = () => page.locator('[data-id]:not([hidden])').count();
    await page.waitForFunction(() => document.querySelector('[data-ref="unread"]')!.textContent === '5 unread');
    expect(await rows()).toBe(18);
    await page.locator('[data-ref="filter"] pm-segment[value="unread"]').click();
    expect(await rows()).toBe(5);
    expect(await page.locator('[data-day="Earlier"]').isVisible()).toBe(false);
    await page.locator('[data-id="n1"] [data-action="toggle"]').click();
    expect(await rows()).toBe(4);
    expect(await text(page, 'unread')).toBe('4 unread');
    await page.locator('[data-ref="filter"] pm-segment[value="all"]').click();
    await page.locator('[data-ref="topics"]').getByRole('checkbox', { name: 'Billing' }).click();
    expect(await rows()).toBe(15);
    await page.locator('[data-ref="topics"]').getByRole('checkbox', { name: 'Billing' }).click();
    await page.locator('[data-id="n3"] [data-action="dismiss"]').click();
    expect(await rows()).toBe(17);
    expect(await text(page, 'unread')).toBe('3 unread');
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).click();
    expect(await rows()).toBe(18);
    await page.locator('[data-action="read-all"]').click();
    expect(await page.locator('[data-ref="unread"]').isVisible()).toBe(false);
    await page.locator('[data-ref="filter"] pm-segment[value="unread"]').click();
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="show-all"]').click();
    expect(await rows()).toBe(18);
    await page.locator('.pm-toast', { hasText: 'marked as read' }).getByRole('button', { name: 'Undo' }).click();
    expect(await text(page, 'unread')).toBe('4 unread');
    await page.locator('[data-ref="pause"]').getByRole('switch').click();
    expect(await page.locator('[data-ref="paused"]').isVisible()).toBe(true);
    await page.locator('[data-action="resume"]').click();
    expect(await page.locator('[data-ref="paused"]').isVisible()).toBe(false);
    await done(page);

    const empty = await open('notifications', 1280, 'state=empty');
    expect(await empty.getByRole('heading', { name: 'No notifications yet' }).isVisible()).toBe(true);
    await done(empty);
  });
});

describe('chat and assistant: every control works', () => {
  test('chat: search, open a conversation, send and get an answer, unread on another conversation, mute', async () => {
    const page = await open('chat', 1280);
    const messages = () => page.locator('[data-ref="thread"] pm-chat-message').count();
    const unread = (id: string) => page.locator(`[data-id="${id}"] pm-indicator`).evaluate((el) => (el as HTMLElement & { count: number }).count);
    await page.waitForFunction(() => (document.querySelector('[data-id="grace"]') as HTMLElement & { selected: boolean }).selected === true);
    expect(await messages()).toBe(4);
    await page.locator('[data-ref="search"] input').fill('cohort');
    expect(await page.locator('[data-ref="list"] [data-id]:not([hidden])').count()).toBe(1);
    await page.locator('[data-ref="search"] input').fill('zzz');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-ref="search"] input').fill('');
    expect(await unread('design')).toBe(3);
    await page.locator('[data-id="design"]').click();
    expect(await page.locator('[data-ref="name"]').innerText()).toBe('Design team');
    expect(await unread('design')).toBe(0);
    expect(await messages()).toBe(4);

    await page.locator('[data-ref="composer"] textarea').fill('I will review them at eleven.');
    await page.locator('[data-ref="composer"] textarea').press('Enter');
    expect(await messages()).toBe(5);
    expect(await page.locator('[data-ref="list"] [data-id]').first().getAttribute('data-id')).toBe('design');
    expect(await page.locator('[data-id="design"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toBe('You: I will review them at eleven.');
    // Leave before the answer arrives: it counts as unread on the conversation that is not open.
    await page.locator('[data-id="grace"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-id="design"] pm-indicator') as HTMLElement & { count: number }).count === 1, undefined, { timeout: 6000 });
    await page.locator('[data-id="design"]').click();
    expect(await messages()).toBe(6);
    expect(await page.locator('[data-ref="thread"] pm-chat-message').nth(4).evaluate((el) => (el as HTMLElement & { status: string }).status)).toBe('Read');

    await page.locator('[data-ref="mute"]').click();
    await page.locator('.pm-toast', { hasText: 'Design team is muted' }).waitFor();
    await done(page);

    const phone = await open('chat', 390, 'mobile=native');
    expect(await phone.locator('[data-ref="thread"]').isVisible()).toBe(false);
    await phone.locator('[data-id="katherine"]').click();
    expect(await phone.locator('[data-ref="thread"]').isVisible()).toBe(true);
    await phone.locator('[data-action="back"]').click();
    expect(await phone.locator('[data-ref="list"]').isVisible()).toBe(true);
    await done(phone);
  });

  test('assistant: suggestions, a streamed answer with components that can be stopped, feedback, try again, follow-up questions, new chat', async () => {
    const page = await open('assistant', 1280);
    const messages = () => page.locator('[data-ref="thread"] pm-chat-message').count();
    // The answer that is there at the start: its card, its list, and its buttons.
    expect(await page.locator('[data-ref="first"]').evaluate((el) => ['pm-stat', 'li'].map((name) => el.querySelectorAll(name).length))).toEqual([3, 3]);
    expect(await page.locator('[data-ref="first"] > [slot="actions"]').evaluateAll((all) => all.map((el) => el.getAttribute('label') ?? Reflect.get(el, 'label')))).toEqual(['Copy the answer', 'Good answer', 'Bad answer', 'Try again']);
    const idle = () => page.waitForFunction(() => !(document.querySelector('[data-ref="composer"]') as HTMLElement & { busy: boolean }).busy, undefined, { timeout: 8000 });
    const last = () => page.locator('[data-ref="thread"] pm-chat-message').last();
    expect(await messages()).toBe(2);
    await page.locator('[data-ref="chips"] [data-action="suggest"]', { hasText: 'Growth by country' }).click();
    expect(await messages()).toBe(4);
    await idle();
    expect(await last().locator('pm-ai-response').innerText()).toContain('Germany and Brazil');
    // The answer is drawn as components, not as the text the model wrote.
    expect(await last().locator('pm-ai-response pm-chart').count()).toBe(1);
    expect(await last().locator('pm-ai-response').innerText()).not.toContain('"type"');
    await last().locator('[data-feedback="up"]').click();
    await last().locator('[data-feedback="down"]').click();
    expect(await last().locator('[data-feedback="up"]').evaluate((el) => (el as HTMLElement & { pressed: boolean }).pressed)).toBe(false);
    await last().locator('[data-action="retry"]').click();
    await idle();
    expect(await messages()).toBe(4);
    expect(await last().locator('pm-ai-response').innerText()).toMatch(/^Looking at it again/);

    await page.locator('[data-ref="composer"] textarea').fill('Show the top products this month.');
    await page.locator('[data-ref="composer"] textarea').press('Enter');
    await page.locator('[data-ref="composer"]').getByRole('button', { name: 'Stop' }).click();
    await idle();
    expect((await last().locator('pm-ai-response').innerText()).length).toBeLessThan(120);

    await page.locator('[data-action="new"]').click();
    expect(await messages()).toBe(0);
    expect(await page.locator('[data-ref="ideas"]').isVisible()).toBe(true);
    await page.locator('[data-ref="ideas"] pm-list-item').nth(3).click();
    expect(await messages()).toBe(2);
    await idle();
    expect(await last().locator('pm-ai-response').innerText()).toContain('Here is a draft');
    // A follow-up question of the answer asks the next question.
    await last().locator('pm-ai-response pm-button', { hasText: 'Show the top products this month.' }).click();
    expect(await messages()).toBe(4);
    await idle();
    expect(await last().locator('pm-ai-response pm-table').count()).toBe(1);
    await done(page);
  });
});

describe('public content pages: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);

  test('help: search finds articles, a topic opens its articles, questions take feedback', async () => {
    const page = await open('help', 1280);
    const rows = () => page.locator('[data-ref="articles"] [data-category]:not([hidden])').count();
    expect(await page.locator('[data-ref="results"]').isVisible()).toBe(false);
    await page.locator('[data-ref="search"] input').fill('invoice');
    expect(await rows()).toBe(1);
    expect(await text(page, 'results-title')).toBe('1 article for “invoice”');
    expect(await page.locator('[data-ref="categories"]').isVisible()).toBe(false);
    await page.locator('[data-ref="search"] input').fill('zebra');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="all"]').click();
    expect(await page.locator('[data-ref="categories"]').isVisible()).toBe(true);
    await page.locator('[data-action="category"][data-category="billing"]').click();
    expect(await rows()).toBe(5);
    expect(await text(page, 'results-title')).toBe('Billing and plans');
    await page.locator('[data-action="all"]').click();
    await page.locator('pm-accordion-item[data-id="q2"] summary').click();
    await page.locator('pm-accordion-item[data-id="q2"] [data-answer="yes"]').click();
    expect(await page.locator('pm-accordion-item[data-id="q2"] [data-thanks]').innerText()).toBe('Thanks for telling us.');
    expect(await page.locator('pm-accordion-item[data-id="q2"] [data-answer="no"]').isVisible()).toBe(false);
    await done(page);
  });

  test('contact: the topic sets the answer time and the invoice field; checked; confirmed with a reference', async () => {
    const page = await open('contact', 1280, '', 1000);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'name')).toBe('Enter your name.');
    expect(await error(page, 'message')).toBe('Write your message.');
    await page.locator('[data-ref="topic"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'billing'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await text(page, 'answer')).toContain('Billing answers within one working day');
    expect(await page.locator('[data-ref="invoice"]').isVisible()).toBe(true);
    await page.locator('[data-ref="name"] input').fill('Ada Lovelace');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="message"] textarea').fill('Too short');
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'invoice')).toContain('like INV-4861');
    expect(await error(page, 'message')).toBe('Add a little more detail (9 of 20 characters).');
    await page.locator('[data-ref="invoice"] input').fill('INV-4861');
    await page.locator('[data-ref="message"] textarea').fill('The November invoice shows 20 seats but we have 18.');
    await page.locator('[data-ref="copy"]').getByRole('checkbox').click();
    await page.locator('[data-ref="submit"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    const described = await page.locator('[data-ref="done"]').evaluate((el) => (el as HTMLElement & { description: string }).description);
    expect(described).toContain('Reference LM-30418');
    expect(described).toContain('A copy is on its way to ada@lumen.example');
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="message"] textarea').inputValue()).toBe('');
    await done(page);
  });

  test('changelog: filter by kind, search, older releases, jump links, subscribe', async () => {
    const page = await open('changelog', 1280, '', 1000);
    const releases = () => page.locator('[data-version]:not([hidden])').count();
    const changes = () => page.locator('[data-version]:not([hidden]) [data-kind]:not([hidden])').count();
    expect(await releases()).toBe(4);
    await page.locator('[data-ref="kind"] pm-segment[value="fixed"]').click();
    expect(await releases()).toBe(7);
    expect(await changes()).toBe(7);
    await page.locator('[data-ref="search"] input').fill('csv');
    expect(await changes()).toBe(1);
    await page.locator('[data-ref="search"] input').fill('zebra');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear"]').click();
    expect(await releases()).toBe(4);
    await page.locator('[data-action="older"]').click();
    expect(await releases()).toBe(8);
    expect(await page.locator('[data-ref="older-row"]').isVisible()).toBe(false);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'email')).toBe('Enter your email.');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.locator('[data-ref="subscribed-text"]').waitFor();
    expect(await text(page, 'subscribed-text')).toBe('Release notes go to ada@lumen.example.');
    await page.locator('[data-action="unsubscribe"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    await done(page);

    const jump = await open('changelog', 1280);
    await jump.locator('[data-jump="4.1"]').click();
    expect(await jump.locator('[data-version="4.1"]').isVisible()).toBe(true);
    await done(jump);
  });

  test('article: contents follow the reader, progress, like, subscribe', async () => {
    const page = await open('article', 1280);
    const current = () => page.locator('[data-ref="toc"] a[aria-current]').innerText();
    expect(await current()).toBe('Measure before you change anything');
    await page.locator('#cache').evaluate((el) => el.scrollIntoView({ block: 'start' }));
    await page.waitForFunction(() => document.querySelector('[data-ref="toc"] a[aria-current]')?.textContent === 'Cache the parts that do not change');
    expect(await page.locator('[data-ref="progress"]').evaluate((el) => (el as HTMLElement & { value: number }).value)).toBeGreaterThan(40);
    await page.locator('[data-ref="like"]').click();
    expect(await text(page, 'likes')).toBe('249');
    await page.locator('[data-ref="like"]').click();
    expect(await text(page, 'likes')).toBe('248');
    expect(await page.locator('[data-ref="share"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toContain('/examples/article');
    await page.locator('[data-ref="email"] input').fill('nope');
    await page.locator('[data-ref="email"] input').press('Enter');
    expect(await error(page, 'email')).toContain('full email address');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.locator('[data-ref="done"]').waitFor();
    expect(await page.locator('[data-ref="done"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toBe('The next post goes to ada@lumen.example.');
    await done(page);
  });
});

describe('status pages: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);

  test('coming soon: the form is checked, a known address is refused, joining gives a place and a link', async () => {
    const page = await open('coming-soon', 1280, '', 1000);
    await page.locator('[data-ref="submit"]').click();
    expect(await prop(page, 'email', 'error')).toBe('Enter your email.');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.waitForFunction(() => (document.querySelector('[data-ref="email"]') as HTMLElement & { error: string }).error === 'ada@lumen.example is already on the list.');
    await page.locator('[data-ref="platform"] pm-segment[value="ios"]').click();
    await page.locator('[data-ref="email"] input').fill('grace@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    expect(await prop(page, 'done', 'description')).toBe('You are number 1,285. We write to grace@lumen.example when the iPad app is ready.');
    expect(await prop(page, 'invite', 'value')).toBe('https://lumen.example/tablet?invite=1285');
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    expect(await text(page, 'waiting')).toBe('1,285 people are on the list');
    expect(await page.locator('[data-ref="countdown"]').isVisible()).toBe(true);
    await done(page);
  });

  test('404: shows the address, searches the pages, reports the link once', async () => {
    const page = await open('not-found', 1280);
    const rows = () => page.locator('[data-ref="pages"] pm-list-item:not([hidden])').count();
    expect(await text(page, 'path')).toBe('/examples/not-found/preview');
    expect(await rows()).toBe(4);
    await page.locator('[data-ref="search"] input').fill('invoice');
    expect(await rows()).toBe(1);
    await page.locator('[data-ref="search"] input').fill('zebra');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-ref="search"] input').fill('');
    expect(await rows()).toBe(4);
    await page.locator('[data-action="report"]').click();
    await page.locator('[data-ref="reported"]', { hasText: 'We know about it now.' }).waitFor();
    expect(await page.locator('[data-ref="report"]').isVisible()).toBe(false);
    await done(page);
  });

  test('500: retries by hand and by itself, and shows the way back when the service answers', async () => {
    const page = await open('server-error', 1280, '', 1000);
    const seconds = page.getByText(/^Trying again in \d+ s\.$/);
    await seconds.waitFor();
    await page.locator('[data-action="retry"]').click();
    await page.getByText('Still not working after 1 try.', { exact: true }).waitFor();
    await seconds.waitFor();
    await page.locator('[data-ref="auto"]').getByRole('switch').click();
    expect([await text(page, 'note'), await seconds.count()]).toEqual(['Still not working after 1 try.', 0]);
    await page.locator('[data-action="retry"]').click();
    await page.waitForFunction(() => /after 2 tries/.test(document.querySelector('[data-ref="note"]')!.textContent ?? ''));
    await page.locator('[data-action="retry"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="back"]')!.hidden);
    expect(await page.locator('[data-ref="problem"]').isVisible()).toBe(false);
    await page.locator('pm-accordion-item summary').click();
    expect(await text(page, 'reference')).toBe('ERR-7F3A-2291');
    await done(page);
  });
});

describe('flows: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
  const until = (page: Page, ref: string, name: string, value: string) => page.waitForFunction(([r, n, v]) => String((document.querySelector(`[data-ref="${r}"]`) as unknown as Record<string, unknown>)[n!] ?? '').includes(v!), [ref, name, value]);

  test('onboarding: the address is checked, people are invited, the review shows it all, the workspace is created', async () => {
    const page = await open('onboarding', 1280, '', 1000);
    const step = (n: number) => page.locator(`[data-step="${n}"]`);
    await page.locator('[data-ref="next-0"]').click();
    await until(page, 'name', 'error', 'Enter a name for the workspace.');
    await page.locator('[data-ref="name"] input').fill('Acme');
    expect(await prop(page, 'slug', 'value')).toBe('acme');
    await until(page, 'slug', 'error', 'lumen.example/acme is taken');
    await page.locator('[data-ref="slug"] input').fill('acme-labs');
    await until(page, 'slug', 'hint', 'lumen.example/acme-labs is free.');
    await page.locator('[data-ref="next-0"]').click();
    await step(1).waitFor({ state: 'visible' });

    await page.locator('[data-ref="invite"] input').fill('nope');
    await page.locator('[data-action="add"]').click();
    expect(await prop(page, 'invite', 'error')).toContain('full email address');
    await page.locator('[data-ref="invite"] input').fill('grace@lumen.example');
    await page.locator('[data-action="add"]').click();
    expect(await page.locator('[data-ref="invites"] [data-email]').count()).toBe(1);
    expect(await text(page, 'next-1')).toBe('Continue');
    await page.locator('[data-ref="invite"] input').fill('grace@lumen.example');
    await page.locator('[data-action="add"]').click();
    expect(await prop(page, 'invite', 'error')).toBe('grace@lumen.example is already on the list.');
    await page.locator('[data-ref="invite"] input').fill('');
    await page.locator('[data-ref="invites"] [data-action="remove"]').click();
    expect(await text(page, 'next-1')).toBe('Skip for now');
    await page.locator('[data-ref="invite"] input').fill('alan@lumen.example');
    await page.locator('[data-ref="invite"] input').press('Enter');
    expect(await page.locator('[data-ref="invites"] [data-email]').count()).toBe(1);
    expect(await step(1).isVisible()).toBe(true);
    await page.locator('[data-ref="next-1"]').click();
    await step(2).waitFor({ state: 'visible' });

    await step(2).getByRole('button', { name: 'Continue' }).click();
    await step(3).waitFor({ state: 'visible' });
    expect(await text(page, 'sum-name')).toBe('Acme');
    expect(await text(page, 'sum-slug')).toBe('lumen.example/acme-labs');
    expect(await text(page, 'sum-invites')).toBe('alan@lumen.example');
    expect(await text(page, 'sum-use')).toBe('Roadmaps, Tasks');
    await step(3).getByRole('button', { name: 'Back' }).click();
    expect(await step(2).isVisible()).toBe(true);
    await step(2).getByRole('button', { name: 'Continue' }).click();
    await page.locator('[data-ref="create"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    expect(await prop(page, 'done', 'description')).toBe('Acme is at lumen.example/acme-labs. 1 invitation is on the way.');
    await done(page);
  });

  test('booking: times follow the day and the service, the summary follows, details are checked, a calendar file', async () => {
    const page = await open('booking', 1280, '', 1000);
    await page.waitForFunction(() => /free on/.test(document.querySelector('[data-ref="free"]')!.textContent ?? ''));
    await page.locator('[data-ref="service"]').getByRole('radio', { name: /Team workshop/ }).click();
    await until(page, 'sum-service', 'heading', 'Team workshop');
    expect(await text(page, 'price')).toBe('$240');
    await page.locator('[data-ref="submit"]').click();
    expect(await page.locator('[data-ref="time-error"]').isVisible()).toBe(true);
    // Pick known weekdays relative to the minimum. The demo deliberately has fully booked days.
    const selectDay = async (full: boolean) => {
      const date = await page.locator('[data-ref="calendar"]').evaluate((el, wantFull) => {
        const calendar = el as HTMLElement & { value: string; min: string };
        // As after a press on a day: the time slots, one of which has the focus, are drawn anew.
        calendar.shadowRoot?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
        const day = new Date(calendar.min + 'T12:00:00Z');
        for (let i = 0; i < 31; i++, day.setUTCDate(day.getUTCDate() + 1)) {
          if (day.getUTCDay() % 6 === 0) continue;
          calendar.value = day.toISOString().slice(0, 10);
          calendar.dispatchEvent(new CustomEvent('pm-change', { bubbles: true }));
          if (document.querySelector<HTMLElement>('[data-ref="slots"]')!.hidden === wantFull) return calendar.value;
        }
        throw new Error('No matching booking day in the demo month');
      }, full);
      expect(date).toBeTruthy();
      expect(await page.locator('[data-ref="full"]').isVisible()).toBe(full);
    };
    await selectDay(true);
    await selectDay(false);
    const time = await page.locator('[data-ref="slots"]').evaluate((el) => {
      const free = [...el.querySelectorAll<HTMLElement & { disabled: boolean; value: string }>('pm-toggle')].find((slot) => !slot.disabled)!;
      free.click();
      return free.value;
    });
    await until(page, 'sum-time', 'heading', time);
    expect(await page.locator('[data-ref="time-error"]').isVisible()).toBe(false);
    await page.locator('[data-ref="submit"]').click();
    expect(await prop(page, 'name', 'error')).toBe('Enter your name.');
    await page.locator('[data-ref="name"] input').fill('Ada Lovelace');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="submit"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    const described = String(await prop(page, 'done', 'description'));
    expect(described).toContain(`at ${time}. Reference BK-58120.`);
    expect(described).toContain('Team workshop on ');
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="calendar"]').click()]);
    expect(file.suggestedFilename()).toBe('lumen-BK-58120.ics');
    const [event = {}] = calendarFile(await textOf(file));
    expect(event).toMatchObject({ UID: 'BK-58120@lumen.example', SUMMARY: 'Team workshop with Lumen', DTSTAMP: expect.stringMatching(/^\d{8}T\d{6}Z$/) });
    const start = await page.locator('[data-ref="calendar"]').evaluate((el, at) => new Date(`${(el as HTMLElement & { value: string }).value}T${at}`).getTime(), time);
    expect([event['DTSTART'], event['DTEND']]).toEqual([utcStamp(start), utcStamp(start + 90 * 60_000)]);
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    expect(await prop(page, 'sum-time', 'heading')).toBe('Not chosen yet');
    await done(page);
  });

  test('survey: the follow-up depends on the score, progress counts, required answers are checked', async () => {
    const page = await open('survey', 1280, '', 1000);
    await page.locator('[data-ref="submit"]').click();
    expect(await prop(page, 'score', 'error')).toBe('Choose a number from 0 to 10.');
    await page.locator('[data-ref="score"] pm-toggle[value="4"]').click();
    expect(await page.locator('[data-ref="reason"]').isVisible()).toBe(true);
    expect(await prop(page, 'reason', 'label')).toBe('What disappointed you?');
    expect(await text(page, 'progress-text')).toBe('1 of 4 answered');
    await page.locator('[data-ref="frequency"]').getByRole('radio', { name: 'Every day' }).click();
    await page.locator('[data-ref="parts"]').getByRole('checkbox', { name: 'Reports' }).click();
    await page.locator('[data-ref="ratings"]').evaluate((el) => {
      for (const rating of el.querySelectorAll<HTMLElement & { value: number }>('[data-aspect]')) { rating.value = 4; rating.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }
    });
    expect(await text(page, 'progress-text')).toBe('All answered. Ready to send.');
    await page.locator('[data-ref="submit"]').click();
    expect(await prop(page, 'reason', 'error')).toBe('Tell us what went wrong, in a few words.');
    await page.locator('[data-ref="score"] pm-toggle[value="9"]').click();
    expect(await prop(page, 'reason', 'label')).toBe('What do you like most?');
    await page.locator('[data-ref="contact"]').getByRole('switch').click();
    expect(await page.locator('[data-ref="email"]').isVisible()).toBe(true);
    await page.locator('[data-ref="submit"]').click();
    expect(await prop(page, 'email', 'error')).toBe('Enter the email we may write to.');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="submit"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    expect(await prop(page, 'done', 'description')).toBe('You gave us 9 out of 10. We may write to ada@lumen.example. Your answers are with the product team.');
    await page.locator('[data-action="edit"]').click();
    expect(await page.locator('[data-ref="flow"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear"]').click();
    await page.waitForFunction(() => document.querySelector('[data-ref="progress-text"]')!.textContent === '0 of 4 answered');
    await done(page);
  });
});

describe('store pages: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
  const count = (page: Page) => prop(page, 'cart-count', 'count');

  test('product: price, stock and quantity follow the choice; cart with undo; reviews filter and grow', async () => {
    const page = await open('product', 1280, '', 1000);
    expect(await text(page, 'price')).toBe('$129');
    await page.locator('[data-ref="size"] pm-segment[value="32"]').click();
    expect(await text(page, 'price')).toBe('$159');
    expect(await text(page, 'stock')).toBe('Only 4 left');
    expect(await prop(page, 'quantity', 'max')).toBe(4);
    await page.locator('[data-ref="colour"] pm-segment[value="sand"]').click();
    expect(await text(page, 'stock')).toBe('Out of stock');
    expect(await prop(page, 'add', 'disabled')).toBe(true);
    expect(await page.locator('[data-ref="photos"] .pm-art').first().getAttribute('data-tone')).toBe('warning');
    await page.locator('[data-ref="size"] pm-segment[value="24"]').click();
    expect(await prop(page, 'add', 'disabled')).toBe(false);
    await page.locator('[data-ref="add"]').click();
    expect(await count(page)).toBe(5);
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).click();
    expect(await count(page)).toBe(4);

    await page.locator('[data-ref="review-text"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="tabs"]') as HTMLElement & { selected: number }).selected === 1);
    const cards = () => page.locator('[data-ref="reviews"] [data-rating]:not([hidden])').count();
    expect(await cards()).toBe(7);
    await page.locator('[data-ref="filter"] pm-segment[value="5"]').click();
    expect(await cards()).toBe(3);
    await page.locator('[data-ref="filter"] pm-segment[value="low"]').click();
    expect(await cards()).toBe(2);
    await page.locator('[data-action="write"]').click();
    await page.locator('pm-button[form="review-form"]').click();
    expect(await prop(page, 'new-rating', 'error')).toBe('Choose a rating.');
    await page.locator('[data-ref="new-rating"]').evaluate((el) => { (el as HTMLElement & { value: number }).value = 5; });
    await page.locator('[data-ref="new-name"] input').fill('Ada L.');
    await page.locator('[data-ref="new-title"] input').fill('Carries everything');
    await page.locator('[data-ref="new-text"] textarea').fill('Two laptops and a jacket, with room to spare.');
    await page.locator('pm-button[form="review-form"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="reviews"] [data-rating]:not([hidden])').length === 8);
    expect(await text(page, 'review-text')).toContain('from 8 reviews');
    await done(page);
  });

  test('cart: totals follow quantity, delivery and a code; remove with undo, save for later, empty', async () => {
    const page = await open('cart', 1280, '', 1000);
    expect(await text(page, 'total')).toBe('$227.00');
    expect(await text(page, 'missing')).toContain('$29.00 more');
    // --pm-side on the split reaches the summary column (22rem).
    const side = await page.locator('aside[aria-label="Order summary"]').evaluate((el) => el.getBoundingClientRect().width);
    expect(side > 350 && side < 360).toBe(true);
    await page.locator('[data-id="backpack"] [data-quantity]').evaluate((el) => { (el as HTMLElement & { value: string }).value = '2'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await text(page, 'total')).toBe('$350.00');
    expect(await text(page, 'shipping')).toBe('Free');
    expect(await count(page)).toBe(5);
    await page.locator('[data-ref="code"] input').fill('nope');
    await page.locator('[data-ref="code"] input').press('Enter');
    expect(await prop(page, 'code', 'error')).toBe('"NOPE" is not a valid code.');
    await page.locator('[data-ref="code"] input').fill('welcome10');
    await page.locator('[data-ref="code"] input').press('Enter');
    expect(await text(page, 'discount')).toBe('−$35.00');
    expect(await text(page, 'total')).toBe('$315.00');
    await page.locator('[data-ref="applied-tag"]').getByRole('button').click();
    expect(await text(page, 'total')).toBe('$350.00');
    await page.locator('[data-ref="delivery"]').getByRole('radio', { name: /Express/ }).click();
    expect(await text(page, 'total')).toBe('$362.00');

    await page.locator('[data-id="tag"] [data-action="remove"]').click();
    expect(await text(page, 'total')).toBe('$348.00');
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).click();
    expect(await text(page, 'total')).toBe('$362.00');
    // A line comes back where it was, here to the top.
    const lines = () => page.locator('[data-ref="lines"] [data-id]:not([hidden])').evaluateAll((els) => els.map((el) => (el as HTMLElement).dataset['id']));
    const before = await lines();
    await page.locator(`[data-ref="lines"] [data-id="${before[0]}"] [data-action="remove"]`).click();
    expect(await lines()).toEqual(before.slice(1));
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).last().click();
    expect(await lines()).toEqual(before);
    await page.locator('[data-id="pouches"] [data-action="save"]').click();
    expect(await page.locator('[data-ref="saved-card"]').isVisible()).toBe(true);
    expect(await text(page, 'count')).toBe('3 items');
    // What is removed from the saved ones comes back there, not into the cart.
    await page.locator('[data-ref="saved"] [data-action="remove"]').click();
    expect(await page.locator('[data-ref="saved-card"]').isVisible()).toBe(false);
    await page.locator('.pm-toast').getByRole('button', { name: 'Undo' }).last().click();
    expect(await page.locator('[data-ref="saved"] [data-id="pouches"]').isVisible()).toBe(true);
    expect(await text(page, 'count')).toBe('3 items');
    await page.locator('[data-ref="saved"] [data-action="restore"]').click();
    expect(await page.locator('[data-ref="saved-card"]').isVisible()).toBe(false);
    for (const id of ['backpack', 'pouches', 'tag']) await page.locator(`[data-ref="lines"] [data-id="${id}"] [data-action="remove"]`).click();
    expect(await page.locator('[data-ref="empty"]').isVisible()).toBe(true);
    expect(await count(page)).toBe(0);
    await done(page);
  });

  test('checkout: each step is checked, delivery changes the total, a valid card places the order', async () => {
    const page = await open('checkout', 1280, '', 1000);
    const fill = (name: string, value: string) => page.locator(`[data-field="${name}"] input`).fill(value);
    const error = (name: string) => page.locator(`[data-field="${name}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
    const step = (n: number) => page.locator(`[data-step="${n}"]`);
    await step(0).getByRole('button', { name: 'Continue to delivery' }).click();
    expect(await error('email')).toBe('Enter a full email address.');
    expect(await step(1).isVisible()).toBe(false);
    await fill('email', 'ada@lumen.example');
    await fill('name', 'Ada Lovelace');
    await fill('address', '12 Analytical Row');
    await fill('city', 'London');
    await fill('postcode', 'N1 9GU');
    await step(0).getByRole('button', { name: 'Continue to delivery' }).click();
    expect(await step(1).isVisible()).toBe(true);
    expect(await text(page, 'total')).toBe('$227.00');
    await page.locator('[data-ref="delivery"]').getByRole('radio', { name: /Express/ }).click();
    expect(await text(page, 'total')).toBe('$233.00');
    await step(1).getByRole('button', { name: 'Continue to payment' }).click();
    expect(await text(page, 'to-name')).toBe('Ada Lovelace');
    expect(await text(page, 'to-delivery')).toStartWith('Express · Arrives on the next working day');
    await step(2).getByRole('button', { name: 'Back' }).click();
    expect(await step(1).isVisible()).toBe(true);
    await step(1).getByRole('button', { name: 'Continue to payment' }).click();
    await page.locator('[data-action="edit"]').click();
    expect(await step(0).isVisible()).toBe(true);
    expect(await page.locator('[data-field="name"] input').inputValue()).toBe('Ada Lovelace');
    await step(0).getByRole('button', { name: 'Continue to delivery' }).click();
    await step(1).getByRole('button', { name: 'Continue to payment' }).click();

    await fill('card-name', 'Ada Lovelace');
    await fill('card-number', '4111111111111112');
    await fill('card-exp', '0120');
    await fill('card-code', '123');
    await page.locator('[data-ref="pay"]').click();
    expect(await error('card-number')).toBe('This card number is not valid. Check the digits.');
    expect(await error('card-exp')).toBe('This card has expired.');
    await fill('card-exp', '1230');
    // American Express: 15 digits, and a code of four.
    await fill('card-number', '378282246310005');
    await page.locator('[data-ref="pay"]').click();
    expect(await error('card-code')).toContain('4 digits');
    await fill('card-code', '1234');
    await page.locator('[data-ref="pay"]').click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="done"]')!.hidden);
    expect(await prop(page, 'done', 'description')).toBe('Order FN-4821. A receipt is on its way to ada@lumen.example.');
    expect(await page.locator('[data-ref="flow"]').isVisible()).toBe(false);
    await done(page);
  });
});

describe('account pages: every control works', () => {
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const described = (page: Page) => page.locator('[data-ref="done"]').evaluate((el) => (el as HTMLElement & { description: string }).description);
  const shown = (page: Page, ref: string) => page.waitForFunction((r) => !document.querySelector<HTMLElement>(`[data-ref="${r}"]`)!.hidden, ref);

  test('sign-up: fields are checked, a taken address is refused, a new one is confirmed', async () => {
    const page = await open('sign-up', 1280, '', 1000);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'name')).toBe('Enter your name.');
    expect(await error(page, 'terms')).toBe('Agree to the terms to continue.');
    await page.locator('[data-ref="name"] input').fill('Ada Lovelace');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="password"] input').fill('short');
    await page.locator('[data-ref="terms"]').getByRole('checkbox').click();
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'password')).toBe('Use at least 12 characters (5 so far).');
    await page.locator('[data-ref="password"] input').fill('correct horse battery');
    await page.locator('[data-ref="submit"]').click();
    await shown(page, 'taken');
    await page.locator('[data-ref="email"] input').fill('new@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await shown(page, 'done');
    expect(await described(page)).toContain('new@lumen.example');
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="email"] input').inputValue()).toBe('');
    await done(page);
  });

  test('verify: wrong codes count down and lock, a new code unlocks with a wait, the right code passes', async () => {
    const page = await open('verify', 1280);
    const type = async (code: string) => { await page.locator('[data-ref="code"] input').first().click(); await page.keyboard.type(code); };
    await type('111111');
    await page.waitForFunction(() => /2 tries left/.test((document.querySelector('[data-ref="code"]') as HTMLElement & { error: string }).error));
    await type('222222');
    await page.waitForFunction(() => /1 try left/.test((document.querySelector('[data-ref="code"]') as HTMLElement & { error: string }).error));
    await type('333333');
    await shown(page, 'locked');
    expect(await page.locator('[data-ref="code"]').evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await page.locator('[data-ref="locked"] [data-action="resend"]').click();
    await page.waitForFunction(() => /in \d+ s/.test(document.querySelector('[data-ref="resend"]')!.textContent ?? ''));
    expect(await page.locator('[data-ref="locked"]').isVisible()).toBe(false);
    await page.locator('[data-action="method"]').click();
    expect(await page.locator('[data-ref="title"]').innerText()).toBe('Open your authenticator app');
    expect(await page.locator('[data-ref="resend"]').isVisible()).toBe(false);
    await page.locator('[data-ref="trust"]').getByRole('checkbox').click();
    await type('123456');
    await shown(page, 'done');
    expect(await described(page)).toBe('This device is trusted for 30 days.');
    await done(page);
  });

  test('forgot password: the address is checked, the answer names it, sending again has a wait', async () => {
    const page = await open('forgot-password', 1280);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'email')).toBe('Enter your email.');
    await page.locator('[data-ref="email"] input').fill('ada@lumen.example');
    await page.locator('[data-ref="email"] input').press('Enter');
    await shown(page, 'done');
    expect(await described(page)).toContain('If ada@lumen.example has an account');
    expect(await page.locator('[data-ref="again"]').evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    expect(await page.locator('[data-ref="again"]').innerText()).toMatch(/in \d+ s/);
    await page.locator('[data-action="other"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    await done(page);
  });

  test('new password: rules turn green, the repeat must match, the expired state shows', async () => {
    const page = await open('reset-password', 1280);
    const met = () => page.locator('[data-rule].pm-text-success').count();
    await page.locator('[data-ref="password"] input').fill('ada12');
    expect(await met()).toBe(1);
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'password')).toBe('The password does not meet every rule yet.');
    await page.locator('[data-ref="password"] input').fill('correct horse battery');
    expect(await met()).toBe(3);
    await page.locator('[data-ref="repeat"] input').fill('correct horse');
    await page.locator('[data-ref="submit"]').click();
    expect(await error(page, 'repeat')).toBe('The two passwords are not the same.');
    await page.locator('[data-ref="repeat"] input').fill('correct horse battery');
    await page.locator('[data-ref="repeat"] input').press('Enter');
    await shown(page, 'done');
    expect(await described(page)).toContain('Every other device is signed out');
    await done(page);

    const expired = await open('reset-password', 1280, 'state=error');
    expect(await expired.getByRole('heading', { name: 'This link has expired' }).isVisible()).toBe(true);
    expect(await expired.locator('[data-ref="form"]').isVisible()).toBe(false);
    await done(expired);
  });
});

describe('features, about and careers: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const shown = (page: Page, selector: string) => page.locator(`${selector}:not([hidden])`).count();

  test('features: the job switch narrows the features, integrations are searched, the sign-up form is checked', async () => {
    const page = await open('features', 1280, '', 1000);
    expect(await shown(page, '[data-ref="features"] [data-job]')).toBe(12);
    await page.locator('[data-ref="job"] pm-segment[value="measure"]').click();
    expect(await shown(page, '[data-ref="features"] [data-job]')).toBe(3);
    expect(await text(page, 'feature-count')).toBe('3 features to measure');
    await page.locator('[data-ref="job"] pm-segment[value="all"]').click();
    expect(await text(page, 'feature-count')).toBe('12 features');

    await page.locator('[data-ref="integration-search"] input').fill('engineering');
    expect(await shown(page, '[data-ref="integrations"] [data-integration]')).toBe(2);
    await page.locator('[data-ref="integration-search"] input').fill('fax machine');
    expect(await page.locator('[data-ref="no-integrations"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear-search"]').click();
    expect(await shown(page, '[data-ref="integrations"] [data-integration]')).toBe(6);
    expect(await page.locator('[data-ref="no-integrations"]').isVisible()).toBe(false);

    // The product window's tabs are real: the metrics tab draws its chart.
    await page.locator('pm-tabs pm-tab', { hasText: 'Metrics' }).click();
    expect(await page.locator('pm-tabs pm-chart').isVisible()).toBe(true);
    expect(await page.locator('pm-table').evaluate((el) => (el as HTMLElement & { rows: unknown[] }).rows.length)).toBe(5);

    const email = page.locator('[data-ref="email"]');
    await page.locator('[data-ref="signup"]').getByRole('button', { name: 'Start free' }).click();
    expect(await error(page, 'email')).toBe('Enter your work email.');
    await email.locator('input').fill('ada@lumen.example');
    await email.locator('input').press('Enter');
    await page.locator('[data-ref="done"]').waitFor();
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="signup"]').isVisible()).toBe(true);
    await done(page);
  });

  test('about: the department switch narrows the team and shows an empty state with a way back', async () => {
    const page = await open('about', 1280, '', 1000);
    const people = () => shown(page, '[data-ref="team"] [data-department]');
    expect(await people()).toBe(10);
    expect(await page.locator('pm-timeline-item').count()).toBe(5);
    await page.locator('[data-ref="department"] pm-segment[value="Engineering"]').click();
    expect(await people()).toBe(4);
    expect(await text(page, 'team-count')).toBe('4 people in Engineering');
    await page.locator('[data-ref="department"] pm-segment[value="Research"]').click();
    expect(await page.locator('[data-ref="team"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="no-team"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="no-team"]').evaluate((el) => (el as HTMLElement & { heading: string }).heading)).toBe('Nobody in Research yet');
    await page.locator('[data-action="everyone"]').click();
    expect(await people()).toBe(10);
    expect(await text(page, 'team-count')).toBe('10 people');
    await done(page);
  });

  test('careers: search and filters narrow the roles, clear restores them, the empty state clears too', async () => {
    const page = await open('careers', 1280, '', 1000);
    const roles = () => shown(page, '[data-ref="roles"] [data-id]');
    const set = (ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);
    expect(await roles()).toBe(7);
    await set('department', 'Engineering');
    expect(await roles()).toBe(3);
    expect(await text(page, 'count')).toBe('3 of 7 open roles');
    expect(await page.locator('[data-ref="filters"]').evaluate((el) => (el as HTMLElement & { active: number }).active)).toBe(1);
    await page.locator('[data-ref="remote"]').click();
    expect(await roles()).toBe(2);
    await page.locator('[data-ref="filters"] input[type="search"]').fill('mobile');
    await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
    expect(await roles()).toBe(1);
    await set('location', 'London');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-action="clear"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    expect(await roles()).toBe(7);
    expect(await text(page, 'count')).toBe('7 open roles');
    expect(await page.locator('[data-ref="remote"]').evaluate((el) => (el as HTMLElement & { checked: boolean }).checked)).toBe(false);
    await done(page);

    const failed = await open('careers', 1280, 'state=error');
    await failed.locator('[data-action="retry"]').click();
    expect(await failed.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await failed.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(failed);
  });

  test('careers: a role opens its detail; the application is checked and confirmed', async () => {
    const page = await open('careers', 1280, '', 1000);
    await page.locator('[data-ref="roles"] [data-id="product-designer"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="detail"]') as HTMLElement & { open: boolean }).open);
    expect(await page.locator('[data-ref="detail"]').evaluate((el) => (el as HTMLElement & { heading: string }).heading)).toBe('Product Designer');
    expect(await text(page, 'detail-salary')).toBe('£70,000–£88,000');
    expect(await page.locator('[data-ref="detail-duties"] li').count()).toBe(3);
    await page.locator('pm-button[form="apply-form"]').click();
    expect(await error(page, 'apply-name')).toBe('Enter your name.');
    expect(await error(page, 'apply-email')).toBe('Enter your email.');
    expect(await error(page, 'apply-cv')).toBe('Add your CV as a PDF.');
    await page.locator('[data-ref="apply-name"] input').fill('Hedy Lamarr');
    await page.locator('[data-ref="apply-email"] input').fill('hedy@example.com');
    await page.locator('[data-ref="apply-link"] input').fill('portfolio');
    await page.locator('pm-button[form="apply-form"]').click();
    expect(await error(page, 'apply-link')).toContain('https://');
    await page.locator('[data-ref="apply-link"] input').fill('https://hedy.example.com');
    await page.locator('[data-ref="apply-cv"] input[type="file"]').setInputFiles({ name: 'cv.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    expect(await error(page, 'apply-cv')).toBe('');
    await page.locator('pm-button[form="apply-form"]').click();
    await page.locator('[data-ref="applied"]').waitFor();
    expect(await page.locator('[data-ref="applied"]').evaluate((el) => (el as HTMLElement & { description: string }).description)).toContain('Product Designer');
    expect(await page.locator('[data-ref="apply"]').isVisible()).toBe(false);
    await page.locator('[data-action="close-detail"]').click();
    await page.waitForFunction(() => !(document.querySelector('[data-ref="detail"]') as HTMLElement & { open: boolean }).open);
    // Another role starts a fresh application.
    await page.locator('[data-ref="roles"] [data-id="mobile-engineer"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="detail"]') as HTMLElement & { open: boolean }).open);
    expect(await page.locator('[data-ref="apply"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="apply-name"] input').inputValue()).toBe('');
    await done(page);
  });

  test('careers on a phone: the job detail takes the whole width', async () => {
    const page = await open('careers', 390, 'mobile=native', 844);
    await page.locator('[data-ref="roles"] [data-id="senior-frontend"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="detail"]') as HTMLElement & { open: boolean }).open);
    // The pane has its size when it has been laid out as a whole-width sheet (and, with motion, has arrived).
    await eventually(async () => {
      const box = await page.locator('[data-ref="detail"]').evaluate((el) => { const r = el.shadowRoot!.querySelector('dialog')!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
      expect(box[0]).toBeGreaterThanOrEqual(389);
      expect(box[1]).toBeGreaterThan(400);
    });
    await done(page);
  });
});

describe('feed and wallet: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const visiblePosts = (page: Page) => page.locator('[data-ref="posts"] [data-post]:not([hidden])').count();
  const sheetOpen = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => !!el.shadowRoot!.querySelector('dialog')?.open);

  test('feed: the view and a person narrow the posts; likes count; comments take replies; a new post', async () => {
    const page = await open('feed', 1280, '', 1000);
    expect(await visiblePosts(page)).toBe(4);
    await page.locator('[data-ref="view"] pm-segment[value="following"]').click();
    expect(await visiblePosts(page)).toBe(2);
    await page.locator('[data-ref="view"] pm-segment[value="all"]').click();
    await page.locator('[data-person="Katherine Johnson"]').click();
    expect(await visiblePosts(page)).toBe(1);
    expect(await text(page, 'person-name')).toBe('Katherine Johnson');
    await page.locator('[data-action="everyone"]').click();
    expect(await visiblePosts(page)).toBe(4);
    // Following and a person with no followed posts: the empty state, and its way back.
    await page.locator('[data-ref="view"] pm-segment[value="following"]').click();
    await page.locator('[data-person="Katherine Johnson"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-action="for-you"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    expect(await visiblePosts(page)).toBe(4);

    const like = page.locator('[data-post="p1"] [data-like]');
    expect(await like.innerText()).toContain('24');
    await like.click();
    expect(await like.innerText()).toContain('25');
    await like.click();
    expect(await like.innerText()).toContain('24');

    await page.locator('[data-post="p1"] [data-action="comments"]').click();
    await page.waitForFunction(() => !!document.querySelector('[data-ref="comments"]')!.shadowRoot!.querySelector('dialog')?.open);
    expect(await page.locator('[data-ref="thread"] pm-list-item').count()).toBe(2);
    // No other place shows a comment, so its whole text is here on a phone too.
    await page.setViewportSize({ width: 360, height: 800 });
    await updated(page);
    expect(await layoutProblems(page)).toEqual([]);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.locator('[data-ref="reply-form"] pm-button[type="submit"]').click();
    expect(await page.locator('[data-ref="reply"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Write a comment first.');
    await page.locator('[data-ref="reply"] input').fill('Count me in.');
    await page.locator('[data-ref="reply"] input').press('Enter');
    expect(await page.locator('[data-ref="thread"] pm-list-item').count()).toBe(3);
    expect(await page.locator('[data-post="p1"] [data-comments]').innerText()).toBe('3 comments');
    await page.keyboard.press('Escape');

    await page.locator('[data-action="compose"]').click();
    await page.locator('[data-action="publish"]').click();
    expect(await page.locator('[data-ref="draft"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Write a few words first.');
    await page.locator('[data-ref="draft"] textarea').fill('Spare boxes on the corner of Elm Street, help yourselves.');
    await page.locator('[data-action="publish"]').click();
    expect(await visiblePosts(page)).toBe(5);
    expect(await page.locator('[data-ref="posts"] [data-post]').first().innerText()).toContain('Spare boxes');
    await done(page);
  });

  test('feed: refresh brings newer posts once, load more the next page; the error state retries', async () => {
    const page = await open('feed', 1280, '', 1000);
    await page.locator('[data-action="refresh"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="posts"] [data-post]').length === 5);
    expect(await page.locator('[data-ref="posts"] [data-post]').first().getAttribute('data-post')).toBe('p0');
    await page.locator('[data-action="more"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="posts"] [data-post]').length === 7);
    expect(await page.locator('[data-ref="more"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="end"]').isVisible()).toBe(true);
    await done(page);

    const broken = await open('feed', 1280, 'state=error');
    await broken.locator('[data-action="retry"]').click();
    expect(await broken.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await broken.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(broken);
  });

  test('wallet: freeze, filters and search with an empty state, a transaction opens, statement downloads', async () => {
    const page = await open('wallet', 1280, '', 1000);
    const badge = page.locator('[data-status="everyday"]');
    expect(await badge.innerText()).toBe('Active');
    await page.locator('[data-freeze="everyday"]').click();
    expect(await badge.innerText()).toBe('Frozen');
    expect(await badge.getAttribute('tone')).toBe('info');

    const rows = () => page.locator('[data-ref="days"] [data-id]:not([hidden])').count();
    expect(await rows()).toBe(8);
    await page.locator('[data-ref="kind"] pm-segment[value="in"]').click();
    expect(await rows()).toBe(2);
    expect(await text(page, 'summary')).toBe('2 of 8 transactions');
    expect(await page.locator('[data-day="Yesterday"]').isVisible()).toBe(false);
    await page.locator('[data-ref="kind"] pm-segment[value="out"]').click();
    await page.locator('[data-ref="filter"] input').fill('grocer');
    await page.locator('[data-ref="filter"] input').press('Enter');
    expect(await rows()).toBe(2);
    await page.locator('[data-ref="filter"] input').fill('nothing like this');
    await page.locator('[data-ref="filter"] input').press('Enter');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-action="clear"]').click();
    expect(await rows()).toBe(8);

    await page.locator('[data-ref="days"] [data-id="t3"]').click();
    await page.waitForFunction(() => !!document.querySelector('[data-ref="detail"]')!.shadowRoot!.querySelector('dialog')?.open);
    expect(await text(page, 'detail-amount')).toBe('−$68.40');
    expect(await text(page, 'detail-card')).toContain('4821');
    const [receipt] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="receipt"]').click()]);
    expect(await textOf(receipt)).toBe('FreshMart\n−$68.40\nGroceries\nYesterday, 18:20\nEveryday ·· 4821');
    await page.locator('[data-action="close-detail"]').click();

    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="statement"]').click()]);
    expect(file.suggestedFilename()).toBe('statement-december.csv');
    // The shared CSV writer: a byte-order mark for Excel, quotes where a cell needs them, numbers as numbers.
    const saved = await file.path();
    if (!saved) throw new Error('the statement was not saved');
    const bytes = new Uint8Array(await Bun.file(saved).arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = new TextDecoder().decode(bytes.slice(3)).split('\r\n');
    expect(csv[0]).toBe('Day,Time,Description,Category,Amount');
    expect(csv).toContain('Monday 7 December,09:00,"Salary, Lumen Works",Income,3200');
    await done(page);
  });

  test('wallet: sending is checked against the balance and lowers it; top up adds money', async () => {
    const page = await open('wallet', 1280, '', 1000);
    const balance = () => page.locator('[data-ref="balance"]').evaluate((el) => (el as HTMLElement & { value: number }).value);
    const error = (ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
    expect(await balance()).toBe(2480.55);
    await page.locator('[data-action="send"]').click();
    await page.locator('pm-button[form="send-form"]').click();
    expect(await error('to')).toBe('Choose who to pay.');
    expect(await error('amount')).toBe('Enter an amount.');
    await page.locator('[data-ref="to"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'grace'; });
    await page.locator('[data-ref="amount"] input').fill('5000');
    await page.locator('pm-button[form="send-form"]').click();
    expect(await error('amount')).toContain('more than your balance');
    await page.locator('[data-ref="amount"] input').fill('20.55');
    await page.locator('pm-button[form="send-form"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="balance"]') as HTMLElement & { value: number }).value === 2460);
    expect(await page.locator('[data-day="Today"] [data-id]').first().evaluate((el) => (el as HTMLElement & { heading: string }).heading)).toBe('Grace Hopper');
    expect(await page.locator('[data-ref="budget"]').evaluate((el) => (el as HTMLElement & { valueText: string }).valueText)).toContain('$1,221.79');
    await page.locator('[data-action="top-up"]').click();
    expect(await balance()).toBe(2460);
    await page.locator('[data-action="add"]').click();
    await page.waitForFunction(() => (document.querySelector('[data-ref="balance"]') as HTMLElement & { value: number }).value === 2560);
    expect(await text(page, 'summary')).toBe('10 recent transactions');
    await done(page);
  });

  test('on a phone in native mode: a tab bar, sheets from the bottom, nothing wider than the screen', async () => {
    for (const id of ['feed', 'wallet']) {
      const page = await open(id, 390, 'mobile=native', 844);
      expect(await page.evaluate(() => document.querySelector<HTMLElement>('pm-app')!.dataset.nav)).toBe('bar');
      expect(await page.locator('pm-nav-item[current]').evaluate((el) => Reflect.get(el, 'href'))).toBe(link(id));
      expect(await overflow(page)).toEqual([]);
      const [action, sheet] = id === 'feed' ? ['compose', 'compose'] : ['send', 'send'];
      await page.locator(`[data-action="${action}"]`).click();
      await page.waitForFunction((r) => !!document.querySelector(`[data-ref="${r}"]`)!.shadowRoot!.querySelector('dialog')?.open, sheet);
      expect(await sheetOpen(page, sheet)).toBe(true);
      expect(await page.locator(`[data-ref="${sheet}"]`).evaluate((el) => !!el.shadowRoot!.querySelector('[data-sheet]'))).toBe(true);
      await done(page);
    }
  });
});
describe('blog index, docs and status: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
  const state = (page: Page) => page.locator('[data-ref="region"]').getAttribute('data-state');

  test('blog: the category and the search narrow the posts, pages follow, empty clears, subscribe is checked', async () => {
    const page = await open('blog', 1280, '', 1000);
    const cards = () => page.locator('[data-ref="posts"] [data-slug]:not([hidden])').count();
    expect(await cards()).toBe(6);
    expect(await text(page, 'summary')).toBe('13 posts');
    expect(await prop(page, 'pages', 'pages')).toBe(3);
    await page.locator('[data-ref="pages"] button', { hasText: /^3$/ }).click();
    expect(await cards()).toBe(1);
    await page.locator('[data-ref="category"] pm-segment[value="Engineering"]').click();
    expect(await cards()).toBe(4);
    expect(await text(page, 'summary')).toBe('4 of 13 posts');
    expect(await page.locator('[data-ref="pages"]').isVisible()).toBe(false);
    await page.locator('[data-ref="search"] input').fill('nothing like this');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'empty');
    await page.locator('pm-empty-state [data-action="clear"]').click();
    expect(await state(page)).toBe('ready');
    expect(await cards()).toBe(6);
    expect(await prop(page, 'category', 'value')).toBe('all');
    expect(await page.locator(`a[href*="${link('article')}"]`).count()).toBeGreaterThan(0);

    await page.locator('[data-ref="form"] pm-button[type="submit"]').click();
    expect(await prop(page, 'email', 'error')).toBe('Enter your email.');
    await page.locator('[data-ref="email"] input').fill('ada@example.com');
    await page.locator('[data-ref="form"] pm-button[type="submit"]').click();
    await page.locator('[data-ref="done"]').waitFor();
    await done(page);

    const broken = await open('blog', 1280, 'state=error');
    await broken.locator('[data-action="retry"]').click();
    expect(await state(broken)).toBe('loading');
    await broken.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(broken);
  });

  test('docs: the filter narrows the navigation, contents follow, versions, feedback; a menu on phones', async () => {
    const page = await open('docs', 1280, '', 900);
    const items = () => page.locator('[data-ref="nav"] pm-nav-item:not([hidden])').count();
    expect(await items()).toBe(10);
    await page.locator('[data-ref="filter"] input').fill('dark');
    expect(await items()).toBe(1);
    await page.locator('[data-ref="filter"] input').fill('zzz');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);

    await page.locator('[data-ref="version"] select').selectOption({ index: 1 });
    expect(await page.locator('[data-ref="old-version"]').isVisible()).toBe(true);
    await page.locator('[data-action="old-latest"]').click();
    expect(await page.locator('[data-ref="old-version"]').isVisible()).toBe(false);

    await page.locator('#export').scrollIntoViewIfNeeded();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => document.querySelector('[data-ref="toc"] a:last-child')!.getAttribute('aria-current') === 'location');

    await page.locator('[data-action="no"]').click();
    await page.locator('[data-ref="why"] pm-button[type="submit"]').click();
    expect(await prop(page, 'reason', 'error')).toBe('Tell us in a few words what was missing.');
    await page.locator('[data-ref="reason"] textarea').fill('An example with Tailwind.');
    await page.locator('[data-ref="why"] pm-button[type="submit"]').click();
    expect(await text(page, 'thanks')).toBe('Thank you. We read every answer.');
    await page.waitForFunction(() => document.activeElement?.matches('[data-ref="thanks"]'));
    await done(page);

    const phone = await open('docs', 390, '', 844);
    expect(await phone.locator('aside[aria-label="Documentation"]').isVisible()).toBe(false);
    await phone.getByRole('button', { name: 'Contents' }).click();
    await phone.waitForFunction(() => (document.querySelector('[data-ref="menu"]') as HTMLElement & { open: boolean }).open);
    await phone.locator('[data-ref="menu-filter"] input').fill('forms');
    expect(await phone.locator('[data-ref="menu-nav"] pm-nav-item:not([hidden])').count()).toBe(1);
    const forms = phone.locator('[data-ref="menu-nav"] pm-nav-item:not([hidden]) a');
    // The gallery handles placeholder links. A standalone app has a real link,
    // so observe its destination and stay here long enough to check dismissal.
    if (templateTarget) {
      expect(await forms.getAttribute('href')).toBe('/docs/forms');
      await forms.evaluate((el) => el.addEventListener('click', (event) => event.preventDefault(), { once: true }));
    }
    await forms.click();
    await phone.waitForFunction(() => !(document.querySelector('[data-ref="menu"]') as HTMLElement & { open: boolean }).open);
    await done(phone);
  });

  test('status: the period recalculates uptime and the bars, refresh and its states, subscribe with undo', async () => {
    const page = await open('status', 1280, '', 1000);
    const uptime = () => page.locator('[data-uptime="search"]').innerText();
    expect(await uptime()).toBe('99.96%');
    expect(await page.locator('[data-ref="bars"]').evaluate((el) => (el as HTMLElement & { labels: string[] }).labels.length)).toBe(90);
    await page.locator('[data-ref="period"] pm-segment[value="30"]').click();
    expect(await uptime()).toBe('99.89%');
    expect(await page.locator('[data-ref="bars"]').evaluate((el) => { const c = el as HTMLElement & { labels: string[]; series: { values: number[] }[] }; return [c.labels.length, c.series.length, c.series[0]!.values.length, c.labels.at(-1)]; })).toEqual([30, 5, 30, '9 Dec']);
    expect(await text(page, 'average-label')).toBe('Average uptime, last 30 days');

    await page.locator('[data-action="refresh"]').first().click();
    expect(await state(page)).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await text(page, 'checked')).toBe('Checked just now');

    // Enter in the field sends the form (the card is in a sticky column).
    await page.locator('[data-ref="email"] input').fill('ada@');
    await page.locator('[data-ref="email"] input').press('Enter');
    expect(await prop(page, 'email', 'error')).toContain('full email address');
    await page.locator('[data-ref="email"] input').fill('ada@example.com');
    await page.locator('[data-ref="email"] input').press('Enter');
    await page.locator('[data-ref="subscribed-text"]').waitFor();
    expect(await text(page, 'subscribed-text')).toContain('ada@example.com');
    await page.locator('[data-action="unsubscribe"]').click();
    expect(await page.locator('[data-ref="form"]').isVisible()).toBe(true);
    await done(page);

    const broken = await open('status', 1280, 'state=error');
    await broken.locator('pm-alert[data-show="error"] [data-action="refresh"]').click();
    await broken.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(broken);
  });
});

describe('food order, grouped settings and usage: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).first().innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).first().evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
  const waitOpen = (page: Page, ref: string, open = true) => page.waitForFunction(([r, o]) => !!document.querySelector(`[data-ref="${r}"]`)!.shadowRoot!.querySelector('dialog')?.open === o, [ref, open] as const);
  const add = (page: Page, id: string) => page.locator(`[data-action="add"][data-id="${id}"]`).click();

  test('food: dishes go into the order; the sheet changes quantities; pick-up changes the fee; a small order is refused', async () => {
    const page = await open('food', 1280, '', 1000);
    expect(await page.locator('[data-ref="cart-bar"]').isVisible()).toBe(false);
    await add(page, 'margherita');
    await add(page, 'margherita');
    await add(page, 'diavola');
    expect(await prop(page, 'cart-count', 'count')).toBe(3);
    expect(await page.locator('[data-count="margherita"]').evaluate((el) => (el as HTMLElement & { count: number }).count)).toBe(2);
    expect(await text(page, 'bar-text')).toBe('View order · 3 items · $40.99');
    await page.locator('[data-ref="cart-bar"] [data-action="open-cart"]').click();
    await waitOpen(page, 'cart');
    expect(await page.locator('[data-ref="lines"] [data-line]').count()).toBe(2);
    expect(await text(page, 'total')).toBe('$40.99');
    await page.keyboard.press('Escape');
    await waitOpen(page, 'cart', false);

    await page.locator('[data-ref="mode"] pm-segment[value="pickup"]').click();
    expect(await text(page, 'eta')).toBe('Ready in 15 min');
    expect(await text(page, 'delivery')).toBe('Free');
    expect(await text(page, 'total')).toBe('$38.00');

    // A quantity of 0 takes the dish out of the order.
    await page.locator('[data-ref="lines"] [data-quantity="margherita"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = '0'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await page.locator('[data-ref="lines"] [data-line]').count()).toBe(1);
    expect(await prop(page, 'cart-count', 'count')).toBe(1);
    await page.locator('[data-ref="lines"] [data-quantity="diavola"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = '0'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await prop(page, 'checkout', 'disabled')).toBe(true);

    await add(page, 'espresso');
    await page.locator('pm-app-bar [data-action="open-cart"]').click();
    await waitOpen(page, 'cart');
    await page.locator('[data-action="checkout"]').click();
    expect(await page.locator('[data-ref="short"]').isVisible()).toBe(true);
    expect(await text(page, 'short-text')).toContain('Add $9.00 more');
    await page.keyboard.press('Escape');
    await waitOpen(page, 'cart', false);
    await add(page, 'carbonara');
    await page.locator('pm-app-bar [data-action="open-cart"]').click();
    await waitOpen(page, 'cart');
    await page.locator('[data-action="checkout"]').click();
    await page.locator('.pm-toast', { hasText: 'Order placed' }).waitFor();
    await waitOpen(page, 'cart', false);
    expect(await prop(page, 'cart-count', 'count')).toBe(0);
    await done(page);
  });

  test('food: search narrows the menu, the empty state clears it, the section switch scrolls, the error state retries', async () => {
    const page = await open('food', 1280);
    const shown = () => page.locator('[data-dish]:visible').count();
    expect(await shown()).toBe(8);
    await page.locator('[data-ref="search"] input').fill('vegan');
    expect(await shown()).toBe(2);
    expect(await page.locator('[data-section="pizza"]').isVisible()).toBe(false);
    await page.locator('[data-ref="search"] input').fill('nothing like this');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-action="clear-search"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    expect(await shown()).toBe(8);
    // The last section cannot reach the top of a tall screen: it is scrolled to as far as the page goes.
    await page.locator('[data-ref="jump"] pm-segment[value="salads"]').click();
    await page.waitForFunction(() => Math.abs(document.querySelector('[data-section="salads"]')!.getBoundingClientRect().top) < 2 || scrollY + innerHeight >= document.documentElement.scrollHeight - 2);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(100);
    await done(page);

    const error = await open('food', 1280, 'state=error');
    await error.locator('[data-action="retry"]').click();
    expect(await error.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await error.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(error);
  });

  test('food and grouped settings on a phone in native mode: a tab bar, the order as a bottom sheet, nothing wider than the screen', async () => {
    for (const id of ['food', 'grouped-settings']) {
      const page = await open(id, 390, 'mobile=native', 844);
      expect(await page.evaluate(() => document.querySelector<HTMLElement>('pm-app')!.dataset.nav)).toBe('bar');
      expect(await page.locator('pm-nav-item[current]').evaluate((el) => Reflect.get(el, 'href'))).toBe(link(id));
      expect(await overflow(page)).toEqual([]);
      if (id === 'food') {
        await add(page, 'margherita');
        // The bar with the order stays at the bottom of the screen while the menu scrolls.
        const bar = await page.locator('[data-ref="cart-bar"]').boundingBox();
        expect(bar!.y + bar!.height).toBeLessThanOrEqual(844);
        await page.locator('[data-ref="cart-bar"] [data-action="open-cart"]').click();
        await waitOpen(page, 'cart');
        expect(await page.locator('[data-ref="cart"]').evaluate((el) => !!el.shadowRoot!.querySelector('[data-sheet]'))).toBe(true);
      } else {
        await page.locator('[data-action="choose"][data-id="language"]').click();
        await waitOpen(page, 'choice');
        expect(await page.locator('[data-ref="choice"]').evaluate((el) => !!el.shadowRoot!.querySelector('[data-sheet]'))).toBe(true);
      }
      await done(page);
    }
  });

  test('grouped settings: switches save with undo and push turns its own off; choices, storage, search and sign-out', async () => {
    const page = await open('grouped-settings', 1280, '', 1000);
    const setting = (id: string, name: string) => page.locator(`[data-setting="${id}"]`).evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
    expect(await setting('sound', 'disabled')).toBe(false);
    await page.locator('[data-setting="push"]').click();
    expect(await setting('push', 'checked')).toBe(false);
    expect(await setting('sound', 'disabled')).toBe(true);
    expect(await setting('quiet', 'disabled')).toBe(true);
    await page.locator('.pm-toast', { hasText: 'Push notifications off' }).getByRole('button', { name: 'Undo' }).click();
    expect(await setting('push', 'checked')).toBe(true);
    expect(await setting('sound', 'disabled')).toBe(false);

    await page.locator('[data-action="choose"][data-id="language"]').click();
    await waitOpen(page, 'choice');
    expect(await page.locator('[data-ref="options"] pm-radio').count()).toBe(5);
    expect(await prop(page, 'options', 'value')).toBe('English');
    await page.locator('[data-ref="options"]').getByRole('radio', { name: 'Français' }).click();
    await waitOpen(page, 'choice', false);
    expect(await page.locator('[data-value="language"]').innerText()).toBe('Français');

    await page.locator('[data-action="choose"][data-id="storage"]').click();
    await waitOpen(page, 'storage');
    expect(await text(page, 'cache')).toBe('860 MB');
    await page.locator('[data-action="clear-cache"]').click();
    expect(await text(page, 'cache')).toBe('0 MB');
    expect(await prop(page, 'clear-cache', 'disabled')).toBe(true);
    expect(await page.locator('[data-value="storage"]').innerText()).toBe('340 MB');
    await page.locator('[data-action="close-storage"]').click();
    await waitOpen(page, 'storage', false);

    await page.locator('[data-ref="search"] input').fill('sound');
    expect(await page.locator('[data-row]:visible').count()).toBe(1);
    expect(await page.locator('[data-group="general"]').isVisible()).toBe(false);
    await page.locator('[data-ref="search"] input').fill('nothing like this');
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear-search"]').click();
    expect(await page.locator('[data-row]:visible').count()).toBe(14);

    await page.locator('[data-action="sign-out"]').click();
    await waitOpen(page, 'sign-out');
    await page.locator('[data-action="confirm-sign-out"]').click();
    await page.locator('.pm-toast', { hasText: 'Signed out' }).waitFor();
    await done(page);
  });

  test('usage (page only): no shell; the period recalculates meters, warning, chart and table; export, refresh', async () => {
    const page = await open('usage', 1280, '', 1000);
    expect(await page.locator('pm-app, .pm-app-side, pm-app-bar').count()).toBe(0);
    const meter = (key: string) => page.locator(`[data-meter="${key}"]`).evaluate((el) => (el as HTMLElement & { value: number }).value);
    expect(await meter('storage')).toBe(86);
    expect(await text(page, 'warning-text')).toBe('Over the plan: Automation runs. Above 80% of it: Storage and Seats.');
    expect(await text(page, 'estimate')).toBe('$6.50');
    await page.locator('[data-ref="period"] pm-segment[value="quarter"]').click();
    expect(await text(page, 'period-label')).toBe('September to November 2026');
    expect(await meter('runs')).toBe(83);
    expect(await text(page, 'warning-text')).toBe('Above 80% of it: Automation runs and Seats.');
    expect(await text(page, 'chart-note')).toBe('Requests per week');
    expect(await page.locator('[data-ref="chart"]').evaluate((el) => (el as HTMLElement & { labels: string[] }).labels.length)).toBe(13);
    expect(await text(page, 'estimate')).toBe('$0.00');

    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('usage-quarter.csv');
    await page.locator('[data-action="refresh"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await meter('runs')).toBe(83);
    await done(page);
  });
});
describe('store home, catalogue and tracking: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).first().innerText();
  const prop = (page: Page, ref: string, name: string) => page.locator(`[data-ref="${ref}"]`).first().evaluate((el, n) => (el as unknown as Record<string, unknown>)[n], name);
  const pick = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).first().evaluate((el, v) => {
    (el as HTMLElement & { value: string }).value = v;
    el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, composed: true, detail: { value: v } }));
  }, value);

  test('store home: department filter, add to cart with undo, save, newsletter', async () => {
    const page = await open('storefront', 1280, '', 1000);
    const shown = () => page.locator('[data-ref="featured"] [data-department]:not([hidden])').count();
    expect(await shown()).toBe(6);
    await page.locator('[data-ref="filter"] pm-segment[value="travel"]').click();
    expect(await shown()).toBe(2);
    await page.locator('[data-ref="filter"] pm-segment[value="all"]').click();
    expect(await prop(page, 'cart-count', 'count')).toBe(4);
    await page.locator('[data-action="add"][data-id="weekender"]').click();
    expect(await prop(page, 'cart-count', 'count')).toBe(5);
    await page.locator('.pm-toast', { hasText: 'Weekender duffel' }).getByRole('button', { name: 'Undo' }).click();
    expect(await prop(page, 'cart-count', 'count')).toBe(4);
    await page.locator('[data-save="commuter"]').click();
    await page.locator('.pm-toast', { hasText: 'Saved for later' }).waitFor();

    await page.locator('[data-ref="signup"] pm-button[type="submit"]').click();
    expect(await prop(page, 'email', 'error')).toBe('Enter your email address.');
    await page.locator('[data-ref="email"] input').fill('ada@example.com');
    await page.locator('[data-ref="signup"] pm-button[type="submit"]').click();
    await page.locator('[data-ref="done"]').waitFor();
    expect(await prop(page, 'done', 'description')).toContain('ada@example.com');
    await page.locator('[data-action="again"]').click();
    expect(await page.locator('[data-ref="signup"]').isVisible()).toBe(true);
    await done(page);
  });

  test('catalogue: facets, tags, search, sort and pages narrow and order the bags; empty clears; error retries', async () => {
    const page = await open('catalogue', 1280, '', 1000);
    const cards = () => page.locator('[data-ref="grid"] pm-card').count();
    const first = () => page.locator('[data-ref="grid"] pm-card h2').first().innerText();
    expect(await text(page, 'count')).toBe('18 bags');
    expect(await cards()).toBe(12);
    const side = page.locator('[data-ref="facets"]');
    await side.locator('[data-facet="type"]').getByRole('checkbox', { name: 'Backpacks' }).click();
    expect(await text(page, 'count')).toBe('6 of 18 bags');
    expect(await prop(page, 'bar', 'active')).toBe(1);
    await side.locator('[data-facet="colour"]').getByRole('checkbox', { name: 'Violet' }).click();
    expect(await text(page, 'count')).toBe('2 of 18 bags');
    expect(await page.locator('[data-ref="chips"] pm-tag').count()).toBe(2);
    await page.locator('[data-ref="chips"] pm-tag', { hasText: 'Violet' }).getByRole('button').click();
    expect(await text(page, 'count')).toBe('6 of 18 bags');
    expect(await side.locator('[data-facet="colour"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('');
    await pick(page, 'sort', 'price-up');
    expect(await first()).toBe('Mini backpack');
    await page.locator('[data-ref="bar"] input').fill('trail');
    await page.waitForFunction(() => document.querySelector('[data-ref="count"]')!.textContent === '1 of 18 bags');

    await page.locator('[data-ref="bar"] input').fill('nothing like this');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'empty');
    await page.locator('pm-empty-state [data-action="clear"]').click();
    expect(await text(page, 'count')).toBe('18 bags');
    expect(await page.locator('[data-ref="chips"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    expect(await first()).toBe('Folding shopper');

    await pick(page, 'sort', 'popular');
    await page.locator('[data-ref="pages"]').getByRole('button', { name: /2/ }).first().click();
    expect(await prop(page, 'pages', 'page')).toBe(2);
    expect(await cards()).toBe(6);
    expect(await first()).toBe('Gym duffel');
    await done(page);

    const broken = await open('catalogue', 1280, 'state=error');
    await broken.locator('[data-action="retry"]').click();
    expect(await broken.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await broken.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(broken);
  });

  test('catalogue on a phone: the facets are in a sheet that counts before it applies', async () => {
    const page = await open('catalogue', 390, 'mobile=native', 844);
    expect(await page.locator('[data-ref="facets"]').isVisible()).toBe(false);
    await page.locator('[data-ref="open-filters"]').click();
    const sheet = page.locator('[data-ref="sheet"]');
    await sheet.locator('[data-facet="type"]').getByRole('checkbox', { name: 'Totes' }).click();
    expect(await sheet.locator('[data-ref="apply"]').innerText()).toBe('Show 4 bags');
    expect(await text(page, 'count')).toBe('18 bags');
    await sheet.locator('[data-ref="apply"]').click();
    expect(await text(page, 'count')).toBe('4 of 18 bags');
    expect(await page.locator('[data-ref="facets"] [data-facet="type"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('tote');
    await done(page);
  });

  test('tracking: refresh adds scans and moves the steps; delivery change is checked; text alerts; error retries', async () => {
    const page = await open('tracking', 1280, '', 1000);
    const scans = () => page.locator('[data-ref="timeline"] pm-timeline-item').count();
    expect(await text(page, 'headline')).toBe('Arriving Thursday');
    expect(await prop(page, 'steps', 'current')).toBe(2);
    expect(await scans()).toBe(5);
    await page.locator('[data-action="refresh"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="timeline"] pm-timeline-item').length === 6);
    expect(await text(page, 'headline')).toBe('Out for delivery today');
    expect(await prop(page, 'steps', 'current')).toBe(3);
    expect(await page.locator('[data-ref="map"]').getAttribute('aria-label')).toContain('van');

    await page.locator('[data-ref="notify"]').getByRole('switch').click();
    await page.locator('.pm-toast', { hasText: '3 stops away' }).waitFor();

    await page.locator('[data-action="change"]').click();
    await pick(page, 'choice', 'neighbour');
    expect(await page.locator('[data-ref="detail"]').isVisible()).toBe(true);
    await page.locator('[data-action="save-change"]').click();
    expect(await prop(page, 'detail', 'error')).toContain('neighbour');
    await page.locator('[data-ref="detail"] input').fill('14, Grace');
    await page.locator('[data-action="save-change"]').click();
    expect(await text(page, 'delivery')).toBe('With a neighbour: 14, Grace');

    await page.locator('[data-action="refresh"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-ref="timeline"] pm-timeline-item').length === 7);
    expect(await text(page, 'headline')).toBe('Delivered');
    expect(await prop(page, 'steps', 'current')).toBe(5);
    expect(await page.locator('[data-action="change"]').evaluate((el) => (el as HTMLElement & { disabled: boolean }).disabled)).toBe(true);
    await done(page);

    const broken = await open('tracking', 1280, 'state=error');
    await broken.locator('[data-action="retry"]').click();
    await broken.waitForFunction(() => document.querySelectorAll('[data-ref="timeline"] pm-timeline-item').length === 6);
    expect(await broken.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    await done(broken);
  });
});

describe('orders: every control works', () => {
  const rows = (page: Page) => page.locator('pm-data-table tbody:not(.pm-dt-pinned) tr').count();
  const summary = (page: Page) => page.locator('[data-ref="summary"]').innerText();
  const regionState = (page: Page) => page.locator('[data-ref="region"]').getAttribute('data-state');

  test('filters narrow the table, and the empty state clears them', async () => {
    const page = await open('orders', 1280);
    expect(await rows(page)).toBe(10);
    expect(await summary(page)).toBe('48 orders');
    expect(await page.locator('[data-ref="clear"]').isVisible()).toBe(false);

    await page.locator('pm-segment[value="Pending"]').click();
    expect(await summary(page)).toBe('8 of 48 orders');
    expect(await rows(page)).toBe(8);
    expect(await page.locator('[data-ref="clear"]').isVisible()).toBe(true);
    expect(await page.locator('pm-data-table tbody tr').first().innerText()).toContain('Pending');

    await page.locator('[data-ref="search"] input').fill('hopper');
    await page.waitForFunction(() => /^\d+ of 48 orders$/.test(document.querySelector('[data-ref="summary"]')!.textContent ?? ''));
    const narrowed = Number((await summary(page)).split(' ')[0]);
    expect(narrowed).toBeLessThan(8);

    await page.locator('[data-ref="search"] input').fill('zzzz');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'empty');
    expect(await page.locator('pm-empty-state').isVisible()).toBe(true);
    expect(await page.locator('pm-data-table').isVisible()).toBe(false);
    await page.locator('pm-empty-state pm-button').click();
    expect(await regionState(page)).toBe('ready');
    expect(await summary(page)).toBe('48 orders');
    expect(await page.locator('[data-ref="search"] input').inputValue()).toBe('');

    // Channel select.
    await page.evaluate(() => {
      const select = document.querySelector('[data-ref="channel"]') as HTMLElement & { value: string };
      select.value = 'Store';
      select.dispatchEvent(new CustomEvent('pm-change', { bubbles: true, detail: { value: 'Store' } }));
    });
    expect(await summary(page)).toMatch(/^\d+ of 48 orders$/);
    expect((await page.locator('pm-data-table tbody tr').allInnerTexts()).every((t) => t.includes('Store'))).toBe(true);
    await done(page);
  });

  test('selection shows the bulk actions; a row opens the detail pane; refund asks first', async () => {
    const page = await open('orders', 1280);
    const bulk = page.locator('[data-action="bulk-paid"]');
    expect(await bulk.isVisible()).toBe(false);
    await page.locator('pm-segment[value="Pending"]').click();
    await page.locator('pm-data-table tbody tr .pm-select-cell input').first().check();
    await page.locator('pm-data-table tbody tr .pm-select-cell input').nth(1).check();
    await bulk.waitFor({ state: 'visible' });
    await bulk.click();
    await page.locator('.pm-toast', { hasText: '2 marked as paid' }).waitFor();
    expect(await summary(page)).toBe('6 of 48 orders');
    expect(await bulk.isVisible()).toBe(false);

    // Detail pane.
    await page.locator('pm-segment[value="all"]').click();
    const first = page.locator('pm-data-table tbody tr').first();
    const id = (await first.locator('td').nth(1).innerText()).trim();
    await first.locator('td').nth(2).click();
    await page.waitForFunction(() => document.querySelector('pm-app')!.hasAttribute('detail-open'));
    expect(await page.locator('[data-ref="detail-title"]').innerText()).toBe(`Order ${id}`);
    expect(await page.locator('[data-ref="detail-customer"]').innerText()).not.toBe('');
    const status = await page.locator('[data-ref="detail-status"]').innerText();
    expect(['Paid', 'Shipped']).toContain(status);
    // Refund: a confirmation first, then the status changes in the pane and in the table.
    await page.locator('[data-action="refund"]').click();
    const dialog = page.locator('dialog[role="alertdialog"]');
    await dialog.waitFor({ state: 'visible' });
    expect(await dialog.innerText()).toContain(`Refund order ${id}?`);
    await dialog.locator('button', { hasText: 'Refund' }).click();
    await page.waitForFunction(() => document.querySelector('[data-ref="detail-status"]')!.textContent === 'Refunded');
    expect(await first.innerText()).toContain('Refunded');
    expect(await page.locator('[data-action="refund"]').isVisible()).toBe(false);
    await page.locator('[data-action="close-detail"]').click();
    expect(await page.evaluate(() => document.querySelector('pm-app')!.hasAttribute('detail-open'))).toBe(false);
    await done(page);
  });

  test('"Mark as paid" leaves the other orders alone, and the numbers above the list and in the tabs follow', async () => {
    const page = await open('orders', 1280);
    const now = () => page.evaluate(() => ({
      tabs: Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-count]')].map((el) => [el.dataset['count'], Number(el.textContent)])),
      stats: Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-stat]')].map((el) => { const s = el.querySelector<HTMLElement & { value: string; delta: string }>('pm-stat')!; return [el.dataset['stat'], [s.value, s.delta]]; })),
      rows: (document.querySelector('[data-ref="table"]') as HTMLElement & { rows: { status: string }[] }).rows.slice(0, 10).map((row) => row.status),
    }));
    const start = await now();
    expect(start.tabs).toEqual({ all: 48, Pending: 8, Paid: 21, Shipped: 11, Refunded: 5, Cancelled: 3 });
    expect(start.stats['fulfil']).toEqual(['29', '8 unpaid']);
    const pending = start.rows.filter((status) => status === 'Pending').length;
    expect(pending).toBeGreaterThan(0);
    expect(pending).toBeLessThan(10);

    await page.locator('pm-data-table thead .pm-select-cell input').check();
    await page.locator('[data-action="bulk-paid"]').click();
    await page.locator('.pm-toast', { hasText: `${pending} marked as paid` }).waitFor();
    const paid = await now();
    expect(paid.rows).toEqual(start.rows.map((status) => (status === 'Pending' ? 'Paid' : status)));
    expect(paid.tabs).toEqual({ ...start.tabs, Pending: 8 - pending, Paid: 21 + pending });
    expect(paid.stats['fulfil']).toEqual(['29', `${8 - pending} unpaid`]);
    expect(paid.stats['revenue']).not.toEqual(start.stats['revenue']);
    await done(page);
  });

  test('new order, refresh, export and the error state', async () => {
    const page = await open('orders', 1280);
    await page.locator('[data-action="new"]').click();
    const dialog = page.locator('pm-dialog[data-ref="new-order"]');
    await page.waitForFunction(() => (document.querySelector('pm-dialog[data-ref="new-order"]') as HTMLElement & { open: boolean }).open);
    await dialog.locator('pm-input[name="customer"] input').fill('Mary Jackson');
    await dialog.locator('pm-input[name="email"] input').fill('mary@example.com');
    await dialog.locator('pm-button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector('[data-ref="summary"]')!.textContent === '49 orders');
    const firstRow = await page.locator('pm-data-table tbody tr').first().innerText();
    expect(firstRow).toContain('#4863');
    expect(firstRow).toContain('Mary Jackson');
    expect(firstRow).toContain('Pending');
    expect(await page.locator('[data-count="all"]').innerText()).toBe('49');
    expect(await page.locator('[data-count="Pending"]').innerText()).toBe('9');
    // The rows update before the modal finishes closing. Its toast must survive the move to the page.
    await dialog.locator('dialog').waitFor({ state: 'hidden' });
    await page.locator('pm-toaster, [data-pm-toaster]').getByText('Order #4863 created', { exact: true }).waitFor();
    expect(await page.locator('.pm-toast', { hasText: 'Demo form' }).count()).toBe(0);

    // Refresh: skeleton, then the rows again.
    await page.locator('.pm-filter-bar [data-action="refresh"]').click();
    expect(await regionState(page)).toBe('loading');
    expect(await page.locator('[data-show="loading"]').first().isVisible()).toBe(true);
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await rows(page)).toBe(10);

    // Export downloads a CSV of what the filters show.
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(download.suggestedFilename()).toBe('orders.csv');
    await done(page);

    // Error state: "Try again" loads the rows.
    const failed = await open('orders', 1280, 'state=error');
    expect(await failed.locator('pm-alert[data-show="error"]').isVisible()).toBe(true);
    await failed.locator('pm-alert [data-action="refresh"]').click();
    await failed.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await failed.locator('pm-data-table').isVisible()).toBe(true);
    await done(failed);
  });

  test('on a phone in native mode a row opens the order full screen, with its action pinned', async () => {
    const page = await open('orders', 390, 'mobile=native', 844);
    await page.locator('pm-data-table tbody tr').first().locator('td').nth(2).click();
    await page.waitForFunction(() => document.querySelector('pm-app')!.hasAttribute('detail-open'));
    const pane = await page.locator('aside.pm-app-detail').boundingBox();
    expect(pane!.width).toBeGreaterThanOrEqual(389);
    expect(await page.locator('[data-ref="detail-title"]').isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('pm-app')!.hasAttribute('detail-open'));
    await done(page);
  });

  test('no errors were logged', () => { expect(errors).toEqual([]); });
});

// 0.9 application templates, part A: order detail, printable invoice, two-factor set-up, invitation.
describe('order detail: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);

  test('shipping needs a tracking number, then updates the badge, tracking and history', async () => {
    const page = await open('order-detail', 1280, '', 1000);
    expect(await text(page, 'total')).toBe('$240.00');
    await page.locator('[data-action="ship"]').click();
    await page.locator('[data-action="save-ship"]').click();
    expect(await error(page, 'tracking-number')).toBe('Enter the tracking number.');
    await page.locator('[data-ref="tracking-number"] input').fill('1Z999AA10123456784');
    await page.locator('[data-ref="tracking-number"] input').press('Enter');
    await allClosed(page);
    expect(await text(page, 'fulfilment')).toBe('Shipped');
    expect(await text(page, 'tracking')).toBe('UPS 1Z999AA10123456784');
    expect(await page.locator('[data-ref="ship"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="history"] pm-timeline-item').first().getAttribute('heading')).toBe('Shipped with UPS');
    await done(page);
  });

  test('a note goes to the top of the history; a refund is confirmed first', async () => {
    const page = await open('order-detail', 1280, '', 1000);
    await page.locator('[data-ref="note-form"] pm-button[type="submit"]').click();
    expect(await error(page, 'note')).toBe('Write a note first.');
    await page.locator('[data-ref="note"] textarea').fill('Gift wrap, please.');
    await page.locator('[data-ref="note-form"] pm-button[type="submit"]').click();
    expect(await page.locator('[data-ref="history"] pm-timeline-item').first().innerText()).toBe('Gift wrap, please.');

    await page.locator('[data-action="refund"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Cancel' }).click();
    expect(await text(page, 'payment')).toBe('Paid');
    await page.locator('[data-action="refund"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Refund' }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="refunded"]')!.hidden);
    expect(await text(page, 'payment')).toBe('Refunded');
    expect(await text(page, 'payment-text')).toBe('$240.00 refunded');
    expect(await page.locator('[data-ref="refund"]').isVisible()).toBe(false);
    await done(page);
  });

  test('the error state retries through loading back to the order', async () => {
    const page = await open('order-detail', 1280, 'state=error');
    await page.locator('[data-action="retry"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(page);
  });
});

describe('invoice: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();

  test('download, send (checked) and mark as paid', async () => {
    const page = await open('invoice', 1280, '', 1000);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()]);
    expect(file.suggestedFilename()).toBe('INV-4861.txt');
    await page.locator('[data-action="send"]').click();
    await page.locator('[data-ref="send-to"] input').fill('accounts');
    await page.locator('[data-action="save-send"]').click();
    expect(await page.locator('[data-ref="send-to"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Enter a full email address.');
    await page.locator('[data-ref="send-to"] input').fill('accounts@northwind.example');
    await page.locator('[data-action="save-send"]').click();
    expect(await text(page, 'status')).toBe('Sent');
    await page.locator('[data-action="paid"]').click();
    expect(await text(page, 'status')).toBe('Paid');
    expect(await text(page, 'due')).toBe('$0.00');
    expect(await page.locator('[data-ref="mark-paid"]').isVisible()).toBe(false);
    await done(page);
  });

  test('print shows only the invoice, in light colours', async () => {
    const page = await open('invoice', 1280, 'mode=dark', 1000);
    const scheme = () => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    expect(await scheme()).toBe('dark');
    await page.evaluate(() => { window.print = () => { document.documentElement.dataset.printed = 'yes'; }; });
    await page.locator('[data-action="print"]').click();
    expect(await page.evaluate(() => document.documentElement.dataset.printed)).toBe('yes');
    await page.emulateMedia({ media: 'print' });
    expect(await scheme()).toBe('light');
    const shown = await page.evaluate(() => ['.pm-app-side', 'pm-app-bar', '.pm-page-actions', 'pm-breadcrumb', 'pm-table', 'h1'].map((s) => !!document.querySelector(s)?.getClientRects().length));
    expect(shown).toEqual([false, false, false, false, true, true]);
    await done(page);
  });
});

describe('two-factor set-up: every control works', () => {
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();
  const next = (page: Page) => page.locator('[data-ref="wizard"] .pm-wizard-next').click();
  const step = (page: Page) => page.locator('[data-ref="wizard"]').evaluate((el) => (el as HTMLElement & { current: number }).current);

  test('app: scan, a wrong then the right code, saved codes, on and off again', async () => {
    const page = await open('two-factor', 1280, '', 1000);
    await next(page);
    expect(await step(page)).toBe(1);
    expect(await page.locator('[data-ref="scan"] pm-qr-code').isVisible()).toBe(true);
    expect(await text(page, 'secret')).toBe('JBSW Y3DP EHPK 3PXP');
    await next(page);
    await page.locator('[data-ref="code"] input').first().fill('111111');
    await next(page);
    await page.waitForFunction(() => (document.querySelector('[data-ref="code"]') as HTMLElement & { error: string }).error !== '');
    expect(await step(page)).toBe(2);
    await page.locator('[data-ref="code"] input').first().fill('123456');
    await next(page);
    await page.waitForFunction(() => (document.querySelector('[data-ref="wizard"]') as HTMLElement & { current: number }).current === 3);
    expect(await page.locator('[data-ref="codes"] li').count()).toBe(10);
    expect(await page.locator('[data-ref="copy-codes"]').evaluate((el) => (el as HTMLElement & { value: string }).value.split('\n').length)).toBe(10);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()]);
    expect(file.suggestedFilename()).toBe('lumen-recovery-codes.txt');
    await next(page);
    expect(await page.locator('[data-ref="enabled"]').isVisible()).toBe(false);
    await page.locator('[data-ref="saved"]').getByRole('checkbox').click();
    await next(page);
    expect(await page.locator('[data-ref="enabled"]').isVisible()).toBe(true);
    // The button is gone with the steps: the result has the focus, and no notification lies over the page's buttons.
    await page.waitForFunction(() => document.activeElement?.matches('[data-ref="done"]'));
    expect(await page.locator('.pm-toast').count()).toBe(0);
    expect(await text(page, 'summary-method')).toBe('Authenticator app');

    const first = await page.locator('[data-ref="codes"] li').first().textContent();
    await page.locator('[data-action="new-codes"]').click();
    const [codes] = await Promise.all([page.waitForEvent('download'), page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Make new codes' }).click()]);
    expect(codes.suggestedFilename()).toBe('lumen-recovery-codes.txt');
    expect(await page.locator('[data-ref="codes"] li').first().textContent()).not.toBe(first);

    await page.locator('[data-action="turn-off"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Turn off' }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="setup"]')!.hidden);
    expect(await step(page)).toBe(0);
    await done(page);
  });

  test('text message: the phone number is asked for and the connect step says where the code went', async () => {
    const page = await open('two-factor', 1280, '', 1000);
    expect(await page.locator('[data-ref="phone"]').isVisible()).toBe(false);
    await page.locator('[data-ref="method"]').getByRole('radio', { name: /Text message/ }).click();
    expect(await page.locator('[data-ref="phone"]').isVisible()).toBe(true);
    await next(page);
    expect(await step(page)).toBe(0);
    await page.locator('[data-ref="phone"] input[type="tel"]').fill('2125550142');
    await next(page);
    expect(await step(page)).toBe(1);
    expect(await page.locator('[data-ref="texted"]').isVisible()).toBe(true);
    expect(await page.locator('[data-ref="scan"]').isVisible()).toBe(false);
    await done(page);
  });
});

describe('invitation: every control works', () => {
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);

  test('a new account is checked, then joins', async () => {
    const page = await open('invitation', 1280);
    await page.locator('[data-ref="accept"]').click();
    expect(await error(page, 'name')).toBe('Enter your name.');
    expect(await error(page, 'password')).toBe('Choose a password.');
    await page.locator('[data-ref="name"] input').fill('Ada Lovelace');
    await page.locator('[data-ref="password"] input').fill('short');
    await page.locator('[data-ref="password"] input').press('Enter');
    await page.waitForFunction(() => (document.querySelector('[data-ref="password"]') as HTMLElement & { error: string }).error === 'Use at least 12 characters.');
    await page.locator('[data-ref="password"] input').fill('analytical engine');
    await page.locator('[data-ref="password"] input').press('Enter');
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="joined"]')!.hidden);
    expect(await page.locator('[data-ref="invite"]').isVisible()).toBe(false);
    await done(page);
  });

  test('signed in: no password; decline is confirmed; an expired link asks for a new one', async () => {
    const page = await open('invitation', 1280);
    await page.locator('[data-ref="account"] pm-segment[value="signed-in"]').click();
    expect(await page.locator('[data-ref="new"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="signed-in"]').innerText()).toContain('Ada Lovelace');
    await page.locator('[data-action="decline"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Decline' }).click();
    await page.waitForFunction(() => !document.querySelector<HTMLElement>('[data-ref="declined"]')!.hidden);
    await done(page);

    const expired = await open('invitation', 1280, 'state=error');
    await expired.locator('[data-action="ask"]').click();
    await expired.waitForFunction(() => (document.querySelector('[data-ref="ask"]') as HTMLElement & { disabled: boolean }).disabled);
    await done(expired);
  });
});
// End of part A.

// 0.9 application templates, part B: calendar, files, audit log.
describe('calendar: every control works', () => {
  const events = (page: Page) => page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { events: { title: string; start: string }[] }).events.map((e) => `${e.title} ${e.start}`));
  const set = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);

  test('calendars filter the month, the upcoming list follows, and none shows the empty state', async () => {
    const page = await open('calendar', 1280, '', 1000);
    expect(await page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { view: string }).view)).toBe('month');
    expect((await events(page)).length).toBe(17);
    expect(await page.locator('[data-ref="upcoming"] pm-list-item').first().evaluate((el) => (el as HTMLElement & { heading: string }).heading)).toBe('Stand-up');
    await page.locator('[data-ref="calendars"]').getByRole('checkbox', { name: 'Team' }).click();
    expect((await events(page)).length).toBe(9);
    expect(await page.locator('[data-ref="upcoming"] pm-list-item').first().evaluate((el) => (el as HTMLElement & { heading: string }).heading)).toBe('Contoso renewal call');
    for (const name of ['Customers', 'Launches', 'Personal']) await page.locator('[data-ref="calendars"]').getByRole('checkbox', { name }).click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-action="show-all"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('ready');
    expect((await events(page)).length).toBe(17);
    // A day's number opens that day in the day view, and the switch goes back to the month.
    await page.locator('[data-ref="scheduler"]').getByRole('button', { name: /^Thursday, December 17/ }).click();
    expect(await page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { view: string }).view)).toBe('day');
    await page.locator('[data-ref="scheduler"]').getByRole('button', { name: 'Month' }).click();
    expect(await page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { view: string }).view)).toBe('month');
    await done(page);
  });

  test('an event is added, edited, moved with the keyboard-friendly form and deleted', async () => {
    const page = await open('calendar', 1280, '', 1000);
    await page.locator('[data-action="new"]').click();
    await page.locator('pm-button[form="event-form"]').click();
    expect(await page.locator('[data-ref="ev-title"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Give the event a title.');
    await page.locator('[data-ref="ev-title"] input').fill('Board meeting');
    await set(page, 'ev-start', '15:00');
    await set(page, 'ev-end', '14:00');
    await page.locator('pm-button[form="event-form"]').click();
    expect(await page.locator('[data-ref="ev-end"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('The event must end after it starts.');
    await set(page, 'ev-end', '16:30');
    await page.locator('pm-button[form="event-form"]').click();
    await allClosed(page);
    expect(await events(page)).toContain('Board meeting 2026-12-14T15:00');

    // The 14th now has more events than fit: "more" opens the day, where clicking the event opens it; a new date and time move it.
    await page.locator('[data-ref="scheduler"]').getByRole('button', { name: /^2 more on Monday/ }).click();
    await page.locator('[data-ref="scheduler"]').getByRole('button', { name: /^Board meeting/ }).click();
    expect(await page.locator('[data-ref="event-dialog"]').getAttribute('heading')).toBe('Edit event');
    await set(page, 'ev-date', '2026-12-22');
    await set(page, 'ev-start', '10:00');
    await set(page, 'ev-end', '11:00');
    await page.locator('pm-button[form="event-form"]').click();
    await allClosed(page);
    expect((await events(page)).filter((e) => e.startsWith('Board meeting'))).toEqual(['Board meeting 2026-12-22T10:00']);

    // All day hides the times.
    await page.locator('[data-ref="scheduler"]').getByRole('button', { name: /^Board meeting/ }).click();
    await page.locator('[data-ref="ev-all-day"]').getByRole('switch', { name: 'All day' }).click();
    expect(await page.locator('[data-ref="ev-start"]').isVisible()).toBe(false);
    await page.locator('[data-action="delete-event"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForFunction(() => !(document.querySelector('[data-ref="scheduler"]') as HTMLElement & { events: { title: string }[] }).events.some((e) => e.title === 'Board meeting'));
    await done(page);
  });

  test('every event keeps its days and times when it is opened and saved as it is', async () => {
    const page = await open('calendar', 1280, '', 1000);
    const all = () => page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { events: { id: string }[] }).events);
    const before = await all();
    for (const { id } of before) {
      await page.locator('[data-ref="scheduler"]').evaluate((el, event) => { el.dispatchEvent(new CustomEvent('pm-event-click', { detail: { event } })); }, { id });
      await page.locator('pm-button[form="event-form"]').click();
      await allClosed(page);
    }
    expect(await all()).toEqual(before);
    await done(page);
  });

  test('an event over several days moves as a whole, ends after it starts, and has times unless it lasts all day', async () => {
    const page = await open('calendar', 1280, '', 1000);
    const error = (ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
    const save = () => page.locator('pm-button[form="event-form"]').click();
    const trip = () => page.locator('[data-ref="scheduler"]').evaluate((el) => (el as HTMLElement & { events: { title: string; start: string; end: string }[] }).events.filter((e) => e.title === 'Fair').map((e) => [e.start, e.end]));
    await page.locator('[data-action="new"]').click();
    await page.locator('[data-ref="ev-title"] input').fill('Fair');
    await set(page, 'ev-until', '2026-12-12');
    await save();
    expect(await error('ev-until')).toBe('The last day is before the first.');
    await set(page, 'ev-until', '2026-12-16');
    // It may end at an earlier hour of another day.
    await set(page, 'ev-start', '14:00');
    await set(page, 'ev-end', '');
    await save();
    expect([await error('ev-until'), await error('ev-end')]).toEqual(['', 'Choose a time.']);
    await set(page, 'ev-end', '11:00');
    await save();
    await allClosed(page);
    expect(await trip()).toEqual([['2026-12-14T14:00', '2026-12-16T11:00']]);

    // Another first day takes the last one along.
    await page.locator('[data-ref="scheduler"]').evaluate((el) => { const event = (el as HTMLElement & { events: { title: string }[] }).events.find((e) => e.title === 'Fair'); el.dispatchEvent(new CustomEvent('pm-event-click', { detail: { event } })); });
    await set(page, 'ev-date', '2026-12-21');
    await save();
    await allClosed(page);
    expect(await trip()).toEqual([['2026-12-21T14:00', '2026-12-23T11:00']]);
    await done(page);
  });

  test('the calendar file has every event shown: days without times for a whole day, the end after the last one', async () => {
    const page = await open('calendar', 1280, '', 1000);
    await page.locator('[data-ref="upcoming"] pm-list-item').nth(1).click();
    await page.locator('[data-ref="ev-title"] input').fill('Review: colours, type; a\\b');
    await page.locator('pm-button[form="event-form"]').click();
    await allClosed(page);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    const written = await textOf(file);
    expect(written.endsWith('END:VCALENDAR\r\n')).toBe(true);
    const events = calendarFile(written);
    expect(events.length).toBe(17);
    for (const event of events) expect(event['DTSTAMP']).toMatch(/^\d{8}T\d{6}Z$/);
    const at = (time: string) => page.evaluate((t) => new Date(t).getTime(), time).then(utcStamp);
    const review = events.find((e) => e['UID'] === 'e5@lumen.example');
    expect(review).toMatchObject({ SUMMARY: 'Review: colours\\, type\\; a\\\\b', DTSTART: await at('2026-12-14T10:00'), DTEND: await at('2026-12-14T11:30'), LOCATION: 'Room Grace' });
    expect(events.find((e) => e['UID'] === 'e14@lumen.example')).toMatchObject({ 'DTSTART;VALUE=DATE': '20261224', 'DTEND;VALUE=DATE': '20261227' });
    await done(page);
  });

  test('upcoming opens an event, export saves an .ics file, try again reloads', async () => {
    const page = await open('calendar', 1280, '', 1000);
    await page.locator('[data-ref="upcoming"] pm-list-item').nth(1).click();
    expect(await page.locator('[data-ref="ev-title"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('Design review');
    await page.locator('[data-action="close-event"]').click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('calendar.ics');
    await done(page);
    const error = await open('calendar', 1280, 'state=error');
    await error.locator('[data-action="refresh"]').click();
    expect(await error.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await error.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(error);
  });

  test('on a phone the month keeps seven columns and fits', async () => {
    const page = await open('calendar', 390, 'mobile=native', 844);
    expect(await overflow(page)).toEqual([]);
    expect(await page.locator('[data-ref="scheduler"]').evaluate((el) => el.shadowRoot!.querySelectorAll('.pm-scheduler-cell').length)).toBe(35);
    await done(page);
  });
});

describe('files: every control works', () => {
  const cards = (page: Page) => page.locator('[data-ref="grid"] > .pm-card').evaluateAll((els) => els.map((e) => e.querySelector('pm-button')!.textContent));
  const title = (page: Page) => page.locator('[data-ref="title"]').innerText();

  test('folders open from the grid, the tree and the breadcrumb; an empty folder says so', async () => {
    const page = await open('files', 1280, '', 1000);
    expect(await cards(page)).toEqual(['Archive', 'Design', 'Finance', 'Photos', 'Launch plan.pdf', 'Roadmap 2027.docx', 'Team offsite.mp4']);
    await page.locator('[data-ref="grid"] [data-action="open"]', { hasText: 'Design' }).click();
    expect(await title(page)).toBe('Design');
    expect(await cards(page)).toEqual(['Brand', 'Homepage.fig', 'Onboarding flow.png']);
    await page.locator('[data-ref="grid"] [data-action="open"]', { hasText: 'Brand' }).click();
    expect(await page.locator('[data-ref="crumbs"] pm-breadcrumb-item').allInnerTexts()).toEqual(['All files', 'Design', 'Brand']);
    await page.locator('[data-ref="crumbs"] [data-folder="root"]').click();
    expect(await title(page)).toBe('All files');
    await page.locator('[data-ref="tree"]').getByRole('treeitem', { name: 'Archive' }).click();
    expect(await title(page)).toBe('Archive');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    // The button of the empty state goes when the first file is there: the focus is on the files then.
    await page.locator('[data-ref="empty-upload"]').click();
    await page.locator('[data-ref="upload"] input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await page.locator('[data-action="save-upload"]').click();
    await allClosed(page);
    expect(await cards(page)).toEqual(['notes.txt']);
    await done(page);
  });

  test('search looks under the open folder, the kind narrows it, and the list view shows the same', async () => {
    const page = await open('files', 1280, '', 1000);
    await page.locator('[data-ref="filters"] input[type="search"]').fill('inv');
    await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
    expect(await cards(page)).toEqual(['Invoices', 'INV-2057.pdf', 'INV-2059.pdf', 'INV-2061.pdf']);
    await page.locator('[data-ref="kind"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'Folder'; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); });
    expect(await cards(page)).toEqual(['Invoices']);
    await page.locator('[data-ref="filters"] input[type="search"]').fill('nothing like this');
    await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
    expect(await page.locator('[data-ref="empty"]').getAttribute('heading')).toBe('Nothing matches');
    await page.locator('[data-ref="empty-clear"]').click();
    expect((await cards(page)).length).toBe(7);
    await page.locator('[data-ref="view"] pm-segment[value="list"]').click();
    expect(await page.locator('[data-ref="grid"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="table"]').evaluate((el) => (el as HTMLElement & { rows: unknown[] }).rows.length)).toBe(7);
    await page.locator('[data-ref="table"] tbody tr', { hasText: 'Finance' }).locator('td').nth(1).click();
    expect(await title(page)).toBe('Finance');
    await done(page);
  });

  test('the bulk bar acts only on picked items that are shown', async () => {
    const page = await open('files', 1280, '', 1000);
    const count = () => page.locator('[data-ref="bulk"]').evaluate((el) => (el as HTMLElement & { count: number }).count);
    const search = async (words: string) => {
      await page.locator('[data-ref="filters"] input[type="search"]').fill(words);
      await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
      await updated(page);
    };
    await page.locator('[data-select="f1"]').click();
    expect(await count()).toBe(1);
    await search('nothing like this');
    expect(await count()).toBe(0);
    expect(await page.locator('[data-action="delete"]').isVisible()).toBe(false);
    await search('');
    expect(await count()).toBe(1);
    expect(await page.locator('[data-select="f1"]').evaluate((el) => (el as HTMLElement & { checked: boolean }).checked)).toBe(true);
    // A new name that the search does not find: the file leaves the list, and the bar with its button too.
    await search('roadmap');
    expect(await count()).toBe(1);
    await page.locator('[data-action="rename"]').click();
    await page.locator('[data-ref="rename-name"] input').fill('Notes.docx');
    await page.locator('[data-action="save-rename"]').click();
    await allClosed(page);
    expect([await count(), await cards(page)]).toEqual([0, []]);
    await done(page);
  });

  test('picked items are renamed, moved and deleted from the bulk bar; folders and uploads are added', async () => {
    const page = await open('files', 1280, '', 1000);
    const count = () => page.locator('[data-ref="bulk"]').evaluate((el) => (el as HTMLElement & { count: number }).count);
    await page.locator('[data-select="f1"]').click();
    expect(await count()).toBe(1);
    await page.locator('[data-action="rename"]').click();
    await page.locator('[data-ref="rename-name"] input').fill('Launch plan.pdf');
    await page.locator('[data-action="save-rename"]').click();
    expect(await page.locator('[data-ref="rename-name"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Something here already has that name.');
    await page.locator('[data-ref="rename-name"] input').fill('Roadmap 2027 final.docx');
    await page.locator('[data-action="save-rename"]').click();
    await allClosed(page);
    expect(await cards(page)).toContain('Roadmap 2027 final.docx');

    // The renamed file stays picked.
    await page.locator('[data-select="f2"]').click();
    expect(await count()).toBe(2);
    expect(await page.locator('[data-ref="rename-button"]').isVisible()).toBe(false);
    await page.locator('[data-action="move"]').click();
    await page.locator('[data-ref="move-to"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'archive'; });
    await page.locator('[data-action="save-move"]').click();
    await allClosed(page);
    expect((await cards(page)).length).toBe(5);
    expect(await count()).toBe(0);

    await page.locator('[data-action="new-folder"]').click();
    await page.locator('[data-ref="folder-name"] input').fill('Contracts');
    await page.locator('[data-action="save-folder"]').click();
    await allClosed(page);
    expect(await cards(page)).toContain('Contracts');
    expect(await page.locator('[data-ref="tree"]').getByRole('treeitem', { name: 'Contracts' }).count()).toBe(1);

    const before = await page.locator('[data-ref="storage"]').evaluate((el) => (el as HTMLElement & { value: number }).value);
    await page.locator('[data-action="upload"]').first().click();
    await page.locator('[data-ref="upload"] input[type="file"]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello world') });
    await page.locator('[data-action="save-upload"]').click();
    await allClosed(page);
    expect(await cards(page)).toContain('notes.txt');
    expect(await page.locator('[data-ref="storage"]').evaluate((el) => (el as HTMLElement & { value: number }).value)).toBe(before + 11);

    await page.locator('[data-select="f3"]').click();
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()]);
    // Safari's engine writes the space of a download's name as an underscore. A sample has no content, so a text about it is saved.
    expect(file.suggestedFilename()).toMatch(/^Team[ _]offsite\.mp4\.txt$/);
    await page.locator('[data-action="delete"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Delete', exact: true }).click();
    await page.waitForFunction(() => ![...document.querySelectorAll('[data-ref="grid"] pm-button')].some((b) => b.textContent === 'Team offsite.mp4'));
    expect(await page.locator('[data-ref="storage"]').evaluate((el) => (el as HTMLElement & { value: number }).value)).toBeLessThan(before);
    await done(page);
  });
});

describe('files: nothing takes the place of something else', () => {
  test('a file that is uploaded or moved to where its name is taken gets a name of its own, and stays what it was', async () => {
    const page = await open('files', 1280, '', 1000);
    const cards = () => page.locator('[data-ref="grid"] > .pm-card').evaluateAll((els) => els.map((e) => e.querySelector('pm-button')!.textContent));
    const upload = async (...texts: string[]) => {
      await page.locator('[data-action="upload"]').first().click();
      await page.locator('[data-ref="upload"] input[type="file"]').setInputFiles(texts.map((text) => ({ name: 'Launch plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(text) })));
      await page.locator('[data-action="save-upload"]').click();
      await allClosed(page);
    };
    await upload('the first', 'the second');
    expect((await cards()).filter((name) => name?.startsWith('Launch'))).toEqual(['Launch plan (2).pdf', 'Launch plan (3).pdf', 'Launch plan.pdf']);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ref="grid"] [data-action="open"]', { hasText: 'Launch plan (3).pdf' }).click()]);
    expect(await textOf(file)).toBe('the second');

    // Another "Launch plan.pdf" in the archive, then both the old ones follow it there.
    await page.locator('[data-ref="grid"] [data-action="open"]', { hasText: 'Archive' }).click();
    await upload('in the archive');
    await page.locator('[data-ref="crumbs"] [data-folder="root"]').click();
    for (const name of ['Launch plan.pdf', 'Launch plan (2).pdf']) await page.locator(`pm-checkbox[data-select]`).filter({ has: page.getByRole('checkbox', { name: `Select ${name}`, exact: true }) }).click();
    await page.locator('[data-action="move"]').click();
    await page.locator('[data-ref="move-to"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'archive'; });
    await page.locator('[data-action="save-move"]').click();
    await page.locator('[data-ref="tree"]').getByRole('treeitem', { name: 'Archive' }).click();
    expect(await cards()).toEqual(['Launch plan (2).pdf', 'Launch plan (3).pdf', 'Launch plan.pdf']);
    const [kept] = await Promise.all([page.waitForEvent('download'), page.locator('[data-ref="grid"] [data-action="open"]', { hasText: 'Launch plan.pdf' }).click()]);
    expect(await textOf(kept)).toBe('in the archive');
    await done(page);
  });
});

describe('audit log: every control works', () => {
  const rows = (page: Page) => page.locator('[data-ref="table"]').evaluate((el) => (el as HTMLElement & { rows: unknown[] }).rows.length);
  const set = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);

  test('search and filters narrow the events, Clear all brings them back, nothing found shows the empty state', async () => {
    const page = await open('audit-log', 1280, '', 1000);
    expect(await rows(page)).toBe(64);
    await page.locator('[data-ref="result"] pm-segment[value="Failed"]').click();
    const failed = await rows(page);
    expect(failed).toBeGreaterThan(0);
    expect(failed).toBeLessThan(64);
    expect(await page.locator('[data-ref="summary"]').innerText()).toBe(`${failed} of 64 events`);
    await set(page, 'area', 'Billing');
    expect(await rows(page)).toBe(0);
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('[data-ref="region"] [data-action="clear"]').click();
    expect(await rows(page)).toBe(64);
    await page.locator('[data-ref="filters"] input[type="search"]').fill('api_key');
    await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
    const keys = await rows(page);
    expect(keys).toBeGreaterThan(0);
    await set(page, 'actor', 'Grace Hopper');
    expect(await rows(page)).toBeLessThan(keys);
    await page.locator('[data-ref="filters"] [part="clear"]').click();
    expect(await rows(page)).toBe(64);
    await set(page, 'dates', '2026-12-09/2026-12-09');
    expect(await rows(page)).toBe(11);
    await done(page);
  });

  test('a row opens the detail pane with its JSON; export and refresh work', async () => {
    const page = await open('audit-log', 1280, '', 1000);
    await page.locator('[data-ref="table"] tbody tr').first().click();
    expect(await page.locator('[data-ref="detail-action"]').innerText()).toBe('user.signed_in');
    expect(await page.locator('[data-ref="detail-actor"]').innerText()).toBe('Grace Hopper');
    expect(JSON.parse(await page.locator('[data-ref="detail-json"]').evaluate((el) => (el as HTMLElement & { code: string }).code))).toMatchObject({ action: 'user.signed_in', occurred_at: '2026-12-09T16:42:00Z', context: { ip: '203.0.113.24' } });
    await page.locator('[data-action="same-actor"]').click();
    expect(await page.locator('[data-ref="actor"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('Grace Hopper');
    expect(await page.locator('[data-ref="filters"]').evaluate((el) => (el as HTMLElement & { active: number }).active)).toBe(1);
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('audit-log.csv');
    await page.locator('[data-action="refresh"]').first().click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(page);
  });
});
// End of part B.

// 0.9 application templates, part C: API keys, integrations, support tickets, reports.
describe('api keys: every control works', () => {
  const rows = (page: Page) => page.locator('[data-ref="table"]').evaluate((el) => (el as HTMLElement & { rows: { name: string; prefix: string }[] }).rows.map((r) => [r.name, r.prefix]));
  const error = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { error: string }).error);
  const revokeFirst = async (page: Page) => {
    await page.locator('[data-ref="table"] tbody tr').first().locator('td').first().click();
    await page.locator('[data-action="revoke"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Revoke key' }).click();
    await page.waitForFunction(() => !(document.querySelector('[data-ref="key-dialog"]') as HTMLElement & { open: boolean }).open);
  };

  test('a new key is checked, shown once with a copy button, then only its prefix is kept', async () => {
    const page = await open('api-keys', 1280, '', 1000);
    expect((await rows(page)).length).toBe(5);
    expect(await page.locator('[data-ref="summary"]').innerText()).toBe('5 keys, 4 working');
    await page.locator('[data-action="new"]').first().click();
    await page.locator('[data-action="create"]').click();
    expect(await error(page, 'new-name')).toBe('Give the key a name.');
    await page.locator('[data-ref="new-name"] input').fill('CI deploys');
    await page.locator('[data-action="create"]').click();
    expect(await error(page, 'new-name')).toContain('exists');
    await page.locator('[data-ref="new-name"] input').fill('Billing worker');
    await page.locator('[data-ref="new-scopes"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = ''; });
    await page.locator('[data-action="create"]').click();
    expect(await error(page, 'new-scopes')).toBe('Choose at least one permission.');
    await page.locator('[data-ref="new-scopes"]').evaluate((el) => { (el as HTMLElement & { value: string }).value = 'read,write'; });
    await page.locator('[data-action="create"]').click();
    await page.locator('[data-ref="reveal"]').waitFor({ state: 'visible' });
    const secret = await page.locator('[data-ref="secret"]').evaluate((el) => (el as HTMLElement & { value: string }).value);
    expect(secret).toMatch(/^lm_live_[0-9a-f]{32}$/);
    expect(await page.locator('[data-ref="copy"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe(secret);
    expect((await rows(page))[0]).toEqual(['Billing worker', secret.slice(0, 12)]);
    expect(await page.locator('[data-ref="summary"]').innerText()).toBe('6 keys, 5 working');
    await page.locator('[data-action="saved"]').click();
    expect(await page.locator('[data-ref="reveal"]').isVisible()).toBe(false);
    expect(await page.locator('[data-ref="secret"]').evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('');
    // The whole key is nowhere in the page any more.
    expect(await page.evaluate((s) => document.body.innerHTML.includes(s), secret)).toBe(false);
    await done(page);
  });

  test('a key opens with its details and is revoked after a confirmation; the last one leaves the empty state', async () => {
    const page = await open('api-keys', 1280, '', 1000);
    await page.locator('[data-ref="table"] tbody tr').first().locator('td').first().click();
    expect(await page.locator('[data-ref="key-dialog"]').getAttribute('heading')).toBe('Production server');
    expect(await page.locator('[data-ref="key-prefix"]').innerText()).toBe('lm_live_8f3a…');
    expect(await page.locator('[data-ref="key-status"]').innerText()).toBe('Active');
    await page.locator('[data-action="revoke"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Cancel' }).click();
    expect((await rows(page)).length).toBe(5);
    await page.locator('[data-action="close-key"]').click();
    for (let i = 0; i < 5; i++) await revokeFirst(page);
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    expect(await page.locator('[data-ref="summary"]').innerText()).toBe('0 keys, 0 working');
    await page.locator('pm-empty-state [data-action="new"]').click();
    expect(await page.locator('[data-ref="new-dialog"]').evaluate((el) => (el as HTMLElement & { open: boolean }).open)).toBe(true);
    await done(page);
  });
});

describe('integrations: every control works', () => {
  const shown = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-integration]')].filter((c) => !c.hidden).map((c) => c.dataset.integration));
  const set = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);
  const text = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).innerText();

  test('search, category and status filter the cards; nothing found shows the empty state', async () => {
    const page = await open('integrations', 1280);
    expect((await shown(page)).length).toBe(12);
    expect(await text(page, 'summary')).toBe('4 of 12 connected');
    const search = page.locator('[data-ref="filters"] input[part="search"]');
    await search.fill('payments');
    await search.press('Enter');
    expect(await shown(page)).toEqual(['stripe', 'paypal']);
    await search.fill('zzz');
    await search.press('Enter');
    expect(await shown(page)).toEqual([]);
    expect(await page.locator('[data-ref="none"]').isVisible()).toBe(true);
    await page.locator('[data-action="clear"]').click();
    expect((await shown(page)).length).toBe(12);
    await page.locator('[data-ref="show"] pm-segment[value="connected"]').click();
    expect(await shown(page)).toEqual(['slack', 'github', 'stripe', 'ga']);
    expect(await page.locator('[data-ref="filters"]').evaluate((el) => (el as HTMLElement & { active: number }).active)).toBe(1);
    await page.locator('[data-ref="show"] pm-segment[value="all"]').click();
    await set(page, 'category', 'Storage');
    expect(await shown(page)).toEqual(['drive', 'dropbox']);
    await done(page);
  });

  test('connect asks for an account and permissions; configure and disconnect after a confirmation', async () => {
    const page = await open('integrations', 1280, '', 1000);
    const card = page.locator('[data-integration="dropbox"]');
    await card.locator('[data-action="connect"]').click();
    expect(await page.locator('[data-ref="connect-dialog"]').getAttribute('heading')).toBe('Connect Dropbox');
    expect(await page.locator('[data-ref="connect-permissions"] pm-choice').count()).toBe(1);
    await page.locator('[data-action="confirm-connect"]').click();
    expect(await page.locator('[data-ref="connect-account"]').evaluate((el) => (el as HTMLElement & { error: string }).error)).toBe('Enter the Dropbox account to connect.');
    await page.locator('[data-ref="connect-account"] input').fill('lumen-backups');
    await page.locator('[data-action="confirm-connect"]').click();
    await card.locator('[data-connected]').waitFor({ state: 'visible' });
    expect(await card.locator('[data-account]').innerText()).toBe('lumen-backups');
    expect(await card.locator('[data-action="connect"]').isVisible()).toBe(false);
    expect(await text(page, 'summary')).toBe('5 of 12 connected');

    await card.locator('[data-action="configure"]').click();
    expect(await page.locator('[data-ref="config"]').getAttribute('heading')).toBe('Dropbox settings');
    expect(await text(page, 'config-account')).toBe('lumen-backups');
    // Each app keeps its own settings.
    const sending = page.locator('[data-ref="config-enabled"]').getByRole('switch');
    const closed = () => page.waitForFunction(() => !(document.querySelector('[data-ref="config"]') as HTMLElement & { open: boolean }).open);
    await sending.click();
    await page.locator('[data-action="save-config"]').click();
    await closed();
    await page.locator('[data-integration="slack"] [data-action="configure"]').click();
    expect(await sending.isChecked()).toBe(true);
    expect(await page.locator('[data-ref="config-channel"]').isVisible()).toBe(true);
    await page.keyboard.press('Escape');
    await closed();
    await card.locator('[data-action="configure"]').click();
    expect(await sending.isChecked()).toBe(false);
    expect(await page.locator('[data-ref="config-channel"]').isVisible()).toBe(false);
    await page.locator('[data-action="disconnect"]').click();
    await page.locator('dialog[role="alertdialog"]').getByRole('button', { name: 'Disconnect' }).click();
    await card.locator('[data-action="connect"]').waitFor({ state: 'visible' });
    expect(await card.locator('[data-connected]').isVisible()).toBe(false);
    expect(await text(page, 'summary')).toBe('4 of 12 connected');
    await done(page);
  });
});

describe('tickets: every control works', () => {
  const rows = (page: Page) => page.locator('[data-ref="table"]').evaluate((el) => (el as HTMLElement & { rows: { id: string; status: string; priority: string; assignee: string }[] }).rows);
  const set = (page: Page, ref: string, value: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el, v) => { (el as HTMLElement & { value: string }).value = v; el.dispatchEvent(new CustomEvent('pm-change', { bubbles: true })); }, value);
  const value = (page: Page, ref: string) => page.locator(`[data-ref="${ref}"]`).evaluate((el) => (el as HTMLElement & { value: string }).value);

  test('filters, search and "mine only" narrow the list; refresh shows the loading state', async () => {
    const page = await open('tickets', 1280);
    expect((await rows(page)).length).toBe(9);
    await set(page, 'status', 'Open');
    expect((await rows(page)).map((r) => r.id)).toEqual(['#1048', '#1047', '#1045', '#1043']);
    expect(await page.locator('[data-ref="summary"]').innerText()).toBe('4 of 9 tickets');
    await page.locator('[data-ref="mine"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    await page.locator('pm-empty-state [data-action="clear"]').click();
    expect((await rows(page)).length).toBe(9);
    const search = page.locator('[data-ref="filters"] input[part="search"]');
    await search.fill('okta');
    await search.press('Enter');
    expect((await rows(page)).map((r) => r.id)).toEqual(['#1045']);
    await page.locator('[data-ref="filters"] [part="clear"]').click();
    expect((await rows(page)).length).toBe(9);
    await page.locator('[data-action="refresh"]').first().click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    await done(page);
  });

  test('a ticket opens with its conversation; a reply is added and the fields change the ticket', async () => {
    const page = await open('tickets', 1280, '', 1000);
    await page.locator('[data-ref="table"] tbody tr').first().locator('td').nth(2).click();
    await page.locator('[data-ref="detail-subject"]').waitFor({ state: 'visible' });
    expect(await page.locator('[data-ref="detail-subject"]').innerText()).toBe('Charged twice for one invoice');
    expect(await page.locator('[data-ref="thread"] pm-chat-message').count()).toBe(3);
    await page.locator('[data-ref="composer"] textarea').fill('Refunded: you will see $1,240.00 back within five days.');
    await page.locator('[data-ref="composer"] textarea').press('Enter');
    expect(await page.locator('[data-ref="thread"] pm-chat-message').count()).toBe(4);
    expect(await page.locator('[data-ref="thread"] pm-chat-message').last().innerText()).toContain('Refunded');
    expect(await value(page, 'detail-status')).toBe('Pending');
    expect(await value(page, 'detail-assignee')).toBe('Ada Lovelace');
    expect((await rows(page))[0]).toMatchObject({ id: '#1048', status: 'Pending', assignee: 'Ada Lovelace' });
    await set(page, 'detail-priority', 'Low');
    expect((await rows(page))[0]!.priority).toBe('Low');
    await set(page, 'detail-status', 'Solved');
    expect((await rows(page))[0]!.status).toBe('Solved');
    await page.locator('[data-action="close-detail"]').click();
    expect(await page.locator('pm-app').evaluate((el) => el.hasAttribute('detail-open'))).toBe(false);
    await done(page);
  });

  test('selected tickets are assigned and closed from the bulk bar', async () => {
    const page = await open('tickets', 1280, '', 1000);
    const bulk = page.locator('[data-ref="bulk"]');
    expect(await bulk.evaluate((el) => (el as HTMLElement & { count: number }).count)).toBe(0);
    await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').first().check();
    await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').nth(1).check();
    expect(await bulk.evaluate((el) => (el as HTMLElement & { count: number }).count)).toBe(2);
    await page.locator('[data-action="assign-me"]').click();
    expect((await rows(page)).slice(0, 2).map((r) => r.assignee)).toEqual(['Ada Lovelace', 'Ada Lovelace']);
    expect(await bulk.evaluate((el) => (el as HTMLElement & { count: number }).count)).toBe(0);
    await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').nth(2).check();
    await page.locator('[data-action="close-selected"]').click();
    expect((await rows(page))[2]!.status).toBe('Closed');
    // The numbers above the list follow it: one pending ticket was closed, and an answer makes an open one wait.
    const numbers = () => page.locator('[data-stat]').evaluateAll((els) => els.slice(0, 2).map((el) => el.querySelector<HTMLElement & { value: string }>('pm-stat')!.value));
    expect(await numbers()).toEqual(['4', '1']);
    await page.locator('[data-ref="table"] tbody tr').first().locator('td').nth(2).click();
    await page.locator('[data-ref="composer"] textarea').fill('We are looking into it.');
    await page.locator('[data-ref="composer"] textarea').press('Enter');
    expect(await numbers()).toEqual(['3', '2']);
    await done(page);
  });

  test('a search that finds nothing keeps the picked tickets; the bulk bar waits until they are listed again', async () => {
    const page = await open('tickets', 1280, '', 1000);
    const count = () => page.locator('[data-ref="bulk"]').evaluate((el) => (el as HTMLElement & { count: number }).count);
    const search = async (words: string) => {
      await page.locator('[data-ref="filters"] input[type="search"]').fill(words);
      await page.locator('[data-ref="filters"] input[type="search"]').press('Enter');
      await updated(page);
    };
    await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').first().check();
    await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').nth(1).check();
    await search('nothing like this');
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('empty');
    expect(await count()).toBe(0);
    await search('');
    expect(await count()).toBe(2);
    expect(await page.locator('[data-ref="table"] tbody tr .pm-select-cell input').evaluateAll((boxes) => boxes.filter((box) => (box as HTMLInputElement).checked).length)).toBe(2);
    await done(page);
  });
});

describe('reports: every control works', () => {
  const read = (page: Page) => page.evaluate(() => {
    const q = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)!;
    type Chart = HTMLElement & { labels: string[]; values: number[]; series: { values: number[] }[] };
    return {
      revenue: q<HTMLElement & { value: string }>('[data-kpi="revenue"] pm-stat').value,
      bars: q<Chart>('[data-ref="combo"]').labels.length,
      gauge: q<Chart>('[data-ref="gauge"]').values[0],
      paid: q<Chart>('[data-ref="funnel"]').values[4],
      rows: q<Chart>('[data-ref="heat"]').series.length,
      summary: q('[data-ref="summary"]').textContent,
    };
  });

  test('the period switch recalculates every number and chart; export saves the period', async () => {
    const page = await open('reports', 1280, '', 1000);
    expect(await read(page)).toMatchObject({ revenue: '$48,210', bars: 5, gauge: 72, paid: 1284, rows: 7 });
    // Every new chart type draws: each has its screen-reader table.
    for (const ref of ['combo', 'gauge', 'funnel', 'heat', 'channels']) {
      expect(await page.locator(`[data-ref="${ref}"]`).evaluate((el) => el.shadowRoot!.querySelectorAll('table').length), ref).toBeGreaterThan(0);
    }
    await page.locator('[data-ref="period"] pm-segment[value="90d"]').click();
    expect(await page.locator('[data-ref="region"]').getAttribute('data-state')).toBe('loading');
    await page.waitForFunction(() => document.querySelector<HTMLElement>('[data-ref="region"]')!.dataset.state === 'ready');
    expect(await read(page)).toMatchObject({ revenue: '$133,200', bars: 6, gauge: 69, rows: 7, summary: 'Black Friday made the end of November the strongest weeks of the quarter.' });
    const [file] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="export"]').click()]);
    expect(file.suggestedFilename()).toBe('reports-90d.csv');
    await done(page);

    const empty = await open('reports', 1280, 'state=empty');
    await empty.locator('[data-action="longer"]').click();
    await empty.locator('[data-ref="region"][data-state="ready"]').waitFor();
    expect(await empty.evaluate(() => document.querySelector<HTMLElement & { value: string }>('[data-ref="period"]')!.value)).toBe('12m');
    expect((await read(empty)).gauge).toBe(91);
    await done(empty);
  });
});
// End of part C.

describe('a record opens with the keyboard alone', () => {
  /** The table cell with the focus as "row column", or '' when the focus is elsewhere. */
  const cell = (page: Page) => page.evaluate(() => {
    let at = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    return at instanceof HTMLElement && at.matches('tbody td[data-c]') ? `${at.parentElement?.dataset['key']} ${at.dataset['col'] ?? '-'}` : '';
  });
  /** From the top of the page to the first cell of the table, with nothing but Tab. */
  const tabToTable = async (page: Page) => {
    for (let i = 0; i < 100 && !await cell(page); i++) await page.keyboard.press('Tab');
    return cell(page);
  };

  // The column that names the row, where the open record shows it, and whether it opens beside the table on a wide screen.
  for (const [id, column, shows, pane] of [
    ['orders', 'id', '[data-ref="detail-title"]', true],
    ['tickets', 'subject', '[data-ref="detail-subject"]', true],
    ['audit-log', 'action', '[data-ref="detail-action"]', true],
    ['board', 'title', '[data-ref="detail-title"]', true],
    ['api-keys', 'name', '[data-ref="key-dialog"] [part="title"]', false],
    ['team', 'name', '[data-ref="member-name"]', false],
    ['billing', 'id', '[data-ref="invoice-id"]', false],
  ] as const) test(`${id}: Tab to the table, the arrows to a row, Enter opens it, Escape goes back`, async () => {
    for (const width of [1280, 390]) {
      const page = await open(id, width);
      if (id === 'board') await page.locator('[data-ref="view"] pm-segment[value="list"]').click();
      const first = await tabToTable(page);
      expect(first).not.toBe('');
      await page.keyboard.press('ArrowDown');
      const at = await cell(page);
      const record = page.locator(shows);
      const name = await page.locator(`pm-data-table tr[data-key="${at.split(' ')[0]}"] td[data-col="${column}"]`).innerText();
      expect(await record.isVisible()).toBe(false);
      await page.keyboard.press('Enter');
      await eventually(async () => expect(await record.innerText()).toContain(name));
      if (pane && width > 1000) {
        // Beside the table: the focus stays, and the next row opens in the same pane.
        expect(await cell(page)).toBe(at);
        expect(await press(page, 'ArrowUp', 'Enter')).toBe(first);
        const other = await page.locator(`pm-data-table tr[data-key="${first.split(' ')[0]}"] td[data-col="${column}"]`).innerText();
        await eventually(async () => expect(await record.innerText()).toContain(other));
      } else {
        // Over the page: it takes the focus, and gives it back to the same cell.
        await eventually(async () => expect(await cell(page)).toBe(''));
        await page.keyboard.press('Escape');
        await eventually(async () => { expect(await record.isVisible()).toBe(false); expect(await cell(page)).toBe(at); });
      }
      await done(page);
    }
  });

  async function press(page: Page, ...keys: string[]) {
    for (const key of keys) await page.keyboard.press(key);
    return cell(page);
  }

  test('files: Enter opens a folder in the same list, and the focus stays in the list', async () => {
    for (const width of [1280, 390]) {
      const page = await open('files', width, '', 1000);
      await page.locator('[data-ref="view"] pm-segment[value="list"]').click();
      await tabToTable(page);
      await page.keyboard.press('ArrowDown');
      expect(await page.locator('[data-ref="title"]').innerText()).toBe('All files');
      const before = await cell(page);
      await page.keyboard.press('Enter');
      expect(await page.locator('[data-ref="title"]').innerText()).toBe('Design');
      await updated(page);
      // Another list: the cell in the same place has the focus, so the arrows go on from there.
      const after = await cell(page);
      expect(after).not.toBe('');
      expect(after).not.toBe(before);
      expect(await press(page, 'ArrowUp')).not.toBe(after);
      await done(page);
    }
  });
});

describe('0.9 application templates', () => {
  test('no errors were logged by them either', () => { expect(errors).toEqual([]); });
});
