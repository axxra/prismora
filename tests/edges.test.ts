/**
 * Edge cases for every element of the component fixture, in a real browser: each parameter at its minimum and its
 * maximum, right to left, forced colours, reduced motion, long text, everything disabled, and the keyboard. Nothing
 * may scroll the page sideways, leave its parent's box, overlap the element beside it or clip its own text, and
 * every stop of the Tab key shows the focus ring: one, and all of it. Phones are tests/mobile.test.ts and the templates'
 * (this fixture gives some elements a desktop width of their own).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { PARAMS } from '../packages/elements/src/theme/params';
import { DEMOS, openLooks, ring } from './looks';
import { launch, serve, settle } from './serve';

setDefaultTimeout(120_000);
let browser: Browser;
let server: ReturnType<typeof serve>;
beforeAll(async () => {
  server = serve(join(import.meta.dir, '..'));
  browser = await launch();
  // Its own limit, not the tests' default: the first browser start on a CI runner takes about 10 s and now and
  // then over 20.
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); });

const URL = () => `http://localhost:${server.port}/tests/fixtures/components.html`;

/** Rings with straight corners: the part itself has them, or shares its edge with the next one. */
const SQUARE: [part: RegExp, why: string][] = [
  [/^pm-data-table: .*>> td/, 'a cell of a table'],
  [/^pm-button-group: /, 'a button between two others'],
  [/^pm-list: .*pm-list-main/, 'a row between two lines'],
];
/** Goes on to what `key` focuses, and notes what is wrong with its ring: more than one, a side with a gap, or straight corners. */
async function ringAt(page: Page, key: string, seen: Set<string>, wrong: string[]): Promise<boolean> {
  await page.keyboard.press(key);
  const got = await ring(page);
  if (!got || seen.has(`${key} ${got.focus}`)) return !!got;
  seen.add(`${key} ${got.focus}`);
  const { focus, on, sides, corner } = got;
  if (on.length > 1) wrong.push(`${key}: ${focus}: ${on.length} rings (${on.join(', ')})`);
  // A row that is slid aside for its actions is drawn between two pixels: a tenth lighter at most.
  if (sides.some((side) => side < 0.9)) wrong.push(`${key}: ${focus}: of the ring on ${on[0]}, its top, right, bottom and left side are drawn by ${sides.join(', ')}`);
  if (on.length && corner < 1 && !SQUARE.some(([part]) => part.test(focus))) wrong.push(`${key}: ${focus}: the ring on ${on[0]} has straight corners`);
  return true;
}
/** A page of demos on which the keyboard moves nothing but the focus. */
async function openRings(html?: string): Promise<{ page: Page; errors: string[] }> {
  const looks = await openLooks(browser, server.port, html, { deviceScaleFactor: 2 });
  await looks.page.evaluate(() => {
    document.documentElement.style.setProperty('--pm-motion-scale', '0');
    document.head.appendChild(document.createElement('style')).textContent = 'html { overflow: hidden; } [data-demo]:not([data-here]) { display: none; }';
  });
  return looks;
}

async function open(options: Parameters<Browser['newContext']>[0] = {}): Promise<{ page: Page; errors: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...options });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(URL());
  await page.waitForFunction(() => [...document.querySelectorAll('*')].every((el) => !el.localName.startsWith('pm-') || customElements.get(el.localName)));
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}

