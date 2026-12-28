/**
 * Shadows follow the theme: they have the corners of the theme's roundness, they are not cut off in a straight line by a
 * box that scrolls or clips, and they change with the theme's shadow settings. Read from every element's demo, with what
 * opens open, at rest, under the mouse and pressed, with a card, a button and a tag in everything that holds content, and
 * from the pages of the docs site.
 */
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { SITE_BUILD } from '../tools/browser';
import { addLooks, DEMOS, distance, openLooks, picture } from './looks';
import { launch, serve, settle } from './serve';

const server = serve(join(import.meta.dir, '..'));
const site = serve(SITE_BUILD);
let browser: Browser;
// One for each test: a page has every element, each with sheets rebuilt for the state, and a few of them are more than
// Firefox and WebKit have memory for.
beforeEach(async () => { browser = await launch(); }, 60_000);
afterEach(async () => { await browser?.close(); }, 60_000);
afterAll(async () => { await Promise.all([server.stop(true), site.stop(true)]); });

const CARD = '<pm-card interactive heading="Card">Text</pm-card>';
const ROW = `${CARD}<pm-button>Button</pm-button><pm-tag>Tag</pm-tag>`;
const COLUMN = `<div style="display:grid;gap:8px;justify-items:start"><div style="justify-self:stretch">${CARD}</div><pm-button>Button</pm-button><pm-tag>Tag</pm-tag></div>`;
/** What holds content of an app and draws no box around it, so what is at its edge has its shadow outside. */
const HOLDERS: Record<string, string> = {
  'a scroll area': `<pm-scroll-area label="a" style="--pm-scroll-height:260px">${COLUMN}</pm-scroll-area>`,
  'a scroll area with shadows': `<pm-scroll-area label="a" edges="shadow" style="--pm-scroll-height:260px">${COLUMN}</pm-scroll-area>`,
  'a row that swipes': `<pm-scroll-area label="a" orientation="horizontal"><div style="display:flex;gap:16px;inline-size:max-content">${ROW.repeat(4)}</div></pm-scroll-area>`,
  'a preview': `<pm-collapsible label="More" preview-size="12rem">${COLUMN}</pm-collapsible>`,
  'a carousel': `<pm-carousel label="c" per-view="2">${CARD.repeat(4)}</pm-carousel>`,
  'a narrow carousel': `<pm-carousel label="c" per-view="1" gap="12px">${CARD.repeat(4)}</pm-carousel>`,
  'a marquee': `<pm-marquee label="m">${'<pm-tag>Tag</pm-tag><pm-button>Button</pm-button>'.repeat(3)}</pm-marquee>`,
  'a plain toolbar': `<div class="pm-toolbar" data-plain>${'<button class="pm-button">Button</button>'.repeat(12)}</div>`,
  'a pane': `<div class="pm-pane" style="block-size:300px"><div class="pm-pane-body">${COLUMN}</div></div>`,
  'a lane': `<div class="pm-scroll-x">${`<div class="pm-card">Card</div>`.repeat(5)}</div>`,
  'open sections': `<pm-accordion><pm-accordion-item heading="One" open>${COLUMN}</pm-accordion-item></pm-accordion><pm-collapsible label="More" open>${COLUMN}</pm-collapsible>`,
  'a disclosure in another': '<details class="pm-details" open><summary>Around</summary><details class="pm-details"><summary>In it</summary>Text</details><details class="pm-details" open><summary>In it</summary>Text</details></details>',
  'a tab panel': `<pm-tabs label="t"><pm-tab>One</pm-tab><pm-tab-panel>${COLUMN}</pm-tab-panel></pm-tabs>`,
  'a tree': '<pm-tree label="t"><pm-tree-item><span slot="label">File <pm-badge>new</pm-badge></span></pm-tree-item></pm-tree>',
  'the ends of a field': '<pm-input label="Search"><pm-button slot="start" size="xs">All</pm-button><pm-button slot="end" size="xs">Go</pm-button></pm-input><pm-input label="Labels"><pm-tag slot="start">new</pm-tag><pm-badge slot="end">3</pm-badge></pm-input>',
  'a nav in one row': '<pm-nav layout="top" label="n"><pm-nav-item href="#a">One</pm-nav-item><pm-nav-item href="#b">Two</pm-nav-item></pm-nav><nav class="pm-nav" data-top><div class="pm-nav-list" role="list"><div class="pm-nav-item" role="listitem"><a class="pm-nav-link" data-top href="#c"><span class="pm-nav-label">Three</span></a></div></div></nav>',
  'a filter bar': '<pm-filter-bar><pm-segmented label="s"><pm-segment value="a">One</pm-segment><pm-segment value="b">Two</pm-segment></pm-segmented><pm-tabs label="t"><pm-tab>One</pm-tab><pm-tab>Two</pm-tab></pm-tabs></pm-filter-bar>',
  'a dialog': `<pm-dialog heading="Dialog" open>${COLUMN}<pm-button slot="footer">Ok</pm-button></pm-dialog>`,
};
const HELD = Object.entries(HOLDERS).map(([name, html]) => `<section data-demo="${name}" style="padding:48px;inline-size:480px">${html}</section>`).join('');

