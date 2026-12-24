/**
 * What the contrast suite measures, from painted pixels: a stylesheet can only say which colours meet, not what a
 * picture, a gradient or glass makes of them. One picture of the page is taken with every text made invisible; then
 *
 * - each text is compared with the pixels under its words (4.5:1, large text 3:1);
 * - the edge of each control with the pixels beside it, and
 * - the focus ring each control would get with the pixels it is drawn over (both 3:1).
 *
 * A pixel and a computed colour are whole steps of 255, and each browser rounds a gradient in its own way: two colours
 * count as half a step further apart than they are read, which is about 1 % of a ratio.
 *
 * `contrastKit` runs in the page (`page.addInitScript`), so it holds no reference to anything outside its own body.
 */
import type { Page } from 'playwright-core';

/** One place that is harder to see than it may be. */
export interface Weak {
  kind: 'text' | 'edge' | 'ring';
  /** The part: the hosts it is in, its tag and first classes. */
  where: string;
  /** The words, for a text; the control's name otherwise. */
  words: string;
  /** What nine tenths of the pixels under a text reach, or seven tenths of those along a ring or an edge. */
  ratio: number;
  /** The same for half of the pixels. */
  median: number;
  needs: number;
  color: string;
  under: string;
}

export interface Measured { count: Record<Weak['kind'], number>; weak: Weak[] }

type Colour = [r: number, g: number, b: number, a: number];
type Strip = [x: number, y: number, w: number, h: number];
/**
 * `strips`: what is compared, each with the strips beside it that count together (a ring lies between five of them).
 * `ground`: the colour a ring brings along to lie on, which no picture without the focus has.
 */
interface Item { kind: Weak['kind']; where: string; words: string; color: Colour; needs: number; strips: Strip[][]; ground?: Colour | undefined }
interface Kit {
  /** Gives every control the focus once: what appears when it leaves (a message under a field) is there before anything is measured. */
  visit(): void;
  /** Everything that is compared, as the page stands now. Hides the texts: `measure` takes the picture next. */
  collect(needs: { text: number; large: number; ui: number }): Item[];
  /** Compares the items with the picture, and shows the texts again. */
  compare(png: string, items: Item[]): Promise<Measured>;
  /** Nothing moves in any shadow root that is there now. */
  still(): void;
}