/** What is wrong with the layout: sideways scroll, a box out of its parent, siblings on top of each other, clipped text. */
const problems = (page: Page) => page.evaluate(() => {
  const out: string[] = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) out.push(`the page scrolls sideways by ${doc.scrollWidth - doc.clientWidth}px`);
  const shown = (el: Element) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.position !== 'fixed' && s.position !== 'absolute' && !el.closest('[popover], dialog');
  };
  const name = (el: Element) => `${el.localName}${el.id ? `#${el.id}` : ''}`;
  for (const section of document.querySelectorAll('main > section')) {
    const items = [...section.children].filter(shown);
    const box = section.getBoundingClientRect();
    for (const el of items) {
      const r = el.getBoundingClientRect();
      // A box may reach past its section by the negative margin it sets on purpose: a scroll area gives back outside
      // the room it keeps inside its edges for the focus rings of what is at them (--pm-ring-room).
      const cs = getComputedStyle(el);
      const bleedL = Math.max(0, -parseFloat(cs.marginLeft) || 0); const bleedR = Math.max(0, -parseFloat(cs.marginRight) || 0);
      if (r.left < box.left - 1 - bleedL || r.right > box.right + 1 + bleedR) out.push(`${name(el)} leaves its section (${Math.round(r.left - box.left)}, ${Math.round(r.right - box.right)})`);
    }
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!.getBoundingClientRect(); const b = items[j]!.getBoundingClientRect();
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left); const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 1 && y > 1) out.push(`${name(items[i]!)} overlaps ${name(items[j]!)} (${Math.round(x)}×${Math.round(y)})`);
    }
  }
  // Text cut off inside an element: a box that hides what overflows it, is wider inside than out, and does not end
  // the text with an ellipsis. Scrolling parts (a table, a carousel, a marquee) scroll on purpose.
  const walk = (root: Document | ShadowRoot, host: string) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) walk(el.shadowRoot, name(el));
      if (!(el instanceof HTMLElement) || !el.textContent?.trim() || el.closest('[popover], dialog')) continue;
      const s = getComputedStyle(el);
      // Text for screen readers only is a 1px box on purpose.
      if (!['hidden', 'clip'].includes(s.overflowX) || s.textOverflow === 'ellipsis' || el.clientWidth <= 1 || s.clipPath !== 'none' || s.clip !== 'auto') continue;
      if (el.scrollWidth > el.clientWidth + 1 && el.children.length === 0) out.push(`${host} ${name(el)}.${[...el.classList].join('.')} clips its text by ${el.scrollWidth - el.clientWidth}px`);
    }
  };
  walk(document, 'page');
  return out;
});

