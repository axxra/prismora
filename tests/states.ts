/**
 * How every part of a page is drawn in every state it can be in: under the mouse, pressed, with the focus, chosen, open,
 * off, only to be read, and alone among its neighbours. `measureStates` finds the parts by what they are (something that
 * can be pressed, or that answers a state), never by a list of names, so a new element is measured from its first day.
 *
 * A real mouse is on one part at a time, and a page of every element has a thousand. So the page's own rules are read
 * once and `:hover` in them made to hold for a marked element too: then a state is an attribute, set and taken away
 * again. `tests/states.test.ts` compares that with a real mouse. `install` runs in the page, as
 * `window.states`.
 */
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import manifest from '@prismora/elements/components.json' with { type: 'json' };
import { CATALOG } from '../packages/elements/src/catalog';
import { PATTERNS } from '../packages/elements/src/patterns';
import { openLooks } from './looks';
import { BROWSER, updated } from './serve';

/** What is looked at in one pass. */
export interface StatesAsk {
  /** Parts whose kind was measured before are left out: `kind` of each, kept by the caller from page to page. */
  seen?: string[];
  /** `off`: everything here is switched off, so nothing may answer. `still`: a touch screen, where the mouse is no one's. */
  mode?: 'on' | 'off' | 'still';
  /** Motion is on: the time each change takes is read too. */
  motion?: boolean;
  /** Only parts in here. */
  root?: string;
  /** Leave the chosen, open and alone variants of a part out. */
  plain?: boolean;
  /** The colours are the browser's, whose own controls have no look for the mouse. */
  forced?: boolean;
  /** The corners the theme asks for are 0: nothing but a circle may be round. */
  square?: boolean;
}
/** One thing that is wrong: which check says so, the part, its state and what was read. */
export interface Fault { check: Check; part: string; state: string; what: string }
export type Check = 'corner' | 'square' | 'round' | 'middle' | 'answer' | 'off' | 'touch' | 'jump' | 'motion' | 'text' | 'ring' | 'cut' | 'line' | 'rim' | 'press';
/** What a part does in one state: the kinds of thing that change. */
export interface StateAnswer { part: string; chosen: boolean; /** The kind of control, where it is switched on. */ on: string; role: string; /** Its variant, tone, size and the like. */ looks: string; state: string; does: string; step: number }
/** The line a box takes under the mouse, and the way its ground goes under a press: the same for all of one look. */
export interface Shared { part: string; kind: 'line' | 'press' | 'solid press'; is: string; /** Light or dark, which a press on the page may change. */ look: string }
export interface StatesFound { faults: Fault[]; answers: StateAnswer[]; shared: Shared[]; kinds: string[]; parts: number; states: number; classes: string[] }

interface States {
  measure(ask: StatesAsk): StatesFound;
  /** Sets or takes away a state of an element, and with the mouse that of everything around it. */
  force(el: Element, state: string, on: boolean): void;
  /** Makes the rules of every sheet of the page hold for a marked element too. */
  read(): void;
  parts(root: Element): Element[];
  /** All that is drawn of a part now, as one text: to compare a state that is set with a real mouse. */
  drawn(el: Element): string;
  /** The parts being compared with a real mouse. */
  compared: Element[];
}
declare global { interface Window { states: States } }

