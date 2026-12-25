/**
 * Every element's demo (the ones the docs show) on one page of the built package, and what the consistency suite reads
 * there: every part, shadow roots included, how it is drawn, and what changes under the mouse, while it is pressed,
 * when it is chosen and when it is off. `Looks` runs in the page, as `window.looks`.
 */
import type { Browser, BrowserContextOptions, Locator, Page } from 'playwright-core';
import { CATALOG } from '../packages/elements/src/catalog';
import { ICONS } from '../packages/icons/src/all';
import { BROWSER, updated } from './serve';

/** The demos, each in a section named after its element. */
export const DEMOS = CATALOG.filter((c) => !c.childOf).map(({ tag, demo }) => `<section data-demo="${tag}">${demo}</section>`).join('\n');

/** The icons a piece of markup names (`name="x"`, `icon-start="x"`, `"icon":"x"`): only those are given to the page. */
const iconsOf = (html: string) => [...new Set([...html.matchAll(/["\s](?:icon(?:-start|-end)?|name)"?[=:]\s*"([a-z0-9-]+)"/g)].map((m) => m[1] ?? ''))].flatMap((n) => ICONS[n] ?? []);

/** What the page offers a test: see `install`. */
export interface Looks {
  /** Every element of the page (or in `root`), shadow roots included, in the order they are drawn. */
  all(root?: Element): Element[];
  /** What an element is called in a failure: its host, tag, first classes and role, and the demo it is in. */
  name(el: Element, pseudo?: string): string;
  /** Whether it is drawn and could be seen: it has a size and is not hidden or see-through. */
  visible(el: Element): boolean;
  /** The element around it as drawn: its slot, its parent, or the host of its shadow root. */
  up(el: Element): Element | null;
  /** How it is drawn now. */
  look(el: Element): Look;
  /** A computed colour in red, green, blue and alpha, as `look` gives them. */
  rgba(colour: string): string;
  /** CSS colours as this element would draw them (`var(--pm-sf-hover)`), in red, green, blue and alpha as `look` gives them. */
  colours(el: Element, values: readonly string[]): string[];
  /** Every part of `root` that can be seen, shadow roots included. */
  inside(root: Element): Element[];
  /** Every text drawn in `root`, shadow roots included: words, and what a field shows. */
  texts(root: Element): DrawnText[];
  /** The parts being measured (`answers`). */
  parts: Element[];
}
/** One text as drawn: its size, where it starts and the middle of its line, in the window. `by` is what draws it: the element around it, or the slot that takes it. */
export interface DrawnText { by: Element; name: string; size: number; start: number; middle: number }
/** What a person sees of a part: its colours (red, green, blue, alpha), its shadow, a line under it, its size, how strong it is (its opacity and that of all around it) and the cursor. */
export interface Look { fill: string; text: string; line: string; shadow: string; under: string; size: string; strength: number; cursor: string }
declare global { interface Window { looks: Looks } }

function install(engine: string): void {
  const all = (root: Document | ShadowRoot | Element = document): Element[] => [...root.querySelectorAll('*')].flatMap((el) => [el, ...(el.shadowRoot ? all(el.shadowRoot) : [])]);
  const host = (el: Element) => { const root = el.getRootNode(); return root instanceof ShadowRoot ? root.host : null; };
  const up = (el: Element) => el.assignedSlot ?? el.parentElement ?? host(el);
  const visible = (el: Element) => {
    const { width, height } = el.getBoundingClientRect();
    const { visibility, display, opacity } = getComputedStyle(el);
    return width >= 1 && height >= 1 && visibility !== 'hidden' && display !== 'none' && opacity !== '0';
  };
  const demoOf = (el: Element): Element | null => { const outer = host(el); return el.closest('[data-demo]') ?? (outer && demoOf(outer)); };
  const name = (el: Element, pseudo = '') => {
    const role = el.getAttribute('role');
    const own = `${el.localName}${el.id ? `#${el.id}` : ''}${[...el.classList].slice(0, 3).map((c) => `.${c}`).join('')}${role ? `[role=${role}]` : ''}${pseudo}`;
    const from = demoOf(el)?.getAttribute('data-demo');
    const outer = host(el);
    return `${from ? `${from}: ` : ''}${outer ? `${outer.localName} >> ` : ''}${own}`;
  };
  // One colour has one text, in whatever way a rule or a mix wrote it: what a canvas draws.
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
  const drawn = new Map<string, string>();
  const rgba = (colour: string) => {
    let text = drawn.get(colour);
    if (text === undefined) {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      drawn.set(colour, (text = [...canvas.getImageData(0, 0, 1, 1).data].join(' ')));
    }
    return text;
  };
  const look = (el: Element): Look => {
    const s = getComputedStyle(el);
    let strength = 1;
    for (let e: Element | null = el; e; e = up(e)) strength *= Number(getComputedStyle(e).opacity);
    return {
      fill: rgba(s.backgroundColor), text: rgba(s.color), line: s.borderTopWidth === '0px' ? '' : rgba(s.borderTopColor), shadow: s.boxShadow, under: `${s.textDecorationLine} ${s.textDecorationThickness}`,
      size: s.scale, strength: Math.round(strength * 1000) / 1000,
      // Safari's engine has the hand over a link without saying so.
      cursor: engine === 'webkit' && s.cursor === 'auto' && el.closest('a[href]') ? 'pointer' : s.cursor,
    };
  };
  // A registered property gives a colour as it is worked out on an element, where a custom property gives its text.
  CSS.registerProperty({ name: '--test-colour', syntax: '<color>', inherits: false, initialValue: 'transparent' });
  const colours = (el: Element, values: readonly string[]) => {
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return [];
    const text = getComputedStyle(el).color;
    const got = values.map((v) => { el.style.setProperty('--test-colour', v.replace('currentColor', text)); return rgba(getComputedStyle(el).getPropertyValue('--test-colour')); });
    el.style.removeProperty('--test-colour');
    return got;
  };
  const inside = (root: Element) => all(document).filter((el) => { for (let e: Element | null = el; e; e = up(e)) if (e === root) return visible(el); return false; });
  const texts = (root: Element): DrawnText[] => inside(root).filter((el) => el.getBoundingClientRect().width > 1).flatMap((el) => {
    const s = getComputedStyle(el);
    if (el.matches('input:not([type="checkbox"], [type="radio"], [type="range"]), select, textarea')) {
      const box = el.getBoundingClientRect();
      const edge = (side: 'Left' | 'Top' | 'Bottom') => parseFloat(s[`border${side}Width`]) + parseFloat(s[`padding${side}`]);
      return [{ by: el, name: name(el), size: parseFloat(s.fontSize), start: box.left + edge('Left'), middle: (box.top + edge('Top') + box.bottom - edge('Bottom')) / 2 }];
    }
    return [...el.childNodes].flatMap((node) => {
      if (!(node instanceof Text) || !node.data.trim() || el.closest('select') || (el.shadowRoot && !node.assignedSlot)) return [];
      const by = node.assignedSlot ?? el;
      const range = document.createRange();
      range.selectNodeContents(node);
      const { left, top, bottom, width } = range.getBoundingClientRect();
      return width > 1 ? [{ by, name: name(by), size: parseFloat(getComputedStyle(by).fontSize), start: left, middle: (top + bottom) / 2 }] : [];
    });
  });
  window.looks = { all, name, visible, up, look, rgba, colours, inside, texts, parts: [] };
}

export interface LooksPage { page: Page; errors: string[] }

/** Give every page this one opens `window.looks`. */
export const addLooks = (page: Page): Promise<unknown> => page.addInitScript(install, BROWSER);

/** A page with `html` in it (every demo when left out), its elements drawn and its icons registered. */
export async function openLooks(browser: Browser, port: number | undefined, html = DEMOS, options: BrowserContextOptions & { mode?: 'light' | 'dark' } = {}): Promise<LooksPage> {
  const { mode = 'light', ...context } = options;
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', ...context })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await addLooks(page);
  await page.goto(`http://localhost:${port}/tests/fixtures/workflows.html`);
  await page.waitForFunction(() => !!customElements.get('pm-button') && 'Prismora' in window);
  await page.evaluate(({ html, icons, mode }) => {
    document.documentElement.dataset.mode = mode;
    (window as unknown as { Prismora: { registerIcons(icons: unknown[]): void } }).Prismora.registerIcons(icons);
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    document.getElementById('stage')?.replaceChildren(tpl.content);
  }, { html, icons: iconsOf(html), mode });
  await updated(page);
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}

/** Whether two colours are the same to the eye (a mix worked out in another colour space is off by one). */
export const sameColour = (a: string, b: string): boolean => {
  const [x, y] = [a.split(' ').map(Number), b.split(' ').map(Number)];
  return x.length === y.length && x.every((v, i) => Math.abs(v - (y[i] ?? 0)) <= 2);
};

/** A part of the window as it is drawn, one pixel after the other. */
export interface Picture { width: number; height: number; /** Pixels to one CSS px. */ scale: number; /** Red, green and blue of one pixel. */ at(x: number, y: number): readonly [number, number, number] }

/**
 * A picture of a part of the window, or of the whole page. A clip that begins between two pixels is drawn from the one
 * before it, or after it, as the engine likes: so whole pixels are asked for, and cut to the clip here.
 */
export async function picture(page: Page, clip?: Box): Promise<Picture> {
  const [left, top] = [Math.floor(clip?.x ?? 0), Math.floor(clip?.y ?? 0)];
  const png = await page.screenshot({ ...(clip ? { clip: { x: left, y: top, width: Math.ceil(clip.x + clip.width) - left, height: Math.ceil(clip.y + clip.height) - top } } : { fullPage: true }), animations: 'disabled' });
  const { bytes, scale, ...all } = await page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
    context.drawImage(image, 0, 0);
    return { width, height, scale: devicePixelRatio, bytes: Array.from(context.getImageData(0, 0, width, height).data, (byte) => String.fromCharCode(byte)).join('') };
  }, png.toString('base64'));
  const byte = (i: number) => bytes.charCodeAt(i);
  const [x0, y0] = [Math.round(((clip?.x ?? 0) - left) * scale), Math.round(((clip?.y ?? 0) - top) * scale)];
  const size = clip ? { width: Math.min(all.width - x0, Math.round(clip.width * scale)), height: Math.min(all.height - y0, Math.round(clip.height * scale)) } : all;
  return { ...size, scale, at: (x, y) => { const i = ((y + y0) * all.width + x + x0) * 4; return [byte(i), byte(i + 1), byte(i + 2)]; } };
}
/** How different two colours are: 0 for the same, 765 for black and white. */
export const distance = (a: readonly number[], b: readonly number[]): number => a.reduce((sum, v, i) => sum + Math.abs(v - (b[i] ?? 0)), 0);

