/**
 * Mobile behaviour on a phone viewport with touch (iPhone 13 profile).
 * Default is responsive web; `mobile` (global, per area or per component) turns on native-style patterns.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { CATALOG } from '../packages/elements/src/catalog';
import { type Browser, type Page, devices } from 'playwright-core';
import { openLooks } from './looks';
import { BROWSER, eventually, launch, rendering, serve, settle, tap, updated } from './serve';
import { TEMPLATES } from './states';

setDefaultTimeout(20_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
  const ctx = await browser.newContext(phone);
  page = await ctx.newPage();
  // An upper bound only: a busy CI machine's WebKit can take seconds before an element is still enough to press.
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/tests/fixtures/mobile.html`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  await rendering(page);
  await settle(page);
  // Starting Chrome and the page can take longer than one test on a busy CI machine.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/**
 * Until a popup, a dialog or a sheet is open and has stopped moving: the one in an element's shadow root, or the
 * element itself. Safari and Firefox start an overlay's transition later than Chrome, and a busy machine later still.
 */
const opened = async (host: string, inside?: string) => {
  await page.waitForFunction(([host, inside]) => {
    const el = inside ? document.querySelector(host)?.shadowRoot?.querySelector(inside) : document.querySelector(host);
    return !!el && el.matches('[open], :popover-open');
  }, [host, inside] as const, { polling: 100 });
  await settle(page);
};
/** Until nothing is open over the page (a toast is beside it, not over it) and nothing moves; says what stayed open. */
const closed = async () => {
  const over = () => page.evaluate(() => {
    const open = (root: Document | ShadowRoot): string[] => [...root.querySelectorAll('*')].flatMap((el) => [
      ...(el.matches('dialog[open], :popover-open') && !el.classList.contains('pm-toast') ? [`${root instanceof ShadowRoot ? `#${root.host.id} ` : ''}${el.localName}${el.id ? `#${el.id}` : ''}.${el.className}`] : []),
      ...(el.shadowRoot ? open(el.shadowRoot) : []),
    ]);
    return open(document);
  });
  await eventually(async () => expect(await over(), 'still open over the page').toEqual([]), 8000);
  await settle(page);
};
const esc = async () => { await page.keyboard.press('Escape'); await closed(); };
const box = (js: string) => page.evaluate(js) as Promise<{ sheet: boolean; left: number; bottom: number; width: number; vh: number }>;
const inShadow = (host: string, sel: string) => `(() => { const el = document.querySelector('${host}').shadowRoot.querySelector('${sel}'); const r = el.getBoundingClientRect();
  return { sheet: el.hasAttribute('data-sheet'), left: Math.round(r.left), bottom: Math.round(r.bottom), width: Math.round(r.width), vh: innerHeight }; })()`;

/**
 * Until a sheet has slid to the bottom edge (or 4 s passed: the assertions after it then say what is wrong). Polled on
 * a timer, not on animation frames: a busy machine's WebKit draws frames late and runs the slide-in for longer.
 */
const docked = (host: string, sel: string) => page.waitForFunction(([host, sel]) => {
  const el = document.querySelector(host)?.shadowRoot?.querySelector(sel);
  return !!el && el.hasAttribute('data-sheet') && Math.abs(el.getBoundingClientRect().bottom - innerHeight) <= 1;
}, [host, sel] as const, { polling: 100, timeout: 4000 }).catch(() => undefined);

// Keep the phone matrix in sync when a new overlay joins the catalogue.
const overlays = new Set<string>();
function overlay(tag: string, title: string, run: () => Promise<void>) {
  overlays.add(tag);
  test(`${tag}: ${title}`, run);
}

async function fits(selector: string) {
  await eventually(async () => {
    const bounds = await page.locator(selector).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.width > 0, r.height > 0, r.left >= -1, r.top >= -1, r.right <= document.documentElement.clientWidth + 1, r.bottom <= innerHeight + 1];
    });
    expect(bounds, selector).toEqual([true, true, true, true, true, true]);
  });
}

