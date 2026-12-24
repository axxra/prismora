/**
 * What an app sets and what a visitor chooses, in a real browser: a section with parameters of its own draws as a page
 * with the same ones, on the section or on one element, and each name of a corner setting draws the same wherever it
 * stands. A visitor can go back to the device's mode and to the app's own, also with what an earlier release saved, and
 * a theme with one scheme says so. What is printed is read on white paper.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { contrastRatio, parseColor } from '../packages/elements/src/color';
import { STYLE_CONTROLS, buildThemeCss, noFlashScript } from '../packages/elements/src/theme';
import { RADIUS_ALIASES } from '../packages/elements/src/tokens';
import { INLINE_SCRIPTS, savedByController } from './fixtures/inline-scripts';
import { BROWSER, elementsDefined, eventually, launch, serve, settle, updated } from './serve';

setDefaultTimeout(60_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let still: BrowserContext;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Reduced motion: what is drawn is its final value at once.
  still = await browser.newContext({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light' });
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const CSS = '/packages/elements/css/dist';
interface PageOptions {
  /** The attributes the page's `<html>` was written with. */
  attrs?: string;
  /** What the app adds to its head: its inline script, its theme. */
  head?: string;
  /** What the visitor saved on an earlier visit, as it is in the storage. */
  saved?: string;
  context?: BrowserContext;
}
/** A page with every element and the whole stylesheet, whose body is `html`. */
async function open(html: string, { attrs = '', head = '', saved, context = still }: PageOptions = {}): Promise<Page> {
  const page = await context.newPage();
  const address = `http://localhost:${server.port}/theming.html`;
  await page.route('**/theming.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en" ${attrs}><head><meta charset="utf-8"><title>Theming</title><link rel="icon" href="data:,">
    <link rel="stylesheet" href="${CSS}/prismora.css">${head}<script type="module" src="/packages/elements/dist/prismora.standalone.js"></script></head><body>${html}</body></html>` }));
  await page.route('**/empty.html', (route) => route.fulfill({ contentType: 'text/html', body: '<title>Empty</title>' }));
  // The storage of an earlier visit, or none: the tests share one origin.
  await page.goto(address.replace('theming', 'empty'));
  await page.evaluate((saved) => { localStorage.clear(); if (saved) localStorage.setItem('pm-theme', saved); }, saved);
  await page.goto(address);
  await ready(page);
  return page;
}
async function ready(page: Page): Promise<void> {
  await page.waitForFunction(() => !!customElements.get('pm-button'));
  await elementsDefined(page);
  await updated(page);
}

/** One of everything a parameter shapes: headings, text, space, controls, a chip, a card, tabs. */
const SAMPLE = `<h2 class="pm-title">Orders</h2><div class="pm-prose"><p>Read <code>it</code></p></div><div class="pm-stack"><p>One</p><p>Two</p></div>
  <button class="pm-button">Save</button><input class="pm-input" aria-label="Name"><pm-button>Save</pm-button><pm-badge>New</pm-badge><pm-tag>Open</pm-tag><pm-switch label="On"></pm-switch>
  <pm-tabs label="Views"><pm-tab panel="a">One</pm-tab><pm-tab panel="b">Two</pm-tab><pm-tab-panel name="a">1</pm-tab-panel><pm-tab-panel name="b">2</pm-tab-panel></pm-tabs>
  <pm-card heading="Card"><pm-input label="Name" icon="search"></pm-input></pm-card>`;

type Drawn = { el: string; look: Record<string, string> }[];
/** The computed styles of everything in a box: its light tree and every shadow tree. */
const drawn = (page: Page, box: string): Promise<Drawn> => page.evaluate(async (box) => {
  const root = document.querySelector(box);
  if (!root) throw new Error(`No ${box}`);
  const all = (from: Element | ShadowRoot): Element[] => [...from.children].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : []), ...all(el)]);
  await Promise.all(all(root).map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
  for (let i = 0; i < 2; i++) await new Promise((done) => requestAnimationFrame(done));
  const names = [...getComputedStyle(root)].filter((name) => !name.startsWith('--'));
  return all(root).filter((el) => !/^(style|slot)$/.test(el.localName)).map((el) => {
    const style = getComputedStyle(el);
    return { el: `${el.localName}.${el.getAttribute('class') ?? ''}`, look: Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)])) };
  });
}, box);
/** What two boxes with the same content draw differently, the first few. */
const differences = (a: Drawn, b: Drawn): string[] => a.length === b.length
  ? a.flatMap(({ el, look }, i) => Object.keys(look).filter((name) => b[i]?.look[name] !== look[name]).map((name) => `${el} ${name}: ${look[name]} and ${b[i]?.look[name]}`)).slice(0, 6)
  : [`${a.length} and ${b.length} elements`];

describe('a section with parameters of its own', () => {
  test('draws as a page with the same ones, and nothing outside it changes', async () => {
    const page = await open(`<main id="page">${SAMPLE}</main><section id="section" data-tune>${SAMPLE}</section>`);
    try {
      const wrong: Record<string, string[]> = {};
      const plain = await drawn(page, '#page');
      expect(differences(plain, await drawn(page, '#section'))).toEqual([]);
      // Shadows and what a surface is made of are worked out where a surface is set (docs/surfaces).
      const settings = STYLE_CONTROLS.filter((c) => !['shadow', 'glass', 'gradient', 'neumorphic'].includes(c.group));
      expect(settings.length).toBeGreaterThan(15);
      for (const c of settings) {
        const value = `${c.default === c.max ? c.min : c.max}${c.unit}`;
        const set = (selector: string, value: string | null) => page.locator(selector).evaluate((el, [name, value]) => {
          if (value === null) (el as HTMLElement).style.removeProperty(name); else (el as HTMLElement).style.setProperty(name, value);
        }, [c.token, value] as const);
        await set('#section', value);
        const section = await drawn(page, '#section');
        const outside = differences(plain, await drawn(page, '#page'));
        await set('#section', null);
        await set('html', value);
        const whole = await drawn(page, '#page');
        await set('html', null);
        const found = [...differences(whole, section), ...outside.map((line) => `outside: ${line}`)];
        if (found.length) wrong[c.token] = found;
      }
      expect(wrong).toEqual({});
    } finally { await page.close(); }
  });

  test('one element with a parameter in its style draws as in a section that has it', async () => {
    const page = await open('<section id="section" data-tune></section><section id="own"></section>');
    try {
      // With one text size on both: a demo can stand in a heading, whose size is the section's.
      const style = 'font-size: 16px; --pm-radius: 3px; --pm-radius-control-ratio: 4; --pm-density: 1.35; --pm-type-base: 1.2; --pm-border-width: 2px; --pm-icon-base: 1.6rem';
      const result = await page.evaluate(async ({ demos, style }) => {
        const [section, own] = ['section', 'own'].map((id) => document.getElementById(id));
        if (!section || !own) throw new Error('No sections');
        section.setAttribute('style', style);
        const all = (from: Element | ShadowRoot): Element[] => [...from.children].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : []), ...all(el)]);
        const wrong: Record<string, string> = {};
        const names = ['border-radius', 'height', 'padding-left', 'padding-top', 'font-size', 'border-top-width', 'gap', 'stroke-width'];
        let compared = 0;
        for (const [tag, demo] of demos) {
          for (const box of [section, own]) box.innerHTML = demo;
          const [a, b] = [section, own].map((box) => box.querySelector(tag));
          if (!a || !b) { wrong[tag] = 'not in its demo'; continue; }
          for (const el of [a, b]) el.setAttribute('style', [el.getAttribute('style'), el === b ? style : 'font-size: 16px'].filter(Boolean).join('; '));
          for (let i = 0; i < 2; i++) await Promise.all([...all(section), ...all(own)].map((el) => (el as { updateComplete?: Promise<unknown> }).updateComplete));
          await new Promise((done) => requestAnimationFrame(done));
          if (b.getAttribute('data-tune') !== 'style') { wrong[tag] = 'no data-tune'; continue; }
          // What an element draws itself: its shadow tree. (A light one's children are compared by the section above.)
          const look = (host: Element) => (host.shadowRoot ? all(host.shadowRoot) : []).map((el) => { const s = getComputedStyle(el); return `${el.localName}.${el.getAttribute('class')}: ${names.map((name) => s.getPropertyValue(name)).join(' | ')}`; });
          const [one, two] = [look(a), look(b)];
          compared += one.length;
          const at = one.findIndex((line, i) => line !== two[i]);
          if (at >= 0) wrong[tag] = `${one[at]} <> ${two[at]}`;
          b.setAttribute('style', '');
          await (b as { updateComplete?: Promise<unknown> }).updateComplete;
        }
        return { wrong, compared };
      }, { style, demos: CATALOG.filter((e) => !e.childOf).map((e) => [e.tag, e.demo] as const) });
      expect(result.wrong).toEqual({});
      expect(result.compared).toBeGreaterThan(500);
    } finally { await page.close(); }
  });

  test('a name of a corner setting draws the same inside a section with another one', async () => {
    const names = Object.keys(RADIUS_ALIASES);
    const parts = '<button class="pm-button">Save</button><input class="pm-input" aria-label="Name"><div class="pm-card">Card</div><span class="pm-tag">Tag</span>';
    const page = await open(names.map((name) => `<div id="${name}" data-radius="${name}">${parts}</div>${names.map((inner) => `<div data-radius="${name}"><div id="${inner}-in-${name}" data-radius="${inner}">${parts}<pm-button radius="${inner}">Save</pm-button></div></div>`).join('')}`).join(''));
    try {
      const corners = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('div[id]')].map((box) => [box.id, [...box.querySelectorAll('.pm-button, .pm-input, .pm-card, .pm-tag')].map((el) => getComputedStyle(el).borderRadius).join(' ')])));
      for (const name of names) for (const outer of names) expect(corners[`${name}-in-${outer}`], `${name} in ${outer}`).toBe(corners[name]);
      expect(new Set(names.map((name) => corners[name])).size).toBe(names.length);
    } finally { await page.close(); }
  });
});

type Api = typeof import('../packages/elements/src/theme/browser');
type Controller = InstanceType<Api['ThemeController']>;
declare const theme: Controller;
/** Makes a controller for the page, as `theme`, and hands it to the elements of `selector`. */
const control = (page: Page, selector = ''): Promise<void> => page.evaluate(async (selector) => {
  const path = '/packages/elements/dist/theme/browser.js';
  const { ThemeController }: Api = await import(path);
  const made = new ThemeController();
  Object.assign(window, { theme: made });
  if (selector) for (const el of document.querySelectorAll(selector)) Object.assign(el, { controller: made });
}, selector);
/** What the page is drawn in, and what is saved for the next visit. */
const look = (page: Page) => page.evaluate(() => {
  const root = document.documentElement;
  return { mode: root.getAttribute('data-mode'), theme: root.getAttribute('data-theme'), dark: matchMedia('(prefers-color-scheme: dark)').matches ? 'device' : 'none', scheme: getComputedStyle(root).colorScheme, saved: JSON.parse(localStorage.getItem('pm-theme') ?? '{}') as Record<string, unknown> };
});
const inline = (script: string) => `<script>${script}</script>`;
const SWITCHES = '<pm-theme-switch id="three"></pm-theme-switch><pm-theme-switch id="two" variant="toggle"></pm-theme-switch>';

describe('the mode and the theme a visitor chooses', () => {
  for (const controlled of [false, true]) {
    const how = controlled ? 'with a controller' : 'on its own';

    test(`"System" follows the device on a page written with a mode, now and on the next visit (a switch ${how})`, async () => {
      const page = await open(SWITCHES, { attrs: 'data-mode="dark"', head: inline(noFlashScript) });
      const checked = () => page.locator('#three input:checked').getAttribute('value');
      try {
        if (controlled) await control(page, 'pm-theme-switch');
        await updated(page);
        expect(await checked()).toBe('dark');
        await page.locator('#three input[value="system"]').click({ force: true });
        await updated(page);
        expect(await look(page)).toMatchObject({ mode: null, scheme: 'light dark', saved: { mode: 'system' } });
        expect(await checked()).toBe('system');
        // The next visit: before anything of the package has run, and after.
        await page.reload();
        expect((await look(page)).mode).toBeNull();
        await ready(page);
        if (controlled) await control(page, 'pm-theme-switch');
        await updated(page);
        expect(await checked()).toBe('system');
        expect((await look(page)).mode).toBeNull();
        if (!controlled) return;
        expect(await page.evaluate(() => [theme.state.mode, theme.resolvedMode])).toEqual(['system', 'light']);
        // Let go of: the page's own mode is back.
        await page.evaluate(() => theme.reset());
        expect(await look(page)).toMatchObject({ mode: 'dark', saved: {} });
        expect(await page.evaluate(() => [theme.state.mode, theme.resolvedMode])).toEqual(['dark', 'dark']);
        await page.evaluate(() => theme.set({ mode: 'light' }));
        await page.evaluate(() => theme.set({ mode: null }));
        expect(await look(page)).toMatchObject({ mode: 'dark', saved: {} });
      } finally { await page.close(); }
    });

    test(`a theme with one scheme turns the switch off, which says why (${how})`, async () => {
      const css = buildThemeCss({ seed: '#7c5cff', themes: { midnight: { seed: '#8b5cf6', scheme: 'dark' }, paper: { scheme: 'light' }, ocean: { seed: '#0ea5e9' } } });
      // The second time as a file that an older release wrote.
      for (const sheet of [css, css.replaceAll(/ --pm-scheme: \w+;/g, '')]) {
        const page = await open(`${SWITCHES}<pm-theme-settings themes="midnight, paper, ocean"></pm-theme-settings>`, { head: `<style>${sheet}</style>` });
        const shown = async () => {
          await updated(page);
          return page.evaluate(() => {
            const [three, two, panel] = ['#three', '#two', 'pm-theme-settings'].map((selector) => document.querySelector(selector)?.shadowRoot);
            const button = two?.querySelector('button');
            const modes = (root: ShadowRoot | null | undefined) => ({
              checked: root?.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value,
              off: [...root?.querySelectorAll<HTMLInputElement>('input[name="mode"]') ?? []].every((input) => input.disabled),
              why: root?.querySelector('[role="radiogroup"]')?.getAttribute('aria-description') ?? null,
            });
            return { toggle: button?.getAttribute('aria-label'), off: button?.disabled, three: modes(three), panel: modes(panel) };
          });
        };
        const choose = (name: string) => page.locator('pm-theme-settings select').first().selectOption(name);
        try {
          if (controlled) await control(page, 'pm-theme-switch, pm-theme-settings');
          const open = { toggle: 'Switch to dark mode', off: false, three: { checked: 'system', off: false, why: null }, panel: { checked: 'system', off: false, why: null } };
          expect(await shown()).toEqual(open);
          await choose('midnight');
          const dark = { checked: 'dark', off: true, why: 'This theme is always dark' };
          await eventually(async () => expect(await shown()).toEqual({ toggle: 'This theme is always dark', off: true, three: dark, panel: dark }));
          if (controlled) expect(await page.evaluate(() => [theme.resolvedMode, theme.fixedMode, theme.state.mode])).toEqual(['dark', 'dark', 'system']);
          await choose('paper');
          const light = { checked: 'light', off: true, why: 'This theme is always light' };
          await eventually(async () => expect(await shown()).toEqual({ toggle: 'This theme is always light', off: true, three: light, panel: light }));
          await choose('ocean');
          await eventually(async () => expect(await shown()).toEqual(open));
          if (controlled) expect(await page.evaluate(() => [theme.resolvedMode, theme.fixedMode])).toEqual(['light', null]);
        } finally { await page.close(); }
      }
    });
  }

  test('what an earlier release saved is no trap: System and the default theme can be chosen again', async () => {
    for (const [version, script] of Object.entries(INLINE_SCRIPTS)) {
      const page = await open(SWITCHES, { head: inline(script), saved: savedByController({ mode: 'dark', theme: 'ocean' }) });
      try {
        await control(page, 'pm-theme-switch');
        expect(await look(page), version).toMatchObject({ mode: 'dark', theme: 'ocean' });
        await page.locator('#three input[value="system"]').click({ force: true });
        await updated(page);
        expect(await look(page), version).toMatchObject({ mode: null, theme: 'ocean' });
        await page.evaluate(() => theme.set({ theme: null }));
        expect(await look(page), version).toMatchObject({ mode: null, theme: null, saved: { mode: 'system' } });
        await page.evaluate(async () => { await theme.set({ mode: 'dark', theme: 'ocean' }); await theme.reset(); });
        expect(await look(page), version).toMatchObject({ mode: null, theme: null, saved: {} });
      } finally { await page.close(); }
    }
  });

  test('the mode that an earlier controller wrote down without a choice changes no page', async () => {
    for (const script of [noFlashScript, ...Object.values(INLINE_SCRIPTS)]) {
      const page = await open(SWITCHES, { attrs: 'data-mode="dark" data-theme="ocean"', head: inline(script), saved: savedByController({ surface: 'glass' }) });
      try {
        expect(await look(page)).toMatchObject({ mode: 'dark', theme: 'ocean' });
        await control(page, 'pm-theme-switch');
        expect(await look(page)).toMatchObject({ mode: 'dark', theme: 'ocean' });
        expect(await page.evaluate(() => theme.state.mode)).toBe('dark');
        // Another choice does not turn it into one.
        await page.evaluate(() => theme.set({ surface: 'outline' }));
        expect(await look(page)).toMatchObject({ mode: 'dark', saved: { surface: 'outline' } });
        expect((await look(page)).saved).not.toHaveProperty('mode');
      } finally { await page.close(); }
    }
  });

  test('the settings go back to the app\'s own theme and its inline values', async () => {
    const css = buildThemeCss({ seed: '#7c5cff', themes: { ocean: { seed: '#0ea5e9' }, forest: { seed: '#16a34a' } } });
    const page = await open('<pm-theme-settings themes="ocean, forest"></pm-theme-settings>', { attrs: 'data-theme="ocean" data-surface="outline" style="--pm-radius: 2px"', head: `<style>${css}</style>` });
    const picked = () => page.locator('pm-theme-settings select').evaluateAll((all) => all.slice(0, 2).map((el) => (el as HTMLSelectElement).value));
    const root = () => page.evaluate(() => ['data-theme', 'data-surface', 'style'].map((name) => document.documentElement.getAttribute(name)));
    try {
      expect(await picked()).toEqual(['', '']);
      await page.locator('pm-theme-settings select').first().selectOption('forest');
      await page.locator('pm-theme-settings select').nth(1).selectOption('glass');
      await page.locator('pm-theme-settings input[type="range"]').first().press('ArrowRight');
      await updated(page);
      expect(await picked()).toEqual(['forest', 'glass']);
      expect(await root()).toEqual(['forest', 'glass', '--pm-radius: 3px;']);
      await page.locator('pm-theme-settings .reset').click();
      await updated(page);
      expect(await picked()).toEqual(['', '']);
      expect(await root()).toEqual(['ocean', 'outline', '--pm-radius: 2px;']);
      expect((await look(page)).saved).toEqual({});
    } finally { await page.close(); }
  });

  for (const controlled of [false, true]) test(`the sliders of the settings start where the app's theme puts them (${controlled ? 'with a controller' : 'on its own'})`, async () => {
    const css = buildThemeCss({ seed: '#7c5cff', radius: { base: 16 }, space: { density: 1.2 }, themes: { square: { radius: { base: 0 } } } });
    const page = await open('<pm-theme-settings themes="square"></pm-theme-settings>', { head: `<style>${css}</style>` });
    const panel = page.locator('pm-theme-settings');
    const sliders = () => panel.evaluate((el) => [...el.shadowRoot?.querySelectorAll<HTMLInputElement>('input[type="range"]') ?? []].map((input) => `${input.value} ${input.closest('.pm-field')?.querySelector('output')?.textContent}`));
    const corners = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--pm-radius').trim());
    try {
      if (controlled) await control(page, 'pm-theme-settings');
      await updated(page);
      expect(await sliders()).toEqual(['16 16 px', '1.2 1.2×']);
      await panel.locator('input[type="range"]').first().press('ArrowRight');
      await updated(page);
      expect([await corners(), ...await sliders()]).toEqual(['17px', '17 17 px', '1.2 1.2×']);
      await panel.locator('.reset').click();
      await eventually(async () => expect([await corners(), ...await sliders()]).toEqual(['16px', '16 16 px', '1.2 1.2×']));
      // Another theme has corners of its own.
      await panel.locator('select').first().selectOption('square');
      await eventually(async () => expect([await corners(), ...await sliders()]).toEqual(['0px', '0 0 px', '1.2 1.2×']));
    } finally { await page.close(); }
  });

  test('a change of colours starts no fade in any part of any element', async () => {
    const context = await browser.newContext({ viewport: { width: 1100, height: 900 }, colorScheme: 'light' });
    const page = await open(`${SWITCHES}<section data-surface="outline"><pm-button variant="outline">Save</pm-button><pm-input label="Name"></pm-input><pm-checkbox label="Tick"></pm-checkbox><pm-badge>New</pm-badge></section><pm-card heading="Card">Text</pm-card><button class="pm-button">Plain</button><p class="own">A mark of the app</p>`, { context, head: '<style>.own::before { content: ""; border: 4px solid var(--pm-color-fg); transition: border-color 1s; }</style>' });
    /**
     * Changes the mode, and counts what fades in a colour a frame later: in the page and in every shadow tree but those
     * of the switches, whose chosen segment moves.
     */
    const fading = (how: 'switch' | 'controller') => page.evaluate(async (how) => {
      const roots: (Document | ShadowRoot)[] = [document, ...[...document.querySelectorAll(':not(pm-theme-switch)')].flatMap((el) => el.shadowRoot ?? [])];
      const control = document.querySelector('#two')?.shadowRoot?.querySelector('button');
      const before = document.documentElement.getAttribute('data-mode');
      if (how === 'switch') control?.click(); else await theme.set({ mode: before === 'dark' ? 'light' : 'dark', transition: 'none' });
      await new Promise((done) => requestAnimationFrame(done));
      const running = roots.flatMap((root) => root.getAnimations()).filter((one): one is CSSTransition => one instanceof CSSTransition && /color|shadow|outline|fill|stroke/.test(one.transitionProperty));
      return { changed: document.documentElement.getAttribute('data-mode') !== before, held: document.documentElement.hasAttribute('data-pm-recolour'), running: running.length };
    }, how);
    try {
      expect(await fading('switch')).toEqual({ changed: true, held: false, running: 0 });
      await control(page);
      expect(await fading('controller')).toEqual({ changed: true, held: false, running: 0 });
    } finally { await context.close(); }
  });
});

