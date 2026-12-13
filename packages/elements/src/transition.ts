/**
 * How an element that opens and closes moves, chosen per element and per instance, and the four events around it.
 *
 * Every such element takes `transition` (`data-transition` on markup without script): `none`, `fade`, `scale`,
 * `slide-up`, `slide-down`, `slide-start`, `slide-end`, `expand` or `custom`. Unset, it moves as its role does (a
 * dialog scales, a drawer slides from its side, a tooltip fades, an accordion expands). The stylesheet draws each
 * choice from custom properties that follow the motion parameters, so every choice is opacity only, or nothing,
 * where motion is reduced.
 *
 * Around each opening and closing the element fires `pm-open-start`, `pm-open-end`, `pm-close-start` and
 * `pm-close-end`. A close waits for its exit (and for any promise handed to `detail.waitUntil()`) before the element
 * is hidden or removed. With `custom` the stylesheet does not move it: the app animates in `pm-open-start` and
 * `pm-close-start` (the Web Animations API, any library) and passes the animation's `finished` promise to
 * `waitUntil`. An open that comes during a close (or a close during an open) reverses it: the ends of the earlier
 * one are not fired.
 */
import { reducedMotion } from './reduced-motion';

/** The ways an element can open and close. */
export type TransitionName = 'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom';
/** Every value of `transition`, in the order the docs list them. */
export const TRANSITIONS: readonly TransitionName[] = ['none', 'fade', 'scale', 'slide-up', 'slide-down', 'slide-start', 'slide-end', 'expand', 'custom'];

/** The `detail` of `pm-open-start` and `pm-close-start`. */
export interface TransitionStart {
  /** How it moves. */
  transition: TransitionName;
  /** True where motion is reduced: a custom animation should only fade, or not run. */
  reduced: boolean;
  /** Hold the end (and, on a close, the hiding) until this settles: a custom animation's `finished`. */
  waitUntil(promise: PromiseLike<unknown>): void;
}
/** The `detail` of `pm-open-end` and `pm-close-end`. */
export interface TransitionEnd { transition: TransitionName }

/** The events of an element that opens and closes; part of its event map. */
export interface TransitionEvents {
  'pm-open-start': TransitionStart;
  'pm-open-end': TransitionEnd;
  'pm-close-start': TransitionStart;
  'pm-close-end': TransitionEnd;
}

/** A value of `transition` as written, or undefined when it is not one. */
export function transitionName(v: unknown): TransitionName | undefined {
  return TRANSITIONS.find((t) => t === v);
}

/** Discrete properties that hold an element on screen while it leaves: never waited on (a custom exit holds them). */
const HOLDS = new Set(['display', 'overlay', 'content-visibility', 'visibility']);
/** Longest a close waits on the stylesheet or the app before it goes on. */
const LIMIT = 10_000;

const frame = () => new Promise<void>((r) => {
  // A hidden tab draws no frames: a timer stands in.
  const t = setTimeout(r, 50);
  requestAnimationFrame(() => { clearTimeout(t); r(); });
});

interface Options {
  /** The element whose look changes (the `<dialog>` inside a component, or the element itself). */
  surface: () => Element | null | undefined;
  /** How it moves now: the instance's choice, or the role's. */
  name: () => TransitionName;
  /** Other parts whose transitions are part of the movement (a region's content). */
  parts?: () => Iterable<Element>;
}

/**
 * The lifecycle of one element that opens and closes: fires the events, waits for what moves, and keeps only the
 * latest of an open and a close that overlap.
 */
export class Presence {
  #gen = 0;
  /** A close this instance runs itself: the native toggle it causes is not a second close. */
  #own = false;
  constructor(private readonly host: HTMLElement, private readonly o: Options) {}

  /** True while a close of this element is under way. */
  closing = false;