describe('mobile on (<html mobile>)', () => {
  for (const id of ['#tp', '#cp']) {
    test(`${id}: picker fits as a sheet and dismisses`, async () => {
      await tap(page.locator(`${id} [part="trigger"]`));
      await opened(id, '.popup');
      await docked(id, '.popup');
      expect(await box(inShadow(id, '.popup'))).toMatchObject({ sheet: true, left: 0, width: 390 });
      await fits(`${id} .popup`);
      await esc();
    });
  }

  for (const [id, choices, value] of [
    ['#city', ['Rome'], 'rome'],
    ['#folder', ['Pictures'], 'pictures'],
    ['#place', ['Norway', 'Oslo'], 'oslo'],
  ] as const) {
    test(`${id}: choose a suggestion and return to the form`, async () => {
      const field = page.locator(id);
      await tap(field.locator('[role="combobox"]'));
      await opened(id, '[part="popup"]');
      // An editable combobox keeps its input visible above the keyboard.
      // A select without a text field opens as a bottom sheet.
      if (id !== '#city') await docked(id, '[part="popup"]');
      await fits(`${id} [part="popup"]`);
      for (const choice of choices) await tap(field.locator('.pm-option', { hasText: choice }));
      await closed();
      expect(await field.evaluate((el) => Reflect.get(el, 'value'))).toBe(value);
    });
  }

  overlay('pm-notification-center', 'notifications are readable and actionable in the sheet', async () => {
    const panel = page.locator('#notifications [part="panel"]');
    await tap(page.locator('#notifications [part="trigger"]'));
    await opened('#notifications', '[part="panel"]');
    await fits('#notifications [part="panel"][data-sheet]');
    expect(await panel.textContent()).toContain('Build complete');
    const mark = panel.locator('header button');
    await tap(mark);
    await eventually(async () => expect(await mark.isDisabled()).toBe(true));
    await esc();
  });

  overlay('pm-context-menu', 'a keyboard action opens a touchable sheet', async () => {
    await page.locator('#file').press('Shift+F10');
    await opened('#actions');
    await fits('#actions[data-sheet]');
    await tap(page.locator('#actions [role="menuitem"]').first());
    await closed();
  });

  overlay('pm-tooltip', 'focus describes the trigger and Escape dismisses', async () => {
    const info = page.locator('#info');
    await info.scrollIntoViewIfNeeded();
    await info.focus();
    await opened('#help');
    expect(await info.getAttribute('aria-describedby')).toBe('help');
    await fits('#help');
    await esc();
  });

  overlay('pm-tour', 'both anchored and unanchored steps fit and can finish', async () => {
    await tap(page.locator('#start'));
    const card = '#tour .pm-tour-card';
    for (const title of ['Welcome', 'Finish']) {
      await opened(card);
      await fits(card);
      await page.locator(card).getByText(title, { exact: true }).first().waitFor();
      await tap(page.locator(`${card} [data-act="next"]`));
    }
    await closed();
    expect(await page.locator(card).count()).toBe(0);
  });

  test('command search fits the phone, filters and closes on selection', async () => {
    await tap(page.locator('#find'));
    await opened('#commands', 'dialog');
    await fits('#commands dialog');
    await page.locator('#commands input').fill('new');
    await tap(page.locator('#commands [role="option"]', { hasText: 'New file' }));
    await closed();
  });

  test('every overlay has a phone interaction check', () => {
    expect([...overlays].sort()).toEqual(CATALOG.filter((entry) => entry.category === 'Overlays').map((entry) => entry.tag).sort());
  });

  test('date picker opens as a full-width bottom sheet', async () => {
    await tap(page.locator('#dp [part="trigger"]'));
    await docked('#dp', '.popup');
    await settle(page);
    const b = await box(inShadow('#dp', '.popup'));
    expect(b.sheet).toBe(true);
    expect(b.left).toBe(0);
    expect(b.width).toBe(390);
    expect(Math.abs(b.bottom - b.vh)).toBeLessThanOrEqual(1);
    await esc();
  });
  test('mobile="false" on one component keeps the web dropdown', async () => {
    await tap(page.locator('#dp-web [part="trigger"]'));
    await opened('#dp-web', '.popup');
    expect((await box(inShadow('#dp-web', '.popup'))).sheet).toBe(false);
    await esc();
  });
  overlay('pm-dialog', 'dialog is a bottom sheet and swipe down closes it', async () => {
    await tap(page.locator('#open-dlg'));
    await docked('#dlg', 'dialog');
    await settle(page);
    const b = await box(inShadow('#dlg', 'dialog'));
    expect(b.sheet).toBe(true);
    expect(Math.abs(b.bottom - b.vh)).toBeLessThanOrEqual(1);
    await page.evaluate(async () => {
      const d = document.querySelector('#dlg')!.shadowRoot!.querySelector('dialog')!;
      const r = d.getBoundingClientRect();
      const x = r.left + r.width / 2;
      let y = r.top + 12;
      const ev = (t: string, yy: number) => d.dispatchEvent(new PointerEvent(t, { bubbles: true, composed: true, clientX: x, clientY: yy, pointerId: 7, button: 0, pointerType: 'touch', isPrimary: true }));
      ev('pointerdown', y);
      for (let i = 0; i < 10; i++) { y += 30; ev('pointermove', y); await new Promise((res) => setTimeout(res, 16)); }
      ev('pointerup', y);
    });
    await page.waitForFunction(() => !(document.querySelector('#dlg') as unknown as { open: boolean }).open, null, { polling: 100, timeout: 4000 }).catch(() => undefined);
    expect(await page.evaluate(() => (document.querySelector('#dlg') as unknown as { open: boolean }).open)).toBe(false);
    await closed();
  });
  test('mobile-variant="center" keeps a centred dialog', async () => {
    await page.evaluate(() => (document.querySelector('#dlg-c') as unknown as { show(): void }).show());
    await opened('#dlg-c', 'dialog');
    expect((await box(inShadow('#dlg-c', 'dialog'))).sheet).toBe(false);
    await esc();
  });
  overlay('pm-drawer', 'a drawer follows mobile-variant: a bottom sheet by default, the whole screen, a centred dialog; mobile="false" keeps its side', async () => {
    const look = async (id: string) => {
      await page.evaluate((i) => (document.getElementById(i) as unknown as { show(): void }).show(), id);
      await opened(`#${id}`, 'dialog');
      // A drawer slides in: on a slow machine it can still be on its way, so the read waits for it.
      await page.evaluate((i) => Promise.all(document.getElementById(i)!.shadowRoot!.querySelector('dialog')!.getAnimations().map((a) => a.finished.catch(() => undefined))).then(() => undefined), id);
      const r = await page.evaluate((i) => {
        const d = document.getElementById(i)!.shadowRoot!.querySelector('dialog')!;
        const b = d.getBoundingClientRect();
        // A centred dialog may still be growing (it scales in on a spring): its middle is where it ends.
        const where = d.className === 'pm-dialog' ? `middle=${Math.round(b.left + b.width / 2)}` : `${Math.round(b.left)},${Math.round(b.top)},${Math.round(b.width)}`;
        return `${d.className} sheet=${d.hasAttribute('data-sheet')} ${where}x${Math.round(b.height) === innerHeight ? 'screen' : 'less'} bottom=${Math.abs(b.bottom - innerHeight) <= 1}`;
      }, id);
      await esc();
      return r;
    };
    expect(await look('drw')).toMatch(/^pm-drawer sheet=true 0,\d+,390xless bottom=true$/);
    expect(await look('drw-full')).toBe('pm-drawer sheet=false 0,0,390xscreen bottom=true');
    expect(await look('drw-c')).toBe('pm-dialog sheet=false middle=195xless bottom=false');
    expect(await look('drw-web')).toBe('pm-drawer sheet=false 6,0,384xscreen bottom=true');
  });
  overlay('pm-menu', 'menu opens as an action sheet', async () => {
    await tap(page.locator('#menu-btn'));
    await opened('#menu');
    const r = await page.evaluate(() => { const m = document.querySelector('#menu')!; const b = m.getBoundingClientRect(); return { sheet: m.hasAttribute('data-sheet'), w: Math.round(b.width) }; });
    expect(r).toEqual({ sheet: true, w: 390 });
    await esc();
  });
  test('select opens its choices as a titled bottom sheet (not the platform menu); a pick closes it; a swipe down closes it', async () => {
    const sel = page.locator('#msel');
    expect(await sel.evaluate((el) => el.shadowRoot!.querySelector('[data-control]')!.localName)).toBe('button');
    await tap(sel.locator('[data-control]'));
    await docked('#msel', '.pm-listbox-popup');
    await settle(page);
    const b = await box(inShadow('#msel', '.pm-listbox-popup'));
    expect(b).toMatchObject({ sheet: true, left: 0, width: 390 });
    expect(await sel.locator('.pm-listbox-title').innerText()).toBe('Country');
    await tap(sel.locator('.pm-option', { hasText: 'Sweden' }));
    await closed();
    expect(await sel.evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('se');
    expect(await page.evaluate(() => document.querySelector('#msel')!.shadowRoot!.querySelector('.pm-listbox-popup')!.matches(':popover-open'))).toBe(false);
    await tap(sel.locator('[data-control]'));
    await docked('#msel', '.pm-listbox-popup');
    await settle(page);
    await page.evaluate(async () => {
      const d = document.querySelector('#msel')!.shadowRoot!.querySelector('.pm-listbox-popup') as HTMLElement;
      const r = d.getBoundingClientRect(); const x = r.left + r.width / 2; let y = r.top + 12;
      const ev = (t: string, yy: number) => d.dispatchEvent(new PointerEvent(t, { bubbles: true, composed: true, clientX: x, clientY: yy, pointerId: 8, button: 0, pointerType: 'touch', isPrimary: true }));
      ev('pointerdown', y);
      for (let i = 0; i < 10; i++) { y += 30; ev('pointermove', y); await new Promise((res) => setTimeout(res, 16)); }
      ev('pointerup', y);
    });
    await closed();
    expect(await page.evaluate(() => document.querySelector('#msel')!.shadowRoot!.querySelector('.pm-listbox-popup')!.matches(':popover-open'))).toBe(false);
    // mobile="false": the platform's own select.
    expect(await page.locator('#msel-web').evaluate((el) => el.shadowRoot!.querySelector('[data-control]')!.localName)).toBe('select');
  });
  overlay('pm-popover', 'popover opens as a bottom sheet', async () => {
    await tap(page.locator('#pop-btn'));
    await opened('#mpop');
    // The sheet slides up: it is at the bottom edge when it has arrived.
    await eventually(async () => {
      const r = await page.evaluate(() => { const m = document.querySelector('#mpop')!; const b = m.getBoundingClientRect(); return { sheet: m.hasAttribute('data-sheet'), w: Math.round(b.width), bottom: Math.round(b.bottom) === innerHeight }; });
      expect(r).toEqual({ sheet: true, w: 390, bottom: true });
    });
    await esc();
  });
  test('a segmented row too wide for the phone is swiped (edges fade, no arrows) and a pick comes to the middle', async () => {
    const seg = page.locator('#mseg');
    const state = () => seg.evaluate((el) => { const r = el.shadowRoot!.querySelector('.pm-segmented') as HTMLElement; return { over: r.scrollWidth > r.clientWidth, right: r.hasAttribute('data-over-right'), arrows: [...el.shadowRoot!.querySelectorAll('.pm-row-arrow')].filter((a) => getComputedStyle(a).display !== 'none').length, x: r.scrollLeft }; });
    const s0 = await state();
    expect(s0).toMatchObject({ over: true, right: true, arrows: 0 });
    await page.evaluate(() => (document.querySelector('#mseg') as HTMLElement & { value: string }).value = 'd');
    // The row scrolls the pick into view smoothly: it is there when the scrolling has ended.
    await eventually(async () => {
      expect((await state()).x).toBeGreaterThan(0);
      expect(await seg.evaluate((el) => { const r = el.shadowRoot!.querySelector('.pm-segmented')!.getBoundingClientRect(); const s = el.querySelector('pm-segment[value="d"]')!.getBoundingClientRect(); return s.left >= r.left - 1 && s.right <= r.right + 1; })).toBe(true);
    });
  });
  overlay('pm-toaster', 'nav becomes a bottom tab bar; parents open a sheet; toasts sit above it', async () => {
    const n = await page.evaluate(() => { const el = document.querySelector('#nav')!; const r = el.getBoundingClientRect(); return { bar: el.hasAttribute('data-bar'), bottom: Math.round(r.bottom), vh: innerHeight }; });
    expect(n.bar).toBe(true);
    expect(n.bottom).toBe(n.vh);
    await tap(page.locator('#nav pm-nav-item[label="More"]').first().locator('button'));
    await eventually(async () => expect(await page.evaluate(() => document.querySelector('#nav pm-nav-item[label="More"]')!.shadowRoot!.querySelector('[popover]')!.matches(':popover-open'))).toBe(true));
    await settle(page);
    await esc();
    await tap(page.locator('#toast-btn'));
    // The toast slides in from below: it is above the bar when it has arrived.
    await eventually(async () => {
      const t = await page.evaluate(() => {
        const toast = document.querySelector('.pm-toast')?.getBoundingClientRect();
        const nav = document.querySelector('#nav')!.getBoundingClientRect();
        return { above: !!toast && toast.bottom <= nav.top + 1, width: Math.round(toast?.width ?? 0) };
      });
      expect(t.above).toBe(true);
      expect(t.width).toBeGreaterThan(360);
    });
  });
  test('switching mobile on an ancestor at runtime moves nav and dialogs between native and web at once', async () => {
    await page.evaluate(() => (window as unknown as { Prismora: { toast: { dismiss(): void } } }).Prismora.toast?.dismiss?.());
    const state = () => page.evaluate(() => ({
      bar: document.querySelector('#nav')!.hasAttribute('data-bar'),
      items: [...document.querySelectorAll('#nav > pm-nav-item')].every((i) => i.hasAttribute('data-bar')),
    }));
    const root = (value: string | null) => page.evaluate((v) => {
      if (v === null) document.documentElement.removeAttribute('mobile'); else document.documentElement.setAttribute('mobile', v);
    }, value);
    await root('false');
    await eventually(async () => expect(await state()).toEqual({ bar: false, items: false }));
    await page.evaluate(() => (document.querySelector('#dlg') as unknown as { show(): void }).show());
    await opened('#dlg', 'dialog');
    expect((await box(inShadow('#dlg', 'dialog'))).sheet).toBe(false);
    await esc();
    await root('');
    await eventually(async () => expect(await state()).toEqual({ bar: true, items: true }));
    await page.evaluate(() => (document.querySelector('#dlg') as unknown as { show(): void }).show());
    await opened('#dlg', 'dialog');
    expect((await box(inShadow('#dlg', 'dialog'))).sheet).toBe(true);
    await esc();
  });
});

describe('responsive web (mobile off)', () => {
  test('dialog stays a centred web dialog; nav stays a sidebar', async () => {
    await page.evaluate(() => { (window as unknown as { Prismora: { toast: { dismiss(): void } } }).Prismora.toast?.dismiss?.(); document.documentElement.removeAttribute('mobile'); });
    await page.evaluate(() => { const n = document.querySelector('#nav')!; n.setAttribute('mobile', 'false'); });
    // The nav has followed the change (it is told by an observer, a moment after the attribute is set).
    await page.waitForFunction(() => !document.querySelector('#nav')!.hasAttribute('data-bar'), null, { polling: 100 });
    await page.evaluate(() => (document.querySelector('#dlg') as unknown as { show(): void }).show());
    await opened('#dlg', 'dialog');
    expect((await box(inShadow('#dlg', 'dialog'))).sheet).toBe(false);
    await esc();
    expect(await page.evaluate(() => document.querySelector('#nav')!.hasAttribute('data-bar'))).toBe(false);
  });
  test('data table stacks rows as labelled cards and pagination compacts', async () => {
    const r = await page.evaluate(() => {
      const root = document.querySelector('#dt')!.shadowRoot!;
      const td = root.querySelector('tbody td[data-label]')!;
      const pg = document.querySelector('#pg')!.shadowRoot!;
      return {
        display: getComputedStyle(root.querySelector('tbody tr')!).display,
        label: getComputedStyle(td, '::before').content,
        numbers: [...pg.querySelectorAll('.pm-page-btn')].filter((b) => getComputedStyle(b).display !== 'none').length,
        compact: getComputedStyle(pg.querySelector('.pm-page-compact')!).display,
      };
    });
    expect(r.display).toBe('grid');
    expect(r.label).toBe('"Name"');
    expect(r.numbers).toBe(2);
    expect(r.compact).not.toBe('none');
  });
  test('touch targets and 16px inputs on coarse pointers', async () => {
    const r = await page.evaluate(() => {
      const input = document.querySelector('#dp')!.shadowRoot!.querySelector('input')!;
      return { font: parseFloat(getComputedStyle(input).fontSize), h: input.getBoundingClientRect().height };
    });
    expect(r.font).toBeGreaterThanOrEqual(16);
    expect(r.h).toBeGreaterThanOrEqual(43);
  });
  test('no console errors', () => { expect(errors).toEqual([]); });
});

/**
 * Enlarged text on a narrow phone: 320 px wide, the root font doubled (32 px, a reader's large text), on a page with
 * nothing else. A control that does not fit must wrap, shrink or scroll inside itself, never push the page sideways:
 * the page then scrolls under the reader's finger and what is beside the control goes off screen. Measured as the
 * audit did: how much wider the document is than its viewport, in both directions.
 */
describe('enlarged text at 320 px (GPT audit B17, enlarged-text overflow)', () => {
  let narrow: Page;
  const failures: string[] = [];
  beforeAll(async () => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 570 }, hasTouch: true, reducedMotion: 'reduce' });
    narrow = await ctx.newPage();
    narrow.on('pageerror', (e) => failures.push(e.message));
    await narrow.goto(`http://localhost:${server.port}/tests/fixtures/width.html`);
    await narrow.waitForFunction(() => !!customElements.get('pm-pin-input'));
  });
  afterAll(async () => { await narrow?.context().close(); });

  /** Put the first `tag` of its catalog demo alone on the page, at a 32 px root, in `dir`; how far the page overflows. */
  const overflow = (tag: string, dir: 'ltr' | 'rtl', html?: string) => narrow.evaluate(async ([tag, dir, markup]) => {
    document.documentElement.style.fontSize = '32px';
    document.documentElement.dir = dir;
    scrollTo(0, 0);
    const tpl = document.createElement('template');
    tpl.innerHTML = markup;
    const el = tpl.content.querySelector(tag);
    const stage = document.getElementById('stage')!;
    stage.replaceChildren(...(el ? [el] : []));
    for (const node of [el, ...(el?.querySelectorAll('*') ?? [])]) await (node as unknown as { updateComplete?: Promise<unknown> } | null)?.updateComplete;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    return document.documentElement.scrollWidth - document.documentElement.clientWidth;
  }, [tag, dir, html ?? CATALOG.find((e) => e.tag === tag)?.demo ?? ''] as const);

  // The audit's list: the fresh standalone demos that pushed the page sideways at 32 px, in all three engines.
  for (const tag of ['pm-calendar', 'pm-cascader', 'pm-combobox', 'pm-pin-input', 'pm-rating', 'pm-select', 'pm-transfer', 'pm-tree-select', 'pm-app-bar', 'pm-button-group', 'pm-chart']) {
    test(`${tag}: its demo fits, left to right and right to left`, async () => {
      expect({ ltr: await overflow(tag, 'ltr'), rtl: await overflow(tag, 'rtl') }).toEqual({ ltr: 0, rtl: 0 });
    });
  }

  test('pm-pin-input: typing a six-digit code does not scroll the page, grouped or not, 4 to 8 digits', async () => {
    for (const markup of ['<pm-pin-input name="code" label="Code"></pm-pin-input>', '<pm-pin-input name="code" label="Code" separator="3"></pm-pin-input>',
      '<pm-pin-input name="code" label="Code" length="4"></pm-pin-input>', '<pm-pin-input name="code" label="Code" length="8" separator="4"></pm-pin-input>']) {
      for (const dir of ['ltr', 'rtl'] as const) {
        expect(await overflow('pm-pin-input', dir, markup), `${markup} ${dir}`).toBe(0);
        const length = Number(/length="(\d)"/.exec(markup)?.[1] ?? 6);
        const code = '01234567'.slice(0, length);
        await narrow.locator('#stage pm-pin-input input').first().click();
        await narrow.keyboard.type(code);
        const after = await narrow.evaluate(() => ({
          scroll: Math.round(Math.abs(scrollX)),
          sent: new FormData(document.querySelector<HTMLFormElement>('#stage')!).get('code'),
          // Every cell shows inside the viewport: the reader sees the whole code to check it.
          outside: [...document.querySelector('#stage pm-pin-input')!.shadowRoot!.querySelectorAll('input')].filter((i) => { const r = i.getBoundingClientRect(); return r.left < -0.5 || r.right > innerWidth + 0.5; }).length,
        }));
        expect(after, `${markup} ${dir}`).toEqual({ scroll: 0, sent: code, outside: 0 });
      }
    }
  });

  test('no page errors', () => { expect(failures).toEqual([]); });
});