/** A box in the window, or in a picture of it, in CSS px. */
export interface Box { x: number; y: number; width: number; height: number }
/** What is drawn in a part of the window: its box, its colour where it is strongest, and each of its pixels. The first pixel is the ground. */
export async function drawn(page: Page, clip: Box): Promise<Box & { colour: readonly number[]; scale: number; dots: (readonly [x: number, y: number])[] }> {
  const seen = await picture(page, clip);
  const { scale } = seen;
  const ground = seen.at(0, 0);
  const all = Array.from({ length: seen.width * seen.height }, (_, i) => [i % seen.width, Math.floor(i / seen.width)] as const);
  const colour = all.reduce((most, [x, y]) => (distance(seen.at(x, y), ground) > distance(most, ground) ? seen.at(x, y) : most), ground);
  if (distance(colour, ground) < 60) throw new Error('nothing is drawn here');
  // The soft edge of a line counts by its share, so faded ink has the size of strong ink.
  const dots = all.filter(([x, y]) => distance(seen.at(x, y), ground) > distance(colour, ground) / 4);
  const [[left, right], [top, bottom]] = [range(dots.map(([x]) => x)), range(dots.map(([, y]) => y))];
  return { x: clip.x + left / scale, y: clip.y + top / scale, width: (right - left) / scale, height: (bottom - top) / scale, colour, scale, dots };
}
const range = (all: number[]) => [Math.min(...all), Math.max(...all) + 1] as const;