function install(): void {
  /* ---------- States that can be set ---------- */
  const PSEUDO = ['hover', 'active', 'focus-visible', 'focus-within', 'focus'] as const;
  const read = new WeakSet<CSSStyleSheet>();
  const NAMES = new RegExp(`:(${PSEUDO.join('|')})(?![\\w-])`, 'g');
  const mark = (rules: CSSRuleList) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule && rule.selectorText.includes(':')) {
        const text = rule.selectorText.replace(NAMES, (all, name: string) => `:is(${all}, [data-is-${name}])`);
        if (text !== rule.selectorText) rule.selectorText = text;
      }
      if ('cssRules' in rule && rule.cssRules instanceof CSSRuleList) mark(rule.cssRules);
    }
  };
  const readSheets = () => {
    const roots: (Document | ShadowRoot)[] = [document];
    for (const el of window.looks.all()) if (el.shadowRoot) roots.push(el.shadowRoot);
    for (const root of roots) for (const sheet of [...root.styleSheets, ...root.adoptedStyleSheets]) {
      if (read.has(sheet)) continue;
      read.add(sheet);
      mark(sheet.cssRules);
    }
  };
  const up = (el: Element) => window.looks.up(el);
  const around = (el: Element) => { const out: Element[] = []; for (let e: Element | null = el; e && e !== document.body; e = up(e)) out.push(e); return out; };
  const put = (el: Element, state: string, on: boolean) => { el.toggleAttribute(`data-is-${state}`, on); };
  /** Whether the mouse goes through it. The thumb of a slider takes the mouse back, which a script cannot read. */
  const through = (el: Element) => getComputedStyle(el).pointerEvents === 'none' && !el.matches('[type="range"]');
  const force = (el: Element, state: string, on: boolean) => {
    if (on && state !== 'focus' && through(el)) return;
    if (state === 'hover' || state === 'active') {
      for (const e of around(el)) put(e, state, on);
      // A mouse on a label is on its control too.
      const label = around(el).find((e) => e instanceof HTMLLabelElement);
      if (label instanceof HTMLLabelElement && label.control) put(label.control, state, on);
    }
    else if (state === 'focus') {
      for (const name of ['focus', 'focus-visible']) put(el, name, on);
      for (const e of around(el)) put(e, 'focus-within', on);
      // An element whose shadow root holds the focus has it too (and is not `:focus-visible`).
      for (let root = el.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) put(root.host, 'focus', on);
    }
  };

  /* ---------- What is drawn ---------- */
  type Pseudo = '' | '::before' | '::after';
  /** The properties that are seen, and what kind of answer a change of them is. */
  const DRAWN: Record<string, string> = {
    backgroundColor: 'fill', backgroundImage: 'fill', color: 'text', fill: 'text', stroke: 'text', borderTopColor: 'line', borderBottomColor: 'line', borderInlineStartColor: 'line', borderInlineEndColor: 'line',
    boxShadow: 'shadow', outlineStyle: 'ring', outlineColor: 'ring', outlineWidth: 'ring', outlineOffset: 'ring', textDecorationLine: 'under', textDecorationThickness: 'under', opacity: 'strength', visibility: 'strength', scale: 'size', translate: 'place', transform: 'place', rotate: 'place', filter: 'filter',
    borderTopStyle: 'line', borderTopLeftRadius: 'corner', borderTopRightRadius: 'corner', borderBottomLeftRadius: 'corner', borderBottomRightRadius: 'corner',
    fontWeight: 'weight', borderTopWidth: 'width', borderBottomWidth: 'width', borderInlineStartWidth: 'width', borderInlineEndWidth: 'width',
  };
  const KEYS = Object.keys(DRAWN);
  interface Drawn { el: Element; pseudo: Pseudo; is: Record<string, string>; box: string }
  const value = (s: CSSStyleDeclaration, key: string): string => { const v: unknown = Reflect.get(s, key); return typeof v === 'string' ? v : ''; };
  /** The part and what is in it, and the box it is a part of where that answers for it (the well of a segment, the group of a field). */
  const scope = (el: Element): Element[] => {
    const inside: Element[] = [el];
    const walk = (node: Element) => {
      if (inside.length > 90) return;
      const children = node instanceof HTMLSlotElement && node.assignedElements().length ? node.assignedElements() : [...(node.shadowRoot ?? node).children];
      for (const child of children) if (!(child instanceof HTMLStyleElement || child instanceof HTMLTemplateElement)) { inside.push(child); walk(child); }
    };
    walk(el);
    return inside;
  };
  const snap = (els: Element[]): Drawn[] => els.flatMap((el) => (['', '::before', '::after'] as const).flatMap((pseudo) => {
    const s = getComputedStyle(el, pseudo || null);
    if (pseudo && (s.content === 'none' || s.content === 'normal' || s.content === '')) return [];
    const is: Record<string, string> = {};
    for (const key of KEYS) is[key] = value(s, key);
    // A word in a line of text has no size of its own to change.
    if (s.display === 'inline') is.scale = 'none';
    // A shadow of nothing holds the place of one that glides in.
    if (/^(?:rgba\(0, 0, 0, 0\)(?: 0px){4}(?: inset)?(?:, )?)+$/.test(is.boxShadow ?? '')) is.boxShadow = 'none';
    is.grow = s.getPropertyValue('--_grow');
    return [{ el, pseudo, is, box: !pseudo && el instanceof HTMLElement && s.position !== 'absolute' && s.position !== 'fixed' ? `${el.offsetWidth} × ${el.offsetHeight}` : '' }];
  }));
  const alpha = (colour: string) => Number(window.looks.rgba(colour).split(' ')[3]) / 255;
  const rgb = (colour: string) => window.looks.rgba(colour).split(' ').map(Number);
  /** The colour that is seen where `over` lies on `under`. */
  const laid = (under: number[], [red = 0, green = 0, blue = 0, a = 255]: number[], strength = 1) => {
    const share = (a / 255) * strength;
    return [red, green, blue].map((v, i) => v * share + (under[i] ?? 255) * (1 - share));
  };
  /** Whether a change of this property can be seen on it. */
  const shown = ({ is }: Drawn, key: string) => {
    if (/^outline(?:Color|Width|Offset)$/.test(key)) return is.outlineStyle !== 'none';
    if (key === 'textDecorationThickness') return is.textDecorationLine !== 'none';
    if (/^border(\w+)Color$/.test(key)) return is[key.replace('Color', 'Width')] !== '0px';
    return true;
  };
  interface Change { at: Drawn; key: string; from: string; to: string }
  const changes = (rest: Drawn[], now: Drawn[]): Change[] => {
    const out: Change[] = [];
    for (const at of now) {
      const was = rest.find((r) => r.el === at.el && r.pseudo === at.pseudo);
      if (!was) { out.push({ at, key: 'content', from: 'none', to: 'drawn' }); continue; }
      for (const key of [...KEYS, 'grow']) if (was.is[key] !== at.is[key] && (shown(at, key) || shown(was, key))) out.push({ at, key, from: was.is[key] ?? '', to: at.is[key] ?? '' });
    }
    return out;
  };
  /** The solid colour under an element, from the page up: pictures and gradients are left out. */
  const ground = (el: Element | null): number[] => {
    const layers: number[][] = [];
    for (let e = el; e; e = up(e)) {
      const { backgroundColor, backgroundImage } = getComputedStyle(e);
      // A row that hides what is under it has its fills as layers of one colour each.
      for (const [, wash = ''] of backgroundImage.matchAll(/linear-gradient\((\w+\([^()]*\)) 0px, \1 0px\)/g)) layers.push(rgb(wash));
      const layer = rgb(backgroundColor);
      layers.push(layer);
      if (layer[3] === 255) break;
      // Over a page that a dialog darkens.
      if (e.matches(':modal')) layers.push(rgb(getComputedStyle(e, '::backdrop').backgroundColor));
    }
    layers.push(rgb(getComputedStyle(document.documentElement).backgroundColor));
    return layers.reverse().reduce((under, over) => laid(under, over), [255, 255, 255]);
  };
  const light = (c: number[]) => { const [r = 0, g = 0, b = 0] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a: number[], b: number[]) => { const [x, y] = [light(a), light(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

  /* ---------- Corners ---------- */
  interface Shape { left: number; top: number; right: number; bottom: number; /** Clockwise from the top left. */ corners: number[] }
  const radii = (s: CSSStyleDeclaration, width: number, height: number) => {
    const all = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map((r) => {
      // Read as written, "min(4px, 30%)": the least of its parts.
      const side = [...(/^(?:min\([^)]*\)|\S+)/.exec(r)?.[0] ?? '').matchAll(/([\d.]+)(px|%)/g)].map(([, n, unit]) => (unit === '%' ? (Number(n) / 100) * Math.min(width, height) : Number(n)));
      return side.length ? Math.min(...side) : 0;
    });
    const [tl = 0, tr = 0, br = 0, bl = 0] = all;
    const fit = Math.min(1, width / Math.max(1, tl + tr), width / Math.max(1, bl + br), height / Math.max(1, tl + bl), height / Math.max(1, tr + br));
    return all.map((r) => r * fit);
  };
  /** The border box of an element as it stands without its own press. */
  const outer = (el: Element): Shape => {
    const { left, top, right, bottom, width, height } = el.getBoundingClientRect();
    return { left, top, right, bottom, corners: radii(getComputedStyle(el), width, height) };
  };
  const inset = (shape: Shape, s: CSSStyleDeclaration, padded = false): Shape => {
    const [t = 0, r = 0, b = 0, l = 0] = (['Top', 'Right', 'Bottom', 'Left'] as const).map((side) => parseFloat(s[`border${side}Width`]) + (padded ? parseFloat(s[`padding${side}`]) : 0));
    const [tl = 0, tr = 0, br = 0, bl = 0] = shape.corners;
    return { left: shape.left + l, top: shape.top + t, right: shape.right - r, bottom: shape.bottom - b, corners: [tl - Math.max(t, l), tr - Math.max(t, r), br - Math.max(b, r), bl - Math.max(b, l)].map((v) => Math.max(0, v)) };
  };
  /** How round the corner `i` is (px). */
  const bend = (shape: Shape, i: number) => shape.corners[i] ?? 0;
  /** How far the furthest point of `part`'s corner `i` stands out of the corner of `box` (px; 0 or less: inside). */
  const out = (part: Shape, box: Shape, i: number): number => {
    const [r = 0, R = 0] = [part.corners[i], box.corners[i]];
    if (!R) return 0;
    const [sx, sy] = [i === 0 || i === 3 ? 1 : -1, i < 2 ? 1 : -1];
    const at = (shape: Shape) => [sx > 0 ? shape.left : shape.right, sy > 0 ? shape.top : shape.bottom] as const;
    const [[px, py], [bx, by]] = [at(part), at(box)];
    let most = 0;
    for (const angle of [0, 15, 30, 45, 60, 75, 90]) {
      const [c, s] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
      const [x, y] = [(px + sx * (r - r * c) - bx) * sx, (py + sy * (r - r * s) - by) * sy];
      if (x < R && y < R) most = Math.max(most, Math.hypot(R - x, R - y) - R);
    }
    return most;
  };
  const CORNER = ['top left', 'top right', 'bottom right', 'bottom left'] as const;
  const topLayer = (el: Element) => el.matches(':popover-open, :modal, dialog[open]');
  const clips = (s: CSSStyleDeclaration) => s.overflowX !== 'visible' && s.overflowY !== 'visible';
  /** Whether anything of a box itself is seen: its ground, its line or its shadow. */
  const seen = (s: CSSStyleDeclaration) => alpha(s.backgroundColor) > 0.01 || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || (s.borderTopWidth !== '0px' && s.borderTopStyle !== 'none' && alpha(s.borderTopColor) > 0.01);
  const painted = ({ is }: Drawn, s: CSSStyleDeclaration) => s.maskImage === 'none' && s.clipPath === 'none' && (alpha(is.backgroundColor ?? '') > 0.01 || is.backgroundImage !== 'none' || is.boxShadow !== 'none' || (is.borderTopWidth !== '0px' && alpha(is.borderTopColor ?? '') > 0.01));
  /** The boxes an element is seen in, the nearest first: those around it, and one it lies on without being in it (a button on a field). */
  const boxesOf = (el: Element): Element[] => {
    const boxes: Element[] = [];
    if (topLayer(el)) return boxes;
    const p = el.getBoundingClientRect();
    for (let from = el, box = up(el); box && box !== document.body; from = box, box = up(box)) {
      for (const beside of (box.shadowRoot && from.getRootNode() === box.shadowRoot ? box.shadowRoot : box).children) {
        if (beside === from || beside.contains(el) || from.contains(beside)) continue;
        const b = beside.getBoundingClientRect();
        if (b.width && b.left <= p.left + 1 && b.right >= p.right - 1 && b.top <= p.top + 1 && b.bottom >= p.bottom - 1) boxes.push(beside);
      }
      const s = getComputedStyle(box);
      if (s.display === 'contents') continue;
      boxes.push(box);
      if (topLayer(box)) break;
      // What a round box clips can stand out of no box around it either.
      if (clips(s) && parseFloat(s.borderTopLeftRadius)) break;
    }
    return boxes;
  };
  const near = (a: number, b: number) => Math.abs(a - b) <= 1.01;

  /* ---------- The parts ---------- */
  const PRESSED = 'a[href], button, summary, select, textarea, input:not([type="hidden"], [type="file"]), label:has(input, select), [role="button"], [role="option"], [role="tab"], [role="treeitem"], [role="gridcell"], [role^="menuitem"], [role="radio"], [role="checkbox"], [role="switch"], [role="link"], [tabindex]:not([tabindex="-1"]), [contenteditable="true"], [draggable="true"], [role="listitem"][tabindex], tr';
  const parts = (root: Element): Element[] => window.looks.all(root).filter((el) => {
    if (!window.looks.visible(el) || !el.checkVisibility() || el.closest('[inert], .pm-visually-hidden') || el.closest('svg')?.contains(el.parentElement)) return false;
    // An element of ours is measured by the parts it draws, or by itself where it is the part.
    if (el.localName.startsWith('pm-') && !el.classList.contains(el.localName)) return false;
    if (el.matches(PRESSED)) return true;
    const around = up(el);
    const { cursor } = getComputedStyle(el);
    return !/^(?:auto|default|text|not-allowed|inherit)$/.test(cursor) && !!around && getComputedStyle(around).cursor !== cursor;
  });
  const ATTRIBUTES = ['aria-pressed', 'aria-selected', 'aria-current', 'aria-checked', 'aria-expanded', 'aria-invalid', 'aria-disabled', 'aria-readonly', 'data-variant', 'data-tone', 'data-size', 'data-active', 'data-selected', 'data-in-range', 'data-outside', 'data-today', 'data-readonly', 'data-card', 'data-bar', 'data-rail', 'open', 'disabled', 'readonly', 'type'];
  const placeOf = (el: Element) => {
    // A summary is alone in its details: its place is that of the details.
    const it = el.matches('summary') && el.parentElement ? el.parentElement : el;
    const same = [...(it.parentNode?.children ?? [])].filter((e) => e.localName === it.localName);
    const i = same.indexOf(it);
    return same.length < 2 ? 'only' : i === 0 ? 'first' : i === same.length - 1 ? 'last' : 'middle';
  };
  const kindOf = (el: Element) => {
    const its = (e: Element) => `${e.localName}.${[...e.classList].sort().join('.')}[${e.getAttribute('role') ?? ''}]${ATTRIBUTES.map((a) => (e.hasAttribute(a) ? `${a}=${e.getAttribute(a)}` : '')).filter(Boolean).join()}`;
    const boxes = around(el).slice(1, 4).map((e) => `${e.localName}.${[...e.classList].sort().join('.')}${ATTRIBUTES.map((a) => e.getAttribute(a) ?? '').join('')}`);
    return `${its(el)} ${el.matches(':checked')} ${placeOf(el)} ${el.childElementCount > 0} < ${boxes.join(' < ')}`;
  };
  /** What a part is for: parts of one role answer alike. */
  const roleOf = (el: Element): string => {
    const role = el.getAttribute('role');
    if (role) return role.replace(/^menuitem.*/, 'menuitem');
    if (el.matches('input, textarea, select')) return el instanceof HTMLInputElement && /^(?:checkbox|radio|range|color)$/.test(el.type) ? el.type : 'field';
    if (el.matches('a')) return 'link';
    if (el.matches('summary, tr, label')) return el.localName;
    return el.matches('button') ? 'button' : 'other';
  };

  /** What is still coming in (a menu that opened, a card that fades in) is brought to where it goes; what runs on and on stands still, or it would have another place at each look. */
  const settle = () => {
    const roots = new Set<Document | ShadowRoot>([document]);
    for (const el of window.looks.all()) if (el.shadowRoot) roots.add(el.shadowRoot);
    for (const root of roots) for (const a of root.getAnimations()) if (Number.isFinite(Number(a.effect?.getComputedTiming().endTime))) a.finish(); else if (a.timeline instanceof DocumentTimeline) { a.pause(); a.currentTime = 0; }
  };

  /* ---------- The checks ---------- */
  const OFF = ':disabled, [aria-disabled="true"], [data-disabled]';
  const CHOSEN = '[aria-selected="true"], [aria-current]:not([aria-current="false"]), [aria-checked="true"], [aria-expanded="true"], [data-selected], :checked, :indeterminate:not([type="radio"], progress), [aria-pressed="true"], label:has(:checked, :indeterminate)';
  /**
   * A control that is switched on: it answers to the mouse and to a press as when it was off, whether a press turns it off
   * again or not (a radio, a segment). A tab, a row and a link to this very page are chosen, not on: they have no more to say.
   */
  const ON = '[aria-pressed="true"], :checked:not(option), :indeterminate:not([type="radio"], progress), :is([role="checkbox"], [role="switch"], [role="radio"], [role^="menuitem"])[aria-checked="true"], .pm-check-label[data-card]:has(:checked), label.pm-segment:has(:checked)';
  const measure = (ask: StatesAsk): StatesFound => {
    readSheets();
    settle();
    const seenKinds = new Set(ask.seen ?? []);
    const kinds: string[] = [];
    const faults: Fault[] = [];
    const answers: StateAnswer[] = [];
    const shared: Shared[] = [];
    let states = 0;
    const classes = new Set<string>();
    const name = window.looks.name;
    const say = (check: Check, part: string, state: string, what: string) => { faults.push({ check, part, state, what }); };
    /** The durations of the theme, in ms. */
    const tokens = ['fast', 'move-fast', 'normal', 'move', 'moderate'].map((t) => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.transitionDuration = `var(--pm-duration-${t})`;
      const time = parseFloat(getComputedStyle(probe).transitionDuration) * 1000;
      probe.remove();
      return time;
    });
    const px = (v: number) => `${Math.round(v * 10) / 10}`;

    /** Everything `drawn` paints stays in the round corners of the boxes around it, and is itself as round as they are where it meets them. */
    const corners = (drawn: Drawn[], state: string, own: Element) => {
      for (const d of drawn) {
        const { el, pseudo } = d;
        const s = getComputedStyle(el, pseudo || null);
        if (s.opacity === '0' || s.visibility === 'hidden' || s.display === 'inline' || s.display === 'contents' || !painted(d, s) || !window.looks.visible(el)) continue;
        let shape = outer(el);
        if (pseudo) {
          // Only one that covers its box: where another stands is not known to a script.
          if (s.position !== 'absolute' || [s.top, s.left, s.right, s.bottom].some((v) => parseFloat(v) !== 0) || getComputedStyle(el).position === 'static') continue;
          const box = inset(shape, getComputedStyle(el));
          shape = { ...box, corners: radii(s, box.right - box.left, box.bottom - box.top) };
        } else if (s.backgroundClip === 'content-box') shape = inset(shape, s, true); // where its ground is seen
        if (shape.right - shape.left < 4 || shape.bottom - shape.top < 4) continue;
        const who = name(el, pseudo);
        const roundest = Math.max(...shape.corners);
        if (ask.square) {
          if (roundest > 0.5 && ![s.borderTopLeftRadius, s.borderTopRightRadius].includes('50%') && state === 'rest') say('round', who, state, `corner ${px(roundest)} px in a theme without corners`);
          continue;
        }
        const met = [false, false, false, false];
        for (const box of boxesOf(el)) {
          const bs = getComputedStyle(box);
          const edge = outer(box);
          const inner = inset(edge, bs);
          if (!Math.max(...edge.corners) || !(seen(bs) || clips(bs))) continue;
          // What stands out of a box on purpose (a count on a corner, a panel that opens) is not in it.
          if (shape.left < edge.left - 1 || shape.right > edge.right + 1 || shape.top < edge.top - 1 || shape.bottom > edge.bottom + 1) continue;
          // A field clips its own text (in Chrome), not the button that lies on it.
          const cut = clips(bs) && !box.matches('input, textarea, select');
          for (let i = 0; i < 4; i++) {
            const meets = (i === 0 || i === 3 ? near(shape.left, inner.left) : near(shape.right, inner.right)) && (i < 2 ? near(shape.top, inner.top) : near(shape.bottom, inner.bottom));
            const over = out(shape, inner, i);
            if (over > 0.75 && !cut) say('corner', who, state, `its ${CORNER[i]} stands ${px(over)} px out of ${name(box)}`);
            if (meets && bend(inner, i) > 1) {
              met[i] = true;
              if (!cut && bend(shape, i) > bend(inner, i) + 1.5 && s.borderTopLeftRadius !== '50%') say('middle', who, state, `its ${CORNER[i]} is ${px(bend(shape, i))} px, its box has ${px(bend(inner, i))} px there: ${name(box)}`);
              if (cut) met[i] = true;
            }
          }
          const wide = near(shape.left, inner.left) && near(shape.right, inner.right);
          const fills = wide && near(shape.top, inner.top) && near(shape.bottom, inner.bottom);
          // From edge to edge, a corner that does not meet one of the box is in the middle of its side.
          if (wide && !fills && el === own) for (let i = 0; i < 4; i++) {
            const meets = i < 2 ? near(shape.top, inner.top) : near(shape.bottom, inner.bottom);
            if (!meets && bend(shape, i) > 1.5) say('middle', who, state, `its ${CORNER[i]} is round (${px(bend(shape, i))} px) in the middle of the side of ${name(box)}`);
          }
          break;
        }
        // Free on both sides, a filled part is as round as the theme.
        if (el === own && !pseudo && !el.matches('tr, td, th') && roundest < 0.5 && !met.some(Boolean)) {
          const near4 = boxesOf(el).filter((b) => b.contains(el) || !!b.shadowRoot).some((b) => { const e = inset(outer(b), getComputedStyle(b)); return near(shape.left, e.left) || near(shape.right, e.right); });
          const joined = [el.previousElementSibling, el.nextElementSibling].some((e) => { const b = e?.getBoundingClientRect(); return !!b && !!b.width && [shape.left - b.right, b.left - shape.right, shape.top - b.bottom, b.top - shape.bottom].some((gap) => gap <= 1.01 && gap > -4); });
          if (!near4 && !joined) say('square', who, state, `a ground of ${px(shape.right - shape.left)} × ${px(shape.bottom - shape.top)} px without round corners`);
        }
      }
    };

    /** The system's own pair for what is chosen: how well it can be read is the choice of the person who set it. */
    const marked = (colour: string, under: readonly number[]) => {
      const probe = document.body.appendChild(document.createElement('i'));
      probe.style.cssText = 'color: HighlightText; background: Highlight';
      const { color, backgroundColor } = getComputedStyle(probe);
      probe.remove();
      return colour === color && rgb(backgroundColor).slice(0, 3).every((v, i) => Math.abs(v - (under[i] ?? 0)) < 2);
    };
    /** Each text of the part can be read on the ground it has now. */
    const texts = (els: Element[], state: string) => {
      if (/gradient|glass/.test(document.documentElement.dataset.surface ?? '')) return;
      for (const el of els) {
        if (![...el.childNodes].some((n) => n instanceof Text && n.data.trim()) || !window.looks.visible(el) || el.matches('[aria-hidden="true"]') || el.closest(OFF)) continue;
        const s = getComputedStyle(el);
        const size = parseFloat(s.fontSize);
        let strength = 1;
        for (let e: Element | null = el; e; e = up(e)) strength *= Number(getComputedStyle(e).opacity);
        const colour = rgb(s.color);
        if (!colour[3] || s.getPropertyValue('-webkit-text-fill-color') === 'rgba(0, 0, 0, 0)') continue;
        const under = ground(el);
        if (ask.forced && marked(s.color, under)) continue;
        const ratio = contrast(laid(under, colour, strength), under);
        const needs = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
        if (ratio < needs - 0.05) say('text', name(el), state, `"${(el.textContent ?? '').trim().slice(0, 24)}" ${ratio.toFixed(2)}:1, not ${needs}:1`);
      }
    };

    /**
     * The time each change takes: from the tokens, one for what changes together, and nothing at once beside something
     * that glides. `running`: the transitions that this change of state began.
     */
    const SMOOTH: Record<string, string> = {
      backgroundColor: 'background-color', color: 'color', fill: 'fill', stroke: 'stroke', borderTopColor: 'border-top-color', borderBottomColor: 'border-bottom-color', boxShadow: 'box-shadow',
      opacity: 'opacity', scale: 'scale', translate: 'translate', rotate: 'rotate',
    };
    const motion = (all: Change[], running: CSSTransition[], state: string) => {
      const spans = new Map<string, number>();
      const runs = (d: Drawn, css: string) => running.find((t) => t.transitionProperty === css && t.effect instanceof KeyframeEffect && t.effect.target === d.el && (t.effect.pseudoElement ?? '') === d.pseudo);
      for (const { at, key, to } of all) {
        const css = SMOOTH[key];
        if (!css || !window.looks.visible(at.el)) continue;
        const who = name(at.el, at.pseudo);
        const s = getComputedStyle(at.el, at.pseudo || null);
        if (s.transitionProperty.split(', ').includes('all') && !/^0s(?:, 0s)*$/.test(s.transitionDuration)) say('motion', who, state, 'transition: all');
        const run = runs(at, css);
        const from = at.pseudo ? at.el : up(at.el);
        // Its text, or a ground that is as its text is (currentColor).
        if (!run && !/^(?:box-shadow|opacity|scale|translate|rotate)$/.test(css) && from && all.some((c) => c.at.el === from && !c.at.pseudo && c.key === 'color' && c.to === to)) {
          // Handed down: it changes with the text around it, unless it has a time of its own that begins when that one moves.
          const names = s.transitionProperty.split(', ');
          const own = names.indexOf(css) >= 0 ? s.transitionDuration.split(', ')[names.indexOf(css) % s.transitionDuration.split(', ').length] : '0s';
          if (css === 'color' && own !== '0s') say('motion', who, state, `its ${css} follows the text around it a second time, so it arrives later`);
          continue;
        }
        if (!run) { say('motion', who, state, `its ${css} changes at once`); continue; }
        const time = Number(run.effect?.getComputedTiming().duration);
        spans.set(`${who} ${css}`, time);
        if (!tokens.some((t) => Math.abs(t - time) < 1)) say('motion', who, state, `its ${css} takes ${px(time)} ms, which is no token`);
      }
      const looks = [...spans].filter(([k]) => !/ (?:scale|translate|rotate)$/.test(k));
      const long = [...new Set(looks.map(([, t]) => Math.round(t)))];
      if (long.length > 1) say('motion', looks[0]?.[0] ?? '', state, `what changes together takes ${long.join(' and ')} ms: ${looks.map(([k, t]) => `${k.split(' ').at(-1)} ${Math.round(t)}`).join(', ')}`);
    };
    /** The transitions that run in what is looked at, brought to their end so that what is read is where they go. */
    const arrive = (els: Element[]): CSSTransition[] => {
      const roots = new Set<Document | ShadowRoot>([document]);
      for (const el of els) { const root = el.getRootNode(); if (root instanceof ShadowRoot) roots.add(root); }
      const running = [...roots].flatMap((r) => r.getAnimations()).filter((a): a is CSSTransition => a instanceof CSSTransition);
      for (const a of running) a.finish();
      return running;
    };

    /** A box of the page, as it lies in what scrolls it: everything in there can come into view, but nothing outside. */
    const room = (box: Element, s: CSSStyleDeclaration): Shape => {
      const b = inset(outer(box), s);
      const [wider = 0, higher = 0] = [box.scrollWidth - box.clientWidth, box.scrollHeight - box.clientHeight].map((v) => (v > 1 ? v : 0));
      if (!wider && !higher) return b;
      // From right to left it scrolls to the left of where it begins.
      const x = s.direction === 'rtl' ? -box.scrollLeft : box.scrollLeft;
      const [before, after] = s.direction === 'rtl' ? [wider - x, x] : [x, wider - x];
      return { left: b.left - before, right: b.right + after, top: b.top - box.scrollTop, bottom: b.bottom + higher - box.scrollTop, corners: higher ? [0, 0, 0, 0] : b.corners };
    };
    /** The ring: there, whole on its four sides and corners after all that cuts it, and in the shape of what lights up under the mouse. */
    const ring = (el: Element, now: Drawn[], rest: Drawn[], state: string, fills: Lit[]) => {
      const rings = now.filter((d) => d.is.outlineStyle !== 'none' && parseFloat(d.is.outlineWidth ?? '0') > 0 && alpha(d.is.outlineColor ?? '') > 0.05);
      // A ring that was there before is that of the part that has the focus itself.
      const drawn = rings.filter((d) => d.el === el || rest.find((r) => r.el === d.el && r.pseudo === d.pseudo)?.is.outlineStyle === 'none');
      const shows = rings.length > 0 || changes(rest, now).some((c) => ['fill', 'line', 'shadow', 'ring'].includes(DRAWN[c.key] ?? ''));
      // The thumb of a slider has a ring that a script cannot read.
      if (el.matches('[type="range"]')) return;
      if (!shows) { say('ring', name(el), state, 'nothing shows the focus'); return; }
      for (const d of drawn) {
        const reach = parseFloat(d.is.outlineOffset ?? '0') + parseFloat(d.is.outlineWidth ?? '0');
        let p = outer(d.el);
        if (d.pseudo) {
          const s = getComputedStyle(d.el, d.pseudo);
          if (s.position !== 'absolute' || [s.top, s.left, s.right, s.bottom].some((v) => parseFloat(v) !== 0) || getComputedStyle(d.el).position === 'static') continue;
          const box = inset(p, getComputedStyle(d.el));
          p = { ...box, corners: radii(s, box.right - box.left, box.bottom - box.top) };
        }
        if (d.el.getClientRects().length > 1 || topLayer(d.el)) continue;
        let shape: Shape = { left: p.left - reach, top: p.top - reach, right: p.right + reach, bottom: p.bottom + reach, corners: p.corners.map((r) => (r ? Math.max(0, r + reach) : 0)) };
        let scrolled = false;
        for (let box = d.pseudo ? d.el : up(d.el); box && box !== document.body; box = up(box)) {
          const s = getComputedStyle(box);
          if (s.display === 'contents' || s.display === 'inline') continue;
          if (clips(s)) {
            const b = room(box, s);
            const gone = { left: b.left - shape.left, right: shape.right - b.right, top: b.top - shape.top, bottom: shape.bottom - b.bottom };
            const sides = Object.entries(gone).filter(([, v]) => v > 1);
            if (sides.length) say('cut', name(d.el, d.pseudo), state, `${name(box)} cuts its ring: ${sides.map(([side, v]) => `${side} ${px(v)} px`).join(', ')}`);
            else if (!scrolled) for (let i = 0; i < 4; i++) { const over = out(shape, b, i); if (over > 1) say('cut', name(d.el, d.pseudo), state, `${name(box)} cuts the ${CORNER[i]} of its ring (${px(over)} px)`); }
          }
          // Scrolled into view, it lies in the box that scrolls it.
          if (/auto|scroll/.test(`${s.overflowX} ${s.overflowY}`)) {
            const b = inset(outer(box), s);
            const [x, y] = [Math.max(0, b.left - shape.left) || Math.min(0, b.right - shape.right), Math.max(0, b.top - shape.top) || Math.min(0, b.bottom - shape.bottom)];
            scrolled ||= !!x || !!y;
            shape = { ...shape, left: shape.left + x, right: shape.right + x, top: shape.top + y, bottom: shape.bottom + y };
          }
          if (topLayer(box)) break;
        }
        // A ring round the whole of what lights up, and as round at each corner as that is.
        const lit = fills.find((l) => l.el === d.el) ?? fills.at(-1);
        if (!lit || !(lit.el === d.el || lit.el.contains(d.el) || d.el.contains(lit.el) || around(d.el).includes(lit.el))) continue;
        const off = [lit.shape.left - p.left, lit.shape.top - p.top, p.right - lit.shape.right, p.bottom - lit.shape.bottom];
        if (off.some((v) => Math.abs(v) > 2.01)) say('ring', name(d.el, d.pseudo), state, `its ring is round ${px(p.right - p.left)} × ${px(p.bottom - p.top)} px, but ${name(lit.el)} lights up: ${px(lit.shape.right - lit.shape.left)} × ${px(lit.shape.bottom - lit.shape.top)} px`);
        // In a box that scrolls, its corners cut what stands at the end of it only once it is scrolled there.
        else if (!scrolled) for (let i = 0; i < 4; i++) if (Math.abs(bend(p, i) - bend(lit.shape, i)) > 3) say('ring', name(d.el, d.pseudo), state, `the ${CORNER[i]} of its ring is ${px(bend(p, i))} px round, that of its fill ${px(bend(lit.shape, i))} px`);
      }
    };
    /** What takes a fill under the mouse, as it is seen: with the corners of the box that cuts it. */
    interface Lit { el: Element; shape: Shape }
    const litBy = (el: Element, all: Change[]): Lit[] => {
      const fills = all.filter(({ at, key, to }) => !at.pseudo && key === 'backgroundColor' && alpha(to) > 0.01 && window.looks.visible(at.el) && around(el).includes(at.el));
      return [...fills.filter((c) => c.at.el !== el), ...fills.filter((c) => c.at.el === el)].map(({ at }) => {
        const shape = outer(at.el);
        for (const box of boxesOf(at.el)) {
          const s = getComputedStyle(box);
          if (!clips(s)) continue;
          const b = inset(outer(box), s);
          shape.corners = shape.corners.map((r, i) => ((i === 0 || i === 3 ? near(shape.left, b.left) : near(shape.right, b.right)) && (i < 2 ? near(shape.top, b.top) : near(shape.bottom, b.bottom)) ? Math.max(r, bend(b, i)) : r));
        }
        return { el: at.el, shape };
      }).filter(({ shape }) => shape.right - shape.left >= 4);
    };

    const strongest = (all: Change[]) => {
      let step = 0;
      for (const { at, key, from, to } of all) {
        if (!['backgroundColor', 'color', 'fill', 'stroke', 'borderTopColor', 'borderBottomColor', 'borderInlineStartColor', 'borderInlineEndColor'].includes(key)) continue;
        const under = ground(at.pseudo ? at.el : up(at.el));
        const after = laid(under, rgb(to));
        step = Math.max(step, ...laid(under, rgb(from)).map((v, i) => Math.abs(v - (after[i] ?? 0))));
      }
      return Math.round(step);
    };

    /**
     * Whether a person sees the change, on a picture that stands still: a colour that goes a step on, a line under the
     * words, a shadow that comes or goes or turns inwards, or a size that is clearly another. A little less of the size, a
     * lift of 2 px and a shadow that is only larger are extras: in the dark, in outlines or without motion nobody sees them.
     */
    const told = (all: Change[]) => all.some((c) => {
      const { at, key, from, to } = c;
      const kind = DRAWN[key] ?? key;
      if (key === 'color' && !at.pseudo && ![...at.el.childNodes].some((n) => (n instanceof Text && n.data.trim()) || n instanceof SVGElement || n instanceof HTMLSlotElement)) return false;
      if (['backgroundColor', 'color', 'fill', 'stroke'].includes(key) || kind === 'line') return strongest([c]) >= 4;
      if (key === 'boxShadow') return (from === 'none') !== (to === 'none') || from.includes('inset') !== to.includes('inset');
      if (key === 'scale' || key === 'grow') return Math.abs((parseFloat(from) || 1) - (parseFloat(to) || 1)) > 0.05;
      if (key === 'opacity') return Math.abs(Number(from) - Number(to)) > 0.1;
      return !['place', 'corner', 'ring'].includes(kind);
    });
    /** What does not have to look pressed, by its role, and why. All else that has a role to be pressed, or a hand, does; so does a button or a select that looks like a field. */
    const UNPRESSED: Record<string, string> = {
      field: 'the ring says that it takes what is typed', combobox: 'as a field', textbox: 'as a field', spinbutton: 'as a field',
      range: 'its thumb grows', slider: 'as a range', label: 'the control it is of looks pressed', tr: 'a row that opens nothing only says where the mouse is',
    };
    const acts = (el: Element) => el.matches('button, select') || !(roleOf(el) in UNPRESSED && !(el.matches('tr') && getComputedStyle(el).cursor === 'pointer')) && !el.matches('[contenteditable="true"]') && (/^(?:button|link|summary|tab|menuitem|treeitem|checkbox|radio|switch|option)$/.test(roleOf(el)) || /^(?:pointer|grab|move)$/.test(getComputedStyle(el).cursor));

    /** How far two colours are from each other (0 to 255). */
    const apart = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - (b[i] ?? 0))));
    /** A part in a tone, a theme or an error of its own has other colours than the look around it. */
    const plainly = (el: Element) => !around(el).some((e) => e.matches('[data-tone]:not([data-tone="accent"]), [data-theme], [data-mode], [aria-invalid="true"], [data-invalid], :user-invalid'));
    /**
     * The colours of what changed, while it has the state: the line of a box is stronger than at rest, a line that went with
     * its ground at rest still does, and the ground goes the way it goes for all.
     */
    const colours = (all: Change[], rest: Drawn[], state: string, before?: Drawn[]) => {
      const page = ground(document.body);
      const look = getComputedStyle(document.documentElement).colorScheme;
      for (const { at, key, from, to } of all) {
        if (at.pseudo || !window.looks.visible(at.el)) continue;
        const under = ground(up(at.el));
        const now = ground(at.el);
        const line = (colour: string) => laid(now, rgb(colour));
        const own = rest.find((r) => r.el === at.el && !r.pseudo);
        const was = laid(under, rgb(own?.is.backgroundColor ?? 'transparent'));
        // A solid colour, or on one: its line and its press are steps of that colour.
        const solid = apart(was, page) > 60;
        if (!before && !solid && key === 'borderTopColor' && shown(at, key) && at.is.borderTopStyle !== 'none') {
          for (const [where, on] of [['the ground', under], ['its own ground', now]] as const) {
            const [first, then] = [contrast(line(from), on), contrast(line(to), on)];
            // A thin line in a colour looks weaker than a grey one of the same contrast.
            if (then < first * 1.1) say('line', name(at.el), state, `its line has ${then.toFixed(2)}:1 to ${where}, and ${first.toFixed(2)}:1 at rest`);
          }
          if (plainly(at.el)) shared.push({ part: name(at.el), kind: 'line', look, is: line(to).map(Math.round).join(' ') });
        }
        if (key !== 'backgroundColor') continue;
        if (solid && own && own.is.borderTopWidth !== '0px') {
          const [first, then] = [contrast(laid(was, rgb(own.is.borderTopColor ?? '')), was), contrast(line(at.is.borderTopColor ?? ''), now)];
          if (first < 1.5 && then > first + 0.06) say('rim', name(at.el), state, `its line is ${then.toFixed(2)}:1 to its own ground, and ${first.toFixed(2)}:1 at rest: a rim`);
        }
        // What the press itself changes: a row that opens nothing keeps the fill that the mouse gave.
        const pressed = before?.find((b) => b.el === at.el && !b.pseudo && b.is.backgroundColor !== to);
        if (pressed && plainly(at.el) && apart(was, now) >= 4) shared.push({ part: name(at.el), kind: solid ? 'solid press' : 'press', look, is: light(now) > light(was) ? 'lighter' : 'darker' });
      }
    };

    const look = (el: Element, variant: string) => {
      if (!window.looks.visible(el)) return;
      const els = scope(el);
      /** The boxes around it, which may answer for it (the frame of a field, a card with a link). */
      const frames = around(el).slice(1, 6).filter((e) => !topLayer(el) && getComputedStyle(e).display !== 'contents');
      const label = name(el);
      const off = !!el.closest(OFF) || around(el).some((e) => e.matches(OFF));
      if (ask.mode === 'off' && !off) return;
      if (ask.motion) arrive([...els, ...frames]);
      const rest = snap([...els, ...frames]);
      const beside = [up(el), el.nextElementSibling, el.previousElementSibling].filter((e): e is HTMLElement => e instanceof HTMLElement);
      // Seen from the box they are in, for that may be lifted as a whole.
      const places = () => { const from = beside[0]?.getBoundingClientRect(); return beside.map((e) => { const { left, top, width, height } = e.getBoundingClientRect(); return [left - (from?.left ?? 0), top - (from?.top ?? 0), width, height].map(Math.round).join(' '); }).join(); };
      const standing = places();
      const is = (state: string) => (variant ? `${variant}, ${state}` : state);
      corners(rest, is('rest'), el);
      if (!off && !ask.motion) texts(els, is('rest'));
      states++;
      let lit: Lit[] = [];
      const run = (state: string, forced: string[], before?: Drawn[]) => {
        for (const f of forced) force(el, f, true);
        const running = ask.motion ? arrive([...els, ...frames]) : [];
        const now = snap([...els, ...frames]);
        const all = changes(rest, now);
        states++;
        const touched = new Set(all.map((c) => c.at.el));
        corners(now.filter((d) => touched.has(d.el)), is(state), el);
        // A text on a changed ground changes with it.
        if (!off && !ask.motion && all.some((c) => c.key === 'backgroundColor' || c.key === 'color' || c.key === 'opacity')) texts(els, is(state));
        // What moves is drawn elsewhere (scale, translate); what changes its size pushes the page.
        const pushed = all.some((c) => ['size', 'place'].includes(DRAWN[c.key] ?? '')) ? undefined : now.find((d) => d.box && window.looks.visible(d.el) && d.box !== (rest.find((r) => r.el === d.el && r.pseudo === d.pseudo)?.box || d.box));
        if (pushed) say('jump', name(pushed.el), is(state), `its box changes from ${rest.find((r) => r.el === pushed.el && !r.pseudo)?.box} to ${pushed.box}`);
        else if (!all.some((c) => ['size', 'place'].includes(DRAWN[c.key] ?? '')) && places() !== standing) say('jump', label, is(state), 'what is beside it moves');
        if (ask.motion && !state.startsWith('focus')) motion(all, running, is(state));
        if (state.startsWith('focus') && !off) ring(el, now, rest, is(state), lit);
        if (!off && !ask.forced && !ask.motion && (state === 'hover' || before)) colours(all, rest, is(state), before);
        const since = before ? changes(before, now) : all;
        if (state === 'hover') lit = litBy(el, all);
        // The row around it is what is pressed where a press fills it too; else it only says where the mouse is.
        if (before) lit = lit.filter((l) => l.el === el || since.some((c) => c.at.el === l.el && c.key === 'backgroundColor'));
        const seen = told(since);
        const step = strongest(all);
        const fill = strongest(all.filter((c) => c.at.el === el && !c.at.pseudo && c.key === 'backgroundColor'));
        // A fill that is the one of the row around it, which has the mouse too, is not seen.
        const lost = all.some((c) => c.at.el === el && !c.at.pseudo && c.key === 'backgroundColor' && alpha(c.to) > 0.05) && value(getComputedStyle(el), 'boxShadow') === 'none' && ((a, b) => a.every((v, i) => Math.abs(v - (b[i] ?? 0)) < 2))([...ground(el)], [...ground(up(el))]);
        for (const f of forced) force(el, f, false);
        if (ask.motion) arrive([...els, ...frames]);
        const kindsOf = [...new Set(all.map((c) => (c.key === 'content' ? 'content' : DRAWN[c.key] ?? 'size')))].sort();
        return { all, own: all.filter((c) => !frames.includes(c.at.el)), does: kindsOf.join('+') || 'nothing', step, fill, lost, now, seen };
      };
      const hover = run('hover', ['hover']);
      if (ask.mode === 'still') {
        if (hover.all.length) say('touch', label, is('hover'), `a finger leaves it with: ${hover.does}`);
        return;
      }
      const pressed = run('pressed', ['hover', 'active'], hover.now);
      if (off) {
        for (const [state, got] of [['hover', hover], ['pressed', pressed]] as const) if (got.own.length) say('off', label, is(state), `off, and changes its ${got.does}: ${got.own.slice(0, 2).map((c) => `${c.key} ${c.from} → ${c.to}`).join(', ')}`);
        return;
      }
      const focusable = el.matches('a[href], button, summary, select, textarea, input, [tabindex], [contenteditable="true"]');
      if (focusable) { run('focus', ['focus']); run('focus and hover', ['focus', 'hover']); }
      const host = el.getRootNode();
      const on = el.matches(ON) || (host instanceof ShadowRoot && host.host.matches(ON) && host.host.localName === [...el.classList][0]);
      const kindOn = on ? [[...el.classList].find((c) => c.startsWith('pm-')) ?? el.getAttribute('role') ?? el.localName, el.matches('label') && el.querySelector('input')?.type].filter(Boolean).join(' with a ') : '';
      const chosen = el.matches(CHOSEN) || (host instanceof ShadowRoot && host.host.matches(CHOSEN) && host.host.localName === [...el.classList][0]);
      // What has nothing more to say: it is chosen, has the focus or an error already, or lets the mouse through. The row that
      // a list of choices marks is set by a script (`data-active`).
      if (!ask.forced && (!chosen || on) && !through(el) && !el.matches('.pm-option, :focus, :user-invalid, [aria-invalid="true"], [readonly]') && !el.closest('[data-readonly], [aria-readonly="true"]') && !el.querySelector(':user-invalid')) {
        if ((acts(el) || /^(?:field|combobox|range)$/.test(roleOf(el))) && !hover.seen) say('answer', label, is('hover'), hover.does === 'nothing' ? 'nothing changes under the mouse' : `under the mouse only its ${hover.does} changes, which is not seen`);
        if (hover.lost || pressed.lost) say('answer', label, is('hover'), 'its fill is the one around it');
        // A fill is a step on the ground the part has, not another colour in its place.
        if (Math.max(hover.fill, pressed.fill) > 110) say('answer', label, is('hover'), 'its ground gives way to another colour');
        if (acts(el) && !pressed.seen) say('answer', label, is('pressed'), 'pressed it looks as under the mouse');
      }
      // In forced colours a fill is what says that a part is on, so no state may take it away.
      if (ask.forced && el.matches(CHOSEN)) for (const [state, got] of [['hover', hover], ['pressed', pressed]] as const) if (got.all.some((c) => c.at.el === el && c.key === 'backgroundColor' && rgb(c.from)[3] && strongest([c]) >= 4)) say('answer', label, is(state), 'the fill that says it is on gives way');
      answers.push({ part: label, chosen, on: kindOn, role: roleOf(el), state: is('hover'), looks: ATTRIBUTES.filter((a) => a.startsWith('data-') && el.hasAttribute(a)).map((a) => `${a.slice(5)}=${el.getAttribute(a)}`).join(' '), does: hover.does, step: hover.step }, { part: label, chosen, on: kindOn, role: roleOf(el), state: is('pressed'), looks: '', does: pressed.does, step: pressed.step });
    };

    /** The same part chosen or not, open or not: what the attribute it has can say. */
    const FLIPS: [attribute: string, on: string][] = [['aria-pressed', 'true'], ['aria-selected', 'true'], ['aria-checked', 'true'], ['aria-expanded', 'true']];
    let count = 0;
    const roots = ask.root ? [...document.querySelectorAll(ask.root)] : [document.body];
    const of: Element[] = [];
    for (const root of roots) for (const el of parts(root)) {
      const kind = kindOf(el);
      if (seenKinds.has(kind)) continue;
      seenKinds.add(kind);
      kinds.push(kind);
      count++;
      of.push(el);
      for (const e of [...scope(el), ...around(el), ...(el.parentElement?.children ?? [])]) for (const c of e.classList) if (c.startsWith('pm-')) classes.add(c);
      look(el, '');
    }
    if (!ask.plain) for (const el of of) {
      for (const [attribute, on] of FLIPS) {
        const was = el.getAttribute(attribute);
        if (was === null || was === on) continue;
        el.setAttribute(attribute, on);
        look(el, attribute === 'aria-expanded' ? 'open' : 'chosen');
        el.setAttribute(attribute, was);
      }
      // A box or a radio of the browser's, itself or in its label: ticked, and then again as they all were.
      const box = el instanceof HTMLInputElement ? el : el.matches('label') ? el.querySelector('input') : null;
      if (box && /^(?:checkbox|radio)$/.test(box.type) && !box.checked) {
        const root = box.getRootNode();
        const were = root instanceof Document || root instanceof ShadowRoot ? [...root.querySelectorAll<HTMLInputElement>('input:checked')] : [];
        const half = box.indeterminate;
        box.indeterminate = false;
        box.checked = true;
        look(el, 'chosen');
        box.checked = false;
        box.indeterminate = half;
        for (const one of were) one.checked = true;
      }
      // Alone among its like: a row that was first or last is both now.
      const it = el.matches('summary') && el.parentElement ? el.parentElement : el;
      const holder = it.parentNode;
      if (holder && !it.localName.startsWith('pm-') && placeOf(el) === 'first' && !it.matches('tr, td, th')) {
        const kept = [...holder.childNodes];
        const others = kept.filter((n) => n !== it && n instanceof Element && n.localName === it.localName);
        if (!others.some((n) => n instanceof Element && (n.localName.startsWith('pm-') || n.querySelector(':defined:not(svg *)')?.localName.includes('-')))) {
          for (const n of others) holder.removeChild(n);
          look(el, 'alone');
          holder.replaceChildren(...kept);
        }
      }
    }
    // The same fault on ten parts of one kind is one.
    const once = new Set<string>();
    return { faults: faults.filter((f) => { const key = JSON.stringify(f); return !once.has(key) && !!once.add(key); }), answers, shared, kinds, parts: count, states, classes: [...classes] };
  };
  const drawn = (el: Element) => { settle(); return JSON.stringify(snap([...scope(el), ...around(el).slice(1, 6)]).map(({ is, pseudo }) => [pseudo, is])); };
  window.states = { measure, force, read: readSheets, parts, drawn, compared: [] };
}