/** The colour of every text, or of every filled shape, in a PDF as the browser wrote it: the last fill colour before it, in each content stream. */
function inkOf(what: 'text' | 'shapes', pdf: Buffer): string[] {
  const raw = pdf.toString('latin1');
  const found = new Set<string>();
  for (const { index, 0: head } of raw.matchAll(/<<(?:[^>]|>(?!>))*\/FlateDecode(?:[^>]|>(?!>))*>>\s*stream\r?\n/g)) {
    if (/\/Image|\/Length1/.test(head)) continue;
    const from = index + head.length;
    const content = inflateSync(pdf.subarray(from, raw.indexOf('endstream', from))).toString('latin1');
    const outer: string[] = [];
    let fill = '0 0 0';
    // Strings are read as a whole: their letters are no operators. q and Q keep and restore the colour.
    for (const { 1: rgb, 2: does } of content.matchAll(/\((?:[^()\\]|\\.)*\)|<[\dA-Fa-f]*>|([\d.]+ [\d.]+ [\d.]+) rg\b|\b(q|Q|Tj|TJ|f)\b/g)) {
      if (rgb) fill = rgb;
      else if (does === 'q') outer.push(fill);
      else if (does === 'Q') fill = outer.pop() ?? fill;
      else if (does && (does === 'f') === (what === 'shapes')) found.add(fill);
    }
  }
  return [...found].map((ink) => `rgb(${ink.split(' ').map((part) => Math.round(Number(part) * 255)).join(' ')})`);
}
/** A colour property of every element a selector finds, as the browser paints it. */
const painted = (page: Page, selector: string, property = 'color'): Promise<string[]> => page.evaluate(([selector, property]) => [...document.querySelectorAll(selector)].map((el) => {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d');
  if (!canvas) throw new Error('no canvas');
  canvas.fillStyle = getComputedStyle(el).getPropertyValue(property);
  canvas.fillRect(0, 0, 1, 1);
  return `rgb(${[...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).join(' ')})`;
}), [selector, property] as const);
const WHITE = parseColor('#fff');
const pale = (inks: string[]) => inks.filter((ink) => contrastRatio(parseColor(ink), WHITE) < 4.5);