/**
 * What is drawn in a box: its size, how far it is from the box's top and from the end of its line, its colour (where it
 * is strongest), and where it points: the lines of an arrow end far apart on one side and meet in its tip on the other.
 */
export interface Ink { width: number; height: number; top: number; end: number; colour: readonly number[]; points: 'up' | 'down' | 'left' | 'right' }

/** The ink in the box of `at` (or in the last `room` px of its line, where an arrow stands), from a picture: however it is drawn. */
export async function ink(page: Page, at: Locator, room?: number): Promise<Ink> {
  await page.mouse.move(0, 0);
  await at.scrollIntoViewIfNeeded();
  const { box, rtl } = await at.evaluate((el) => { const { x, y, width, height } = el.getBoundingClientRect(); return { box: { x, y, width, height }, rtl: getComputedStyle(el).direction === 'rtl' }; });
  // Inside the line around it and its corners.
  const edge = room ? 5 : 0;
  const [first, last] = [box.x + edge, box.x + box.width - edge];
  const from = Math.ceil(room && !rtl ? last - room : first), to = Math.floor(room && rtl ? first + room : last);
  const clip = { x: from, y: Math.ceil(box.y + edge), width: to - from, height: Math.floor(box.y + box.height - edge) - Math.ceil(box.y + edge) };
  const { x, y, width, height, colour, scale, dots } = await drawn(page, clip);
  const [left, top] = [Math.round((x - clip.x) * scale), Math.round((y - clip.y) * scale)];
  const [right, bottom] = [left + Math.round(width * scale), top + Math.round(height * scale)];
  // How far the ink on each side spreads along it.
  const spread = (on: (x: number, y: number) => boolean, along: 0 | 1, whole: number) => { const [a, b] = range(dots.filter(([x, y]) => on(x, y)).map((dot) => dot[along])); return (b - a) / whole; };
  const [rows, columns] = [Math.max(2, (bottom - top) / 5), Math.max(2, (right - left) / 5)];
  const sides: [Ink['points'], number][] = [
    ['down', spread((_, y) => y < top + rows, 0, right - left)], ['up', spread((_, y) => y >= bottom - rows, 0, right - left)],
    ['right', spread((x) => x < left + columns, 1, bottom - top)], ['left', spread((x) => x >= right - columns, 1, bottom - top)],
  ];
  const points = sides.reduce((most, side) => (side[1] > most[1] ? side : most))[0];
  return {
    width, height, points, colour, top: y - box.y, end: rtl ? x - box.x : box.x + box.width - x - width,
  };
}