/** Give this page, which has `window.looks`, `window.states`. */
export const addStates = (page: Page): Promise<void> => page.evaluate(install);

/* ---------- What is measured ---------- */

const ICON = '<pm-icon name="settings"></pm-icon>';
/** The parts that a page writes with classes alone, in the boxes they stand in. The elements' own demos are in the catalog. */
export const PLAIN: Record<string, string> = {
  details: `<div class="pm-stack"><details class="pm-details"><summary>Closed</summary><p>Text.</p></details><details class="pm-details" open><summary>Open</summary><p>Text.</p></details>
    <details class="pm-details" open><summary>Around another</summary><details class="pm-details" open><summary>In it</summary><p>Text.</p></details></details></div>`,
  accordion: `<div class="pm-accordion"><details class="pm-accordion-item"><summary>One</summary><p>Text.</p></details><details class="pm-accordion-item" open><summary>Two</summary><p>Text.</p></details><details class="pm-accordion-item"><summary>Three</summary><p>Text.</p></details></div>
    <div class="pm-accordion"><details class="pm-accordion-item" open><summary>Alone</summary><p>Text.</p></details></div>`,
  list: ['', 'data-divided', 'data-bordered', 'data-bordered data-divided'].map((kind) => `<div class="pm-list" ${kind} style="margin-block-end: 1rem">${['', '', 'data-selected', ''].map((on, i) => `<button class="pm-list-item" ${on}><span class="pm-list-main"><span class="pm-list-text"><span class="pm-list-heading">Row ${i}</span></span></span></button>`).join('')}</div>`).join(''),
  card: `<div class="pm-card"><h3 class="pm-card-title"><a class="pm-card-link" href="#a">All of it is a link</a></h3><p>Text with <a href="#b">a link</a>.</p><button class="pm-button">Save</button></div>
    <a class="pm-card" href="#c"><h3 class="pm-card-title">A card that is a link</h3></a><button class="pm-card" data-interactive>A card that is a button</button>`,
  chips: ['', 'data-variant="outline"', 'data-variant="solid"', 'data-tone="neutral"', 'data-tone="danger"'].map((look) => `<a class="pm-badge" href="#a" ${look}>New</a> <a class="pm-tag" href="#a" ${look}>Tag</a> <button class="pm-tag" aria-pressed="false" ${look}>Tag</button>`).join(' '),
  buttons: ['solid', 'soft', 'outline', 'ghost', 'link'].flatMap((look) => ['accent', 'neutral', 'danger'].map((tone) => `<button class="pm-button" data-variant="${look}" data-tone="${tone}">Save</button><a class="pm-button" href="#a" data-variant="${look}" data-tone="${tone}">Open</a>`)).join(' ') + ['solid', 'soft', 'outline', 'ghost'].map((look) => ` <button class="pm-button" aria-pressed="false" data-variant="${look}">Bold</button>`).join(''),
  group: `<div class="pm-button-group">${['One', 'Two', 'Three'].map((t) => `<button class="pm-button" data-variant="outline">${t}</button>`).join('')}</div>`,
  bars: `<div class="pm-toolbar" role="toolbar"><button class="pm-button" data-variant="ghost">Bold</button><button class="pm-toggle" aria-pressed="false">Wide</button></div><div class="pm-menubar" role="menubar"><button role="menuitem">File</button><button role="menuitem">Edit</button></div>
    <div class="pm-segmented" role="radiogroup"><button class="pm-segment" role="radio" aria-checked="true">Day</button><button class="pm-segment" role="radio" aria-checked="false">Week</button></div>`,
  tabs: ['', 'data-variant="pills"', 'data-orientation="vertical"'].map((look) => `<div class="pm-tablist" role="tablist" ${look}><button role="tab" aria-selected="true">Day</button><button role="tab" aria-selected="false">Week</button><button role="tab" aria-selected="false" disabled>Year</button></div>`).join(''),
  menu: `<div class="pm-menu" role="menu" popover="manual"><button role="menuitem">Open</button><button role="menuitemcheckbox" aria-checked="true">Grid</button><button role="menuitemradio" aria-checked="false">List</button><hr><button role="menuitem" data-tone="danger">Delete</button><button role="menuitem" disabled>Off</button></div>`,
  mega: '<div class="pm-popover pm-mega" popover="manual"><div class="pm-mega-group"><p class="pm-mega-title">Learn</p><a href="#a">Guide<small>From the start</small></a><a href="#b">Reference</a></div></div>',
  fields: `<div class="pm-field"><label class="pm-label" for="f1">Name</label><input class="pm-input" id="f1" value="Ada"></div><select class="pm-select"><option>One</option><option>Two</option></select><textarea class="pm-input">Text</textarea>
    <button class="pm-search-trigger">${ICON}<span class="pm-search-trigger-text">Search</span><kbd class="pm-kbd">K</kbd></button>
    <label class="pm-check-label"><input type="checkbox" class="pm-checkbox"> One</label><label class="pm-check-label"><input type="radio" class="pm-radio" name="r"> Two</label><label class="pm-check-label"><input type="checkbox" role="switch" class="pm-switch"> Three</label>
    <div class="pm-choice-grid">${['One', 'Two'].map((t, i) => `<label class="pm-check-label" data-card><input type="radio" class="pm-radio" name="c" ${i ? '' : 'checked'}><span class="pm-check-text">${t}</span></label>`).join('')}</div>
    <input type="range" class="pm-slider" aria-label="Volume">`,
  page: `<header class="pm-site-header"><a class="pm-brand" href="#a">Name</a><nav class="pm-site-nav" aria-label="Main"><a href="#a" aria-current="page">Home</a><a href="#b">Docs</a></nav></header><a class="pm-announce" href="#a">New: a release</a><a class="pm-skip-link" href="#a">Skip</a>
    <nav class="pm-toc" aria-label="Here"><a href="#a" aria-current="true">One</a><a href="#b" data-level="3">Two</a></nav><nav class="pm-breadcrumb" aria-label="Path"><ol><li><a class="pm-breadcrumb-link" href="#a">Home</a></li><li aria-current="page">Here</li></ol></nav>
    <nav class="pm-pagination" aria-label="Pages"><a class="pm-page" href="#1" aria-current="page">1</a><a class="pm-page" href="#2">2</a></nav><ul class="pm-site-points"><li><a href="#a">A point</a></li></ul><footer class="pm-site-footer"><nav><a href="#a">Terms</a></nav></footer>`,
  table: '<div class="pm-table-wrap"><div class="pm-table-scroll"><table class="pm-table" data-hover><thead><tr><th>Name</th><th>Role</th></tr></thead><tbody><tr><td>Ada</td><td>Owner</td></tr><tr aria-selected="true"><td>Ben</td><td>Guest</td></tr><tr><td>Cy</td><td>Guest</td></tr></tbody></table></div></div>',
  // A page's own table whose rows have the focus: as rows, and as the cards of a narrow place.
  sortable: '<div class="pm-sortable" role="list"><div class="pm-sortable-item" role="listitem" tabindex="0">Without a handle</div><div class="pm-sortable-item" role="listitem" tabindex="0">Another one</div></div>',
  tables: ['', 'inline-size: 18rem'].map((room) => `<div style="${room}"><div class="pm-table-wrap" data-stack="auto"><div class="pm-table-scroll"><table class="pm-table" data-hover><thead><tr><th><button class="pm-sort">Name</button></th><th>Role</th></tr></thead><tbody>${['Ada', 'Ben', 'Cy'].map((name) => `<tr tabindex="0"><td data-label="Name">${name}</td><td data-label="Role">Guest</td></tr>`).join('')}</tbody></table></div></div>
    ${(CATALOG.find((c) => c.tag === 'pm-table')?.demo ?? '').replace('<pm-table', '<pm-table row-clickable')}</div>`).join(''),
  closed: `<pm-code-block max-lines="2" label="a.ts"><pre><code>${'const a = 1;\n'.repeat(9)}</code></pre></pm-code-block><pm-carousel autoplay="5" label="Pictures"><p>One</p><p>Two</p></pm-carousel><pm-typewriter words='["one","two"]' label="Words"></pm-typewriter>
    <pm-breadcrumb max="2">${[1, 2, 3, 4].map((n) => `<pm-breadcrumb-item href="#${n}">Level ${n}</pm-breadcrumb-item>`).join('')}</pm-breadcrumb><pm-tabs selected="0"><pm-tab closable>One</pm-tab><pm-tab closable>Two</pm-tab><pm-tab-panel>One</pm-tab-panel><pm-tab-panel>Two</pm-tab-panel></pm-tabs>
    <pm-color-picker alpha inline label="Colour" value="#3355ff80"></pm-color-picker>`,
  narrow: `<div style="inline-size: 12rem">${['pm-tabs', 'pm-segmented', 'pm-scroll-area'].map((tag) => `<${tag} label="Row" ${tag === 'pm-scroll-area' ? 'orientation="horizontal" arrows' : ''}>${tag === 'pm-tabs' ? 'One Two Three Four Five'.split(' ').map((t) => `<pm-tab>${t} long</pm-tab><pm-tab-panel>${t}</pm-tab-panel>`).join('') : tag === 'pm-segmented' ? 'One Two Three Four Five'.split(' ').map((t) => `<pm-segment value="${t}">${t} long</pm-segment>`).join('') : '<div style="inline-size: 60rem">Wide</div>'}</${tag}>`).join('')}</div>`,
  rows: `<div class="pm-dt-pop" style="position: static; display: block"><button class="pm-dt-menuitem" role="menuitem">Sort</button><button class="pm-dt-menuitem" role="menuitem">Pin</button></div><div class="pm-menu" popover="manual"><button class="pm-menu-item">Item</button></div>
    <button class="pm-dt-icon pm-dt-colmenu" aria-expanded="true">${ICON}</button><button class="pm-dt-group-toggle">Group</button><div class="pm-scheduler" style="padding: 8px"><button class="pm-scheduler-more">+3</button></div><button class="pm-listbox-retry">Retry</button>
    <div class="pm-vlist">${[1, 2, 3].map((n) => `<div class="pm-vlist-row" role="listitem" tabindex="0" style="position: static; block-size: 3rem">Row ${n}</div>`).join('')}</div>
    <div class="pm-message" data-from="me"><div class="pm-message-bubble"><p>Look at <a href="#a">this</a></p></div></div>`,
  grounds: ['soft', 'solid'].flatMap((look) => ['info', 'danger', 'neutral'].map((tone) => `<div class="pm-alert" data-variant="${look}" data-tone="${tone}"><p>Text with <a href="#a">a link</a> ${['solid', 'soft', 'outline', 'ghost'].map((v) => `<button class="pm-button" data-size="sm" data-variant="${v}">Undo</button>`).join(' ')} <button class="pm-toggle" aria-pressed="false">Wide</button> <button class="pm-tag">Tag</button></p></div>`)).join(''),
};
/** Attributes that mean the same on every element, which the settings of a theme cover, and those that only a script reads. */
const COMMON = ['tone', 'surface', 'radius', 'density', 'motion', 'elevation', 'transition', 'disabled', 'readonly', 'loading', 'open', 'mobile', 'required', 'hidden', 'activation', 'target', 'manual', 'debounce', 'paused'];
/** Every other attribute with a list of values, or on and off: what an element draws with it is a part too. */
const VALUES: Record<string, [attribute: string, value: string][]> = Object.fromEntries(manifest.components.map(({ tag, attributes }) => [tag, attributes.filter((a) => !COMMON.includes(a.name))
  .flatMap((a): [string, string][] => ('values' in a && a.values ? a.values.map((v): [string, string] => [a.name, v]) : a.type === 'boolean' ? [[a.name, '']] : []))]));

