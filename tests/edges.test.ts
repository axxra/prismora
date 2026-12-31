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
import { CATALOG } from '../packages/elements/src/catalog';
import { PARAMS } from '../packages/elements/src/theme/params';
import { DEMOS, openLooks, ring } from './looks';
import { launch, serve, settle } from './serve';
import { PIECES, TEMPLATES, dress, lots, together } from './states';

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
  [/^pm-drawer: .*dialog\.pm-drawer/, 'a panel along an edge of the screen'],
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

  /** The demos with every text of a person (words between tags, labels, titles, the words of data in JSON) replaced. */
  const say = (page: Page, text: string) => page.evaluate(async ({ html, text }) => {
    const words = /^(?:label|title|name|text|description|heading|hint|error|summary|caption|prefix)$/;
    const walk = (v: unknown, key = ''): unknown => (typeof v === 'string' ? (words.test(key) ? text : v) : Array.isArray(v) ? v.map((x) => walk(x, key))
      : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : v);
    const json = (value: string) => { try { return JSON.stringify(walk(JSON.parse(value))); } catch { return value; } };
    const demos = document.createElement('template');
    demos.innerHTML = html;
    for (const el of demos.content.querySelectorAll('*')) {
      for (const { name, value } of [...el.attributes]) {
        if (/^\s*[[{]/.test(value)) el.setAttribute(name, json(value));
        else if (value && (name === 'name' ? el.localName === 'pm-avatar' : words.test(name))) el.setAttribute(name, text);
      }
      for (const node of el.childNodes) if (node instanceof Text && /[a-z]{2}/i.test(node.data) && !el.matches('style, script')) node.data = text;
    }
    document.querySelector('#stage')?.replaceChildren(demos.content);
    for (let k = 0; k < 4; k++) await new Promise(requestAnimationFrame);
  }, { html: DEMOS, text });

  /** Parts that may be wider than their demo: a scrolling row, what hangs off a corner, what lies under a row until it is swiped, and the page's own markup in a demo. */
  const WIDER = /^(?:pm-(?:slider|kbd|command|divider|format-number|menu|popover|nav-filter|marquee|carousel|scroll-area|back-to-top|spinner|app|app-bar|pull-refresh|calendar|context-menu|description-list|code-block): |pm-indicator: .*pm-indicator-badge|pm-inline-edit: .*pm-input-text|pm-input: span|pm-list: (?:pm-button|pm-icon|span)|.*(?:pm-list-actions|pm-collapsible-inner))/;
  for (const [what, text] of [
    ['a label of 80 letters', 'A label much longer than anyone would plan for, to see what wraps and what is cut'],
    ['one word of 60 letters', 'Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen'],
  ] as const) {
    test(`${what} breaks inside its element on a phone, in every demo`, async () => {
      const { page, errors } = await openLooks(browser, server.port, '', { viewport: { width: 320, height: 800 }, hasTouch: true });
      await page.addStyleTag({ content: 'body { padding: 1rem !important; } #stage { display: block !important; } [data-demo] { margin-block-end: 2rem; }' });
      await say(page, text);
      const out = await page.evaluate(() => [...document.querySelectorAll('[data-demo]')].flatMap((demo) => {
        const { up, inside, name } = window.looks;
        return inside(demo).flatMap((el) => {
          if (el === demo || el.closest('svg') || getComputedStyle(el).position === 'fixed') return [];
          const { left, right, width } = el.getBoundingClientRect();
          // The box that ends it: one that cuts what is in it, or the demo. In one that scrolls everything is reached.
          let box = up(el);
          for (; box && box !== demo; box = up(box)) if (getComputedStyle(box).overflowX !== 'visible') break;
          if (!box || width <= 1) return [];
          const { overflowX, textOverflow, clipPath } = getComputedStyle(box);
          const edge = box.getBoundingClientRect();
          if (edge.width <= 1 || /auto|scroll/.test(overflowX) || textOverflow === 'ellipsis' || clipPath !== 'none') return [];
          return right > edge.right + 1.5 || left < edge.left - 1.5 ? [`${name(el)}: ${Math.round(left - edge.left)} to ${Math.round(right - edge.right)}`] : [];
        });
      }));
      expect(out.filter((part) => !WIDER.test(part))).toEqual([]);
      expect(errors).toEqual([]);
      await page.context().close();
    });
  }

  test('with text at twice its size on a phone, a menu and the bar of a zoomed picture are no wider than the screen or the picture', async () => {
    const { page } = await openLooks(browser, server.port, `<button id="b" popovertarget="m">File</button><pm-menu id="m"><button role="menuitem">Open</button></pm-menu>
      <pm-zoom label="Plan"><div style="block-size: 30rem">A plan</div></pm-zoom>`, { viewport: { width: 320, height: 640 } });
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; document.body.style.padding = '1rem'; });
    await page.locator('#b').click();
    const [menu, view, bar] = await Promise.all(['#m', 'pm-zoom .pm-zoom', 'pm-zoom .pm-zoom-bar'].map((at) => page.locator(at).evaluate((el) => { const { left, right } = el.getBoundingClientRect(); return { left, right }; })));
    expect(menu!.left).toBeGreaterThanOrEqual(0);
    expect(menu!.right).toBeLessThanOrEqual(320);
    expect(bar!.left).toBeGreaterThanOrEqual(view!.left);
    await page.context().close();
  });

  test('in a low window the notifications and the command palette end on the screen, header and foot too', async () => {
    const demo = (tag: string) => DEMOS.split('\n').join('\n').match(new RegExp(`<section data-demo="${tag}">[^]*?</section>`))?.[0];
    for (const [tag, panel, width, height] of [['pm-notification-center', '#notify', 320, 480], ['pm-notification-center', '#notify', 900, 560], ['pm-command', 'dialog.pm-command', 700, 300]] as const) {
      const { page } = await openLooks(browser, server.port, demo(tag), { viewport: { width, height } });
      await page.addStyleTag({ content: 'h1 { display: none; }' });
      await page.locator('[data-demo] button').first().click();
      await settle(page);
      const box = await page.locator(panel).evaluate((el) => { const { left, top, right, bottom } = el.getBoundingClientRect(); return { left, top, right, bottom, over: el.scrollWidth - el.clientWidth }; });
      expect([tag, box.left >= 0, box.top >= 0, box.right <= width, box.bottom <= height, box.over <= 0]).toEqual([tag, true, true, true, true, true]);
      await page.context().close();
    }
  });

  test('on a phone everything of a crowded bar, a tour, a zoomed picture, a slider and a command palette is on the screen', async () => {
    const word = 'Donaudampfschifffahrtsgesellschaftskapitaensmuetzenabzeichen';
    const CASES: [what: string, html: string, box: string, rem?: string][] = [
      ['a bar', '<pm-app-bar heading="Quarterly revenue report" back="#x" show-back="always" nav-toggle><pm-badge>Waiting for approval</pm-badge><pm-button slot="end">Export everything</pm-button><pm-button slot="end">Save</pm-button><pm-avatar slot="end" name="Ada L"></pm-avatar></pm-app-bar>', 'header.pm-app-bar'],
      ['a tour', `<button id="new" commandfor="tour" command="--start">New</button><pm-tour id="tour" steps='[{"target":"#new","title":"Create","text":"Start here."},{"title":"Two"}]'></pm-tour>`, '.pm-tour-card', '200%'],
      ['a zoomed picture', '<pm-zoom label="Plan"><div style="block-size: 9rem">A plan</div></pm-zoom>', '.pm-zoom', '200%'],
      ['a slider', `<pm-slider label="Size" marks='[{"value":0,"label":"Very small and quiet"},{"value":50,"label":"Something in between"},{"value":100,"label":"As large as it gets"}]'></pm-slider>`, 'body'],
      ['a slider with a long value', `<pm-slider label="Size" show-value value="50" marks='[{"value":50,"label":"${word}"}]'></pm-slider>`, 'body'],
      ['a command palette', `<pm-command open><pm-command-item value="a" label="Ada"><span>${word}</span><span class="pm-badge">Away</span></pm-command-item></pm-command>`, '.pm-listbox'],
    ];
    for (const [what, html, box, size = '100%'] of CASES) {
      const { page } = await openLooks(browser, server.port, html, { viewport: { width: 320, height: 640 }, hasTouch: true });
      await page.addStyleTag({ content: `html { font-size: ${size}; } h1 { display: none; } body { padding: 16px !important; } #stage { display: block !important; }` });
      if (what === 'a tour') { await page.locator('#new').click(); await page.locator('.pm-tour-card button').last().click(); }
      await settle(page);
      const out = await page.evaluate((box) => {
        const { all, inside, name, visible } = window.looks;
        const holder = all().concat(document.body).find((el) => el.matches(box))!;
        const { left, right, top, bottom } = holder.getBoundingClientRect();
        const lost = inside(holder).filter((el) => {
          const r = el.getBoundingClientRect();
          return visible(el) && r.width > 1 && !el.closest('svg') && (r.left < Math.max(0, left) - 1 || r.right > Math.min(innerWidth, right) + 1 || (box === '.pm-zoom' && (r.top < top - 1 || r.bottom > bottom + 1)));
        }).map((el) => name(el));
        // What it is for still has room.
        for (const el of inside(holder)) if (el.matches('input, .pm-zoom-btn') && visible(el) && el.getBoundingClientRect().width < 24) lost.push(`${name(el)} has no width`);
        return document.documentElement.scrollWidth > innerWidth ? [...lost, 'the page scrolls sideways'] : lost;
      }, box);
      expect([what, out]).toEqual([what, []]);
      await page.context().close();
    }
  });

  test('a block of a template that runs right to left has every arrow, thumb and mark on its side, though the page never set a direction', async () => {
    // `openLooks` moves the content of a template into the page, as an app that renders with templates does.
    const { page } = await openLooks(browser, server.port, `<div dir="rtl">
      <pm-switch label="On" checked></pm-switch><pm-select label="Plan" options='["One","Two"]'></pm-select>
      <pm-slider label="Size" marks='[0,50,100]'></pm-slider><pm-pagination total="90" page="2"></pm-pagination>
    </div><div dir="ltr"><pm-switch label="On" checked></pm-switch></div>`);
    expect(await page.evaluate(() => {
      const at = (selector: string, host: string) => [...document.querySelectorAll(host)].map((el) => el.shadowRoot?.querySelector(selector)?.matches(':dir(rtl)'));
      return [at('input', 'pm-switch'), at('select', 'pm-select'), at('.pm-slider-mark', 'pm-slider'), at('.pm-page-btn > svg', 'pm-pagination'), document.documentElement.dir];
    })).toEqual([[true, false], [true], [true], [true], '']);
    await page.context().close();
  }, 60_000);

  test('twelve avatars go on in a second row on a phone, and three stand where they stood', async () => {
    const group = (n: number) => `<pm-avatar-group>${Array.from({ length: n }, (_, i) => `<pm-avatar name="Ada ${i}"></pm-avatar>`).join('')}</pm-avatar-group>`;
    const { page } = await openLooks(browser, server.port, `<div>${group(12)}</div><div>${group(3)}</div>`, { viewport: { width: 320, height: 700 } });
    expect(await page.evaluate(() => {
      const [many, few] = [...document.querySelectorAll('pm-avatar-group')].map((g) => ({ box: g.getBoundingClientRect(), of: [...g.children].map((a) => a.getBoundingClientRect()) }));
      const size = few!.of[0]!.width;
      return {
        wide: document.documentElement.scrollWidth, rows: new Set(many!.of.map((r) => Math.round(r.top))).size,
        starts: [...new Set(many!.of.filter((r, i, all) => r.top !== all[i - 1]?.top).map((r) => Math.round(r.left - many!.box.left)))],
        few: [few!.of.map((r) => Math.round(r.left - few!.box.left)), Math.round(few!.box.width)], fits: [[0, size - 8, 2 * size - 16], 3 * size - 16].flat(2),
      };
    })).toEqual({ wide: 320, rows: 2, starts: [0], few: [[0, 32, 64], 104], fits: [0, 32, 64, 104] });
    await page.context().close();
  }, 60_000);

  test('no avatar of a stack covers the initials of the one before it, in any size and either direction', async () => {
    const people = ['Grace Hopper', 'Ada Lovelace', 'Olga Quist', 'Nora Hall', 'Max West'].map((name) => `<pm-avatar name="${name}"></pm-avatar>`).join('');
    const group = (size: string) => `<pm-avatar-group size="${size}" max="4">${people}</pm-avatar-group>
      <span class="pm-avatar-group">${['GH', 'AL', 'OQ', 'NH'].map((of) => `<span class="pm-avatar" data-size="${size}"><span>${of}</span></span>`).join('')}</span>`;
    const all = ['xs', 'sm', 'md', 'lg', 'xl'].map((size) => `<p>${group(size)}</p>`).join('');
    const { page } = await openLooks(browser, server.port, `<div>${all}</div><div dir="rtl">${all}</div>`);
    const seen = await page.evaluate(() => [...document.querySelectorAll('pm-avatar-group, .pm-avatar-group')].flatMap((group) => {
      const shown = [...group.children, ...group.shadowRoot?.querySelectorAll('[part="overflow"]') ?? []].filter((el) => el.checkVisibility());
      const text = (el: Element) => (el.shadowRoot ?? el).querySelector('span > span')?.getBoundingClientRect() ?? el.getBoundingClientRect();
      return shown.slice(0, -1).map((el, i) => {
        const [own, next] = [text(el), (shown[i + 1] ?? el).getBoundingClientRect()];
        // The ring of the next one is 2px wide.
        return { of: `${el.getAttribute('size') ?? el.getAttribute('data-size')} ${el.getAttribute('name') ?? el.textContent}`, free: getComputedStyle(el).direction === 'rtl' ? own.left - next.right - 2 : next.left - 2 - own.right };
      });
    }));
    expect(seen.length).toBe(2 * 5 * (4 + 3));
    expect(seen.filter(({ free }) => free < -0.5)).toEqual([]);
    await page.context().close();
  }, 60_000);

  test('the value of a slider stands beside its track, with marks as without', async () => {
    const slider = (size: string, marks = '') => `<pm-slider label="Size" size="${size}" show-value unit="%" value="100" ${marks}></pm-slider>`;
    const { page } = await openLooks(browser, server.port, ['xs', 'sm', 'md', 'lg', 'xl'].map((size) => slider(size) + slider(size, `marks='[0,50,100]'`)).join(''));
    expect(await page.evaluate(() => [...document.querySelectorAll('pm-slider')].map((el) => {
      const [value, track] = ['output', 'input'].map((part) => el.shadowRoot?.querySelector(part));
      if (!value || !track) return ['no value'];
      const middle = (part: Element) => { const r = part.getBoundingClientRect(); return (r.top + r.bottom) / 2; };
      // On one line: a value of a few characters has room.
      const lines = value.getBoundingClientRect().height / Number.parseFloat(getComputedStyle(value).lineHeight);
      return [...Math.abs(middle(value) - middle(track)) > 1 ? ['beside the track'] : [], ...lines > 1.5 ? ['in lines'] : []];
    }).flat())).toEqual([]);
    await page.context().close();
  }, 60_000);

  test('on the outline surface nothing has a frame with straight corners, in any element or template', async () => {
    // The buttons between the first and the last of a group share their sides.
    const MEANT = /^pm-button-group|^group/;
    const square = new Set<string>();
    await together(lots({ ...PIECES, ...TEMPLATES }, 8).map((lot) => async () => {
      const { page } = await openLooks(browser, server.port, Object.entries(lot).map(([name, html]) => `<section data-demo="${name}">${html}</section>`).join(''), { viewport: { width: 1280, height: 900 } });
      await dress(page, { surface: 'outline' });
      await settle(page);
      for (const one of await page.evaluate(() => {
        const found: string[] = [];
        const SIDES = ['top', 'right', 'bottom', 'left'];
        const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
        const seen = (colour: string) => colour !== 'transparent' && !/[/,] ?0\)$/.test(colour);
        const walk = (root: Document | ShadowRoot, demo: string) => {
          for (const el of root.querySelectorAll('*')) {
            const name = demo || (el.closest('[data-demo]')?.getAttribute('data-demo') ?? '');
            const look = getComputedStyle(el);
            const of = (property: string) => look.getPropertyValue(property);
            const box = el.getBoundingClientRect();
            const line = (look.outlineStyle !== 'none' && Number.parseFloat(look.outlineWidth) > 0 && seen(look.outlineColor))
              || SIDES.every((side) => of(`border-${side}-style`) !== 'none' && Number.parseFloat(of(`border-${side}-width`)) > 0 && seen(of(`border-${side}-color`)));
            if (name && line && box.width > 8 && box.height > 8 && CORNERS.every((corner) => Number.parseFloat(of(`border-${corner}-radius`)) === 0)) found.push(`${name}: ${el.localName}.${el.getAttribute('class') ?? ''}`);
            if (el.shadowRoot) walk(el.shadowRoot, name);
          }
        };
        walk(document, '');
        return found;
      })) if (!MEANT.test(one)) square.add(one);
      await page.context().close();
    }));
    expect([...square].sort()).toEqual([]);
  });

  test('no line or area of a radar chart is drawn over the numbers of its rings', async () => {
    const { page } = await openLooks(browser, server.port, '<pm-chart type="radar" label="A" categories=\'["One","Two","Three","Four","Five"]\' series=\'[{"name":"A","values":[4,3,5,2,4]},{"name":"B","values":[3,4,2,5,3]}]\'></pm-chart>');
    expect(await page.evaluate(() => {
      const root = document.querySelector('pm-chart')?.shadowRoot;
      const marks = root?.querySelector('.pm-chart-marks'), numbers = [...root?.querySelectorAll('.pm-chart-ring-value') ?? []];
      const edge = numbers.map((el) => { const { paintOrder, stroke, strokeWidth } = getComputedStyle(el); return paintOrder.startsWith('stroke') && stroke !== 'none' && parseFloat(strokeWidth) >= 3; });
      return { some: numbers.length > 2, over: numbers.every((el) => marks && marks.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING), edge: edge.every(Boolean) };
    })).toEqual({ some: true, over: true, edge: true });
    await page.context().close();
  }, 60_000);

  test('a short label of a slider stands with its middle at its value, and every label has its line there', async () => {
    for (const dir of ['ltr', 'rtl']) {
      const { page } = await openLooks(browser, server.port, `<div style="inline-size: 300px"><pm-slider label="Size" marks='[0,25,50,{"value":100,"label":"As large as it gets here"}]'></pm-slider></div>`);
      await page.evaluate((dir) => { document.documentElement.dir = dir; }, dir);
      const off = await page.evaluate(() => {
        const root = document.querySelector('pm-slider')!.shadowRoot!;
        const { left, width, right } = root.querySelector('.pm-slider-marks')!.getBoundingClientRect();
        const rtl = getComputedStyle(root.host).direction === 'rtl';
        return [...root.querySelectorAll('.pm-slider-mark')].map((mark, i) => {
          const box = mark.getBoundingClientRect(), line = getComputedStyle(mark, '::before');
          const at = [0, 0.25, 0.5, 1][i]! * width;
          const from = (x: number) => Math.abs((rtl ? right - x : x - left) - at);
          const start = parseFloat(line.insetInlineStart);
          return { middle: from((box.left + box.right) / 2), line: from(rtl ? box.right - start : box.left + start) };
        });
      });
      expect(off.map(({ line }) => line < 1.5)).toEqual([true, true, true, true]);
      expect(off.slice(0, 3).map(({ middle }) => middle < 1.5)).toEqual([true, true, true]);
      await page.context().close();
    }
  });

  test('at the roundest corners no box cuts a text in its corner, and up to 24 px a corner is as round as what stands in it can follow', async () => {
    /** Texts a pixel or more past the corner of a box that cuts: the middle of a line, from the top of its capitals to its foot. */
    const cut = () => {
      const { all, name, up, visible } = window.looks;
      return [...new Set(all().filter((el) => visible(el) && !el.closest('svg, select, .pm-visually-hidden')).flatMap((el) => [...el.childNodes].flatMap((node) => {
        if (!(node instanceof Text) || !node.data.trim() || (el.shadowRoot && !node.assignedSlot)) return [];
        const range = document.createRange();
        range.selectNodeContents(node);
        const half = parseFloat(getComputedStyle(el).fontSize) * 0.36;
        return [...range.getClientRects()].flatMap((text) => {
          for (let box = up(el); box && box.id !== 'stage'; box = up(box)) {
            const { overflowX, position, borderTopLeftRadius, borderTopRightRadius, borderBottomLeftRadius, borderBottomRightRadius } = getComputedStyle(box);
            const { left, top, right, bottom, width, height } = box.getBoundingClientRect();
            const [y, x, end] = [(text.top + text.bottom) / 2, text.left - left, right - text.right];
            for (const [dx, dy, corner] of [[x, y - half - top, borderTopLeftRadius], [end, y - half - top, borderTopRightRadius], [x, bottom - y - half, borderBottomLeftRadius], [end, bottom - y - half, borderBottomRightRadius]] as const) {
              const r = Math.min(parseFloat(corner), width / 2, height / 2);
              // The card of a demo that cuts because the page tells it to is the page's own.
              if (overflowX !== 'visible' && !(box instanceof HTMLElement && box.style.overflow) && width > 60 && dx >= 0 && dy >= 0 && dx < r && dy < r && Math.hypot(r - dx, r - dy) > r + 1) return [`${name(el)} in ${name(box)}`];
            }
            if (/absolute|fixed/.test(position)) break;
          }
          return [];
        });
      })))];
    };
    const menu = (tag: string) => DEMOS.split(/\n(?=<section data-demo=)/).find((demo) => demo.startsWith(`<section data-demo="${tag}"`))!;
    const theme = { '--pm-motion-scale': '0', '--pm-radius': '40px' };
    const set = (page: Page, values: Record<string, string>) => page.evaluate(async (values) => { for (const [name, value] of Object.entries(values)) document.documentElement.style.setProperty(name, value); for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame); }, values);
    const { page } = await openLooks(browser, server.port);
    for (const density of ['1', '0.75']) {
      await set(page, { ...theme, '--pm-density': density });
      expect([density, await page.evaluate(cut)]).toEqual([density, []]);
    }
    await set(page, { '--pm-density': '1', '--pm-radius': '24px' });
    const corners = (...of: string[]) => page.evaluate((of) => of.map((at) => getComputedStyle(window.looks.all().find((el) => el.matches(at))!).borderTopLeftRadius), of);
    expect(await corners('.pm-accordion', '.pm-code', '.pm-vlist', '.pm-data-table', '.pm-splitter', '.pm-table-wrap:not(.pm-data-table)', '.pm-transfer-pane')).toEqual(['48px', '32px', '24px', '40px', '48px', '40px', '40px']);
    await page.context().close();
    for (const [tag, by] of [['pm-menu', 'button'], ['pm-popover', 'button'], ['pm-notification-center', 'button'], ['pm-command', 'button'], ['pm-combobox', 'input'], ['pm-date-picker', 'button'], ['pm-tour', 'button']] as const) {
      const { page } = await openLooks(browser, server.port, menu(tag));
      await set(page, theme);
      await page.locator('[data-demo]').locator(by).first().click();
      await settle(page);
      expect([tag, await page.evaluate(cut)]).toEqual([tag, []]);
      await page.context().close();
    }
  });

  test('a value that is edited in place on a phone keeps its field and its buttons on the screen', async () => {
    const { page } = await openLooks(browser, server.port, '<pm-inline-edit label="Name" value="Website redesign"></pm-inline-edit>', { viewport: { width: 320, height: 640 }, hasTouch: true });
    await page.addStyleTag({ content: '#stage { display: block !important; }' });
    await page.locator('pm-inline-edit [role=button]').click();
    await page.locator('pm-inline-edit input').waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await page.context().close();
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

  // By groups, so that each ends in its time in every browser, on a page with the demos of its group alone.
  const shown = CATALOG.filter((c) => !c.childOf);
  const GROUPS = [...new Set(shown.map((c) => c.category))].flatMap((name) => {
    const tags = shown.filter((c) => c.category === name).map((c) => c.tag);
    return Array.from({ length: Math.ceil(tags.length / 12) }, (_, i) => ({ name: `${name} ${i + 1}`, tags: tags.slice(i * 12, (i + 1) * 12) }));
  });
  test('the groups of the focus ring have every demo', () => {
    expect(GROUPS.flatMap(({ tags }) => tags).toSorted()).toEqual([...DEMOS.matchAll(/^<section data-demo="([^"]+)"/gm)].map(([, tag]) => tag!).toSorted());
  });
  test.each(GROUPS)('the focus has one ring, and all of it is seen, no edge cuts it, no neighbour covers it: $name', async ({ tags }) => {
    const { page, errors } = await openRings(DEMOS.split(/\n(?=<section data-demo=)/).filter((demo) => tags.some((tag) => demo.startsWith(`<section data-demo="${tag}"`))).join('\n'));
    const wrong: string[] = [];
    for (const tag of tags) {
      // Whether there is anything to stop at.
      const stops = await page.evaluate(async (tag) => {
        document.querySelector('[data-here]')?.removeAttribute('data-here');
        const demo = document.querySelector<HTMLElement>(`[data-demo="${tag}"]`)!;
        demo.setAttribute('data-here', '');
        window.scrollTo(0, 0);
        // The Tab key goes on from here, wherever the one before ended.
        demo.tabIndex = -1;
        demo.focus();
        // A bar gives one of its buttons to the Tab key as soon as it is seen.
        for (let k = 0; k < 2; k++) await new Promise(requestAnimationFrame);
        return window.looks.inside(demo).some((el) => el.matches('button:enabled, a[href], input:enabled, select:enabled, textarea:enabled, [tabindex="0"]') && window.looks.visible(el));
      }, tag);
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
      if (stops && !seen.size) wrong.push(`${tag}: the Tab key stops nowhere`);
    }
    expect(wrong).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test('a panel at an edge of the screen has its whole ring on the screen', async () => {
    const { page } = await openRings(`<section data-demo="d" data-here><pm-drawer open heading="Filters"><button>One</button></pm-drawer></section>`);
    // By the keyboard: a ring is only drawn then.
    await page.keyboard.press('Tab');
    for (const side of ['end', 'start', 'top', 'bottom']) {
      const { box, off } = await page.evaluate(async (side) => {
        document.querySelector('pm-drawer')!.setAttribute('side', side);
        for (let k = 0; k < 3; k++) await new Promise(requestAnimationFrame);
        // Firefox and Safari stop at the dialog itself.
        const dialog = document.querySelector('pm-drawer')!.shadowRoot!.querySelector('dialog')!;
        dialog.tabIndex = -1;
        dialog.focus();
        const { left, top, right, bottom } = dialog.getBoundingClientRect();
        const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(dialog);
        return { box: [left, top, innerWidth - right, innerHeight - bottom], off: outlineStyle === 'none' ? NaN : parseFloat(outlineWidth) + parseFloat(outlineOffset) };
      }, side);
      expect([side, Math.min(...box) - off > -0.1]).toEqual([side, true]);
    }
    await page.context().close();
  });

  test('in a command palette the Tab key leaves the focus where the search is typed', async () => {
    const { page } = await openLooks(browser, server.port, '<pm-command open><pm-command-item value="a">Open</pm-command-item></pm-command>');
    const held = () => page.evaluate(() => document.querySelector('pm-command')!.shadowRoot!.activeElement?.localName);
    expect(await held()).toBe('input');
    await page.evaluate(() => { const dialog = document.querySelector('pm-command')!.shadowRoot!.querySelector('dialog')!; dialog.tabIndex = -1; dialog.focus(); });
    expect(await held()).toBe('input');
    await page.context().close();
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
      // In a command palette the search is the one stop.
      if (seen.size < (tag === 'pm-command' ? 1 : 2)) wrong.push(`${tag}: nothing opened`);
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