/**
 * The focus as it is shown now: what has it, the parts with a ring, how much of each side of the first ring is on the
 * screen (1: all of it; clockwise from the top), and how round its corners are.
 */
export interface Ring { focus: string; on: string[]; sides: number[]; corner: number }

/** Reads the ring around what has the focus, from a picture: a ring that is cut off or lies under a neighbour has gaps. */
export async function ring(page: Page): Promise<Ring | null> {
  const got = await page.evaluate(async () => {
    // What a key opens takes the focus a frame later.
    for (let k = 0; k < 2; k++) await new Promise(requestAnimationFrame);
    let focus = document.activeElement;
    while (focus?.shadowRoot?.activeElement) focus = focus.shadowRoot.activeElement;
    if (!focus || focus === document.body) return null;
    const { all, colours, name, visible } = window.looks;
    // An outline in another colour is a line of the part's own, or a see-through one that forced colours draw.
    const ringed = colours(document.body, ['var(--pm-color-ring)', 'var(--pm-color-danger-solid)']);
    const on = all(document.querySelector('[data-here]') ?? document.body).flatMap((el) => ['', '::before', '::after'].flatMap((pseudo) => {
      const s = getComputedStyle(el, pseudo);
      const drawn = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && (pseudo ? s.content !== 'none' : visible(el));
      return drawn && ringed.includes(colours(el, [s.outlineColor])[0] ?? '') ? [{ el, pseudo, s }] : [];
    }));
    const names = { focus: name(focus), on: on.map(({ el, pseudo }) => name(el, pseudo)) };
    const [first] = on;
    // A link over two lines has a ring around each.
    if (!first || (!first.pseudo && first.el.getClientRects().length > 1)) return { ...names, at: null };
    const { el, pseudo, s } = first;
    const place = () => (pseudo ? focus : el).getBoundingClientRect();
    if (place().top < 8 || place().bottom > innerHeight - 8) window.scrollBy(0, place().top + place().height / 2 - innerHeight / 2);
    const box = place();
    // A frame draws the ring of a box in it around the middle of that box.
    const [width, height] = pseudo ? [parseFloat(s.width), parseFloat(s.height)] : [box.width, box.height];
    const radius = (value: string) => (value.endsWith('%') ? parseFloat(value) / 100 * Math.min(width, height) : parseFloat(value));
    const corner = Math.min(Math.max(...[s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomLeftRadius, s.borderBottomRightRadius].map(radius)), width / 2, height / 2);
    return { ...names, at: {
      x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height, corner, off: parseFloat(s.outlineOffset) + parseFloat(s.outlineWidth) / 2,
      colour: colours(el, [s.outlineColor])[0]!.split(' ').map(Number), window: [innerWidth, innerHeight] as const,
    } };
  });
  if (!got) return null;
  const { at, ...names } = got;
  if (!at) return { ...names, sides: [], corner: 1 };
  const { corner, off } = at;
  const [left, top] = [Math.max(0, Math.floor(at.x - off - 2)), Math.max(0, Math.floor(at.y - off - 2))];
  const [right, bottom] = [Math.min(at.window[0], Math.ceil(at.x + at.width + off + 2)), Math.min(at.window[1], Math.ceil(at.y + at.height + off + 2))];
  if (right <= left || bottom <= top) return { ...names, sides: [0, 0, 0, 0], corner };
  const seen = await picture(page, { x: left, y: top, width: right - left, height: bottom - top });
  /** How many of the points along the middle of one side of the ring have its colour, of those in the window. */
  const share = (length: number, point: (along: number) => readonly [x: number, y: number]) => {
    const points = Array.from({ length: 24 }, (_, i) => point(corner + (length - 2 * corner) * ((i + 0.5) / 24))).filter(([x, y]) => x > left && y > top && x < right && y < bottom);
    const drawn = points.filter(([x, y]) => distance(seen.at(Math.floor((x - left) * seen.scale), Math.floor((y - top) * seen.scale)), at.colour.slice(0, 3)) < 60);
    return points.length ? Math.round((drawn.length / points.length) * 100) / 100 : 1;
  };
  return { ...names, corner, sides: [
    share(at.width, (along) => [at.x + along, at.y - off]), share(at.height, (along) => [at.x + at.width + off, at.y + along]),
    share(at.width, (along) => [at.x + along, at.y + at.height + off]), share(at.height, (along) => [at.x - off, at.y + along]),
  ] };
}