/** The settings a sweep is made with. */
export interface Setting extends Omit<StatesAsk, 'root' | 'seen'> {
  surface?: string; dark?: boolean; dir?: 'ltr' | 'rtl'; style?: Record<string, string>; context?: BrowserContextOptions;
  /** Every value of every attribute too. */
  values?: boolean;
  /** On the whole width of the page, as a template stands. */
  wide?: boolean;
  /** Press each part and measure what that brings (a menu, a panel, the next page). */
  press?: boolean;
}
export interface Swept { faults: (Fault & { where: string })[]; answers: StateAnswer[]; shared: Shared[]; parts: number; states: number; classes: Set<string>; errors: string[] }
export const nothing = (): Swept => ({ faults: [], answers: [], shared: [], parts: 0, states: 0, classes: new Set(), errors: [] });

const frames = (page: Page) => page.evaluate(() => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); }));
/** The setting on the root of a page. Without motion the changes are there at once, and a press still gives. */
export async function dress(page: Page, { surface = '', dark = false, dir, style = {}, motion = false }: Setting): Promise<void> {
  await page.evaluate(({ surface, dark, dir, style, motion }) => {
    const root = document.documentElement;
    // On every element, for a part of a page may have a theme, and so speeds, of its own.
    if (!motion) {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`* { ${['fast', 'normal', 'moderate'].map((speed) => `--pm-duration-${speed}: 0s !important`).join('; ')} }`);
      document.adoptedStyleSheets.push(sheet);
    }
    if (surface) root.dataset.surface = surface;
    root.dataset.mode = dark ? 'dark' : 'light';
    if (dir) root.dir = dir;
    for (const [k, v] of Object.entries(style)) root.style.setProperty(k, v);
  }, { surface, dark, dir: dir ?? '', style, motion });
  await frames(page);
}
/** One measurement of a page or a part of it, added to what was found. Parts of a kind that was seen are left out. */
export async function add(page: Page, to: Swept, seen: string[], where: string, { mode, motion, plain, square, forced }: Setting, root?: string): Promise<number> {
  const ask: StatesAsk = { seen, ...(root ? { root } : {}), ...(mode ? { mode } : {}), ...(motion ? { motion } : {}), ...(plain ? { plain } : {}), ...(square ? { square } : {}), ...(forced ? { forced } : {}) };
  const got = await page.evaluate((ask) => window.states.measure(ask), ask);
  seen.push(...got.kinds);
  to.faults.push(...got.faults.map((f) => ({ ...f, where })));
  to.answers.push(...got.answers);
  to.shared.push(...got.shared);
  to.parts += got.parts;
  to.states += got.states;
  for (const c of got.classes) to.classes.add(c);
  return got.parts;
}