describe('pictures, slides and code on a touch screen', () => {
  /** `html` alone on a page, in a window of `width`. */
  const onScreen = async (width: number, html: string, run: (screen: Page) => Promise<void>) => {
    const ctx = await browser.newContext({ viewport: { width, height: 640 }, hasTouch: true, isMobile: width < 600 });
    const screen = await ctx.newPage();
    try {
      await screen.goto(`http://localhost:${server.port}/tests/fixtures/width.html`);
      await screen.waitForFunction(() => !!customElements.get('pm-zoom'));
      await screen.evaluate((html) => { document.getElementById('stage')!.innerHTML = html; }, html);
      await updated(screen);
      await run(screen);
    } finally { await ctx.close(); }
  };
  const pageWidth = (screen: Page) => screen.evaluate(() => document.documentElement.scrollWidth);

  test('a carousel is no wider than the page, with twenty slides on a phone and from edge to edge on a wide screen', async () => {
    const slides = (n: number, attrs = '') => `<pm-carousel label="Work" ${attrs}>${Array.from({ length: n }, (_, i) => `<a href="#s${i}" style="block-size: 120px">Slide ${i + 1}</a>`).join('')}</pm-carousel>`;
    await onScreen(320, `<div style="padding: 16px">${slides(20)}</div>`, async (screen) => {
      expect(await pageWidth(screen)).toBe(320);
      const { dots, arrow, track } = await screen.locator('pm-carousel').evaluate((el) => {
        const rect = (selector: string) => [...el.shadowRoot!.querySelectorAll(selector)].map((part) => part.getBoundingClientRect());
        const middle = (r?: DOMRect) => Math.round((r?.top ?? 0) + (r?.height ?? 0) / 2);
        return { dots: rect('.pm-carousel-dot').map((r) => [r.left >= 0 && r.right <= innerWidth, r.width >= 24 && r.height >= 24]), arrow: middle(rect('[part="next"]')[0]), track: middle(rect('[part="track"]')[0]) };
      });
      expect(dots).toEqual(Array.from({ length: 20 }, () => [true, true]));
      // The dots take three rows here. The arrows are beside the slides, not between the slides and the dots.
      expect(Math.abs(arrow - track)).toBeLessThan(4);
    });
    await onScreen(1280, slides(3), async (screen) => { expect(await pageWidth(screen)).toBe(1280); });
  });

  test('a view that shows all of its picture lets a swipe scroll the page, and a double tap zooms in and stays there', async () => {
    const view = '<div style="block-size: 200px"></div><pm-zoom label="Plan" min="0.5" style="display: block; inline-size: 300px"><div style="inline-size: 300px; block-size: 300px; background: #ddd"></div></pm-zoom><div style="block-size: 2000px"></div>';
    await onScreen(390, view, async (screen) => {
      const scale = () => screen.locator('pm-zoom').evaluate((el) => (el as HTMLElement & { scale: number }).scale);
      const touchAction = () => screen.locator('pm-zoom .pm-zoom').evaluate((el) => getComputedStyle(el).touchAction);
      const usual = await touchAction();
      expect(usual).not.toBe('none');
      if (BROWSER === 'chromium') {
        // Real touches, as a finger gives them: the browser scrolls, and sends a double click after two taps.
        const cdp = await screen.context().newCDPSession(screen);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: y === undefined ? [] : [{ x: 150, y }] });
        await touch('touchStart', 400);
        for (let y = 380; y >= 220; y -= 20) await touch('touchMove', y);
        await touch('touchEnd');
        await eventually(async () => expect(await screen.evaluate(() => scrollY)).toBeGreaterThan(80));
        await screen.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        // Two taps go to the smallest size from any other: here that is the size it has.
        await screen.locator('pm-zoom').evaluate((el) => { el.setAttribute('min', '1'); });
        await screen.evaluate(() => { document.addEventListener('dblclick', () => { document.documentElement.dataset['twice'] = ''; }, { capture: true }); });
        // On a slow machine the two taps can come too far apart to be a double one: then a person taps again.
        const heard = () => screen.waitForFunction(() => 'twice' in document.documentElement.dataset, undefined, { timeout: 1000 }).then(() => true, () => false);
        do await Promise.all([touch('touchStart', 300), touch('touchEnd'), touch('touchStart', 300), touch('touchEnd')]);
        while (!(await heard()));
        await cdp.detach();
      } else await screen.locator('pm-zoom').evaluate((el) => { (el as HTMLElement & { zoomIn(): void }).zoomIn(); });
      await settle(screen);
      expect(await scale()).toBeGreaterThan(1.4);
      // There is something to move to now.
      expect(await touchAction()).toBe('none');
    });
  });

  test('every version of a snippet can be chosen on a small phone, with long names and with large text', async () => {
    const versions = ['TypeScript', 'JavaScript', 'Python', 'Go', 'cURL'].map((name) => `<pre data-variant="${name}">get('/users')</pre>`).join('');
    await onScreen(320, `<div style="padding: 16px"><pm-code-block label="users.ts">${versions}</pm-code-block></div>`, async (screen) => {
      for (const size of ['16px', '32px']) {
        await screen.evaluate((size) => { document.documentElement.style.fontSize = size; }, size);
        await updated(screen);
        const cut = await screen.locator('pm-code-block').evaluate((el) => {
          const block = el.getBoundingClientRect();
          return [...el.shadowRoot!.querySelectorAll('.pm-code-bar button')].filter((b) => { const r = b.getBoundingClientRect(); return r.left < block.left || r.right > block.right + 0.5; }).map((b) => b.textContent);
        });
        expect([size, cut]).toEqual([size, []]);
      }
      await tap(screen.getByRole('button', { name: 'cURL' }));
      expect(await screen.locator('pm-code-block').getAttribute('variant')).toBe('cURL');
    });
  });
});