/** One part: at rest, under the mouse and while it is pressed, and the colours asked for, as they are on it. */
export interface Answer { name: string; is: string[]; rest: Look; hover: Look; pressed: Look; colours: Record<string, string> }

/**
 * What the parts that match `which` do under a real mouse: one of each kind and state in each demo (a table has the
 * same button in every head). A press is only looked at: what it would open or send does not happen. `is` says which
 * of `groups` the part belongs to. One demo at a time is on the page: what floats over the page in one (a cookie
 * notice) does not cover another.
 */
export async function answers(page: Page, which: string, groups: readonly string[] = [], values: Record<string, string> = {}): Promise<Answer[]> {
  const demos = await page.evaluate(() => {
    // Changes are there at once, and a press still gives (a page without motion has neither).
    for (const speed of ['fast', 'normal', 'moderate']) document.documentElement.style.setProperty(`--pm-duration-${speed}`, '0s');
    document.head.appendChild(document.createElement('style')).textContent = '[data-here] ~ [data-demo], [data-demo]:has(~ [data-here]) { display: none; }';
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'focusin', 'focusout', 'click', 'dragstart']) {
      window.addEventListener(type, (e) => {
        e.stopImmediatePropagation();
        // A press on a select would open its list, which then has the mouse.
        if (type === 'click' || type === 'dragstart' || (type === 'mousedown' && e.composedPath()[0] instanceof HTMLSelectElement)) e.preventDefault();
      }, true);
    }
    return Math.max(1, document.querySelectorAll('[data-demo]').length);
  });
  const out: Answer[] = [];
  for (let d = 0; d < demos; d++) {
    const count = await page.evaluate(async ({ d, which }) => {
      document.querySelector('[data-here]')?.removeAttribute('data-here');
      const demo = document.querySelectorAll('[data-demo]')[d];
      demo?.setAttribute('data-here', '');
      for (let k = 0; k < 2; k++) await new Promise(requestAnimationFrame);
      const states = ['aria-pressed', 'aria-selected', 'aria-current', 'aria-checked', 'aria-expanded', 'aria-readonly', 'data-variant', 'data-tone', 'data-active', 'data-outside', 'data-in-range', 'data-readonly'];
      const seen = new Set<string>();
      window.looks.parts = window.looks.all().filter((el) => {
        // An element of ours is measured by the parts it draws, or by itself where it is the part (a tab).
        if (!el.matches(which) || !window.looks.visible(el) || (el.localName.startsWith('pm-') && !/(?:^| )pm-/.test(el.className))) return false;
        const kind = `${window.looks.name(el)} ${states.map((a) => el.getAttribute(a)).join()} ${el.matches(':checked')}`;
        return !seen.has(kind) && !!seen.add(kind);
      });
      return window.looks.parts.length;
    }, { d, which });
    for (let i = 0; i < count; i++) {
      const at = await page.evaluate(({ i, groups, values }) => {
        const el = window.looks.parts[i];
        if (!el) return null;
        // The press before this one may have left the focus on it (a label's field).
        let on = document.activeElement;
        while (on?.shadowRoot?.activeElement) on = on.shadowRoot.activeElement;
        if (on instanceof HTMLElement) on.blur();
        el.scrollIntoView({ block: 'center', inline: 'nearest' });
        const { left, top, width, height } = el.getBoundingClientRect();
        const hit = (x: number, y: number) => {
          let e = document.elementFromPoint(x, y);
          for (let inner = e?.shadowRoot?.elementFromPoint(x, y); inner && inner !== e; inner = inner.shadowRoot?.elementFromPoint(x, y)) e = inner;
          for (let up = e; up; up = window.looks.up(up)) if (up === el) return true;
          return false;
        };
        for (const [fx, fy] of [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85], [0.03, 0.5], [0.97, 0.5]] as const) {
          const [x, y] = [left + width * fx, top + height * fy];
          if (!hit(x, y)) continue;
          const colours = window.looks.colours(el, Object.values(values));
          return { x, y, name: window.looks.name(el), is: groups.filter((g) => el.matches(g)), rest: window.looks.look(el), colours: Object.fromEntries(Object.keys(values).map((k, j) => [k, colours[j] ?? ''])) };
        }
        return null;
      }, { i, groups, values });
      if (!at) continue;
      const { x, y, ...part } = at;
      const look = () => page.evaluate((i) => window.looks.look(window.looks.parts[i]!), i);
      await page.mouse.move(x, y);
      const hover = await look();
      let pressed = hover;
      const press = part.rest.cursor === 'pointer';
      if (press) {
        await page.mouse.down();
        pressed = await look();
      }
      // Away from it, and only there let go: the press comes to nothing.
      await page.mouse.move(0, 0);
      if (press) await page.mouse.up();
      // Safari's engine takes a label that was left like this for one under the mouse, until the mouse comes and goes again.
      if (press && BROWSER === 'webkit') { await page.mouse.move(x, y); await page.mouse.move(0, 0); }
      out.push({ ...part, hover, pressed });
    }
  }
  return out;
}