export function contrastKit(): void {
  const canvas = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  if (!canvas) return;
  const known = new Map<string, Colour>();
  /** A computed colour as bytes, with its own alpha (a canvas gives back a see-through colour with less precision). */
  const rgba = (value: string): Colour => {
    const seen = known.get(value);
    if (seen) return seen;
    const paint = (colour: string) => {
      canvas.clearRect(0, 0, 1, 1);
      canvas.fillStyle = '#000';
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      return canvas.getImageData(0, 0, 1, 1).data;
    };
    const alpha = /[,/]\s*([\d.]+)(%?)\s*\)$/.exec(value);
    const given = /^rgba|\//.test(value) && alpha ? Number(alpha[1]) / (alpha[2] ? 100 : 1) : 1;
    const solid = value.replace(/\s*\/\s*[\d.]+%?\s*\)$/, ')').replace(/^rgba\((.+),\s*[\d.]+\)$/, 'rgb($1)');
    const [r = 0, g = 0, b = 0] = paint(value === 'transparent' ? '#000' : solid);
    const out: Colour = [r, g, b, value === 'transparent' ? 0 : given];
    known.set(value, out);
    return out;
  };
  const linear = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const luminance = (r: number, g: number, b: number) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

  /** The parent as it is drawn: the slot a node stands in, then out of the shadow root. */
  const parentOf = (node: Node): Element | null => {
    const slot = node instanceof Element || node instanceof Text ? node.assignedSlot : null;
    if (slot) return slot;
    const parent = node.parentNode;
    return parent instanceof ShadowRoot ? parent.host : parent instanceof Element ? parent : null;
  };
  function* everything(root: Document | ShadowRoot | Element): Generator<Element> {
    for (const el of root.querySelectorAll('*')) { yield el; if (el.shadowRoot) yield* everything(el.shadowRoot); }
  }
  const up = (el: Element, test: (el: Element, style: CSSStyleDeclaration) => boolean) => {
    for (let at: Element | null = el; at; at = parentOf(at)) if (test(at, getComputedStyle(at))) return true;
    return false;
  };
  const where = (el: Element) => {
    const path: string[] = [];
    for (let at: Element | null = el; at && path.length < 4; at = parentOf(at)) if (at.localName !== 'slot') path.unshift(`${at.localName}${[...at.classList].slice(0, 2).map((c) => `.${c}`).join('')}`);
    return path.join(' > ');
  };
  const opacity = (el: Element) => { let all = 1; up(el, (_, style) => { all *= Number(style.opacity); return false; }); return all; };
  /** Off: WCAG asks nothing of a control that cannot be used. */
  const off = (el: Element) => up(el, (at) => at.matches(':disabled, [aria-disabled="true"], [data-disabled], [inert]') || (at.localName.startsWith('pm-') && at.hasAttribute('disabled')));
  /** Not drawn, or drawn as nothing on purpose (text for screen readers is one clipped pixel). */
  const unseen = (el: Element) => up(el, (_, style) => style.visibility === 'hidden' || Number(style.opacity) === 0 || /inset\((?:50|100)%/.test(style.clipPath)
    || style.clip === 'rect(0px, 0px, 0px, 0px)' || (Number.parseFloat(style.width) <= 1 && style.overflow === 'hidden'));
  const inside = (r: DOMRect) => r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
  /** What is seen at a point (a control that is there for the keyboard only, unseen, is looked through). */
  const seenAt = (root: Document | ShadowRoot, x: number, y: number): Element | undefined => {
    const top = root.elementsFromPoint(x, y).find((el) => !unseen(el));
    return top?.shadowRoot && top.shadowRoot !== root ? seenAt(top.shadowRoot, x, y) ?? top : top;
  };
  /** Whether something else lies over a box, at one of these shares of its width: over its middle, if nothing else is asked. */
  const covered = (el: Element, r: DOMRect, at = [0.5]) => {
    // What the pointer goes through (a label on a picture) is found only while it takes the pointer.
    const through = (el instanceof HTMLElement || el instanceof SVGElement) && getComputedStyle(el).pointerEvents === 'none' ? el.style : undefined;
    through?.setProperty('pointer-events', 'auto', 'important');
    const tops = at.map((share) => seenAt(document, r.left + 1 + (r.width - 2) * share, r.top + r.height / 2));
    through?.removeProperty('pointer-events');
    return tops.some((top) => !top || !(up(top, (at) => at === el) || up(el, (at) => at === top)));
  };
  /** Where the letters of a line are: the middle of its box, clear of a line drawn along its top or bottom. */
  const letters = ({ left, top, width, height }: DOMRect): Strip[] => [[left, top + height * 0.2, width, height * 0.6]];
  /** The first line of what a field holds: its box is wider and higher than the words. */
  const written = (words: string, style: CSSStyleDeclaration, area: DOMRect) => {
    canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const width = Math.min(area.width, canvas.measureText(words).width);
    const height = Math.min(area.height, Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5);
    const end = style.direction === 'rtl' ? !/^(?:end|left)$/.test(style.textAlign) : /^(?:end|right)$/.test(style.textAlign);
    const free = area.width - width;
    return new DOMRect(area.left + (style.textAlign === 'center' ? free / 2 : end ? free : 0), area.top, width, height);
  };
  const large = (style: CSSStyleDeclaration) => Number.parseFloat(style.fontSize) >= 24 || (Number.parseFloat(style.fontSize) >= 18.66 && Number(style.fontWeight) >= 700);

  // Two sheets for every tree: one holds everything still, the other hides the texts while the picture is taken.
  const still = new CSSStyleSheet();
  still.replaceSync('*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }');
  const hidden = new CSSStyleSheet();
  const HIDE = '*, *::before, *::after, *::placeholder { -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; } *::placeholder { color: transparent !important; } svg text, svg tspan { fill: transparent !important; stroke: transparent !important; }';
  const adopt = (root: Document | ShadowRoot) => { for (const sheet of [still, hidden]) if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet]; };

  const texts = (needs: { text: number; large: number }): Item[] => {
    const items: Item[] = [];
    const push = (el: Element, style: CSSStyleDeclaration, value: string, words: string, rects: DOMRect[]) => {
      const drawn = rects.filter((r) => r.width > 2 && r.height > 2 && inside(r));
      const [first] = drawn;
      // Not a text that something open covers in part: the rest of it lies in the shade of that.
      if (!first || off(el) || unseen(el) || covered(el, first, [0, 0.5, 1])) return;
      const [r, g, b, a] = rgba(value);
      items.push({ kind: 'text', where: where(el), words: words.trim().replace(/\s+/g, ' ').slice(0, 32), color: [r, g, b, a * opacity(el)], needs: large(style) ? needs.large : needs.text, strips: drawn.map(letters) });
    };
    for (const el of everything(document.body)) {
      if (el.matches('script, style, option, title, noscript, template')) continue;
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
        if (el instanceof HTMLInputElement && /^(?:checkbox|radio|range|color|file|hidden)$/.test(el.type)) continue;
        const style = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        const pad = (side: 'Left' | 'Right' | 'Top' | 'Bottom') => Number.parseFloat(style[`padding${side}`]) + Number.parseFloat(style[`border${side}Width`]);
        const area = new DOMRect(box.left + pad('Left'), box.top + pad('Top'), box.width - pad('Left') - pad('Right'), box.height - pad('Top') - pad('Bottom'));
        const empty = !el.value && !(el instanceof HTMLSelectElement);
        if (empty && !el.placeholder) continue;
        const words = el instanceof HTMLSelectElement ? el.selectedOptions[0]?.text ?? '' : empty ? el.placeholder : el.value;
        push(el, style, empty ? getComputedStyle(el, '::placeholder').color : style.color, words, [written(words, style, area)]);
        continue;
      }
      const lines = new Map<Element, { words: string[]; rects: DOMRect[] }>();
      for (const node of el.childNodes) {
        if (!(node instanceof Text) || !node.data.trim() || (el.shadowRoot && !node.assignedSlot)) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const holder = parentOf(node) ?? el;
        const line = lines.get(holder) ?? { words: [], rects: [] };
        line.words.push(node.data);
        line.rects.push(...range.getClientRects());
        lines.set(holder, line);
      }
      for (const [holder, { words, rects }] of lines) {
        const style = getComputedStyle(holder);
        // Letters cut out of a picture (`background-clip: text`) have no colour of their own.
        if (style.webkitTextFillColor !== style.color && rgba(style.webkitTextFillColor)[3] === 0) continue;
        push(holder, style, holder instanceof SVGElement ? style.fill : style.webkitTextFillColor, words.join(' '), rects);
      }
    }
    return items;
  };

  /** The four sides of a box moved outwards by `by`, as strips one pixel wide that keep clear of the corners. */
  const sides = (box: DOMRect, by: number): Strip[] => {
    const w = box.width + 2 * by, h = box.height + 2 * by;
    return [
      [box.left - by + w * 0.2, box.top - by, w * 0.6, 1], [box.left - by + w * 0.2, box.bottom + by - 1, w * 0.6, 1],
      [box.left - by, box.top - by + h * 0.3, 1, h * 0.4], [box.right + by - 1, box.top - by + h * 0.3, 1, h * 0.4],
    ];
  };
  const name = (el: Element) => (el.getAttribute('aria-label') ?? (el instanceof HTMLElement ? el.innerText : '') ?? '').trim().replace(/\s+/g, ' ').slice(0, 32);

  /** The line around a field, a check box, a radio button, a switch or an outlined button: what shows where it is. */
  const edges = (needs: number): Item[] => {
    const items: Item[] = [];
    const probe = document.createElement('i');
    for (const el of everything(document.body)) {
      if (!(el instanceof HTMLElement) || off(el) || unseen(el)) continue;
      const style = getComputedStyle(el);
      if (Number.parseFloat(style.borderTopWidth) < 1 || style.borderTopStyle === 'none') continue;
      const line = rgba(style.borderTopColor);
      if (line[3] === 0) continue;
      const control = el.matches('input, textarea, select');
      if (!control) {
        // A part that is drawn with the line of a control: a box around a field, an outlined button, a drop zone. Where
        // containers have the same line (outline), only what can be used or holds a field is one, and so is what can be
        // used and has the strong line of the theme or of its tone.
        const root = el.getRootNode();
        const used = el.tabIndex >= 0 || !!el.querySelector(':scope > :is(input, textarea, select)') || (root instanceof ShadowRoot && root.host.hasAttribute('tabindex'));
        el.append(probe);
        const is = (token: string) => { probe.style.color = `var(${token})`; return getComputedStyle(probe).color === style.borderTopColor; };
        const same = used ? ['--pm-sf-control-border', '--pm-color-border-strong', '--pm-tone-border-strong', '--pm-tone-mark'].some(is) : is('--pm-sf-control-border') && !is('--pm-sf-border');
        probe.remove();
        if (!same) continue;
      }
      const box = el.getBoundingClientRect();
      if (box.width < 6 || box.height < 6 || !inside(new DOMRect(box.left - 4, box.top - 4, box.width + 8, box.height + 8)) || covered(el, box)) continue;
      // What lies over something else with a ground of its own shows by its line against that ground as well, as it is
      // painted: one that hardly covers what is under it does not help.
      const inner = /absolute|fixed/.test(style.position) && rgba(style.backgroundColor)[3] > 0 ? sides(box, -3) : [];
      items.push({ kind: 'edge', where: where(el), words: name(el), color: [line[0], line[1], line[2], line[3] * opacity(el)], needs, strips: sides(box, 3).map((strip, i) => [strip, inner[i] ?? strip]) });
    }
    return items;
  };

  /** Every control in turn, with the focus from the keyboard. */
  function* focused(): Generator<HTMLElement | SVGElement> {
    const before = document.activeElement;
    for (const el of everything(document.body)) {
      if (!(el instanceof HTMLElement || el instanceof SVGElement) || el.tabIndex < 0 || off(el) || (unseen(el) && !el.matches('input')) || (el.shadowRoot?.delegatesFocus)) continue;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      const how: FocusOptions & { focusVisible: boolean } = { focusVisible: true, preventScroll: true };
      el.focus(how);
      if (el.matches(':focus-visible')) yield el;
      el.blur();
    }
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  }

  /** The shadows of a part that are a plain line around it (or inside its edge): how far each one reaches, and its colour. */
  const lines = (style: CSSStyleDeclaration) => style.boxShadow.split(/,(?![^(]*\))/).flatMap((layer) => {
    const [, colour = '', x, y, blur, spread, within] = /^\s*(.+?) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px (-?[\d.]+)px( inset)?\s*$/.exec(layer) ?? [];
    const reach = Number(spread);
    return !Number(x) && !Number(y) && !Number(blur) && reach > 0 && rgba(colour)[3] === 1 ? [{ reach: within ? -reach : reach, colour: rgba(colour) }] : [];
  });

  /** The ring each control gets from the keyboard, compared with what it is drawn over and beside. */
  const rings = (needs: number): Item[] => {
    const items: Item[] = [];
    for (const el of focused()) {
      const drawn = (at: Element) => { const style = getComputedStyle(at); return style.outlineStyle !== 'none' && Number.parseFloat(style.outlineWidth) >= 1 && rgba(style.outlineColor)[3] > 0 && !unseen(at); };
      let shown: Element | null | undefined = el;
      for (let steps = 0; shown && !drawn(shown); steps++) shown = steps < 6 ? parentOf(shown) : null;
      // Or on a part beside an unseen control (the handle between two pictures).
      if (!shown && unseen(el)) shown = [...(el.parentElement?.querySelectorAll('*') ?? [])].find(drawn);
      if (shown) {
        const style = getComputedStyle(shown);
        const width = Number.parseFloat(style.outlineWidth), offset = Number.parseFloat(style.outlineOffset);
        const around = shown.getBoundingClientRect();
        const reach = Math.max(0, offset + width) + 2;
        if (inside(new DOMRect(around.left - reach, around.top - reach, around.width + 2 * reach, around.height + 2 * reach)) && !covered(shown, around)) {
          const [r, g, b, a] = rgba(style.outlineColor);
          const ground = lines(style).find(({ reach }) => (offset < 0 ? reach <= offset - 1 : reach >= offset + width))?.colour;
          // Under the ring, and two pixels on each side of it.
          const beside = [offset + width / 2 + 0.5, offset - 1, offset, offset + width + 1, offset + width + 2].map((by) => sides(around, by));
          items.push({ kind: 'ring', where: where(shown), words: name(el), color: [r, g, b, a], needs, strips: [0, 1, 2, 3].map((side) => beside.flatMap((strips) => strips[side] ? [strips[side]] : [])), ground });
        }
      }
    }
    return items;
  };

  const kit: Kit = {
    still() {
      adopt(document);
      for (const el of everything(document)) {
        if (el.shadowRoot) adopt(el.shadowRoot);
        // After a change of mode Firefox draws an open popover in the new colours, but answers with those of its last
        // layout (when it has fallback positions). So it is laid out again.
        if (el instanceof HTMLElement && el.matches(':popover-open')) {
          el.style.paddingBottom = '1px';
          el.getBoundingClientRect();
          el.style.removeProperty('padding-bottom');
        }
      }
    },
    visit() { for (const _ of focused()); },
    collect(needs) {
      kit.still();
      const items = [...texts(needs), ...edges(needs.ui), ...rings(needs.ui)];
      hidden.replaceSync(HIDE);
      return items;
    },
    async compare(png, items) {
      hidden.replaceSync('');
      // What moved or went when the last control lost the focus is not on the picture.
      const key = ({ kind, where, words, strips }: Item) => JSON.stringify([kind, where, words, strips.map(([strip]) => strip?.map(Math.round))]);
      const there = new Set([...texts({ text: 0, large: 0 }), ...edges(0)].map(key));
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
      const paper = new OffscreenCanvas(picture.width, picture.height).getContext('2d', { willReadFrequently: true });
      if (!paper) throw new Error('no canvas');
      paper.drawImage(picture, 0, 0);
      const { data } = paper.getImageData(0, 0, picture.width, picture.height);
      const count = { text: 0, edge: 0, ring: 0 };
      const weak: Weak[] = [];
      for (const { kind, where, words, color: [r, g, b, a], needs, strips, ground } of items.filter((item) => item.kind === 'ring' || there.has(key(item)))) {
        /** The colour of the part against the pixel at a point. */
        const against = (x: number, y: number) => {
          const at = (Math.min(picture.height - 1, Math.floor(y)) * picture.width + Math.min(picture.width - 1, Math.floor(x))) * 4;
          const under = ground ?? [data[at] ?? 0, data[at + 1] ?? 0, data[at + 2] ?? 0];
          const over = (own: number, below: number) => own * a + below * (1 - a);
          const [ur = 0, ug = 0, ub = 0] = under;
          const own: [number, number, number] = [over(r, ur), over(g, ug), over(b, ub)], page: [number, number, number] = [ur, ug, ub];
          const [light, dark] = luminance(...own) > luminance(...page) ? [own, page] : [page, own];
          const [lr, lg, lb] = light, [dr, dg, db] = dark;
          return { ratio: (luminance(lr + 0.5, lg + 0.5, lb + 0.5) + 0.05) / (luminance(Math.max(0, dr - 0.5), Math.max(0, dg - 0.5), Math.max(0, db - 0.5)) + 0.05), under: page.join(' ') };
        };
        const found: ReturnType<typeof against>[] = [];
        for (const beside of strips) {
          const [first] = beside;
          if (!first) continue;
          const [, , width, height] = first;
          // Up to 24 points across and 8 down: controls that are joined have their neighbours at the short sides. The four
          // sides of a ring count the same, 16 points each.
          const step = (length: number, most: number) => (kind !== 'ring' ? Math.max(1, length / most) : length > 1 ? length / 16 : 1);
          const across = step(width, 24), down = step(height, 8);
          for (let y = 0; y < height; y += down) for (let x = 0; x < width; x += across) {
            // A line that a ring covers, or has beside it, is one or two of the five: the ring shows against the others.
            const here = beside.map(([left, top]) => against(left + x, top + y)).sort((p, q) => p.ratio - q.ratio);
            const typical = here[here.length >> 1];
            if (typical) found.push(typical);
          }
        }
        found.sort((x, y) => x.ratio - y.ratio);
        // One side of a ring or an edge may lie over a neighbour that has its colour.
        const low = found[Math.floor(found.length * (kind === 'text' ? 0.1 : 0.3))], middle = found[found.length >> 1];
        if (!low || !middle) continue;
        count[kind]++;
        if (low.ratio < needs) weak.push({ kind, where, words, ratio: Math.round(low.ratio * 100) / 100, median: Math.round(middle.ratio * 100) / 100, needs, color: [r, g, b, Math.round(a * 100) / 100].join(' '), under: low.under });
      }
      return { count, weak };
    },
  };
  Object.assign(window, { pmContrast: kit });
}

/** Measure the page as it stands. `more`: a page that promises more contrast (text 7:1, large text, edges and rings 4.5:1). */
export async function measure(page: Page, more = false): Promise<Measured> {
  await page.evaluate(async () => {
    (window as unknown as { pmContrast: Kit }).pmContrast.visit();
    await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)));
  });
  const items = await page.evaluate((needs) => (window as unknown as { pmContrast: Kit }).pmContrast.collect(needs), more ? { text: 7, large: 4.5, ui: 4.5 } : { text: 4.5, large: 3, ui: 3 });
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(([png, items]) => (window as unknown as { pmContrast: Kit }).pmContrast.compare(png, items), [png, items] as const);
}