/**
 * Three levels on a phone: two columns fit side by side at 390 px, and fewer at 320. A finger reaches all of them: the
 * column that opens comes into view, and a swipe over the columns moves the list, also back to the first one once a
 * value is chosen. A swipe is real touch input, which a test can only give Chrome; the others show what allows it.
 */
describe('pm-cascader: three levels with a finger', () => {
  const PLACES = [
    { value: 'eu', label: 'Europe', children: [{ value: 'de', label: 'Germany', children: [{ value: 'ber', label: 'Berlin' }] }, { value: 'fr', label: 'France', children: [{ value: 'par', label: 'Paris' }] }] },
    { value: 'as', label: 'Asia', children: [{ value: 'jp', label: 'Japan', children: [{ value: 'tyo', label: 'Tokyo' }] }] },
  ];
  for (const [width, mode, dir] of [[390, 'web', 'ltr'], [390, 'native', 'rtl'], [320, 'web', 'rtl'], [320, 'native', 'ltr']] as const) {
    test(`${width} px, ${mode}, ${dir}: down to the third level, and back to the first`, async () => {
      const ctx = await browser.newContext({ viewport: { width, height: 780 }, hasTouch: true, isMobile: true });
      const phone = await ctx.newPage();
      phone.setDefaultTimeout(10_000);
      await phone.goto(`http://localhost:${server.port}/tests/fixtures/width.html`);
      await phone.waitForFunction(() => !!customElements.get('pm-cascader'));
      await phone.evaluate(([mode, dir, options]) => {
        document.documentElement.dir = dir;
        document.getElementById('stage')!.innerHTML = `<pm-cascader name="city" label="City" mobile="${mode === 'native'}"></pm-cascader>`;
        document.querySelector('pm-cascader')!.options = options;
      }, [mode, dir, PLACES] as const);
      const field = phone.locator('pm-cascader');
      const row = (value: string) => field.locator(`#o-${value}`);
      /** The whole row is on the screen, where a finger can read and press it. */
      const inView = (value: string) => eventually(async () => {
        const r = (await row(value).boundingBox())!;
        expect([r.x >= 0, r.x + r.width <= width], `${value} from ${Math.round(r.x)} to ${Math.round(r.x + r.width)} of ${width}`).toEqual([true, true]);
      });
      /** A finger drags the list towards its first column, over a row. */
      const swipeBack = async (over: string) => {
        const { y, height } = (await row(over).boundingBox())!;
        const [from, to] = dir === 'ltr' ? [40, width - 40] : [width - 40, 40];
        const cdp = await ctx.newCDPSession(phone);
        const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: y + height / 2 }] });
        await touch('touchStart', from);
        for (let i = 1; i <= 12; i++) {
          await touch('touchMove', from + ((to - from) * i) / 12);
          await phone.evaluate(() => new Promise((frame) => { requestAnimationFrame(frame); }));
        }
        await touch('touchEnd');
        await cdp.detach();
      };

      await tap(field.locator('button'));
      await settle(phone);
      await tap(row('eu'));
      await inView('de');
      await tap(row('de'));
      await inView('ber');
      await tap(row('ber'));
      expect(await field.evaluate((el) => (el as HTMLElement & { value: string }).value)).toBe('ber');

      // With a value it opens at the last level.
      await settle(phone);
      await tap(field.locator('button'));
      await settle(phone);
      await inView('ber');
      if (BROWSER === 'chromium') {
        await swipeBack('ber');
        await inView('eu');
        await inView('as');
        await tap(row('as'));
        await inView('jp');
        await tap(row('jp'));
        await inView('tyo');
      } else {
        expect(await field.evaluate((el) => {
          const panel = el.shadowRoot!.querySelector('.pm-cascader-panel')!;
          return [getComputedStyle(panel).touchAction, ...[...panel.querySelectorAll(':scope > .pm-listbox')].map((c) => getComputedStyle(c).getPropertyValue('overscroll-behavior-x'))];
        })).toEqual(['auto', 'auto', 'auto', 'auto']);
      }
      await ctx.close();
    });
  }
});