/** Every part of these pieces of markup in every state, one piece on the page at a time: what the others hold costs nothing then. */
export async function sweep(browser: Browser, port: number | undefined, pieces: Record<string, string>, setting: Setting = {}): Promise<Swept> {
  const html = Object.entries(pieces).map(([name, markup]) => `<section data-demo="${name}">${markup}</section>`).join('');
  const { page, errors } = await openLooks(browser, port, html, { reducedMotion: 'no-preference', ...setting.context });
  await page.addStyleTag({ content: `#stage { display: block; ${setting.wide ? 'max-inline-size: none; ' : ''}} [data-demo] { padding: 24px; } [data-demo]:not([data-here]) { display: none; }` });
  await dress(page, setting);
  await addStates(page);
  if (setting.mode === 'off') { await page.evaluate(() => { for (const el of window.looks.all()) if (el.localName.startsWith('pm-') && 'disabled' in el) el.setAttribute('disabled', ''); else if (el.matches('button, input, select, textarea')) el.setAttribute('disabled', ''); else if (el.getRootNode() === document && el.matches('a, summary, [role="option"], [role="tab"], [role^="menuitem"], [role="treeitem"]')) el.setAttribute('aria-disabled', 'true'); }); await updated(page); }
  const found = nothing();
  const seen: string[] = [];
  for (const piece of Object.keys(pieces)) {
    const root = `[data-demo="${piece}"]`;
    await page.evaluate((root) => { document.querySelector('[data-here]')?.removeAttribute('data-here'); const here = document.querySelector(root); here?.setAttribute('data-here', ''); for (const el of here?.querySelectorAll<HTMLElement>('[popover="manual"]') ?? []) if (!el.localName.startsWith('pm-')) el.showPopover(); }, root);
    await frames(page);
    await add(page, found, seen, piece, setting, root);
    if (setting.values) for (const tag of await page.evaluate((root) => [...new Set([...document.querySelectorAll(`${root} *`)].map((el) => el.localName).filter((n) => n.startsWith('pm-')))], root)) {
      for (const [attribute, value] of VALUES[tag] ?? []) {
        // Every size of a button is in its own demo; the largest one in a bar made for the smallest is a page's mistake.
        if (attribute === 'size' && tag !== piece) continue;
        const was = await page.evaluate(({ at, attribute, value }) => { const el = document.querySelector(at); const was = el?.getAttribute(attribute) ?? null; el?.setAttribute(attribute, value); return was; }, { at: `${root} ${tag}`, attribute, value });
        if (was === value) continue;
        await frames(page);
        await add(page, found, seen, `${piece} ${tag} ${attribute}=${value}`, setting, root);
        await page.evaluate(({ at, attribute, was }) => { const el = document.querySelector(at); if (was === null) el?.removeAttribute(attribute); else el?.setAttribute(attribute, was); }, { at: `${root} ${tag}`, attribute, was });
      }
    }
    if (setting.press) await presses(page, found, seen, piece, setting, root);
  }
  found.errors.push(...errors);
  await page.context().close();
  return found;
}

