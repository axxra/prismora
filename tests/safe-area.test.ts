/**
 * A phone held sideways, with a page that draws under its notch (`viewport-fit=cover`): no text and no control lies
 * inside the screen's side insets, in the app shell, in the blocks of a site and in what opens over a page, from left
 * to right and from right to left. A column at the side takes its inset up, so what stands beside it starts at its
 * usual space. A screen without insets draws everything where it always was.
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { BROWSER, elementsDefined, launch, serve, settle, updated } from './serve';

/** What the whole bundle puts on the page. */
declare const Prismora: Pick<typeof import('../packages/elements/src/toast'), 'toast'>;

setDefaultTimeout(30_000);
/** What an iPhone with a Dynamic Island reports when it is turned. */
const INSETS = { top: 0, left: 59, right: 59, bottom: 21 } as const;
const SCREEN = { width: 852, height: 393 } as const;
let browser: Browser;
let server: ReturnType<typeof serve>;
let page: Page;

beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  page = await (await browser.newContext({ viewport: SCREEN, reducedMotion: 'reduce' })).newPage();
  const css = '/packages/elements/css/dist/prismora.css';
  await page.route('**/safe-area.html', (route) => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Page</title>
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><link rel="icon" href="data:,"><link rel="stylesheet" href="${css}">
    <script type="module" src="/packages/elements/dist/prismora.standalone.js"></script></head><body></body></html>` }));
  await page.goto(`http://localhost:${server.port}/safe-area.html`);
  await page.waitForFunction(() => !!customElements.get('pm-button'));
  await elementsDefined(page);
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

/** The screen's insets: Chrome is told as a phone tells it, the others through the variables that hold them. */
async function insets(on: boolean) {
  if (BROWSER === 'chromium') {
    const client = await page.context().newCDPSession(page);
    await client.send('Emulation.setSafeAreaInsetsOverride', { insets: on ? INSETS : { top: 0, left: 0, right: 0, bottom: 0 } });
    await client.detach();
    return;
  }
  await page.evaluate(([on, sides]) => {
    for (const [side, size] of Object.entries(sides)) document.documentElement.style.setProperty(`--pm-safe-${side}`, on ? `${size}px` : null);
  }, [on, INSETS] as const);
}

async function show(html: string, dir: 'ltr' | 'rtl' = 'ltr') {
  await page.evaluate(([html, dir]) => { Prismora.toast.dismiss(); document.documentElement.dir = dir; document.body.innerHTML = html; scrollTo(0, 0); }, [html, dir] as const);
  await elementsDefined(page);
  await updated(page);
  await settle(page);
}

/** Everything a reader has to see whole, with its left and right edge: text, icons and controls with a fill or an edge. */
const drawn = () => page.evaluate(() => {
  const all = (root: ParentNode): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const found: { what: string; left: number; right: number }[] = [];
  for (const el of all(document.body)) {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const boxes: DOMRect[] = [];
    const look = getComputedStyle(el);
    const painted = look.backgroundImage !== 'none' || look.boxShadow !== 'none' || look.borderLeftWidth !== '0px' || !/^(transparent|rgba\(\d+, \d+, \d+, 0\))$/.test(look.backgroundColor);
    if (el.matches('svg') || (painted && el.matches('a[href], button, input, select, textarea, summary, [role="button"], [role="menuitem"]'))) boxes.push(el.getBoundingClientRect());
    for (const node of el.childNodes) {
      if (!(node instanceof Text) || !node.data.trim() || el.matches('script, style, title')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      boxes.push(...range.getClientRects());
    }
    // Text for screen readers alone is one pixel in size.
    const seen = el.getBoundingClientRect();
    if (seen.width <= 1 || seen.height <= 1) continue;
    for (const { left, right, width } of boxes) if (width > 1) found.push({ what: `${el.localName}${[...el.classList].map((c) => `.${c}`).join('')} ${JSON.stringify((el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30))}`, left: Math.round(left), right: Math.round(right) });
  }
  return found;
});
const under = async () => (await drawn()).filter(({ left, right }) => left < INSETS.left || right > SCREEN.width - INSETS.right).map(({ what, left, right }) => `${what} ${left} to ${right}`);

const TEXT = '<p>Every plan starts with a free month and can be ended at any time. Prices are without tax, and a year costs as much as ten months, which is why most teams choose it.</p>';
const NAV = '<pm-nav-item href="#a" label="Overview" icon="home" current></pm-nav-item><pm-nav-item href="#b" label="Orders" icon="box"></pm-nav-item><pm-nav-item href="#c" label="Customers" icon="users"></pm-nav-item>';
const shell = (attributes: string) => `<pm-app ${attributes}>
  <aside class="pm-app-side" aria-label="Workspace"><a class="pm-brand" href="#home"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a><pm-nav label="Main">${NAV}</pm-nav>
    <div class="pm-app-side-footer"><pm-button variant="ghost" tone="neutral" icon icon-start="user" label="Account"></pm-button></div></aside>
  <div class="pm-app-main"><pm-app-bar heading="Orders" nav-toggle><pm-button slot="end" variant="ghost" tone="neutral" icon icon-start="bell" label="Notifications"></pm-button></pm-app-bar>
    <main class="pm-app-content"><h1>Orders</h1>${TEXT}<pm-button block>Export</pm-button></main></div>
  <aside class="pm-app-detail" aria-label="Customer"><h2>Ada Lovelace</h2>${TEXT}<pm-button block>Call</pm-button></aside></pm-app>`;
const classes = `<div class="pm-app"><aside class="pm-app-side" aria-label="Workspace"><a class="pm-brand" href="#home">Lumen</a><nav class="pm-nav" aria-label="Main"><a href="#a">Overview</a></nav></aside>
  <div class="pm-app-main"><header class="pm-app-bar"><strong>Orders</strong><span class="pm-spacer"></span><button class="pm-button">New</button></header><main class="pm-app-content">${TEXT}</main></div></div>`;
const site = `<a class="pm-skip-link" href="#main">Skip to content</a><div class="pm-banner" data-tone="info"><span class="pm-banner-body">${TEXT}</span><button class="pm-button pm-banner-close" data-size="sm">Close</button></div><pm-banner dismissible>${TEXT}</pm-banner>
  <header class="pm-site-header"><a class="pm-brand" href="#home">Lumen</a><div class="pm-site-actions"><button class="pm-button">Sign in</button></div></header>
  <main id="main"><section class="pm-hero" data-layout="split"><div class="pm-hero-copy"><h1>Plans</h1>${TEXT}</div><div>${TEXT}</div></section><section class="pm-site-section"><h2>Pricing</h2>${TEXT}</section>
  <div class="pm-container">${TEXT}</div><div class="pm-page">${TEXT}</div><div class="pm-docs"><nav class="pm-docs-nav" aria-label="Docs"><a href="#a">Start</a></nav><article class="pm-docs-main">${TEXT}</article></div></main>
  <footer class="pm-site-footer"><nav aria-label="Product"><h2>Product</h2><a href="#a">Changes</a></nav><p>${TEXT}</p></footer>`;

/** Something over a page whose own text is far from the edges. */
const over = (html: string) => `<main style="inline-size: 20rem; margin-inline: auto">${TEXT}</main>${html}`;
const drawer = (attributes: string) => over(`<pm-drawer open heading="Filters" description="Narrow the list." ${attributes}><pm-input label="Name"></pm-input>${TEXT}<pm-button slot="footer">Apply</pm-button></pm-drawer>`);
/** What is drawn at the edge of the screen: its name, its markup, and what somebody does before looking. */
const LAYOUTS: [name: string, html: string, act?: () => Promise<unknown>][] = [
  ['the shell of a native app, with a rail', shell('mobile')],
  ['the shell with its detail pane beside the page', shell('mobile detail-open')],
  ['the shell on the web', shell('')],
  ['the shell with its menu open over the page', shell(''), () => page.locator('pm-app-bar').locator('[part="nav-toggle"]').click()],
  ['the shell with a drawer open over the page', shell('tablet-nav="drawer"'), () => page.locator('pm-app-bar').locator('[part="nav-toggle"]').click()],
  ['the shell with its detail pane over the page', shell('detail-open')],
  ['the shell with a whole sidebar', shell('tablet-nav="sidebar"')],
  ['the shell with its navigation in a row', shell('layout="top"')],
  ['the shell written with classes', classes],
  ['the blocks of a site', site],
  ['the blocks of a site, with the skip link in focus', site, () => page.locator('.pm-skip-link').focus()],
  ['a full-screen workspace', `<div class="pm-pane" data-screen><div class="pm-cluster"><button class="pm-button">Open</button><span class="pm-spacer"></span><button class="pm-button">Save</button></div><div class="pm-pane-body">${TEXT}</div></div>`],
  ['a full-screen workspace with room at its edges', `<div class="pm-pane" data-screen data-inset><div class="pm-cluster"><button class="pm-button">Open</button><span class="pm-spacer"></span><button class="pm-button">Save</button></div><div class="pm-pane-body">${TEXT}</div></div>`],
  ['one centred column', `<main class="pm-centered-page" style="--pm-container: 100%">${TEXT}</main>`],
  ['floating buttons', over('<pm-fab label="Create" icon="plus"></pm-fab><pm-fab label="Create" icon="plus" position="start"></pm-fab><button class="pm-button pm-fab">New</button><button class="pm-button pm-fab" data-position="start">New</button><div class="pm-display-corner"><button class="pm-button">Mode</button></div>')],
  ['the cookie notice', over('<pm-cookie-consent heading="We use cookies" storage-key="safe-area">To keep you signed in.</pm-cookie-consent>')],
  ['a drawer at the end', drawer('')],
  ['a drawer at the start', drawer('side="start"')],
  ['a drawer as wide as the screen', drawer('size="full"')],
  ['a drawer at the top', drawer('side="top"')],
  ['a drawer at the bottom', drawer('side="bottom"')],
  ['a wide dialog', over(`<pm-dialog open size="lg" heading="Terms">${TEXT}<pm-button slot="footer">Agree</pm-button></pm-dialog>`)],
  ['a dialog as large as the screen', over(`<pm-dialog open size="full" heading="Terms">${TEXT}<pm-button slot="footer">Agree</pm-button></pm-dialog>`)],
  ['a picture as large as the screen', over('<pm-image src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22900%22 height=%22500%22/%3E" alt="Sea" zoomable></pm-image>'), () => page.locator('pm-image').locator('.pm-image-zoom').click()],
  ['a tooltip at the end', over('<div class="pm-container pm-cluster pm-justify-end"><button class="pm-button" id="archive" aria-label="Archive">A</button><pm-tooltip for="archive">Archive the whole conversation</pm-tooltip></div>'), () => page.locator('#archive').focus()],
  ['a menu that opens toward the end', over(`<div style="position: absolute; inset-inline-start: 37rem"><pm-button popovertarget="more">More</pm-button><pm-menu id="more"><button role="menuitem">Move this order to another list</button></pm-menu></div>`), () => page.locator('[popovertarget]').click()],
  ['a popover that opens at the end of its button', over(`<div style="position: absolute; inset-inline-start: 27rem"><pm-button popovertarget="about">About</pm-button><pm-popover id="about" placement="end">${TEXT}</pm-popover></div>`), () => page.locator('[popovertarget]').click()],
  ...(['bottom-end', 'bottom-start', 'top-end', 'top-start'] as const).map((position): [string, string, () => Promise<unknown>] => [`a toast at ${position}`, over(`<pm-toaster position="${position}"></pm-toaster>`), () => page.evaluate(() => { Prismora.toast({ title: 'Saved', duration: 0, action: { label: 'Undo', onClick() {} } }); })]),
];

describe('inside the insets of the screen', () => {
  for (const dir of ['ltr', 'rtl'] as const) {
    for (const [name, html, act] of LAYOUTS) {
      test(`${name}, ${dir}`, async () => {
        await insets(true);
        await show(html, dir);
        await act?.();
        await page.mouse.move(SCREEN.width / 2, SCREEN.height - 1); // away from what was pressed
        await settle(page);
        expect(await under(), 'text and controls under the notch').toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 'the page scrolls sideways').toBe(0);
      });
    }
  }
});

/** The space between the edges of two parts, and what a variable is on this screen, in pixels. */
const between = (from: string, to: string) => page.evaluate(([from, to]) => {
  const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
  return Math.round((box(to)?.left ?? NaN) - (box(from)?.right ?? NaN));
}, [from, to] as const);
const size = (value: string) => page.evaluate((value) => {
  const probe = document.createElement('div');
  probe.style.cssText = `position: absolute; inline-size: ${value}`;
  document.body.append(probe);
  const { width } = probe.getBoundingClientRect();
  probe.remove();
  return Math.round(width);
}, value);

test('a column at the side takes the inset up: the page beside it keeps its usual space', async () => {
  await insets(true);
  await show(shell('mobile detail-open'));
  const gutter = await size('var(--pm-gutter)');
  expect(gutter).toBeLessThan(INSETS.left);
  expect(await between('.pm-app-side', 'main h1')).toBe(gutter);
  expect(await between('main pm-button', '.pm-app-detail')).toBe(gutter);
  expect(await size('var(--pm-safe-x)')).toBe(INSETS.left);
});

test('a screen without insets keeps every space as it is', async () => {
  await insets(false);
  /** Each part's space to the edges of the screen, left and right. */
  const edges = (selector: string) => page.evaluate((selector) => {
    const el = document.querySelector(selector);
    const range = document.createRange();
    if (el) range.selectNodeContents(el);
    const { left, right } = range.getBoundingClientRect();
    return [Math.round(left), Math.round(document.documentElement.clientWidth - right)];
  }, selector);
  const [gutter, small, side, pad] = [await size('var(--pm-gutter)'), await size('var(--pm-space-4)'), await size('5rem'), await size('var(--pm-space-6)')];
  await show(shell('mobile'));
  expect(await edges('.pm-app-content')).toEqual([side + gutter, gutter]);
  await show(site);
  for (const part of ['.pm-site-section', '.pm-container', '.pm-page', '.pm-site-footer']) expect(await edges(part), part).toEqual([gutter, gutter]);
  expect((await edges('.pm-site-header'))[1]).toBe(gutter);
  expect((await edges('.pm-banner'))[1]).toBe(small);
  await show(over('<button class="pm-button pm-fab">New</button>'));
  expect(await page.evaluate(() => innerWidth - (document.querySelector('.pm-fab')?.getBoundingClientRect().right ?? NaN))).toBeCloseTo(pad, 1);
});