test('the buttons of an app bar stand at its end, in every template and with a title of any length', async () => {
  const own = (title: string) => `<pm-app-bar heading="${title}"><button slot="end" class="pm-button">Settings</button></pm-app-bar>`;
  const templates = Object.values(TEMPLATES).flatMap((html) => html.match(/<pm-app-bar[\s>][\s\S]*?<\/pm-app-bar>/g) ?? []);
  const bars = [...new Set([...templates, own('Pay'), own('Everything that happened in the neighbourhood'), own('')])];
  expect(bars.length).toBeGreaterThan(3);
  for (const [width, dir] of [[390, 'ltr'], [390, 'rtl'], [820, 'ltr']] as const) {
    const { page: phone } = await openLooks(browser, server.port, `<div mobile dir="${dir}">${bars.map((bar) => `<div>${bar}</div>`).join('')}</div>`, { viewport: { width, height: 844 } });
    const wrong = await phone.evaluate(() => [...document.querySelectorAll('pm-app-bar')].flatMap((el) => {
      const bar = el.shadowRoot?.querySelector('.pm-app-bar');
      const last = bar?.querySelector<HTMLSlotElement>('slot[name="end"]')?.assignedElements().filter((e) => e.getBoundingClientRect().width > 0).at(-1);
      if (!bar || !last) return [];
      const [b, l, s] = [bar.getBoundingClientRect(), last.getBoundingClientRect(), getComputedStyle(bar)];
      const gap = s.direction === 'rtl' ? l.left - b.left - parseFloat(s.paddingLeft) : b.right - parseFloat(s.paddingRight) - l.right;
      return Math.abs(gap) > 12 ? [`${el.getAttribute('heading')}: ${Math.round(gap)}px from the end`] : [];
    }));
    expect({ width, dir, wrong }).toEqual({ width, dir, wrong: [] });
    await phone.context().close();
  }
});

