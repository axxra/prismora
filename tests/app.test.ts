/**
 * App shell matrix: <pm-app> + <pm-app-bar> + <pm-nav> at phone, tablet and desktop widths, in web and native mode.
 *
 *   Desktop  web = native: sidebar (foldable to icons, remembered), or a top row.
 *   Tablet   web: icon sidebar, the menu button opens the full sidebar over the page; detail pane is an end drawer.
 *            native: labelled rail; detail pane is a third column.
 *   Phone    web: drawer from the menu button, breadcrumbs stay.
 *            native: tab bar with "More", back button, collapsing title, pinned action bar, full-screen detail.
 */
import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Page } from 'playwright-core';
import { eventually, launch, serve, tap, updated } from './serve';

setDefaultTimeout(30_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
const errors: string[] = [];
const contexts: BrowserContext[] = [];

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });
// Each test's pages close when it ends: thirty open phone pages are more than a memory-capped WebKit survives.
afterEach(async () => { for (const c of contexts.splice(0)) await c.close().catch(() => undefined); });

const WIDTH = { phone: 390, tablet: 820, desktop: 1280 } as const;
type Size = keyof typeof WIDTH;

async function open(size: Size, native: boolean, query = ''): Promise<Page> {
  const touch = size !== 'desktop';
  const ctx = await browser.newContext({ viewport: { width: WIDTH[size], height: 720 }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
  contexts.push(ctx);
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  page.on('pageerror', (e) => errors.push(`${size}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${size}: ${m.text()}`); });
  const q = [native ? 'native' : '', query].filter(Boolean).join('&');
  await page.goto(`http://localhost:${server.port}/tests/fixtures/app.html${q ? `?${q}` : ''}`);
  await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
  // The shell has read the width and told its navigation, and each element has drawn what it was told.
  await updated(page);
  return page;
}

interface Shell {
  size: string; native: boolean; nav: string; presentation: string;
  side: number[] | null; main: number[]; detail: number[] | null; navBox: number[]; navBottom: number;
  toggle: boolean; back: boolean; crumbs: boolean; title: string | null; overflow: boolean; events: [string, unknown][];
}
const shell = (page: Page) => page.evaluate(() => {
  const app = document.getElementById('app') as HTMLElement & { nav: string };
  const rect = (el: Element | null) => {
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return b.width && b.height ? [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)] : null;
  };
  const bar = document.getElementById('bar')!.shadowRoot!;
  const nav = document.getElementById('nav') as HTMLElement & { mode: string };
  const title = bar.querySelector<HTMLElement>('[part="title"]');
  return {
    size: app.dataset.size, native: app.hasAttribute('data-native'), nav: app.dataset.nav, presentation: nav.mode,
    side: rect(app.querySelector('.pm-app-side')), main: rect(app.querySelector('.pm-app-main'))!, detail: rect(app.querySelector('.pm-app-detail')),
    navBox: rect(nav.shadowRoot!.querySelector('nav'))!, navBottom: Math.round(nav.shadowRoot!.querySelector('nav')!.getBoundingClientRect().bottom),
    toggle: !!bar.querySelector('[part="nav-toggle"]'), back: !!bar.querySelector('[part="back"]'),
    crumbs: !!rect(document.querySelector('pm-breadcrumb')),
    title: title ? (title.hasAttribute('data-collapsing') && !title.hasAttribute('data-shown') ? '' : title.textContent!.trim()) : null,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth, // not innerWidth: Chrome's phone emulation widens it to the content
    events: (window as unknown as { __events: [string, unknown][] }).__events,
  };
}) as Promise<Shell>;
const labels = (page: Page) => page.evaluate(() => [...document.querySelectorAll('#nav pm-nav-item')].filter((i) => !i.parentElement!.closest('pm-nav-item'))
  .map((i) => { const l = i.shadowRoot!.querySelector<HTMLElement>('.pm-nav-label'); return l && l.getBoundingClientRect().width > 0 ? l.textContent!.trim() : ''; }).filter(Boolean));