/** Presses one part of each kind and measures what that brings. */
async function presses(page: Page, found: Swept, seen: string[], piece: string, setting: Setting, root: string): Promise<void> {
  const count = await page.evaluate((root) => {
    const at = document.querySelector(root);
    const once = new Set<string>();
    window.looks.parts = !at ? [] : [...window.states.parts(at), ...at.querySelectorAll('pm-context-menu')].filter((el) => {
      // A link leads away, and a tick or a row brings nothing.
      if (el.matches('tr, label, a[href], input:not([role="combobox"])')) return false;
      const name = window.looks.name(el);
      return !once.has(name) && !!once.add(name);
    });
    return window.looks.parts.length;
  }, root);
  for (let i = 0; i < count; i++) {
    const there = await page.evaluate((i) => {
      const el = window.looks.parts[i];
      if (!(el instanceof HTMLElement) || !el.isConnected || !window.looks.visible(el)) return '';
      el.scrollIntoView({ block: 'center' });
      if (el.localName === 'pm-context-menu') el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, clientX: 200, clientY: 100 })); else el.click();
      return window.looks.name(el);
    }, i);
    if (!there) continue;
    await updated(page);
    await add(page, found, seen, `${piece}, after a press on ${there}`, setting, root);
    await page.keyboard.press('Escape');
    await frames(page);
  }
}