const APP = buildThemeCss({ seed: '#7c5cff', themes: { midnight: { seed: '#8b5cf6', scheme: 'dark' }, ocean: { seed: '#0ea5e9' }, lemon: { seed: '#facc15' } } });
/** The stylesheet of the package, or for a named theme the app's own theme as well. */
const styled = (attrs: string): PageOptions => ({ attrs, ...(attrs.includes('data-theme') && { head: `<style>${APP}</style>` }) });

describe('on paper', () => {
  const TEXT = `<h1>Invoice</h1><p>Text with a <a href="#x">link</a> and <span class="pm-muted">muted words</span>.</p><p class="pm-gradient-text">Drawn by a gradient</p>
    <pm-card heading="Total" description="Due in 14 days">1,240.00 <pm-badge tone="success">Paid</pm-badge></pm-card><pm-alert tone="danger" heading="Reminder">The second one</pm-alert><pm-button variant="outline">Pay</pm-button>`;
  // Without its backgrounds, as every browser prints unless the person asks for them. Only Chrome makes a PDF.
  test.skipIf(BROWSER !== 'chromium')('every text is dark enough for white paper, whatever the screen shows', async () => {
    // With motion: a colour that fades from the screen's to the paper's would be printed on its way.
    const context = await browser.newContext({ colorScheme: 'light' });
    for (const attrs of ['data-mode="light"', 'data-mode="dark"', 'data-mode="dark" data-surface="glass"', 'data-mode="dark" data-surface="neumorphic"', 'data-theme="midnight"']) {
      const page = await open(TEXT, { ...styled(attrs), context });
      try {
        const inks = inkOf('text', await page.pdf({ printBackground: false }));
        // The text, the link, the muted words and the badge at least.
        expect(inks.length, attrs).toBeGreaterThan(3);
        expect(pale(inks), attrs).toEqual([]);
      } finally { await page.close(); }
    }
    await context.close();
  });

  test.skipIf(BROWSER !== 'chromium')('what only a colour says is printed without the backgrounds too: the key of a chart, how far a bar goes, who is there', async () => {
    const page = await open(`<pm-chart type="donut" label="Visits" labels='["Web","Shop"]' values="[3,2]"></pm-chart>
      <pm-meter label="Disk" value="60"></pm-meter><pm-progress label="Upload" value="60"></pm-progress><pm-avatar name="Ada Lovelace" status="online"></pm-avatar>`);
    try {
      await page.emulateMedia({ media: 'print' });
      await updated(page);
      const colours = await page.locator('.pm-chart-swatch, .pm-meter-track, .pm-meter-fill, .pm-progress, .pm-avatar-status').evaluateAll((parts) => parts.map((part) => {
        const canvas = new OffscreenCanvas(1, 1).getContext('2d')!;
        canvas.fillStyle = getComputedStyle(part).backgroundColor;
        canvas.fillRect(0, 0, 1, 1);
        return [part.className, ...canvas.getImageData(0, 0, 1, 1).data.slice(0, 3)] as [string, number, number, number];
      }));
      expect(colours).toHaveLength(6);
      // The chart's own shapes have the colours of its key.
      await page.locator('pm-chart svg').evaluateAll((all) => { for (const svg of all) svg.setAttribute('style', 'display: none'); });
      const shapes = inkOf('shapes', await page.pdf({ printBackground: false })).map((ink) => (/\d+ \d+ \d+/.exec(ink)?.[0] ?? '').split(' ').map(Number));
      const missing = colours.filter(([, ...colour]) => !shapes.some((shape) => colour.every((part, i) => Math.abs(part - (shape[i] ?? 999)) < 3)));
      expect(missing.map(([name]) => name)).toEqual([]);
    } finally { await page.close(); }
  });

  test('a mode and a dark theme count on the screen only, on the page and on a part of it', async () => {
    const part = (attrs: string) => `<section ${attrs}><p>Text</p><a href="#x">Link</a></section>`;
    for (const attrs of ['data-mode="dark"', 'data-theme="midnight"', 'data-theme="ocean" data-mode="dark"', '']) {
      const page = await open([part(''), part('data-mode="dark"'), part('data-theme="midnight" data-mode="dark"'), part('data-surface="glass" data-mode="dark"')].join(''), styled(attrs));
      /** Which texts are too pale for white paper: the page's own, then those of each part. */
      const paleParts = async () => {
        const inks = await painted(page, 'section > *');
        return [0, 2, 4, 6].map((from) => pale(inks.slice(from, from + 2)).length);
      };
      try {
        const screen = await paleParts();
        expect(screen, attrs).toEqual([attrs ? 2 : 0, 2, 2, 2]);
        // (A link's colour fades to the new one, here as on the screen.)
        await page.emulateMedia({ media: 'print' });
        await eventually(async () => expect(await paleParts(), attrs).toEqual([0, 0, 0, 0]));
        await page.emulateMedia({ media: null });
        await eventually(async () => expect(await paleParts(), attrs).toEqual(screen));
      } finally { await page.close(); }
    }
  });
});

