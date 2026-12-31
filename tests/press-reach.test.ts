/**
 * A press reaches what it began on, wherever on it the mouse is: a part that gives under a press, or lays a layer over
 * what is around it, still has the mouse when the button is let go. A browser sends no click where the two differ. A real
 * mouse, at the far ends of every part that can be pressed, of every element, in every template and on both kinds of ground
 * that move a part under it.
 */
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import pixelmatch from 'pixelmatch';
import type { Browser, Page } from 'playwright-core';
import { PNG } from 'pngjs';
import { openLooks } from './looks';
import { launch, serve } from './serve';
import { PIECES, TEMPLATES, dress, lots, together } from './states';

setDefaultTimeout(240_000);
let browser: Browser;
let repo: ReturnType<typeof serve>;
beforeAll(async () => { repo = serve(join(import.meta.dir, '..')); browser = await launch(); }, 60_000);
afterAll(async () => { await browser?.close(); repo?.stop(true); });

/** The part under a point that a press would reach, through shadow roots, and a place to press each at: its far ends. */
function install(): void {
  const PARTS = 'a[href], button, summary, label, select, [role="button"], [role="option"], [role="tab"], [role^="menuitem"]';
  const at = (x: number, y: number): Element | null => {
    let el = document.elementFromPoint(x, y);
    while (el?.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(x, y); if (!inner || inner === el) break; el = inner; }
    // Over text that an element was given, the answer is the element itself: the part is the one that shows the text.
    const within = [...el?.shadowRoot?.querySelectorAll(PARTS) ?? []].filter((e) => { const r = e.getBoundingClientRect(); return x >= r.left && x < r.right && y >= r.top && y < r.bottom; });
    return partOf(within.at(-1) ?? el);
  };
  const partOf = (el: Element | null | undefined): Element | null => {
    for (let e = el ?? null; e;) {
      if (e.matches(PARTS)) return e;
      const root = e.getRootNode();
      e = e.assignedSlot ?? e.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
    }
    return null;
  };
  // What the browser itself says was under the mouse: it sends a click to what both have in common.
  const under = (e: Event): Element | null => e.composedPath().find((el): el is Element => el instanceof Element && el.matches(PARTS)) ?? null;
  addEventListener('pointerdown', (e) => { pressed.part = under(e); pressed.end = undefined; pressed.clicked = false; pressed.heard = true; }, true);
  addEventListener('pointerup', (e) => { pressed.end = under(e); }, true);
  const found: Element[] = [];
  const pressed: { part?: Element | null; end?: Element | null | undefined; clicked?: boolean; heard?: boolean } = {};
  // Nothing opens, is sent or followed.
  addEventListener('click', (e) => { pressed.clicked ||= e.isTrusted; }, true);
  for (const type of ['click', 'submit', 'dragstart', 'contextmenu']) addEventListener(type, (e) => { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  Object.assign(window, {
    reach: {
      points(step: number): [number, number, number][] {
        const ends = new Map<Element, [number, number][]>();
        for (let y = 2; y < innerHeight - 2; y += step) for (let x = 2; x < innerWidth - 2; x += step) {
          const part = at(x, y);
          if (!part || part.matches(':disabled, [aria-disabled="true"], label:has(:disabled)')) continue;
          // A whole pixel within it: engines round the last part of one differently.
          if ([[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx = 0, dy = 0]) => at(x + dx, y + dy) !== part)) continue;
          const seen = ends.get(part);
          if (seen) seen.push([x, y]); else ends.set(part, [[x, y]]);
        }
        return [...ends].flatMap(([part, all]) => {
          const n = found.push(part) - 1;
          const [first, last] = [all[0], all[all.length - 1]];
          const right = all.reduce((a, b) => (b[0] > a[0] ? b : a));
          return [...new Set([first, right, last])].filter((p) => !!p).map(([x, y]): [number, number, number] => [n, x, y]);
        });
      },
      async end(): Promise<string | undefined> {
        // Firefox tells the page of a press a moment after the test made it, and of some never.
        for (let i = 0; i < 30 && !(pressed.heard && pressed.end !== undefined); i++) await new Promise((done) => { requestAnimationFrame(done); });
        const { part, end, clicked, heard } = pressed;
        pressed.heard = false;
        if (!heard || end === undefined) return undefined;
        // A native select opens the system's list, and an engine need not say more of that.
        if (!part || (end === part && (clicked || part.localName === 'select'))) return '';
        const root = part.getRootNode();
        // A field's label has done its work once the field has the focus, which may bring it into view.
        if (part.localName === 'label' && root instanceof ShadowRoot && document.activeElement === root.host) return '';
        return `${root instanceof ShadowRoot ? `${root.host.localName}: ` : ''}${part.localName}.${[...part.classList].join('.')}`;
      },
    },
  });
}
interface Reach { points(step: number): [number, number, number][]; /** What lost the press, '' when nothing did. `undefined`: the page did not hear of all of it. */ end(): Promise<string | undefined> }
declare global { interface Window { reach: Reach } }

/** The parts of the page as it stands that lose a press at one of their ends, and how many presses were made. */
async function lost(page: Page): Promise<{ lost: string[]; presses: number }> {
  await page.addScriptTag({ content: `(${install.toString()})();` });
  const missed = new Set<string>();
  let presses = 0;
  for (const [, x, y] of await page.evaluate(() => window.reach.points(10))) {
    let part: string | undefined;
    // A browser with much to do now and then drops a press. What a style loses it loses each time.
    for (let tries = 0, times = 0; tries < 8 && part !== '' && times < 3; tries++) {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.up();
      part = await page.evaluate(() => window.reach.end());
      if (part) times++;
    }
    presses++;
    if (part === undefined) missed.add(`a press at ${x}, ${y} that the page did not hear of`);
    if (part) missed.add(part);
  }
  return { lost: [...missed].sort(), presses };
}

test('what a button opens begins where the button begins, and the button stays pressed until it closes', async () => {
  const opens = (id: string, el: string) => `<pm-button variant="ghost" tone="neutral" popovertarget="${id}" aria-haspopup="menu">Open the list</pm-button>${el}`;
  const { page } = await openLooks(browser, repo.port, `<div style="padding: 40px 400px">${opens('m', '<pm-menu id="m"><button role="menuitem">Copy</button></pm-menu>')}</div>`, { mode: 'dark' });
  for (const surface of ['', 'neumorphic']) for (const dir of ['ltr', 'rtl'] as const) {
    await dress(page, { surface, dark: true, dir });
    const drawn = () => page.evaluate(() => {
      const b = document.querySelector('pm-button')?.shadowRoot?.querySelector('button');
      const m = document.getElementById('m');
      if (!b || !m) throw new Error('not drawn');
      const [r, o, s] = [b.getBoundingClientRect(), m.getBoundingClientRect(), getComputedStyle(b)];
      return { look: `${s.backgroundColor} ${s.boxShadow}`, off: Math.abs(Math.round(document.documentElement.dir === 'rtl' || document.dir === 'rtl' ? r.right - o.right : o.left - r.left)) };
    });
    const rest = await drawn();
    await page.locator('pm-button').click();
    await page.mouse.move(5, 5);
    const open = await drawn();
    expect([surface, dir, open.off]).toEqual([surface, dir, 0]);
    expect(open.look).not.toBe(rest.look);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('pm-button')?.shadowRoot?.querySelector('button')?.getAttribute('aria-expanded') !== 'true');
    expect((await drawn()).look).toBe(rest.look);
  }
  await page.context().close();
});

