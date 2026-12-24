/**
 * Presses everything on every page template, one thing after the other, and then what a press opened: a dialog, a
 * drawer, a menu, another tab. After each press, on a desktop and on the smallest phone:
 * - something on the page still has the focus, so a person at the keyboard goes on from there,
 * - no text is cut or printed over another (tests/layout-problems.ts).
 * On a page the suite builds itself (tests/template-page.ts).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import type { Browser, Page } from 'playwright-core';
import { PATTERNS } from '../packages/elements/src/patterns';
import { layoutProblems } from './layout-problems';
import { BROWSER, launch, settle, updated } from './serve';
import { templatePage } from './template-page';

setDefaultTimeout(90_000);
let browser: Browser;
let site: Awaited<ReturnType<typeof templatePage>>;
const errors: string[] = [];
beforeAll(async () => {
  site = await templatePage();
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); site?.stop(); });

interface Look { done: string[]; leave: string }

/**
 * In the page: press the next thing that was not pressed yet. It is named after its `data-action` and `data-id`, or after
 * the part it is in, its tag and its text; `name` is '' when everything in reach was pressed. `all` is what was in reach,
 * `open` how many dialogs and menus are open after it, and with `leaves` it was a link to another page.
 */
const pressNext = async ({ done, leave }: Look) => {
  /** What one of several is chosen with: only the chosen one is in the tab order, and a press brings up other parts of the page. */
  const CHOICES = '[role="tab"], [role="radio"], input[type="radio"]';
  // (The button in a `<select>` is a part of how that is drawn.)
  const PRESSED = `a[href], button:not(select > button), summary, [tabindex="0"], [role="button"], [role^="menuitem"], input[type="checkbox"], ${CHOICES}`;
  const every = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? every(el.shadowRoot) : [])]);
  const hostOf = (el: Element) => { const root = el.getRootNode(); return root instanceof ShadowRoot ? root.host : undefined; };
  // As it is drawn: from the footer's button of a dialog through its slot to the `<dialog>` inside the element.
  const up = (el: Element, find: string | Element): Element | null => { for (let at: Element | null | undefined = el; at; at = at.assignedSlot ?? at.parentElement ?? hostOf(at)) if (typeof find === 'string' ? at.matches(find) : at === find) return at; return null; };
  const open = () => every(document).filter((el) => el.matches('dialog[open]') || el.matches('[popover]:popover-open:not(.pm-toast, [role="tooltip"])'));
  const frames = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); };
  const busy = () => !!document.querySelector('[data-state="loading"]') || every(document).some((el) => el.matches('dialog[data-closing]')) || [...document.querySelectorAll('pm-button, pm-composer')].some((b) => Reflect.get(b, 'loading') || Reflect.get(b, 'busy'));
  const nameOf = (el: HTMLElement) => {
    // Of links, one in each part of the page.
    const text = el.localName === 'a' ? '' : (el.getAttribute('aria-label') ?? (el instanceof HTMLInputElement ? el.value : el.textContent) ?? '').trim().slice(0, 30);
    const action = up(el, '[data-action]');
    // One action can do something else on each thing: every row of the settings opens a dialog of its own.
    if (action instanceof HTMLElement) return `${action.dataset['action']} ${action.dataset['id'] ?? ''}`.trim();
    return `${up(el, '[data-ref]')?.getAttribute('data-ref') ?? ''} ${(hostOf(el) ?? el).localName} ${text}`.trim();
  };
  /** What lies on top: a person reaches nothing under it. */
  const layer = open().at(-1);
  const seen = new Map<string, HTMLElement>();
  for (const el of every(document)) {
    if (!(el instanceof HTMLElement) || !el.matches(PRESSED) || el.matches(':disabled, [aria-disabled="true"]') || !el.checkVisibility({ visibilityProperty: true })) continue;
    if ((el.tabIndex < 0 && !el.matches(`[role^="menuitem"], ${CHOICES}`)) || up(el, leave) || (layer && !up(el, layer))) continue;
    const name = nameOf(el);
    if (!seen.has(name)) seen.set(name, el);
  }
  // First everything in the part of the page that is shown, then the choice that shows another one.
  const next = [...seen].filter(([key]) => !done.includes(key));
  const [name = '', el] = next.find(([, x]) => !x.matches(CHOICES)) ?? next[0] ?? [];
  const all = [...seen.keys()];
  if (!el) return { name, all, open: open().length, leaves: false };
  // A link that the page does not follow by itself leaves it: not here.
  let leaves = false;
  const stay = (e: Event) => { if (el.localName === 'a') { leaves ||= !e.defaultPrevented; e.preventDefault(); } };
  window.addEventListener('click', stay);
  el.focus();
  el.click();
  window.removeEventListener('click', stay);
  await frames();
  if (busy()) {
    for (let i = 0; i < 200 && busy(); i++) await new Promise((r) => setTimeout(r, 10));
    await frames();
  }
  return { name, all, open: open().length, leaves };
};