  #emit(name: keyof TransitionEvents, waits?: PromiseLike<unknown>[]) {
    const transition = this.o.name();
    const detail = waits
      ? { transition, reduced: reducedMotion(this.host), waitUntil: (p: PromiseLike<unknown>) => { waits.push(p); } }
      : { transition };
    this.host.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  /** What moves on the surface and its parts now, once its styles are up to date. */
  async #settle(waits: PromiseLike<unknown>[]): Promise<void> {
    await frame();
    const surface = this.o.surface();
    const targets = new Set<Element>([...(surface ? [surface] : []), ...(this.o.parts?.() ?? [])]);
    const moving: Promise<unknown>[] = [];
    for (const t of targets) {
      for (const a of t.getAnimations?.() ?? []) {
        const timing = a.effect?.getComputedTiming();
        if (!timing || timing.iterations === Infinity) continue;
        const prop = (a as Animation & { transitionProperty?: string }).transitionProperty;
        if (prop && HOLDS.has(prop)) continue;
        moving.push(ended(a));
      }
    }
    // Pseudo-elements (::backdrop, ::details-content) of the surface move with it.
    if (surface) {
      for (const a of surface.getAnimations?.({ subtree: true }) ?? []) {
        const effect = a.effect as KeyframeEffect | null;
        if (effect?.target !== surface || !effect.pseudoElement) continue;
        const prop = (a as Animation & { transitionProperty?: string }).transitionProperty;
        if (prop && HOLDS.has(prop)) continue;
        moving.push(ended(a));
      }
    }
    // A details' region (::details-content) moves where script cannot see it (no getAnimations): its duration.
    if (surface instanceof HTMLDetailsElement) {
      const ms = longest(getComputedStyle(surface, '::details-content'));
      if (ms > 0) moving.push(new Promise((r) => setTimeout(r, ms)));
    }
    await Promise.race([Promise.allSettled([...moving, ...waits]), new Promise((r) => setTimeout(r, LIMIT))]);
  }

  /** Call when the element has just been shown: fires the start, waits, fires the end (unless a close came first). */
  async opened(): Promise<boolean> {
    const gen = ++this.#gen;
    this.closing = false;
    this.o.surface()?.removeAttribute('data-settled');
    const waits: PromiseLike<unknown>[] = [];
    this.#emit('pm-open-start', waits);
    await this.#settle(waits);
    if (gen !== this.#gen) return false;
    // The entry's last style, read now: a region's content enters by a keyframe animation, and an exit that starts
    // before anything has read the style after it ended would not run (Chrome).
    for (const part of this.o.parts?.() ?? []) void getComputedStyle(part).opacity;
    this.#emit('pm-open-end');
    return true;
  }

  /**
   * Close it: the surface takes its closed look (`data-closing`), the start fires, the exit runs, then `hide` hides
   * it (closes the dialog, hides the popover, removes the toast) and the end fires. Resolves false, and hides
   * nothing, when it was opened again first.
   */
  async close(hide: () => void): Promise<boolean> {
    const gen = ++this.#gen;
    this.closing = true;
    const surface = this.o.surface();
    surface?.setAttribute('data-closing', '');
    const waits: PromiseLike<unknown>[] = [];
    this.#emit('pm-close-start', waits);
    await this.#settle(waits);
    if (gen !== this.#gen) return false;
    this.closing = false;
    this.#own = true;
    // Its exit has run: it goes at once, with nothing the stylesheet would run again on the way out.
    try { release(surface, hide); } finally { this.#own = false; }
    surface?.removeAttribute('data-closing');
    this.#emit('pm-close-end');
    return true;
  }

  /**
   * Call when the element has just been hidden by the browser or by its own state (a light-dismissed popover, a
   * details closed, a collapsible's `open` set false): fires the start, waits for the exit the stylesheet runs
   * (it keeps the element on screen meanwhile, a custom exit for as long as the app's promise), then releases it
   * (`data-settled`) and fires the end.
   */
  async hidden(): Promise<boolean> {
    if (this.#own) return false;
    const gen = ++this.#gen;
    this.closing = true;
    const waits: PromiseLike<unknown>[] = [];
    this.#emit('pm-close-start', waits);
    await this.#settle(waits);
    if (gen !== this.#gen) return false;
    this.closing = false;
    release(this.o.surface());
    this.#emit('pm-close-end');
    return true;
  }

  /** Call off a close under way (the element is opened again): its end does not fire and it hides nothing. */
  cancel(): void {
    if (!this.closing) return;
    this.#gen++;
    this.closing = false;
    this.o.surface()?.removeAttribute('data-closing');
  }

  /**
   * Follow a native popover (opened and closed by `popovertarget`, light dismiss, Escape or `showPopover()`): the
   * events around each toggle. Returns the cleanup.
   */
  watchPopover(popover: HTMLElement, onShown?: () => void): () => void {
    const before = (e: Event) => {
      const next = (e as ToggleEvent).newState;
      if (next === 'open') {
        this.cancel();
        popover.removeAttribute('data-settled');
        // Shown once showPopover() returns: the start fires then, so a custom animation can play on it.
        queueMicrotask(() => { if (popover.matches(':popover-open')) { onShown?.(); void this.opened(); } });
      } else if (!this.#own) {
        void this.hidden();
      }
    };
    popover.addEventListener('beforetoggle', before);
    return () => popover.removeEventListener('beforetoggle', before);
  }
}

/**
 * Turn the element's transform origin toward the element that opened it, so it grows from its trigger wherever it
 * was placed (below, above, beside, flipped). Within the element's box; nothing when either has no size.
 */
export function originFrom(el: HTMLElement, trigger: Element | null | undefined): void {
  if (!trigger) return;
  const a = trigger.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  if (!b.width || !b.height || !a.width) return;
  const clamp = (v: number, max: number) => Math.round(Math.min(Math.max(v, 0), max));
  const x = clamp(a.left + a.width / 2 - b.left, b.width);
  const y = a.top + a.height / 2 < b.top + b.height / 2 ? 0 : b.height;
  el.style.setProperty('--pm-transition-origin', `${x}px ${y}px`);
}

/**
 * For an element that is itself a popover (it takes `transition` as an attribute): the events around each toggle,
 * and its origin turned toward `trigger` as it opens. `role` is how it moves when `transition` is not set.
 * Returns the cleanup.
 */
export function followPopover(el: HTMLElement, role: TransitionName, trigger?: () => Element | null | undefined): () => void {
  const presence = new Presence(el, { surface: () => el, name: () => transitionName(el.getAttribute('transition')) ?? role });
  return presence.watchPopover(el, () => { if (!el.hasAttribute('data-sheet')) originFrom(el, trigger?.()); else el.style.removeProperty('--pm-transition-origin'); });
}

/**
 * An animation's end: when it finishes, or by when it should have (a region's content stops being drawn when the
 * region closes, and the browser no longer advances what moves inside it).
 */
function ended(a: Animation): Promise<unknown> {
  const timing = a.effect?.getComputedTiming();
  const left = Number(timing?.endTime ?? 0) - Number(a.currentTime ?? 0);
  return Promise.race([a.finished, new Promise((r) => setTimeout(r, Math.max(0, left) + 100))]);
}

/** The longest transition of a style that moves something (not one that only holds it on screen), in ms. */
function longest(style: CSSStyleDeclaration): number {
  const ms = (v: string) => (v.endsWith('ms') ? Number.parseFloat(v) : Number.parseFloat(v) * 1000) || 0;
  const props = style.transitionProperty.split(',').map((p) => p.trim());
  const durations = style.transitionDuration.split(',').map((d) => d.trim());
  const delays = style.transitionDelay.split(',').map((d) => d.trim());
  let most = 0;
  props.forEach((p, i) => {
    if (HOLDS.has(p)) return;
    most = Math.max(most, ms(durations[i % durations.length] ?? '0s') + ms(delays[i % delays.length] ?? '0s'));
  });
  return most;
}

/**
 * Let a closed element go now: under `data-settled` (no transition) for one style change, so what still holds it on
 * screen (its display, its place in the top layer, a custom exit's hold) ends at once, then back to its rules for the
 * next opening.
 */
function release(surface: Element | null | undefined, hide?: () => void): void {
  surface?.setAttribute('data-settled', '');
  hide?.();
  if (surface) void getComputedStyle(surface).display;
  surface?.removeAttribute('data-settled');
}

/**
 * The panel a component opens (a listbox, a notification panel): a popover inside the component's shadow root. The
 * events fire on the component; the component's `transition` attribute is given to the panel.
 */
export class PanelPresence {
  readonly presence: Presence;
  #panel?: HTMLElement;
  #off?: () => void;
  constructor(private readonly host: HTMLElement, role: () => TransitionName) {
    this.presence = new Presence(host, { surface: () => this.#panel, name: () => transitionName(host.getAttribute('transition')) ?? role() });
  }
  /** Follow this panel (once for each element) and give it the component's transition. */
  sync(panel: HTMLElement | null | undefined): void {
    if (!panel) return;
    const t = transitionName(this.host.getAttribute('transition'));
    if (t) panel.dataset.transition = t; else delete panel.dataset.transition;
    if (panel === this.#panel) return;
    this.#off?.();
    this.#panel = panel;
    this.#off = this.presence.watchPopover(panel);
  }
  /** Stop following. */
  disconnect(): void { this.#off?.(); this.#off = undefined; this.#panel = undefined; }
}

/** Run `fn` once what moves on `el` now has finished (its exit), or at once when nothing does. */
export function afterExit(el: Element, fn: () => void): void {
  void frame().then(async () => {
    const moving = el.getAnimations().filter((a) => {
      const prop = (a as Animation & { transitionProperty?: string }).transitionProperty;
      return prop !== undefined && !HOLDS.has(prop);
    });
    await Promise.race([Promise.allSettled(moving.map((a) => a.finished)), new Promise((r) => setTimeout(r, LIMIT))]);
    fn();
  });
}
