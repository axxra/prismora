/**
 * Mobile behaviour on a phone viewport with touch (iPhone 13 profile).
 * Default is responsive web; `mobile` (global, per area or per component) turns on native-style patterns.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type Page, devices } from 'playwright-core';
import { eventually, launch, rendering, serve, settle, tap } from './serve';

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

describe('mobile on (<html mobile>)', () => {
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
  test('dialog is a bottom sheet and swipe down closes it', async () => {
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
  test('a drawer follows mobile-variant: a bottom sheet by default, the whole screen, a centred dialog; mobile="false" keeps its side', async () => {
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
  test('menu opens as an action sheet', async () => {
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
  test('popover opens as a bottom sheet', async () => {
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
  test('nav becomes a bottom tab bar; parents open a sheet; toasts sit above it', async () => {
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