/** Whether nothing that is drawn has the focus, a second later either: it comes to rest when a question and the dialog under it have closed. */
const focusLost = (page: Page) => page.evaluate(async () => {
  const lost = () => {
    let el = document.activeElement;
    while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
    return !el || el === document.body || !el.checkVisibility({ visibilityProperty: true });
  };
  for (let i = 0; i < 50 && lost(); i++) await new Promise((r) => setTimeout(r, 20));
  return lost();
});

/**
 * `show` gives the page in a context of its own, once more in every round: what one press took away is pressed in the
 * next. `skip` holds names that are not pressed, `leave` finds the parts to leave alone, `after` looks at the page, which
 * a person who followed a link would have left.
 * Gives what was pressed, and what stood on the page at the start and was not.
 */
async function pressAll(show: () => Promise<Page>, { skip = [], leave, after }: {
  skip?: readonly string[]; leave: string; after: (page: Page, name: string, leaves: boolean) => Promise<void>;
}): Promise<{ pressed: string[]; left: string[] }> {
  const done = new Set(skip);
  const known = new Set<string>();
  let first: string[] = [];
  for (let round = 0; round < 24; round++) {
    const page = await show();
    const before = done.size;
    let last = '';
    /** What opened the dialogs and menus that are open, the first one first. */
    const openers: string[] = [];
    for (let i = 0; i < 200; i++) {
      const { name, all, open, leaves } = await page.evaluate(pressNext, { done: [...done], leave });
      if (!round && !i) first = all;
      for (const one of all) known.add(one);
      if (name) {
        done.add(name);
        // One that closes with something in it not pressed yet ("Cancel" comes before "Delete") is opened once more.
        const closed = openers.splice(open);
        if (all.some((one) => !done.has(one))) for (const opener of closed) done.delete(opener);
        while (openers.length < open) openers.push(name);
        last = name;
        await after(page, name, leaves);
        continue;
      }
      if (!open) break;
      await page.keyboard.press('Escape');
      openers.pop();
      await settle(page);
      await after(page, `${last}, then Escape`, false);
    }
    await page.context().close();
    if (done.size === before || [...known].every((name) => done.has(name))) break;
  }
  return { pressed: [...done].filter((name) => !skip.includes(name)), left: first.filter((name) => !done.has(name)) };
}

/** Prints, or leaves the page. */
const LEAVES: Record<string, string[]> = { 'not-found': ['back'], invoice: ['print'] };
/** The parts around a page, the same on every page that has them: pressed on one page of each kind. */
const SHELL = 'pm-app-bar, pm-nav, pm-command-palette, .pm-app-side, .pm-site-header, .pm-site-footer';
const WITH_SHELL = ['dashboard', 'landing', 'storefront', 'feed'];
/** Elements that take away or switch off a button of their own when it is pressed: where the focus goes then is theirs to say. */
const OWN = 'pm-pagination, pm-data-table, pm-chat, pm-scheduler, pm-carousel';

/** A template in a browser context of its own, with what goes wrong on it kept in `errors`. */
async function show(id: string, width: number): Promise<Page> {
  const phone = width < 768 ? { hasTouch: true, ...(BROWSER === 'firefox' ? {} : { isMobile: true }) } : {};
  const page = await (await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', acceptDownloads: true, ...phone })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(site.url(id));
  await page.waitForFunction(() => 'ready' in document.documentElement.dataset);
  await updated(page);
  return page;
}

describe('every press', () => {
  for (const [on, width] of [['on a desktop', 1280], ['on a phone', 360]] as const) {
    for (const p of PATTERNS) {
      test(`${p.id} ${on}`, async () => {
        const lost: string[] = [];
        const wrong = new Map<string, string>();
        const { pressed, left } = await pressAll(() => show(p.id, width), {
          skip: LEAVES[p.id] ?? [],
          leave: ['.pm-toast', OWN, ...(WITH_SHELL.includes(p.id) ? [] : [SHELL])].join(', '),
          after: async (page, name, leaves) => {
            if (!leaves && await focusLost(page)) lost.push(name);
            for (const problem of await layoutProblems(page)) if (!wrong.has(problem)) wrong.set(problem, name);
          },
        });
        expect({ lost, wrong: [...wrong].map(([problem, name]) => `after "${name}": ${problem}`), left, errors: errors.splice(0) }).toEqual({ lost: [], wrong: [], left: [], errors: [] });
        expect(pressed).not.toEqual([]);
      });
    }
  }
});