describe('more contrast, asked for in the system', () => {
  const PARTS = `<a href="#x">Link</a><span class="pm-muted">Muted</span><span class="pm-text-danger">Wrong</span><span class="pm-text-success">Saved</span>
    <input class="pm-input" aria-label="Name"><input class="pm-checkbox" type="checkbox" aria-label="Tick" checked>`;
  const themes = ['', 'data-mode="dark"', 'data-theme="ocean"', 'data-theme="lemon"', 'data-theme="lemon" data-mode="dark"', 'data-surface="neumorphic"'];

  test('muted text, links and tones reach 7:1, lines and the ring 4.5:1, in every theme', async () => {
    for (const attrs of themes) {
      const page = await open(`<main>${PARTS}</main><section data-surface="glass">${PARTS}</section>`, styled(attrs));
      const contrast = async () => {
        await settle(page);
        const [ground = '#fff'] = await painted(page, 'html', 'background-color');
        const against = (all: string[]) => all.map((colour) => contrastRatio(parseColor(colour), parseColor(ground)));
        const lines = [...await painted(page, 'input', 'border-top-color'), ...await painted(page, 'main .pm-input', 'outline-color')];
        return { text: against(await painted(page, 'a, span')), lines: against(lines) };
      };
      try {
        await page.locator('main .pm-input').focus();
        const usual = await contrast();
        await page.emulateMedia({ contrast: 'more' });
        const more = await contrast();
        for (const [kind, least] of [['text', 7], ['lines', 4.5]] as const) {
          expect(more[kind].length, attrs).toBeGreaterThan(4);
          for (const [i, ratio] of more[kind].entries()) expect(ratio, `${attrs} ${kind} ${i}`).toBeGreaterThan(Math.max(least, usual[kind][i] ?? 21));
        }
      } finally { await page.close(); }
    }
  });
});