test('a long line of a program stays inside an alert, as an element and as plain HTML', async () => {
  const pre = `<pre>TypeError: ${'cannot read a property of nothing '.repeat(6)}\n  at ${'aVeryLongName'.repeat(12)}</pre>`;
  const { page: phone } = await openLooks(browser, server.port, `<pm-alert tone="danger" heading="It stopped">${pre}</pm-alert><div class="pm-alert" data-tone="danger"><div class="pm-alert-body"><p class="pm-alert-title">It stopped</p>${pre}</div></div>`, { viewport: { width: 390, height: 844 } });
  expect(await phone.evaluate(() => [...document.querySelectorAll('pre')].map((e) => {
    const box = e.closest('pm-alert, .pm-alert')?.getBoundingClientRect();
    return e.scrollWidth <= e.clientWidth + 1 && !!box && e.getBoundingClientRect().right <= box.right && box.right <= innerWidth;
  }))).toEqual([true, true]);
  await phone.context().close();
});

test('the docs layout on a phone: the button of the page list, then the contents, then the article', async () => {
  const { page: phone } = await openLooks(browser, server.port, `<div class="pm-docs"><button type="button" class="pm-button pm-docs-open">Pages</button><main class="pm-docs-main"><h1>Title</h1></main>
    <aside class="pm-docs-toc" aria-label="On this page"><p class="pm-eyebrow">On this page</p><pm-toc collapse="(width < 72rem)"><nav class="pm-toc"><a href="#a">A</a></nav></pm-toc></aside></div>`, { viewport: { width: 390, height: 844 } });
  const tops = await phone.evaluate(() => ['.pm-docs-open', '.pm-docs-toc', '.pm-docs-main'].map((s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1));
  expect(tops).toEqual(tops.toSorted((a, b) => a - b));
  await phone.context().close();
});