/** What opens over the page, open. */
const OPEN = `<section data-demo="open"><button id="at" class="pm-button">At</button><pm-menu open><pm-button slot="trigger">Menu</pm-button><pm-menu-item>One</pm-menu-item><pm-menu-item>Two</pm-menu-item></pm-menu>
  <pm-popover open><pm-button slot="trigger">Popover</pm-button>Text</pm-popover><pm-drawer open heading="Drawer">Text</pm-drawer></section>`;

const STATES = [['', 'at rest'], [':hover', 'under the mouse'], [':active', 'pressed']] as const;
const SURFACES = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] as const;

interface Layer { inset: boolean; x: number; y: number; blur: number; spread: number }
interface Shadowed { el: Element; name: string; /** In px; Infinity for one that depends on the size of the box. */ corners: number[]; width: number; height: number; layers: Layer[]; raw: string }
declare global { interface Window { shadows(): Shadowed[]; cuts(): string[] } }

/** `state` as if it were always so: the rules of every sheet with it in their selector apply without it. */
function install(state: string): void {
  const { looks } = window;
  if (state) {
    const always = new Map<CSSStyleSheet, CSSStyleSheet>();
    const change = (sheet: CSSStyleSheet) => {
      let changed = always.get(sheet);
      if (!changed) {
        always.set(sheet, (changed = new CSSStyleSheet()));
        // WebKit writes a round `border-radius` and `corner-shape` as `corner`, which it does not read.
        changed.replaceSync([...sheet.cssRules].map((rule) => rule.cssText).join('\n').replace(/(?<![\w-])corner: ([^;]+);/g, 'border-radius: $1; corner-shape: round;').replace(new RegExp(`${state}(?![a-z-])`, 'g'), ':not(#none)'));
      }
      return changed;
    };
    for (const root of [document, ...looks.all().flatMap((el) => el.shadowRoot ?? [])]) root.adoptedStyleSheets = [...root.styleSheets, ...root.adoptedStyleSheets].map(change);
  }
  const read = (shadow: string): Layer[] => (shadow === 'none' ? [] : shadow.split(/,(?![^(]*\))/)).flatMap((text) => {
    const colour = /(?:rgba?|oklab|oklch|lab|lch|color)\([^)]*\)/.exec(text)?.[0] ?? 'black';
    const [x = 0, y = 0, blur = 0, spread = 0] = (text.replace(colour, '').match(/-?[\d.e-]+px/g) ?? []).map(parseFloat);
    return looks.rgba(colour).endsWith(' 0') || (!x && !y && !blur && !spread) ? [] : [{ inset: text.includes('inset'), x, y, blur, spread }];
  });
  window.shadows = () => looks.inside(document.body).flatMap((el) => [undefined, '::before', '::after'].flatMap((pseudo) => {
    const s = getComputedStyle(el, pseudo);
    if ((pseudo && (s.content === 'none' || s.content === 'normal')) || s.opacity === '0') return [];
    const layers = read(s.boxShadow);
    const [width, height] = [parseFloat(s.width), parseFloat(s.height)];
    if (!layers.length || !(width >= 5 && height >= 5)) return [];
    const corners = (['top-left', 'top-right', 'bottom-right', 'bottom-left'] as const).map((c) => s.getPropertyValue(`border-${c}-radius`)).map((v) => (v.includes('(') ? Infinity : parseFloat(v))); // an expression with a share of the box stays one
    return [{ el, name: looks.name(el, pseudo), corners, width, height, layers, raw: s.boxShadow }];
  }));
  window.cuts = () => window.shadows().flatMap(({ el, name, layers }) => {
    const soft = layers.filter((l) => !l.inset && l.blur);
    // Where a shadow is still seen: its last part is too faint for that.
    const reach = (x: 'x' | 'y', way: 1 | -1) => Math.max(0, ...soft.map((l) => 0.6 * l.blur + l.spread + way * l[x]));
    const need = { left: reach('x', -1), right: reach('x', 1), top: reach('y', -1), bottom: reach('y', 1) };
    const box = el.getBoundingClientRect();
    // The first box that ends what is in it, across and down, says it: the shadow is not seen past that one's edge.
    let [seenAcross, seenDown, inHeading] = [true, true, false];
    for (let by = looks.up(el); by && by !== document.body; by = looks.up(by)) {
      // What a <details> folds away has a box of its own under the heading, which only its style shows.
      inHeading ||= by.matches('summary');
      const fold = by instanceof HTMLDetailsElement && by.open && !inHeading ? getComputedStyle(by, '::details-content') : undefined;
      const heading = by.querySelector(':scope > summary')?.getBoundingClientRect();
      if (fold && fold.overflowY !== 'visible' && heading && seenDown && need.top >= 3 && box.top - heading.bottom < need.top * 0.75) return [`${name} by the fold of ${looks.name(by)}: top ${(box.top - heading.bottom).toFixed()} of ${need.top.toFixed()}`];
      const s = getComputedStyle(by);
      const paint = s.contentVisibility !== 'visible' || /paint|content|strict/.test(s.contain);
      const [across, down] = [seenAcross && (paint || s.overflowX !== 'visible'), seenDown && (paint || s.overflowY !== 'visible')];
      if (s.display === 'contents' || (!across && !down)) continue;
      const edge = by.getBoundingClientRect();
      // What stands at the edge now may only be on its way: the room it has is the most that scrolling gives it.
      const [x, y] = [/auto|scroll/.test(s.overflowX), /auto|scroll/.test(s.overflowY)];
      const room = {
        left: box.left - edge.left + (x ? by.scrollLeft : 0), right: edge.right - box.right + (x ? by.scrollWidth - by.clientWidth - by.scrollLeft : 0),
        top: box.top - edge.top + (y ? by.scrollTop : 0), bottom: edge.bottom - box.bottom + (y ? by.scrollHeight - by.clientHeight - by.scrollTop : 0),
      };
      const cut = (['left', 'right', 'top', 'bottom'] as const).filter((side) => (side === 'left' || side === 'right' ? across : down) && need[side] >= 3 && room[side] > -1 && room[side] < need[side] * 0.75);
      if (cut.length) return [`${name} by ${looks.name(by)}: ${cut.map((side) => `${side} ${room[side].toFixed()} of ${need[side].toFixed()}`).join(', ')}`];
      if (across) seenAcross = false;
      if (down) seenDown = false;
    }
    return [];
  });
}