describe('desktop', () => {
  test('web and native are the same layout: a sidebar', async () => {
    const web = await shell(await open('desktop', false));
    const native = await shell(await open('desktop', true));
    expect(web).toMatchObject({ size: 'desktop', native: false, nav: 'sidebar', presentation: 'list', back: false, crumbs: true, overflow: false });
    expect(native.native).toBe(false);
    expect(native.side).toEqual(web.side);
    expect(native.main).toEqual(web.main);
    expect(web.side).toEqual([0, 0, 256, 720]);
    expect(web.main[0]).toBe(256);
  });
  test('the sidebar column is painted to the end of a page taller than the screen', async () => {
    const page = await open('desktop', false);
    // The sidebar is a region of the surface in use that stays on screen (it was a stripe painted on the shell):
    // at the end of the page it still fills the height of the screen, and it is not see-through.
    const paint = await page.evaluate(async () => {
      const app = document.getElementById('app')!;
      const tall = app.offsetHeight >= document.documentElement.scrollHeight && app.offsetHeight > innerHeight * 1.5;
      scrollTo(0, document.documentElement.scrollHeight);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const side = app.querySelector<HTMLElement>('.pm-app-side')!;
      const r = side.getBoundingClientRect();
      const cs = getComputedStyle(side);
      return { tall, scrolled: scrollY > 0, box: [Math.round(r.top) + 0, Math.round(r.height), innerHeight], painted: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.backgroundImage !== 'none' };
    });
    expect(paint.tall).toBe(true);
    expect(paint.scrolled).toBe(true);
    expect(paint.box[0]).toBe(0);
    expect(paint.box[1]).toBe(paint.box[2]);
    expect(paint.painted).toBe(true);
  });
  test('the menu button folds the sidebar to icons, and the choice is remembered', async () => {
    const page = await open('desktop', false);
    expect((await shell(page)).toggle).toBe(true);
    await page.locator('#bar [part="nav-toggle"]').click();
    let s = await eventually(async () => {
      const s = await shell(page);
      expect(s).toMatchObject({ nav: 'icons', presentation: 'icons', overflow: false });
      expect(s.side![2]).toBe(64);
      expect(await labels(page)).toEqual([]);
      return s;
    });
    expect(s.events.some(([n, d]) => n === 'pm-collapse' && (d as { collapsed: boolean }).collapsed)).toBe(true);
    expect(await page.locator('#bar [part="nav-toggle"]').getAttribute('aria-expanded')).toBe('false');
    // The upgrade card is hidden with the labels; the account button stays.
    expect(await page.evaluate(() => [document.querySelector('.pm-app-full')!.getBoundingClientRect().width, document.getElementById('me')!.getBoundingClientRect().width > 0])).toEqual([0, true]);
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
    s = await shell(page);
    expect(s.nav).toBe('icons');
    await page.locator('#bar [part="nav-toggle"]').click();
    await eventually(async () => expect((await shell(page)).nav).toBe('sidebar'));
  });
  test('layout="top" puts the navigation in a row above the page', async () => {
    const page = await open('desktop', false, 'layout=top');
    const s = await shell(page);
    expect(s).toMatchObject({ nav: 'top', presentation: 'top', toggle: false, overflow: false });
    expect(s.side![2]).toBe(1280);
    expect(s.side![3]).toBeLessThan(80);
    expect(s.main[1]).toBe(s.side![3]);
    expect((await labels(page)).length).toBe(7);
  });
  test('the detail pane is a third column and keeps focus where it was', async () => {
    const page = await open('desktop', false);
    await page.locator('#open-detail').click();
    await eventually(async () => {
      const s = await shell(page);
      expect(s.detail).toEqual([1280 - 384, 0, 384, 720]);
      expect(s.main[2]).toBe(1280 - 256 - 384);
    });
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('open-detail');
    await page.locator('#close-detail').click();
    await eventually(async () => expect((await shell(page)).detail).toBeNull());
  });
  /** The same with and without the browser's Navigation API: Safari before 26.2 and Firefox before 147 have none. */
  for (const api of [true, false]) test(`auto-current follows a router that keeps the navigation${api ? '' : ', without the Navigation API'}`, async () => {
    const page = await open('desktop', false);
    const current = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement & { current: boolean; label: string }>('#routed pm-nav-item')].filter((i) => i.current).map((i) => i.label));
    await page.evaluate((has) => {
      if (!has) Reflect.deleteProperty(window, 'navigation');
      const nav = document.createElement('pm-nav');
      nav.id = 'routed';
      nav.setAttribute('auto-current', '');
      nav.innerHTML = ['/', '/orders', '/orders/open', '/people'].map((to) => `<pm-nav-item href="${to}" label="${to}"></pm-nav-item>`).join('');
      // A router: it takes the click, gets the next page and only then writes the address.
      nav.addEventListener('click', (e) => {
        const link = e.composedPath().find((x): x is HTMLAnchorElement => x instanceof HTMLAnchorElement);
        if (!link) return;
        e.preventDefault();
        setTimeout(() => history.pushState(null, '', link.href), 300);
      });
      document.querySelector('.pm-app-side')!.append(nav);
    }, api);
    expect(await page.evaluate(() => 'navigation' in window)).toBe(api);
    const link = (to: string) => page.locator('#routed a.pm-nav-link').and(page.locator(`[href="${to}"]`));
    await link('/orders/open').click();
    await eventually(async () => expect(await current()).toEqual(['/orders/open']));
    await link('/people').click();
    await eventually(async () => expect(await current()).toEqual(['/people']));
    await page.goBack();
    await eventually(async () => expect(await current()).toEqual(['/orders/open']));
    // Switched off it stays where it is, and an element that is gone follows nothing.
    await page.evaluate(() => { document.querySelector('#routed')!.removeAttribute('auto-current'); history.pushState(null, '', '/people'); });
    await updated(page);
    expect(await current()).toEqual(['/orders/open']);
  });
  test('a nav added after the shell gets its presentation', async () => {
    const page = await open('desktop', false, 'layout=rail');
    expect(await page.evaluate(async () => {
      const side = document.querySelector('.pm-app-side')!;
      const nav = document.createElement('pm-nav');
      nav.id = 'late';
      nav.setAttribute('label', 'Later');
      nav.innerHTML = '<pm-nav-item href="#a" label="A" icon="home"></pm-nav-item>';
      side.append(nav);
      await new Promise((r) => setTimeout(r, 50));
      return [(nav as unknown as { mode: string }).mode, (document.getElementById('nav') as unknown as { mode: string }).mode];
    })).toEqual(['rail', 'rail']);
  });
});

