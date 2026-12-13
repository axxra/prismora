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
import { loadTransitionSheet } from './transition-sheet';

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
export const HOLDS = new Set(['display', 'overlay', 'content-visibility', 'visibility']);

/** What an element tells its presence. */
export interface Options {
  /** The element whose look changes (the `<dialog>` inside a component, or the element itself). */
  surface: () => Element | null | undefined;
  /** How it moves now: the instance's choice, or the role's. */
  name: () => TransitionName;
  /** How long it also moves where script cannot see it, in ms (a details' ::details-content: {@link regionTime}). */
  more?: (() => number) | undefined;
  /** Other parts whose transitions are part of the movement (a region's content). */
  parts?: (() => Iterable<Element>) | undefined;
}

type Run = typeof import('./transition-run');
let run: Promise<Run> | undefined;
/** The part that moves things (./transition-run), loaded once, the first time it is needed, with the sheet. */
const load = (): Promise<Run> => (run ??= Promise.all([import('./transition-run'), loadTransitionSheet()]).then(([m]) => m));
type Running = InstanceType<Run['Presence']>;

/**
 * The lifecycle of one element that opens and closes: fires the events, waits for what moves, and keeps only the
 * latest of an open and a close that overlap. The work is in ./transition-run, loaded the first time the element
 * opens or closes (at once when it has a transition of its own, so a custom animation starts with the opening); until
 * then a close or an open that overlaps another keeps only the latest, as the loaded part does.
 */
export class Presence {
  #run?: Running | undefined;
  #ready?: Promise<Running> | undefined;
  #gen = 0;
  #closing = false;
  constructor(private readonly host: HTMLElement, private readonly o: Options) {
    queueMicrotask(() => { if (host.hasAttribute('transition') || host.hasAttribute('data-transition')) void this.#get(); });
  }

  #get(): Promise<Running> {
    return (this.#ready ??= load().then((m) => (this.#run = new m.Presence(this.host, this.o))));
  }

  /** True while a close of this element is under way. */
  get closing(): boolean { return this.#run ? this.#run.closing : this.#closing; }

  /** Call when the element has just been shown: fires the start, waits, fires the end (unless a close came first). */
  async opened(): Promise<boolean> {
    if (this.#run) return this.#run.opened();
    const gen = ++this.#gen;
    this.#closing = false;
    const run = await this.#get();
    return gen === this.#gen ? run.opened() : false;
  }

  /**
   * Close it: the start fires, the exit runs, then `hide` hides it and the end fires. Resolves false, and hides
   * nothing, when it was opened again first.
   */
  async close(hide: () => void): Promise<boolean> {
    if (this.#run) return this.#run.close(hide);
    const gen = ++this.#gen;
    this.#closing = true;
    const run = await this.#get();
    if (gen !== this.#gen) return false;
    this.#closing = false;
    return run.close(hide);
  }

  /** Call when the browser or the element's own state has just hidden it: the start, the exit, the end. */
  async hidden(): Promise<boolean> {
    if (this.#run) return this.#run.hidden();
    const gen = ++this.#gen;
    this.#closing = true;
    const run = await this.#get();
    if (gen !== this.#gen) return false;
    this.#closing = false;
    return run.hidden();
  }

  /** Call off a close under way (the element is opened again): its end does not fire and it hides nothing. */
  cancel(): void {
    if (this.#run) { this.#run.cancel(); return; }
    if (!this.#closing) return;
    this.#gen++;
    this.#closing = false;
  }
}

/**
 * Follow a native popover (opened and closed by `popovertarget`, light dismiss, Escape or `showPopover()`): the
 * events of `presence` around each toggle. Returns the cleanup.
 */
export function watchPopover(presence: Presence, popover: HTMLElement, onShown?: () => void): () => void {
  const before = (e: Event) => {
    if ('newState' in e && e.newState === 'open') {
      presence.cancel();
      popover.removeAttribute('data-settled');
      // Shown once showPopover() returns: the start fires then, so a custom animation can play on it.
      queueMicrotask(() => { if (popover.matches(':popover-open')) { onShown?.(); void presence.opened(); } });
    } else {
      // A close the presence runs itself (it hides the popover) is not a second one: hidden() knows it.
      void presence.hidden();
    }
  };
  popover.addEventListener('beforetoggle', before);
  return () => popover.removeEventListener('beforetoggle', before);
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
  return watchPopover(presence, el, () => { if (!el.hasAttribute('data-sheet')) originFrom(el, trigger?.()); else el.style.removeProperty('--pm-transition-origin'); });
}

/** How long a details' region (::details-content, which getAnimations() does not show) takes to open or close, in ms. */
export const regionTime = (details: Element): number => longest(getComputedStyle(details, '::details-content'));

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
 * The panel a component opens (a listbox, a notification panel): a popover inside the component's shadow root. The
 * events fire on the component; the component's `transition` attribute is given to the panel.
 */
export class PanelPresence {
  readonly presence: Presence;
  #panel?: HTMLElement | undefined;
  #off?: (() => void) | undefined;
  constructor(private readonly host: HTMLElement, role: () => TransitionName) {
    this.presence = new Presence(host, { surface: () => this.#panel, name: () => transitionName(host.getAttribute('transition')) ?? role() });
  }
  /** Follow this panel (once for each element) and give it the component's transition. */
  sync(panel: HTMLElement | null | undefined): void {
    if (!panel) return;
    const t = transitionName(this.host.getAttribute('transition'));
    if (t) panel.dataset['transition'] = t; else delete panel.dataset['transition'];
    if (panel === this.#panel) return;
    this.#off?.();
    this.#panel = panel;
    this.#off = watchPopover(this.presence, panel);
  }
  /** Stop following. */
  disconnect(): void { this.#off?.(); this.#off = undefined; this.#panel = undefined; }
}

/** Run `fn` once what moves on `el` now has finished (its exit), or at once when nothing does. */
export function afterExit(el: Element, fn: () => void): void {
  void load().then((m) => m.afterExit(el, fn));
}