test('the list of a select opens under it where it fits, and above it where it does not', async () => {
  const at = (top: number, rows: number) => `<div style="position: absolute; inset-block-start: ${top}px; inline-size: 20rem"><pm-select label="Country">${Array.from({ length: rows }, (_, i) => `<option>Country ${i}</option>`).join('')}</pm-select></div>`;
  for (const [top, rows, under] of [[60, 5, true], [500, 5, true], [780, 5, false], [60, 80, true], [700, 80, false]] as const) {
    const { page } = await openLooks(browser, repo.port, at(top, rows), { viewport: { width: 1280, height: 900 } });
    // A browser without a list of its own to style draws the system's, where the system likes.
    if (await page.evaluate(() => CSS.supports('appearance: base-select'))) {
      await page.locator('pm-select select').click();
      const [field, first] = await page.evaluate(() => {
        const select = document.querySelector('pm-select')?.shadowRoot?.querySelector('select') ?? document.querySelector('pm-select select');
        return [select, select?.querySelector('option')].map((e) => e?.getBoundingClientRect().top ?? 0);
      });
      expect([top, rows, (first ?? 0) > (field ?? 0)]).toEqual([top, rows, under]);
    }
    await page.context().close();
  }
});

test('a menu of a table shows every action where there is room for it', async () => {
  const { page } = await openLooks(browser, repo.port, TEMPLATES['template-team'] ?? '', { viewport: { width: 1440, height: 1200 } });
  const buttons = page.locator('pm-data-table .pm-dt-colmenu');
  expect(await buttons.count()).toBeGreaterThan(2);
  for (const button of await buttons.all()) {
    await button.evaluate((e: HTMLElement) => e.click());
    const hidden = await page.locator('pm-data-table .pm-dt-pop:popover-open').evaluate((e) => e.scrollHeight - e.clientHeight);
    expect(hidden).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
  }
  await page.context().close();
});