async function open(html: string, state = ''): Promise<Page> {
  const { page } = await openLooks(browser, server.port, html);
  await page.evaluate(install, state);
  return page;
}
/** The page in one look after the other, as when a person tries them: what is found in each, with its name. */
async function inEach(page: Page, find: () => string[]): Promise<string[]> {
  const found: string[] = [];
  for (const surface of SURFACES) {
    await page.evaluate((surface) => { document.documentElement.dataset['surface'] = surface; }, surface);
    await settle(page); // a shadow moves to its new size
    found.push(...(await page.evaluate(find)).map((f) => `${surface}: ${f}`));
  }
  return found;
}

describe('shadows follow the theme', () => {
  for (const [state, called] of STATES)
    test(`${called}, what casts a shadow has the corners of the theme`, async () => {
      const page = await open(DEMOS + OPEN, state);
      const wrong = await inEach(page, () => {
        const set = (radius: string) => { document.documentElement.style.setProperty('--pm-radius', radius); return window.shadows(); };
        const wrong = new Set<string>();
        for (const { el, name, corners, layers, raw } of set('16px')) {
          // A bar or panel of an app goes from edge to edge; the cells of a table that stay in view, and the buttons in the
          // middle of a joined group, stand side by side.
          if (el.matches('.pm-app-bar, .pm-app-side, .pm-app-detail, th, td, .pm-drawer') || name.startsWith('pm-button-group')) continue;
          // A row between two lines is pressed in from line to line.
          if (el.matches('.pm-list-item') && layers.every((l) => l.inset)) continue;
          if (layers.some((l) => l.blur) && corners.every((c) => !c)) wrong.add(`square: ${name}: ${raw}`);
        }
        for (const { name, corners, width, height, layers } of set('0px'))
          if (layers.some((l) => l.blur) && corners.some((c) => c && c !== Infinity && c < Math.min(width, height) / 2 - 0.5)) wrong.add(`round with no radius: ${name}: ${corners}`);
        return [...wrong];
      });
      expect(wrong).toEqual([]);
      // The state is there (the last look is the neumorphic one): a row of a menu rises under the mouse and goes in when pressed.
      const menu = await page.evaluate(() => window.shadows().filter(({ el }) => el.matches('[role="menuitem"]')).map(({ layers }) => (layers.every((l) => l.inset) ? 'in' : 'up')));
      expect([...new Set(menu)]).toEqual(state ? [state === ':active' ? 'in' : 'up'] : []);
    }, 60_000);

  // A raised piece in a track stays inside the track; a frame ends what is in it at its own corners; the content of a
  // marquee runs out at its ends.
  const meant = / by .*(?:\.pm-segmented|\.pm-tablist|\.pm-app|pm-app-bar|\.pm-splitter-pane|pm-code|\.pm-marquee-view)/;
  for (const [state, called] of STATES) {
    for (const [what, html] of [['of an element', DEMOS + OPEN], ['of what an app puts in one', HELD]] as const)
      test(`${called}, no box that scrolls or clips cuts off the shadow ${what}`, async () => {
        const wrong = await inEach(await open(html, state), () => window.cuts());
        expect([...new Set(wrong.filter((f) => !meant.test(f)))]).toEqual([]);
      }, 60_000);
    test(`${called}, no box cuts off a shadow on the pages of the site`, async () => {
      // One page that goes from one to the next: memory again.
      const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' })).newPage();
      await addLooks(page);
      const wrong: string[] = [];
      for (const path of ['/', '/docs', '/docs/icons', '/docs/surfaces', '/components', '/components/button', '/generator', '/examples', '/brand']) {
        const answer = await page.goto(`http://localhost:${site.port}${path}`, { waitUntil: 'load' });
        if (!answer?.ok()) throw new Error(`${path}: ${answer?.status()}. Is the site built (cd apps/site && bun run build)?`);
        await page.evaluate(() => { document.documentElement.dataset['surface'] = 'neumorphic'; });
        await page.evaluate(install, state);
        await settle(page);
        wrong.push(...(await page.evaluate(() => window.cuts())).map((f) => `${path}: ${f}`));
      }
      expect([...new Set(wrong.filter((f) => !meant.test(f)))]).toEqual([]);
    }, 90_000);
  }

  test('every shadow changes with the depth, blur and strength of the theme', async () => {
    const page = await open(DEMOS + OPEN);
    await page.evaluate(() => { document.documentElement.dataset['surface'] = 'neumorphic'; });
    await settle(page);
    const found = await page.evaluate(async () => {
      const before = new Map(window.shadows().map((s) => [s.name, s.raw]));
      for (const name of ['--pm-shadow-depth', '--pm-shadow-blur', '--pm-shadow-strength']) document.documentElement.style.setProperty(name, '0.5');
      await new Promise((done) => setTimeout(done, 500)); // a shadow moves to its new size
      return [...new Set(window.shadows().filter(({ name, raw, layers }) => layers.some((l) => l.blur) && before.get(name) === raw).map(({ name, raw }) => `${name}: ${raw}`))];
    });
    expect(found).toEqual([]);
  }, 60_000);

  test('a banner is a straight bar across the screen, and a box with round corners in a narrower place', async () => {
    const banner = '<pm-banner tone="info">News</pm-banner>';
    const { page } = await openLooks(browser, server.port, `<div id="narrow" style="inline-size:400px">${banner}</div><div id="wide" style="position:absolute;inset-inline:0;inset-block-start:300px">${banner}</div>`);
    // How far the first pixel of the corner is from the ground, and from the banner's own colour a little further in.
    const corner = async (id: string) => {
      const box = (await page.locator(`#${id} pm-banner`).boundingBox())!;
      const seen = await picture(page, box);
      return { ground: distance(seen.at(0, 0), [...await ground(page)]) < 12, own: distance(seen.at(0, 0), seen.at(30, 4)) < 12 };
    };
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-radius', '12px'));
    expect(await corner('narrow')).toEqual({ ground: true, own: false });
    expect(await corner('wide')).toEqual({ ground: false, own: true });
    await page.evaluate(() => document.documentElement.style.setProperty('--pm-radius', '0px'));
    expect(await corner('narrow')).toEqual({ ground: false, own: true });
  });
});

/** The colour of the page itself, at its lower right. */
async function ground(page: Page): Promise<readonly number[]> {
  return (await picture(page, { x: 1200, y: 880, width: 4, height: 4 })).at(1, 1);
}
