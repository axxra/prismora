/**
 * The browser helpers of `@prismora/elements/utils` in a real page: shortcuts, clipboard, stored state shared
 * between tabs, media queries, visibility, scroll lock, focus trap, gestures and file downloads.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, type BrowserContext, type Page } from 'playwright-core';
import { clipboardText, launch, serve } from './serve';

setDefaultTimeout(60_000);
const dir = mkdtempSync(join(tmpdir(), 'prismora-utils-'));
let browser: Browser;
let ctx: BrowserContext;
let server: ReturnType<typeof serve>;
let page: Page;
const errors: string[] = [];

const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Helpers</title></head><body style="margin:0">
<input id="field" aria-label="Field">
<div id="trap" style="padding:8px"><button id="t1">One</button><a id="t2" href="#x">Two</a><button id="t3" disabled>Off</button><button id="t4">Four</button></div>
<button id="outside">Outside</button>
<div id="pad" style="inline-size:200px;block-size:120px;background:#ddd;touch-action:none"></div>
<div style="block-size:2400px"></div><div id="far" style="block-size:40px">Far</div>
<nav class="pm-toc" id="toc"><a href="#s1">One</a><a href="#s2">Two</a><a href="#s%C3%B63">Three</a><a href="#nowhere">Gone</a></nav>
<h2 id="s1" style="scroll-margin-top:60px">One</h2><div style="block-size:900px"></div><h2 id="s2" style="scroll-margin-top:60px">Two</h2><div style="block-size:900px"></div><h2 id="sö3" style="scroll-margin-top:60px">Three</h2><div style="block-size:200px"></div>
<script type="module" src="/utils-entry.js"></script></body></html>`;

beforeAll(async () => {
  const built = await Bun.build({ entrypoints: [join(import.meta.dir, 'fixtures/utils-entry.ts')], outdir: dir, target: 'browser' });
  if (!built.success) throw new Error(built.logs.map(String).join('\n'));
  writeFileSync(join(dir, 'index.html'), HTML);
  server = serve(dir);
  browser = await launch();
  ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://localhost:${server.port}/`);
  await page.waitForFunction(() => 'u' in window);
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); rmSync(dir, { recursive: true, force: true }); });

type U = typeof import('../packages/elements/src/utils');
declare const u: U;
declare const m: typeof import('../packages/elements/src/motion');
declare const adoptDocumentStyles: typeof import('../packages/elements/src/register').adoptDocumentStyles;
declare const layers: typeof import('../packages/elements/src/styles/layers').default;

test('document styles are adopted once across and within calls', async () => {
  expect(await page.evaluate(() => {
    const before = [...document.adoptedStyleSheets];
    const app = new CSSStyleSheet();
    try {
      document.adoptedStyleSheets = [app];
      adoptDocumentStyles([layers, layers]);
      adoptDocumentStyles([layers]);
      const sheets = document.adoptedStyleSheets;
      return [sheets.length, sheets[0] === app, sheets[1] === layers.styleSheet];
    } finally { document.adoptedStyleSheets = before; }
  })).toEqual([2, true, true]);
});

const log = () => page.evaluate(() => (window as unknown as { log: string[] }).log);

test('hotkey: modifier shortcuts, sequences, symbols; plain keys wait while typing; the returned function removes it', async () => {
  await page.evaluate(() => {
    const w = window as unknown as { log: string[]; offs: (() => void)[] };
    w.log = [];
    w.offs = [
      u.hotkey('mod+k', () => w.log.push('palette')),
      u.hotkey('g o', () => w.log.push('go orders')),
      u.hotkey('?', () => w.log.push('help')),
      u.hotkey('n, shift+n', (e) => w.log.push(e.shiftKey ? 'new window' : 'new')),
      u.hotkey('escape', () => w.log.push('escape')),
    ];
  });
  await page.keyboard.press('Control+k');
  await page.keyboard.press('g');
  await page.keyboard.press('o');
  await page.keyboard.press('Shift+?');
  await page.keyboard.press('n');
  await page.keyboard.press('Shift+N');
  expect(await log()).toEqual(['palette', 'go orders', 'help', 'new', 'new window']);
  // Typing in a field: letters are text, Ctrl+K and Escape still work.
  await page.locator('#field').focus();
  await page.keyboard.type('gon?');
  expect(await page.locator('#field').inputValue()).toBe('gon?');
  await page.keyboard.press('Control+k');
  await page.keyboard.press('Escape');
  expect((await log()).slice(5)).toEqual(['palette', 'escape']);
  await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); for (const off of (window as unknown as { offs: (() => void)[] }).offs) off(); });
  await page.keyboard.press('Control+k');
  expect(await log()).toHaveLength(7);
  expect(await page.evaluate(() => [u.hotkeyLabel('mod+k'), u.hotkeyLabel('g o'), u.hotkeyLabel('shift+enter')])).toEqual(['Ctrl+K', 'G O', 'Shift+Enter']);
});

test('copyText writes to the clipboard', async () => {
  expect(await page.evaluate(() => u.copyText('INV-4812'))).toBe(true);
  expect(await clipboardText(page)).toBe('INV-4812');
});

test('persisted: survives a reload, follows another tab, rejects a stored value of the wrong shape', async () => {
  await page.evaluate(() => {
    const w = window as unknown as { seen: unknown[]; view: import('../packages/elements/src/utils/storage').Persisted<{ density: string; columns: string[] }> };
    w.seen = [];
    w.view = u.persisted('orders:view', { density: 'comfortable', columns: ['id'] });
    w.view.subscribe((v) => w.seen.push(v));
    w.view.set({ density: 'compact', columns: ['id', 'total'] });
  });
  expect(await page.evaluate(() => localStorage.getItem('orders:view'))).toBe('{"density":"compact","columns":["id","total"]}');
  // Another tab changes it.
  const other = await ctx.newPage();
  await other.goto(`http://localhost:${server.port}/`);
  await other.waitForFunction(() => 'u' in window);
  expect(await other.evaluate(() => u.persisted('orders:view', { density: 'comfortable', columns: ['id'] }).get())).toEqual({ density: 'compact', columns: ['id', 'total'] });
  await other.evaluate(() => u.persisted('orders:view', { density: 'x', columns: [] as string[] }).set({ density: 'spacious', columns: [] }));
  await page.waitForFunction(() => (window as unknown as { seen: unknown[] }).seen.length === 3);
  expect(await page.evaluate(() => (window as unknown as { seen: { density: string }[] }).seen.map((v) => v.density))).toEqual(['comfortable', 'compact', 'spacious']);
  await other.evaluate(() => localStorage.clear());
  await page.waitForFunction(() => 'seen' in window && Array.isArray(window.seen) && window.seen.length === 4);
  expect(await page.evaluate(() => 'seen' in window && Array.isArray(window.seen) && window.seen.at(-1))).toEqual({ density: 'comfortable', columns: ['id'] });
  await other.close();
  // A stored value that fails the check falls back to the initial one; broken JSON too.
  expect(await page.evaluate(() => {
    localStorage.setItem('bad', '{"n":"text"}'); localStorage.setItem('broken', '{oops');
    const isN = (v: unknown): v is { n: number } => typeof (v as { n?: unknown })?.n === 'number';
    return [u.persisted('bad', { n: 1 }, { validate: isN }).get(), u.persisted('broken', { n: 2 }).get()];
  })).toEqual([{ n: 1 }, { n: 2 }]);
  expect(await page.evaluate(() => { const w = window as unknown as { view: ReturnType<U['persisted']> }; w.view.clear(); return [localStorage.getItem('orders:view'), w.view.get()]; })).toEqual([null, { density: 'comfortable', columns: ['id'] }]);
});

test('breakpoints and media queries follow the window', async () => {
  await page.setViewportSize({ width: 1280, height: 700 });   // desktop starts at 64rem (1024 px)
  await page.evaluate(() => { const w = window as unknown as { bps: string[] }; w.bps = []; u.watchBreakpoint((bp) => w.bps.push(bp)); });
  await page.setViewportSize({ width: 800, height: 700 });
  await page.waitForFunction(() => (window as unknown as { bps: string[] }).bps.length === 2);
  await page.setViewportSize({ width: 390, height: 700 });
  await page.waitForFunction(() => (window as unknown as { bps: string[] }).bps.length === 3);
  expect(await page.evaluate(() => [(window as unknown as { bps: string[] }).bps, u.breakpoint()])).toEqual([['desktop', 'tablet', 'phone'], 'phone']);
  await page.setViewportSize({ width: 1000, height: 700 });
});

test('inView reports an element scrolling into view, once', async () => {
  await page.evaluate(() => { const w = window as unknown as { views: boolean[] }; w.views = []; u.inView(document.getElementById('far')!, (v) => w.views.push(v), { once: true }); });
  await page.waitForTimeout(100);
  await page.evaluate(() => document.getElementById('far')!.scrollIntoView());
  await page.waitForFunction(() => (window as unknown as { views: boolean[] }).views.includes(true));
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => (window as unknown as { views: boolean[] }).views)).toEqual([false, true]);
});

test('lockScroll stops the page, stacks, and puts everything back', async () => {
  const state = () => page.evaluate(() => [document.documentElement.style.overflow, document.documentElement.clientWidth]);
  const [, width] = await state();
  await page.evaluate(() => { const w = window as unknown as { a: () => void; b: () => void }; w.a = u.lockScroll(); w.b = u.lockScroll(); });
  expect(await state()).toEqual(['hidden', width!]);   // the content does not jump sideways
  await page.evaluate(() => { const w = window as unknown as { a: () => void }; w.a(); w.a(); });
  expect((await state())[0]).toBe('hidden');
  await page.evaluate(() => (window as unknown as { b: () => void }).b());
  expect(await state()).toEqual(['', width!]);
});

test('trapFocus keeps Tab inside, skips disabled controls, and returns focus when released', async () => {
  await page.locator('#outside').focus();
  await page.evaluate(() => { (window as unknown as { release: () => void }).release = u.trapFocus(document.getElementById('trap')!); });
  const active = () => page.evaluate(() => document.activeElement?.id);
  expect(await active()).toBe('t1');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await active()).toBe('t4');
  await page.keyboard.press('Tab');
  expect(await active()).toBe('t1');
  await page.keyboard.press('Shift+Tab');
  expect(await active()).toBe('t4');
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  expect(await active()).toBe('outside');
});

test('longPress fires after a hold, not after a move or a quick tap', async () => {
  await page.evaluate(() => { const w = window as unknown as { presses: number }; w.presses = 0; u.longPress(document.getElementById('pad')!, () => { w.presses++; }, 150); });
  const box = (await page.locator('#pad').boundingBox())!;
  const presses = () => page.evaluate(() => (window as unknown as { presses: number }).presses);
  await page.mouse.click(box.x + 20, box.y + 20);
  await page.waitForTimeout(200);
  expect(await presses()).toBe(0);
  await page.mouse.move(box.x + 20, box.y + 20);
  await page.mouse.down();
  await page.mouse.move(box.x + 80, box.y + 20);
  await page.waitForTimeout(200);
  await page.mouse.up();
  expect(await presses()).toBe(0);
  await page.mouse.down();
  await page.waitForTimeout(220);
  await page.mouse.up();
  expect(await presses()).toBe(1);
});

test('swipe reports the direction of a touch drag', async () => {
  expect(await page.evaluate(() => {
    const pad = document.getElementById('pad')!;
    const got: string[] = [];
    const off = u.swipe(pad, (d) => got.push(d));
    const fire = (type: string, x: number, y: number) => pad.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', clientX: x, clientY: y, bubbles: true }));
    fire('pointerdown', 150, 50); fire('pointerup', 40, 60);     // left
    fire('pointerdown', 50, 20); fire('pointerup', 55, 110);     // down
    fire('pointerdown', 50, 50); fire('pointerup', 70, 60);      // too short
    fire('pointerdown', 50, 50); fire('pointerup', 120, 120);    // diagonal: neither
    off();
    fire('pointerdown', 150, 50); fire('pointerup', 40, 60);
    return got;
  })).toEqual(['left', 'down']);
});

test('downloadCsv saves a file Excel can read', async () => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => u.downloadCsv('orders', [{ id: '#4812', customer: 'Renée', total: 120 }])),
  ]);
  expect(download.suggestedFilename()).toBe('orders.csv');
  const bytes = new Uint8Array(await Bun.file((await download.path())!).arrayBuffer());
  // Starts with a UTF-8 byte-order mark, so Excel reads "Renée" correctly.
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(new TextDecoder().decode(bytes.slice(3))).toBe('id,customer,total\r\n#4812,Renée,120');
});

test('downloadCsv also saves CSV text made already, with the same byte-order mark', async () => {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.evaluate(() => u.downloadCsv('made.csv', 'a,b\r\n1,2')),
  ]);
  expect(download.suggestedFilename()).toBe('made.csv');
  const saved = await download.path();
  if (!saved) throw new Error('the file was not saved');
  const bytes = new Uint8Array(await Bun.file(saved).arrayBuffer());
  expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
  expect(new TextDecoder().decode(bytes.slice(3))).toBe('a,b\r\n1,2');
});

test('motionLevel reads the motion of the component a part is drawn in, across its shadow root, as reducedMotion does', async () => {
  expect(await page.evaluate(() => {
    const host = document.createElement('div');
    host.dataset['motion'] = 'reduced';
    const inner = document.createElement('span');
    host.attachShadow({ mode: 'open' }).append(inner);
    document.body.append(host);
    const level = [m.motionLevel(inner), u.prefersReducedMotion()];
    host.dataset['motion'] = 'none';
    level.push(m.motionLevel(inner));
    host.remove();
    return level;
  })).toEqual(['reduced', false, 'none']);
});

test('no errors were logged', () => {
  expect(errors).toEqual([]);
});

test('followHeadings: the link of the section being read is aria-current, by where a link lands, and the last one at the end of the page', async () => {
  const current = () => page.evaluate(() => [...document.querySelectorAll('#toc [aria-current]')].map((a) => `${a.textContent}:${a.getAttribute('aria-current')}`));
  const at = async (y: number) => { await page.evaluate((top) => scrollTo(0, top), y); await page.evaluate(() => new Promise(requestAnimationFrame)); await page.evaluate(() => new Promise(requestAnimationFrame)); };
  await at(0);
  await page.evaluate(() => { (window as unknown as { offToc: () => void }).offToc = u.followHeadings(document.getElementById('toc')!); });
  // Before any heading reaches the top, the first.
  expect(await current()).toEqual(['One:location']);
  // A link to a heading lands it at its scroll-margin-top: that link is the one marked (and an encoded id is found).
  await page.evaluate(() => document.getElementById('s2')!.scrollIntoView());
  await at(await page.evaluate(() => scrollY));
  expect(await current()).toEqual(['Two:location']);
  await at(await page.evaluate(() => scrollY - 30));
  expect(await current()).toEqual(['One:location']);
  // The last section is too short to reach the top: at the end of the page it is the one shown.
  await at(1e6);
  expect(await current()).toEqual(['Three:location']);
  await page.evaluate(() => (window as unknown as { offToc: () => void }).offToc());
  await at(0);
  expect(await current()).toEqual(['Three:location']);
  // The page's scroll-padding-top (room for a sticky header) is part of where a link lands.
  await page.evaluate(() => {
    document.documentElement.style.scrollPaddingTop = '80px';
    (window as unknown as { offToc: () => void }).offToc = u.followHeadings(document.getElementById('toc')!);
  });
  await page.evaluate(() => document.getElementById('s2')!.scrollIntoView());
  await at(await page.evaluate(() => scrollY));
  expect(await current()).toEqual(['Two:location']);
  await page.evaluate(() => {
    (window as unknown as { offToc: () => void }).offToc();
    document.documentElement.style.scrollPaddingTop = '';
  });
  await page.evaluate(() => scrollTo(0, 0));
});

test('followHeadings: inside a scrolling container, and onChange instead of marking the links', async () => {
  const seen = await page.evaluate(async () => {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:white';
    box.innerHTML = '<nav id="box-toc"><a href="#b1">B1</a><a href="#b2">B2</a></nav><h2 id="b1">B1</h2><div style="height:900px"></div><h2 id="b2">B2</h2><div style="height:2000px"></div>';
    document.body.append(box);
    const toc = box.querySelector('nav')!;
    const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const ids: string[] = [];
    const offMark = u.followHeadings(toc);
    const offTell = u.followHeadings(toc, { onChange: (id) => ids.push(id) });
    const before = toc.querySelector('[aria-current]')?.textContent;
    document.getElementById('b2')!.scrollIntoView();
    await frames();
    const after = toc.querySelector('[aria-current]')?.textContent;
    offMark(); offTell(); box.remove();
    return { before, after, ids };
  });
  // The page did not scroll, the container did: the mark still follows it, and onChange is told each change.
  expect(seen).toEqual({ before: 'B1', after: 'B2', ids: ['b1', 'b2'] });
});

test('part, refs and closestTarget: a missing part throws, naming its selector; a delegated click finds its button', async () => {
  expect(await page.evaluate(() => {
    const box = document.createElement('div');
    box.innerHTML = '<p data-ref="total">12</p><button data-action="pay"><span>Pay</span></button>';
    const ref = u.refs(box);
    let missing = '';
    try { ref('none'); } catch (e) { missing = e instanceof Error ? e.message : ''; }
    let found = '';
    box.addEventListener('click', (e) => { found = u.closestTarget(e, '[data-action]')?.dataset['action'] ?? ''; });
    u.part(box, 'span').click();
    return [ref('total').textContent, u.part(box, 'button').localName, missing, found];
  })).toEqual(['12', 'button', 'Nothing matches [data-ref="none"] in this markup', 'pay']);
});