test('a dialog as large as the screen has the corners of a dialog and the same space around it', async () => {
  for (const viewport of [{ width: 1280, height: 900 }, { width: 1600, height: 700 }]) {
    const { page } = await openLooks(browser, repo.port, `<pm-dialog open size="full" heading="Terms"><p style="block-size: 3000px">Text</p></pm-dialog>`, { viewport });
    const box = await page.evaluate(() => {
      const d = document.querySelector('pm-dialog')?.shadowRoot?.querySelector('dialog');
      if (!d) throw new Error('not drawn');
      const r = d.getBoundingClientRect();
      return { corner: Number.parseFloat(getComputedStyle(d).borderTopLeftRadius), space: [r.left, r.top, innerWidth - r.right, innerHeight - r.bottom].map(Math.round) };
    });
    expect(box.corner).toBeGreaterThan(0);
    expect(Math.max(...box.space) - Math.min(...box.space)).toBeLessThanOrEqual(1);
    await page.context().close();
  }
});

test('on glass nothing shows through a layer that opens from inside a blurred piece, where a browser blurs nothing', async () => {
  const wrong = new Set<string>();
  let seen = 0;
  await together(lots({ ...PIECES, ...TEMPLATES }, 4).map((lot) => async () => {
    for (const [name, html] of Object.entries(lot)) {
      const { page } = await openLooks(browser, repo.port, html, { viewport: { width: 390, height: 800 } });
      await dress(page, { surface: 'glass' });
      const found = await page.evaluate(() => {
        const deep = (root: Document | ShadowRoot): Element[] => [...root.querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? [e, ...deep(e.shadowRoot)] : [e]));
        const up = (e: Element): Element | null => { const root = e.getRootNode(); return e.assignedSlot ?? e.parentElement ?? (root instanceof ShadowRoot ? root.host : null); };
        const blurred = (e: Element | null): boolean => !!e && (getComputedStyle(e).backdropFilter !== 'none' || blurred(up(e)));
        const pen = document.createElement('canvas').getContext('2d');
        const inside = deep(document).filter((e) => e.matches('[popover], dialog') && blurred(up(e)));
        return inside.map((e) => {
          if (!pen) throw new Error('no canvas');
          pen.clearRect(0, 0, 1, 1); pen.fillStyle = getComputedStyle(e).backgroundColor; pen.fillRect(0, 0, 1, 1);
          return { part: `${e.localName}.${e.classList[0] ?? ''}`, solid: (pen.getImageData(0, 0, 1, 1).data[3] ?? 0) >= 254 };
        });
      });
      seen += found.length;
      for (const { part, solid } of found) if (!solid) wrong.add(`${name}: ${part}`);
      await page.context().close();
    }
  }), 4);
  expect([...wrong].sort()).toEqual([]);
  expect(seen).toBeGreaterThan(50);
});

for (const [kind, pieces, ground] of [['element', PIECES, ''], ['template', TEMPLATES, 'neumorphic']] as const) {
  test(`every part of every ${kind} keeps the press that began on it`, async () => {
    const wrong = new Set<string>();
    let presses = 0;
    await together(lots(pieces, 4).map((lot) => async () => {
      for (const [name, html] of Object.entries(lot)) {
        const { page } = await openLooks(browser, repo.port, html, { viewport: { width: 1280, height: 900 }, mode: 'dark' });
        await dress(page, { surface: ground });
        const found = await lost(page);
        presses += found.presses;
        for (const part of found.lost) wrong.add(`${name}: ${part}`);
        await page.context().close();
      }
    }), 4);
    expect([...wrong].sort()).toEqual([]);
    expect(presses).toBeGreaterThan(300);
  });
}