/* ---------- What the suites say of it ---------- */

/** Every element's demo, which is how a new one is measured from its first day, and what a page writes with classes alone. */
export const PIECES: Record<string, string> = { ...PLAIN, ...Object.fromEntries(CATALOG.filter((c) => !c.childOf).map((c) => [c.tag, c.demo])) };
export const TEMPLATES: Record<string, string> = Object.fromEntries(PATTERNS.map((p) => [`template-${p.id}`, p.html]));

/** What is so on purpose, and why. It may only get shorter. */
export const MEANT: { check: Check; part: RegExp; what?: RegExp; why: string; /** Only in these settings. */ at?: RegExp; /** Only in this browser. */ engine?: string }[] = [
  { check: 'cut', part: /button\.pm-zoom-btn$/, engine: 'firefox', why: 'a drawing without a size of its own opens 0 px large there, so there is no room for the buttons' },
  { check: 'jump', part: /button\.pm-sort$/, why: 'the name of a column makes room for the button of its menu (data-table.css)' },
  { check: 'ring', part: /^pm-command: .*input\[role=combobox\]$/, why: 'the field is the whole head of the palette, and the active row shows where the keys are' },
  { check: 'ring', part: /^pm-block-editor: ul.*\.pm-listbox/, why: 'the active row shows where the keys are' },
  { check: 'answer', part: /a\.pm-skip-link$/, why: 'it is there for the keyboard only' },
  { check: 'answer', part: /button\.pm-image-zoom$/, why: 'a picture keeps its colours, and the cursor says that it opens' },
  { check: 'answer', part: /button\.pm-step-hit$/, why: 'the words beside it answer' },
  { check: 'answer', part: /^pm-code-block: button\.pm-button$/, what: /(?:the one around it|not seen)$/, why: 'the neutral tone is written on it, and is that of the bar: a press still shows' },
  { check: 'answer', part: /a\.pm-brand/, what: /mouse$/, why: 'a mark keeps its look, and gives under a press' },
  { check: 'off', part: /^pm-card: a$/, what: /: color [^,]*$/, at: /^off/, why: 'the card around it is pressed, and every link in its text goes darker with the ground' },
  { check: 'jump', part: /button\.pm-dt-icon\.pm-dt-colmenu$/, at: /^off/, why: 'the same room, for a menu that is off' },
  { check: 'ring', part: /pm-data-table >> td/, what: /tr lights up/, at: /^templates/, why: 'the arrow keys go from cell to cell, so the ring says which cell, and a press on a row opens the row' },
  { check: 'press', part: /button\.pm-lightbox-close$/, why: 'it stands on the dark ground behind a picture, in every look' },
  { check: 'motion', part: /^pm-data-table: .*tr$/, at: /^motion/, why: 'a row with frozen cells changes with them, and their opaque ground cannot fade' },
  { check: 'motion', part: /(?:pm-card|pm-card-link|pm-check-label|pm-scheduler-event|pm-scroll-arrow)$/, what: /box-shadow changes at once$/, at: /neumorphic/, why: 'raised to pressed in: between two kinds of shadow there is nothing to show' },
];
function groups<T>(all: readonly T[], by: (one: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const one of all) out.set(by(one), [...(out.get(by(one)) ?? []), one]);
  return out;
}
/** The faults of a sweep, one line for each part and kind, without what is meant so. */
export function faultsOf(found: Swept, setting = ''): string[] {
  const kinds = new Map<string, string>();
  const meant = (check: string, part: string, what: string) => MEANT.some((m) => m.check === check && m.part.test(part) && (m.what?.test(what) ?? true) && (m.at?.test(setting) ?? true) && (m.engine ?? BROWSER) === BROWSER);
  for (const { check, part, state, what, where } of found.faults) {
    if (meant(check, part, what)) continue;
    const key = `${check} ${part} ${what.replace(/[\d.]+/g, '#')}`;
    if (!kinds.has(key)) kinds.set(key, `${setting ? `${setting} | ` : ''}${check} | ${part} | ${state} | ${what} | in ${where}`);
  }
  // What all parts of one look have in common: those that differ from most of them.
  const others = [...groups(found.shared.filter((s) => !meant(s.kind.replace('solid ', ''), s.part, '')), (s) => `${s.kind} ${s.look}`).values()].flatMap((all) => {
    const by = groups(all, (s) => s.is);
    const [most, ...rest] = [...by].map(([is, all]) => [is, [...new Set(all.map((s) => s.part))]] as const).sort((a, b) => b[1].length - a[1].length);
    return rest.flatMap(([is, parts]) => parts.map((part) => `${setting ? `${setting} | ` : ''}${all[0]?.kind} | ${part} | ${is}, and ${most?.[0]} on ${most?.[1].length} others`));
  });
  return [...kinds.values(), ...others, ...found.errors.map((e) => `${setting} | error | ${e}`)];
}
/** Makes `jobs` three at a time: a page of its own each, in one browser. */
export async function together<T>(jobs: (() => Promise<T>)[], most = 3): Promise<T[]> {
  const out: T[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: most }, async () => { for (let i = next++; i < jobs.length; i = next++) { const job = jobs[i]; if (job) out[i] = await job(); } }));
  return out;
}
/** The pieces in `n` lots of about the same size. */
export const lots = (pieces: Record<string, string>, n: number): Record<string, string>[] => Array.from({ length: n }, (_, k) => Object.fromEntries(Object.entries(pieces).filter((_, i) => i % n === k)));