describe('edge cases', () => {
  test('every parameter at its minimum and at its maximum', async () => {
    const { page, errors } = await open();
    const usual = new Set(await problems(page));
    const found: string[] = [];
    for (const p of PARAMS) for (const value of [p.min, p.max]) {
      await page.evaluate(([token, v]) => { document.documentElement.removeAttribute('style'); document.documentElement.style.setProperty(token, v); }, [p.token, `${value}${p.unit}`] as const);
      for (const x of await problems(page)) if (!usual.has(x)) found.push(`${p.id} = ${value}${p.unit}: ${x}`);
    }
    expect(usual.size === 0 ? [] : [...usual]).toEqual([]);
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });

  for (const [name, options, setup] of [
    ['right to left', {}, () => { document.documentElement.dir = 'rtl'; }],
    ['forced colours', { forcedColors: 'active' as const }, () => {}],
    ['motion not reduced', { reducedMotion: 'no-preference' as const }, () => {}],
  ] as const) {
    test(name, async () => {
      const { page, errors } = await open(options);
      await page.evaluate(setup);
      expect(await problems(page)).toEqual([]);
      expect(errors).toEqual([]);
    });
  }

  test('long text in labels, buttons, badges, tags and tabs', async () => {
    const { page, errors } = await open();
    await page.evaluate(() => {
      const long = 'A label much longer than anyone would plan for, written to see what wraps and what is cut';
      for (const el of document.querySelectorAll('[label]')) el.setAttribute('label', long);
      for (const el of document.querySelectorAll('pm-button, pm-badge, pm-tag, pm-tab')) if (!el.children.length && el.textContent?.trim()) el.textContent = long;
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
    expect(await problems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  // A grid or flex column stretches its children (justify-self: stretch). An element whose host grows with it must
  // keep what it pins to its corners (a status dot, a count, a close button) on its own visible box, not on the
  // stretched host: an avatar's status dot became a long ellipse at the far end of the column.
  test('stretched by its container, an element keeps its pinned parts on its own box', async () => {
    const { page, errors } = await open();
    const off = await page.evaluate(async () => {
      const out: string[] = [];
      const hosts = [...document.querySelectorAll('*')].filter((el): el is HTMLElement => el.localName.startsWith('pm-') && !!el.shadowRoot?.querySelector('[part~="base"]'));
      for (const el of hosts) {
        const cell = document.createElement('div');
        cell.style.cssText = 'display:grid;justify-items:stretch;align-items:stretch;inline-size:40rem;block-size:12rem';
        el.before(cell);
        cell.append(el);
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      for (const el of hosts) {
        const base = el.shadowRoot!.querySelector('[part~="base"]')!.getBoundingClientRect();
        if (!base.width || !base.height) continue;
        for (const part of el.shadowRoot!.querySelectorAll<HTMLElement>('*')) {
          if (getComputedStyle(part).position !== 'absolute' || part.closest('[part~="base"]')) continue;
          const r = part.getBoundingClientRect();
          // Text for screen readers only (1 × 1, off the box by design) is not a pinned part.
          if (r.width <= 1 || r.height <= 1) continue;
          const apart = r.left > base.right + 2 || r.right < base.left - 2 || r.top > base.bottom + 2 || r.bottom < base.top - 2;
          const squashed = r.width > 4 * r.height && r.height < 12 && base.width < 4 * base.height;
          if (apart || squashed) out.push(`${el.localName} ${part.getAttribute('part') ?? part.className}: ${Math.round(r.width)}×${Math.round(r.height)} at ${Math.round(r.left - base.left)},${Math.round(r.top - base.top)} from a ${Math.round(base.width)}×${Math.round(base.height)} base`);
        }
      }
      return out;
    });
    expect(off).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('everything that can be disabled is, and is dimmed the same way', async () => {
    const { page, errors } = await open();
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('*')) if (el.localName.startsWith('pm-') && 'disabled' in el && 'formAssociated' in el.constructor && el.constructor.formAssociated === true) el.setAttribute('disabled', '');
    });
    await settle(page);
    const dims = await page.evaluate(() => {
      // The controls inside each element: how strong each is, with all that is around it.
      const seen = new Set<string>();
      for (const el of document.querySelectorAll('[disabled]')) {
        for (const inner of el.shadowRoot?.querySelectorAll(':disabled, [aria-disabled="true"], [data-disabled]') ?? []) {
          let strength = 1;
          for (let e: Element | null = inner; e;) {
            strength *= Number(getComputedStyle(e).opacity);
            const root = e.getRootNode();
            e = e.assignedSlot ?? e.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
          }
          // (What shows under the mouse only is not there now.)
          if (inner.getClientRects().length && strength) seen.add(`${el.localName} ${strength.toFixed(2)} ${getComputedStyle(inner).cursor}`);
        }
      }
      return [...seen];
    });
    expect(dims.length).toBeGreaterThan(10);
    expect(dims.filter((d) => !d.endsWith(' 0.55 not-allowed'))).toEqual([]);
    expect(await problems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('the focus has one ring, and all of it is seen: no edge cuts it, no neighbour covers it', async () => {
    const { page, errors } = await openRings();
    const wrong: string[] = [];
    let stops = 0;
    for (let d = 0; ; d++) {
      const demo = await page.evaluate((d) => {
        document.querySelector('[data-here]')?.removeAttribute('data-here');
        const demo = document.querySelectorAll('[data-demo]')[d];
        demo?.setAttribute('data-here', '');
        window.scrollTo(0, 0);
        return !!demo;
      }, d);
      if (!demo) break;
      const seen = new Set<string>();
      for (let stop = 0; stop < 60 && await ringAt(page, 'Tab', seen, wrong); stop++) {
        // One of a group, whose others are reached with the arrow keys.
        const more = await page.evaluate(() => {
          let el = document.activeElement;
          while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
          const root = el?.getRootNode();
          return el?.getAttribute('tabindex') === '0' && (root instanceof Document || root instanceof ShadowRoot) && !!root.querySelector(`${el.localName}[tabindex="-1"]`);
        });
        if (more) for (const key of ['ArrowDown', 'ArrowRight']) await ringAt(page, key, seen, wrong);
      }
      stops += seen.size;
      await page.evaluate(() => { let el = document.activeElement; while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement; if (el instanceof HTMLElement) el.blur(); });
    }
    expect(wrong).toEqual([]);
    expect(stops).toBeGreaterThan(180);
    expect(errors).toEqual([]);
  });

  test('so it has in what opens: a dialog, a panel, a picker, a list of commands', async () => {
    const wrong: string[] = [];
    const OPENS: [demo: string, by: string][] = [
      ['pm-dialog', 'button'], ['pm-drawer', 'button'], ['pm-command', 'button'], ['pm-notification-center', 'button'],
      ['pm-date-picker', 'button'], ['pm-color-picker', 'button'], ['pm-block-editor', '.pm-be-type'],
    ];
    for (const [tag, by] of OPENS) {
      const demo = DEMOS.split('\n<section').map((s, i) => (i ? `<section${s}` : s)).find((s) => s.startsWith(`<section data-demo="${tag}"`));
      const { page, errors } = await openRings(demo);
      await page.evaluate(() => document.querySelector('[data-demo]')!.setAttribute('data-here', ''));
      await page.locator('[data-here]').locator(by).first().click();
      const seen = new Set<string>();
      for (let stop = 0; stop < 8; stop++) await ringAt(page, 'Tab', seen, wrong);
      if (seen.size < 2) wrong.push(`${tag}: nothing opened`);
      expect(errors).toEqual([]);
      await page.context().close();
    }
    expect(wrong).toEqual([]);
  });

  test('nothing scrolls by a hair: what fits a box is not cut by its edge', async () => {
    for (const width of [1280, 390]) {
      const { page } = await openLooks(browser, server.port, undefined, { viewport: { width, height: 900 } });
      const [boxes, off] = await page.evaluate(() => {
        const boxes = window.looks.all().filter((el) => window.looks.visible(el) && /auto|scroll/.test(getComputedStyle(el).overflow));
        const by = (more: number) => more > 0 && more <= 4;
        const hair = (el: Element) => by(el.scrollHeight - el.clientHeight) || by(el.scrollWidth - el.clientWidth);
        // A box with a height of its own can hold a text that is as long as that by chance: it counts with the height its content asks for.
        const cut = (el: HTMLElement) => {
          if (!hair(el)) return false;
          const own = el.getAttribute('style');
          for (const name of ['block-size', 'max-block-size']) el.style.setProperty(name, name === 'block-size' ? 'auto' : 'none', 'important');
          const still = hair(el);
          if (own === null) el.removeAttribute('style'); else el.setAttribute('style', own);
          return still;
        };
        return [boxes.length, boxes.filter((el) => el instanceof HTMLElement && cut(el)).map((el) => window.looks.name(el))] as const;
      });
      expect(off).toEqual([]);
      expect(boxes).toBeGreaterThan(20);
    }
  });

  test('every stop of the Tab key shows the focus ring', async () => {
    const { page } = await open();
    const missing = new Set<string>();
    let stops = 0;
    for (; stops < 1000; stops++) {
      await page.keyboard.press('Tab');
      const r = await page.evaluate(() => {
        let el: Element | null = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        if (!el || el === document.body) return null;
        // The ring is on the element, or on a part around it (a field's box, a card around its link).
        const chain: Element[] = [];
        for (let x: Element | null = el, k = 0; x && k < 6; k++) {
          chain.push(x);
          const root = x.getRootNode();
          x = x.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
        }
        const ringed = chain.some((x) => { const s = getComputedStyle(x); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0; });
        const root = el.getRootNode();
        const host = root instanceof ShadowRoot ? root.host.localName : 'page';
        const { x, y, width, height } = el.getBoundingClientRect();
        return { ringed, name: `${host} ${el.localName}.${[...el.classList].join('.')}`, clip: { x: Math.max(0, x - 8), y: Math.max(0, y - 8), width: width + 16, height: height + 16 } };
      });
      if (r === null) break;
      if (r.ringed) continue;
      // Or on a part that has no style to ask for (the thumb of a slider, the line of a splitter): the picture says it.
      const picture = () => page.screenshot({ clip: r.clip, animations: 'disabled' });
      const focused = await picture();
      const back = await page.evaluateHandle(() => {
        let el = document.activeElement;
        while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
        if (el instanceof HTMLElement) el.blur();
        return el;
      });
      if (focused.equals(await picture())) missing.add(r.name);
      await back.evaluate((el) => { if (el instanceof HTMLElement) el.focus(); });
    }
    // To the end of the page, once.
    expect(stops).toBeWithin(150, 1000);
    expect([...missing]).toEqual([]);
  });

  test('a field may have any name: what is in its form still finds its language, its motion, the dialog around it and the bar it is in', async () => {
    // On a phone, where a dialog also asks the page around it whether it is a sheet.
    const phone = { viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' } as const;
    let { page } = await open(phone);
    // A form has its fields as properties, and they come before its own: a field called `parentNode` is
    // `form.parentNode`. Every name a form has is tried, without its event handlers and constants.
    const names = await page.evaluate(() => {
      const found = new Set<string>();
      for (let proto: object | null = HTMLFormElement.prototype; proto; proto = Object.getPrototypeOf(proto) as object | null) for (const name of Object.getOwnPropertyNames(proto)) found.add(name);
      return [...found].filter((name) => !/^on[a-z]+$|^[A-Z_]+$/.test(name));
    });
    expect(names.length).toBeGreaterThan(200);
    const wrong: string[] = [];
    for (const name of names) {
      const seen = page.evaluate(async (name) => {
        const box = document.getElementById('any-name') ?? document.body.appendChild(Object.assign(document.createElement('dialog'), { id: 'any-name' }));
        box.innerHTML = '<form lang="de" data-motion="none"><pm-input label="City" value="Oslo"></pm-input><pm-format-number value="1234.5"></pm-format-number><pm-scroll-area>Text</pm-scroll-area><pm-dialog label="More"></pm-dialog></form>';
        const form = box.firstElementChild!;
        const input = box.querySelector('pm-input')!;
        const number = box.querySelector('pm-format-number')!;
        const area = box.querySelector('pm-scroll-area') as HTMLElement & { updateComplete: Promise<unknown>; scrollToStart(): void };
        input.setAttribute('name', name);
        // A bar finds its controls in a form as well.
        box.insertAdjacentHTML('beforeend', `<pm-toolbar label="Tools"><button>Bold</button><form><input aria-label="Any"><button type="button">Find</button></form></pm-toolbar>`);
        const tools = box.querySelector('pm-toolbar')!;
        tools.querySelector('input')!.name = name;
        if (!(box as HTMLDialogElement).open) (box as HTMLDialogElement).showModal();
        const text = async () => { await 0; await (number as Element & { updateComplete?: Promise<unknown> }).updateComplete; return number.shadowRoot!.querySelector('span span')!.textContent; };
        const german = await text();
        Element.prototype.setAttribute.call(form, 'lang', 'en');
        const english = await text();
        await area.updateComplete;
        const scrolls: unknown[] = [];
        const { scrollTo } = Element.prototype;
        Element.prototype.scrollTo = (options) => { scrolls.push(typeof options === 'object' && options.behavior); };
        try { area.scrollToStart(); } finally { Element.prototype.scrollTo = scrollTo; }
        input.focus();
        const { toast } = (window as unknown as { Prismora: { toast(text: string): () => void } }).Prismora;
        const close = toast('Saved');
        const inDialog = !!box.querySelector('.pm-toast');
        close();
        return [german, english, ...scrolls, inDialog, tools.items.length].join(' ');
      }, name).catch((e: unknown) => String(e).split('\n')[0]);
      const result = await Promise.race([seen, new Promise<string>((done) => { setTimeout(() => done('the page hangs'), 5_000); })]);
      if (result !== '1.234,5 1,234.5 auto true 3') wrong.push(`${name}: ${result}`);
      if (result === 'the page hangs') ({ page } = await open(phone));
    }
    expect(wrong).toEqual([]);
  });
});