test('a card with a link opens from anywhere on it: what is only to look at does not lie over the link', async () => {
  const looks = `<span class="pm-skeleton" style="block-size: 120px; position: relative"></span><pm-avatar name="Ada Lovelace"></pm-avatar><pm-badge>New</pm-badge>
    <pm-skeleton></pm-skeleton><div aria-hidden="true" style="position: absolute; inset: 0 0 auto auto; inline-size: 40px; block-size: 40px"></div>
    <img alt="" src="data:," style="position: absolute; inset: 0 auto auto 0; inline-size: 40px; block-size: 40px">`;
  const cards = { made: `<article class="pm-card" style="inline-size: 320px"><h3><a class="pm-card-title pm-card-link" href="#here">Open</a></h3>${looks}<button type="button" class="pm-button">Keep</button>
    <button type="button" class="pm-button" style="position: absolute; inset: 60px 8px auto auto; z-index: 1">Of the app</button></article>`, ...PIECES, ...TEMPLATES };
  const covered: string[] = [];
  let points = 0;
  await together(lots(cards, 4).map((lot) => async () => {
    const { page } = await openLooks(browser, repo.port, Object.entries(lot).map(([name, html]) => `<section data-demo="${name}">${html}</section>`).join(''), { viewport: { width: 1280, height: 900 } });
    const found = await page.evaluate(() => {
      const OWN = 'a, button, input, select, textarea, label, summary, pre, [tabindex], [role], pm-button';
      const wrong = new Set<string>();
      let points = 0;
      let pressed = 0;
      for (const link of document.querySelectorAll('.pm-card-link')) {
        const card = link.closest('.pm-card');
        if (!card?.checkVisibility()) continue;
        card.scrollIntoView({ block: 'center' });
        const box = card.getBoundingClientRect();
        for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
          const el = document.elementFromPoint(box.left + (box.width * i) / 12, box.top + (box.height * j) / 12);
          if (!el || !card.contains(el)) continue;
          points++;
          const own = el.closest(OWN);
          if (own?.textContent === 'Of the app') pressed++;
          if (el !== link && !(own && card.contains(own) && own !== card)) wrong.add(`${card.closest('[data-demo]')?.getAttribute('data-demo')}: ${el.localName}.${el.getAttribute('class') ?? ''}`);
        }
      }
      if (document.querySelector('[data-demo="made"]') && !pressed) wrong.add('made: a button of the app is under the link');
      return { points, wrong: [...wrong] };
    });
    points += found.points;
    covered.push(...found.wrong);
    await page.context().close();
  }), 4);
  expect(covered.sort()).toEqual([]);
  // The one made here alone has 121.
  expect(points).toBeGreaterThan(100);
});

test('a loading button shows its ring, in each variant and on every kind of ground', async () => {
  const VARIANTS = ['solid', 'soft', 'outline', 'ghost', 'link'];
  const { page } = await openLooks(browser, repo.port, VARIANTS.map((variant) => `<p><button class="pm-button" data-variant="${variant}" data-loading aria-disabled="true">Save it</button></p>`).join(''));
  await page.addStyleTag({ content: '[data-no-ring] .pm-button::after { visibility: hidden }' });
  for (const surface of ['flat', 'neumorphic', 'glass']) {
    await page.evaluate((name) => { document.documentElement.dataset.surface = name; }, surface);
    for (const [i, variant] of VARIANTS.entries()) {
      const button = page.locator('#stage .pm-button').nth(i);
      const shown = PNG.sync.read(await button.screenshot({ animations: 'disabled' }));
      await page.evaluate(() => document.documentElement.toggleAttribute('data-no-ring', true));
      const empty = PNG.sync.read(await button.screenshot({ animations: 'disabled' }));
      const differ = pixelmatch(shown.data, empty.data, undefined, shown.width, shown.height, { threshold: 0.1 });
      expect(differ, `${variant} on ${surface}: pixels of the ring`).toBeGreaterThan(20);
      await page.evaluate(() => document.documentElement.toggleAttribute('data-no-ring', false));
    }
  }
  await page.context().close();
});