describe('tablet', () => {
  test('web: icon sidebar; the menu button opens the full sidebar over the page', async () => {
    const page = await open('tablet', false);
    let s = await shell(page);
    expect(s).toMatchObject({ size: 'tablet', native: false, nav: 'icons', presentation: 'icons', toggle: true, back: false, crumbs: true, overflow: false });
    expect(s.side![2]).toBe(64);
    expect(s.main[0]).toBe(64);
    await tap(page.locator('#bar [part="nav-toggle"]'));
    await eventually(async () => {
      s = await shell(page);
      expect(s.presentation).toBe('list');
      expect(s.side).toEqual([0, 0, 320, 720]);
      expect(s.main[0]).toBe(64);
      expect((await labels(page)).length).toBe(7);
    });
    await page.keyboard.press('Escape');
    await eventually(async () => {
      s = await shell(page);
      expect(s.presentation).toBe('icons');
      expect(s.side![2]).toBe(64);
    });
    expect(s.events.filter(([n]) => n === 'pm-nav-toggle').map(([, d]) => (d as { open: boolean }).open)).toEqual([true, false]);
  });
  test('web: the detail pane is a drawer from the end edge; Esc closes it and focus returns', async () => {
    const page = await open('tablet', false);
    await page.locator('#open-detail').focus();
    await page.keyboard.press('Enter');
    await eventually(async () => {
      const s = await shell(page);
      expect(s.detail).not.toBeNull();
      expect(s.detail![0]! + s.detail![2]!).toBe(820);
      expect(s.detail![3]).toBe(720);
      expect(s.main[2]).toBe(820 - 64);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('detail');
    });
    await page.keyboard.press('Escape');
    await eventually(async () => {
      expect((await shell(page)).detail).toBeNull();
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('open-detail');
    });
  });
  test('native: a labelled rail, a back button, and the detail pane beside the page', async () => {
    const page = await open('tablet', true);
    let s = await shell(page);
    expect(s).toMatchObject({ size: 'tablet', native: true, nav: 'rail', presentation: 'rail', toggle: false, back: true, crumbs: false, overflow: false });
    expect(s.side![2]).toBe(80);
    expect((await labels(page)).length).toBe(7);
    // Touch targets are at least 44px.
    expect(await page.evaluate(() => Math.min(...[...document.querySelectorAll('#nav pm-nav-item')].filter((i) => !i.parentElement!.closest('pm-nav-item'))
      .map((i) => i.shadowRoot!.querySelector('.pm-nav-link')!.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
    await tap(page.locator('#open-detail'));
    await eventually(async () => {
      s = await shell(page);
      expect(s.detail).not.toBeNull();
      expect(s.detail![0]! + s.detail![2]!).toBe(820);
      expect(s.main[0]! + s.main[2]!).toBe(s.detail![0]!);
    });
  });
  test('tablet-nav="sidebar" and "drawer" choose other navigation', async () => {
    expect((await shell(await open('tablet', false, 'tablet-nav=sidebar'))).nav).toBe('sidebar');
    const s = await shell(await open('tablet', true, 'tablet-nav=drawer'));
    expect(s).toMatchObject({ nav: 'drawer', toggle: true, side: null });
  });
});

describe('phone', () => {
  test('web: the sidebar is a drawer opened by the menu button', async () => {
    const page = await open('phone', false);
    let s = await shell(page);
    expect(s).toMatchObject({ size: 'phone', native: false, nav: 'drawer', side: null, toggle: true, back: false, crumbs: true, title: null, overflow: false });
    expect(s.main.slice(0, 3)).toEqual([0, 0, 390]);
    await tap(page.locator('#bar [part="nav-toggle"]'));
    await eventually(async () => {
      s = await shell(page);
      expect(s.side).toEqual([0, 0, 320, 720]);
      expect(s.presentation).toBe('list');
      expect(await page.locator('#bar [part="nav-toggle"]').getAttribute('aria-expanded')).toBe('true');
    });
    await page.keyboard.press('Escape');
    await eventually(async () => expect((await shell(page)).side).toBeNull());
    // The action bar is part of the page, not pinned.
    expect(await page.evaluate(() => getComputedStyle(document.getElementById('actions')!).position)).toBe('static');
  });
  test('native: a tab bar with four tabs and "More"', async () => {
    const page = await open('phone', true);
    const s = await shell(page);
    expect(s).toMatchObject({ size: 'phone', native: true, nav: 'bar', presentation: 'bar', toggle: false, overflow: false });
    // A floating panel: inset from the sides (centred, at most 36rem wide) and lifted off the bottom edge.
    expect(s.navBox[0]).toBe(12);
    expect(s.navBox[2]).toBe(366);
    expect(s.navBottom).toBe(712);
    expect(await labels(page)).toEqual(['Overview', 'Orders', 'Customers', 'Reports']);
    const more = page.locator('#nav [part="more"]');
    expect((await more.textContent())!.trim()).toBe('More');
    await tap(more);
    await eventually(async () => {
      const sheet = await page.evaluate(() => {
        const el = document.getElementById('nav')!.shadowRoot!.querySelector<HTMLElement>('[popover][data-sheet]')!;
        const r = el.getBoundingClientRect();
        return { open: el.matches(':popover-open'), bottom: Math.round(r.bottom), width: Math.round(r.width), links: [...el.querySelectorAll('a, button')].map((a) => a.textContent!.replace(/\s+/g, ' ').trim()) };
      });
      expect(sheet.open).toBe(true);
      expect(sheet.bottom).toBe(720);
      expect(sheet.width).toBe(390);
      expect(sheet.links.map((l) => l.split(' ')[0])).toEqual(['Inbox', 'Team', 'Settings']);
    });
    await page.keyboard.press('Escape');
  });
  test('native: max-tabs changes how many tabs fit', async () => {
    const page = await open('phone', true, 'max-tabs=4');
    expect(await labels(page)).toEqual(['Overview', 'Orders', 'Customers']);
  });
  test('native: back button instead of breadcrumbs; the title moves into the bar on scroll', async () => {
    const page = await open('phone', true);
    let s = await shell(page);
    expect(s).toMatchObject({ back: true, crumbs: false, title: '' });
    expect(await page.locator('#bar [part="back"]').getAttribute('href')).toBe('#orders');
    await page.evaluate(() => scrollTo(0, 500));
    // The bar is told by an observer that the page's own title has left the screen.
    await eventually(async () => {
      s = await shell(page);
      expect(s.title).toBe('Order 1042');
    });
    await page.evaluate(() => scrollTo(0, 0));
    await eventually(async () => expect((await shell(page)).title).toBe(''));
    // The search field has its own row under the buttons.
    expect(await page.evaluate(() => { const q = document.getElementById('q')!.getBoundingClientRect(); const b = document.getElementById('bell')!.getBoundingClientRect(); return q.top >= b.bottom - 1 && q.width > 300; })).toBe(true);
    await tap(page.locator('#bar [part="back"]'));
    expect((await shell(page)).events.some(([n]) => n === 'pm-back')).toBe(true);
  });
  test('native: the action bar is pinned on top of the tab bar, and the page clears both', async () => {
    const page = await open('phone', true);
    const pinned = () => page.evaluate(() => {
      const a = document.getElementById('actions')!.getBoundingClientRect();
      const n = document.getElementById('nav')!.shadowRoot!.querySelector('nav')!.getBoundingClientRect();
      return { gap: Math.round((n.top - a.bottom) * 2) / 2, width: Math.round(a.width), equal: Math.abs(document.getElementById('refund')!.getBoundingClientRect().width - document.getElementById('fulfil')!.getBoundingClientRect().width) < 2 };
    });
    expect(await pinned()).toEqual({ gap: 0, width: 390, equal: true });
    await page.evaluate(() => scrollTo(0, 400));
    // The page is where it was sent and has been drawn there: the bar is read in its place on that frame.
    await page.waitForFunction(() => scrollY === 400);
    await updated(page);
    expect((await pinned()).gap).toBe(0);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForFunction(() => Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) <= 1);
    await updated(page);
    expect(await page.evaluate(() => {
      const last = document.querySelector('#filler p:last-child')!.getBoundingClientRect();
      return last.bottom <= document.getElementById('actions')!.getBoundingClientRect().top + 1;
    })).toBe(true);
  });
  test('native: the detail pane fills the screen; Esc closes it and focus returns', async () => {
    const page = await open('phone', true);
    await tap(page.locator('#open-detail'));
    await eventually(async () => {
      expect((await shell(page)).detail).toEqual([0, 0, 390, 720]);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('detail');
    });
    await page.keyboard.press('Escape');
    const s = await eventually(async () => {
      const s = await shell(page);
      expect(s.detail).toBeNull();
      return s;
    });
    expect(s.events.filter(([n]) => n === 'pm-detail-toggle').map(([, d]) => (d as { open: boolean }).open)).toEqual([true, false]);
  });
  test('native: mobile-nav="drawer" keeps the drawer, "none" removes the navigation', async () => {
    expect(await shell(await open('phone', true, 'mobile-nav=drawer'))).toMatchObject({ nav: 'drawer', native: true, toggle: true, back: true });
    expect(await shell(await open('phone', true, 'mobile-nav=none'))).toMatchObject({ nav: 'none', side: null, toggle: false });
  });
  test('turning the phone gives the layout of the new width', async () => {
    const page = await open('phone', true);
    await page.setViewportSize({ width: 844, height: 390 });
    await eventually(async () => expect(await shell(page)).toMatchObject({ size: 'tablet', nav: 'rail', presentation: 'rail', overflow: false }));
    await page.setViewportSize({ width: 390, height: 720 });
    await eventually(async () => expect(await shell(page)).toMatchObject({ size: 'phone', nav: 'bar' }));
  });
});

describe('native helpers and page transitions', () => {
  test('setMobile mirrors the mode on <html>; autoNative("always") turns it on', async () => {
    const page = await open('phone', false);
    expect(await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { setMobile(on: boolean): void; autoNative(when: string): () => void; isStandalone(): boolean } }).Prismora;
      const app = document.getElementById('app')!;
      const seen: unknown[] = [P.isStandalone(), document.documentElement.hasAttribute('mobile'), app.dataset.nav];
      P.autoNative('always');
      await new Promise((r) => setTimeout(r, 50));
      seen.push(document.documentElement.hasAttribute('mobile'), app.dataset.nav, getComputedStyle(document.getElementById('actions')!).position);
      P.setMobile(false);
      await new Promise((r) => setTimeout(r, 50));
      seen.push(document.documentElement.hasAttribute('mobile'), app.dataset.nav);
      return seen;
    })).toEqual([false, false, 'drawer', true, 'bar', 'sticky', false, 'drawer']);
  });
  test('syncThemeColor follows the colour mode; trackKeyboard and onBack clean up', async () => {
    const page = await open('phone', true);
    const r = await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { syncThemeColor(): () => void; trackKeyboard(): () => void; onBack(fn: () => void): () => void; haptic(k?: string): boolean } }).Prismora;
      const meta = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.content ?? null;
      const stop = P.syncThemeColor();
      const light = meta();
      document.documentElement.dataset.mode = 'dark';
      await new Promise((r) => setTimeout(r, 50));
      const dark = meta();
      stop();
      const stopKeys = P.trackKeyboard();
      stopKeys();
      let backs = 0;
      const off = P.onBack(() => { backs++; });
      off();
      return { light, dark, differ: light !== dark, removed: meta(), haptic: typeof P.haptic('light'), backs };
    });
    expect(r.light).toMatch(/^(rgb|oklch|color|oklab)/);
    expect(r).toMatchObject({ differ: true, removed: null, haptic: 'boolean', backs: 0 });
  });
  test('viewTransition runs the update, marks the kind while it animates, and clears the mark', async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 720 } });
    contexts.push(ctx);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.port}/tests/fixtures/app.html?native`);
    await page.waitForFunction(() => (window as unknown as { __ready?: boolean }).__ready);
    const r = await page.evaluate(async () => {
      const P = (window as unknown as { Prismora: { viewTransition(update: () => void, kind: string): Promise<void> } }).Prismora;
      const root = document.documentElement;
      let during: string | undefined;
      await P.viewTransition(() => { during = root.dataset.pmNav; document.getElementById('title')!.textContent = 'Order 1043'; }, 'push');
      const shift = getComputedStyle(root).getPropertyValue('--pm-nav-shift').trim();
      // The mark is cleared when the transition finishes, which a slow engine (WebKit on CI) reaches late: wait for it.
      for (let t = 0; t < 50 && root.dataset.pmNav; t++) await new Promise((r) => setTimeout(r, 100));
      return { during, shift, title: document.getElementById('title')!.textContent, after: root.dataset.pmNav ?? null };
    });
    expect(r).toEqual({ during: 'push', shift: '28%', title: 'Order 1043', after: null });
  });
});

describe('workspace switcher', () => {
  /** Each switcher button: shown, its width, whether the workspace's name is drawn. */
  const switcher = (page: Page) => page.evaluate(() => ['workspace', 'bar-workspace'].map((id) => {
    const b = document.getElementById(id)!.getBoundingClientRect();
    const name = document.querySelector('#workspace .pm-workspace-name')!.getBoundingClientRect();
    return { shown: b.width > 0 && b.height > 0, width: Math.round(b.width), name: id === 'workspace' && name.width > 1 };
  }));
  test('sidebar: the full-width button with the name; rail and icon sidebar: the avatar alone; tab bar: an avatar in the bar', async () => {
    const [side, bar] = await switcher(await open('desktop', false));
    expect(side).toMatchObject({ shown: true, name: true });
    expect(side!.width).toBeGreaterThan(200);
    expect(bar!.shown).toBe(false);
    for (const native of [false, true]) {
      const [rail, inBar] = await switcher(await open('tablet', native));
      expect(rail).toMatchObject({ shown: true, name: false });
      expect(rail!.width).toBeLessThanOrEqual(48);
      expect(inBar!.shown).toBe(false);
    }
    const phone = await open('phone', true);
    const [hidden, avatar] = await switcher(phone);
    expect(hidden!.shown).toBe(false);
    expect(avatar!.shown).toBe(true);
    // Its menu is a bottom sheet there, with the open workspace ticked.
    await tap(phone.locator('#bar-workspace'));
    await phone.waitForFunction(() => document.getElementById('workspace-menu')!.matches(':popover-open'));
    expect(await phone.evaluate(() => {
      const m = document.getElementById('workspace-menu')!;
      const tick = getComputedStyle(m.querySelector('[aria-checked="true"]')!, '::before');
      return { sheet: m.hasAttribute('data-sheet'), bottom: Math.round(m.getBoundingClientRect().bottom) === innerHeight, tick: tick.opacity, order: tick.order };
    })).toEqual({ sheet: true, bottom: true, tick: '1', order: '1' });
    // Picking another moves the tick.
    await tap(phone.locator('#workspace-menu [role="menuitemradio"]').nth(1));
    expect(await phone.locator('#workspace-menu [role="menuitemradio"]').evaluateAll((items) => items.map((i) => i.getAttribute('aria-checked')))).toEqual(['false', 'true']);
  });
  test('the name is still the button\'s name for assistive technology where only the avatar shows', async () => {
    const page = await open('tablet', true);
    await expect(page.getByRole('button', { name: 'Analytical Engines', exact: true }).count()).resolves.toBe(1);
    // The copy in the bar beside a tab bar too.
    const phone = await open('phone', true);
    await expect(phone.getByRole('button', { name: 'Analytical Engines', exact: true }).count()).resolves.toBe(1);
  });
});

describe('accessibility (axe, WCAG 2.2 AA)', () => {
  for (const size of ['phone', 'tablet', 'desktop'] as const) {
    for (const native of [false, true]) {
      if (size === 'desktop' && native) continue;
      test(`${size} ${native ? 'native' : 'web'}, with the menu and the detail pane open`, async () => {
        const page = await open(size, native);
        const AXE = await Bun.file(join(import.meta.dir, '../node_modules/axe-core/axe.min.js')).text();
        await page.addScriptTag({ content: AXE });
        const run = () => page.evaluate(async () => {
          const axe = (window as unknown as { axe: { run: (root: Document, o: unknown) => Promise<{ violations: { id: string; nodes: { target: unknown }[] }[] }> } }).axe;
          const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
          return r.violations.map((v) => `${v.id}: ${JSON.stringify(v.nodes.map((n) => n.target))}`);
        });
        expect(await run()).toEqual([]);
        // Each check is of the page with that part open: the wait is for the part, as the page passes without it too.
        const drawer = await page.evaluate(() => { const app = document.getElementById('app') as HTMLElement & { toggleNav(): void; navToggle: string | null }; if (app.navToggle !== 'drawer') return false; app.toggleNav(); return true; });
        if (drawer) await page.waitForFunction(() => (document.getElementById('app') as HTMLElement & { navOpen: boolean }).navOpen);
        await updated(page);
        expect(await run()).toEqual([]);
        await page.keyboard.press('Escape');
        await page.evaluate(() => (document.getElementById('app') as HTMLElement & { showDetail(): void }).showDetail());
        await page.waitForFunction(() => { const pane = document.querySelector('#app .pm-app-detail')?.getBoundingClientRect(); return !!pane && pane.width > 0 && pane.height > 0; });
        await updated(page);
        expect(await run()).toEqual([]);
      });
    }
  }
});

test('no console errors', async () => {
  for (const c of contexts) await c.close();
  expect(errors).toEqual([]);
});
