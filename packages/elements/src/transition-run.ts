/**
 * The part of transitions that moves things: an element's lifecycle (its events, waiting for what moves, releasing
 * it) and the wait for an exit. Loaded by ./transition the first time an element opens or closes, or as soon as one
 * has a transition of its own, so an element whose transitions stay at their defaults does not carry it up front.
 */
import { HOLDS, type Options, type TransitionEvents } from './transition';
import { reducedMotion } from './reduced-motion';

/** Longest a close waits on the stylesheet or the app before it goes on. */
const LIMIT = 10_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The property a CSS transition moves ('' for any other animation). */
const propertyOf = (a: Animation): string => ('transitionProperty' in a ? String(a.transitionProperty) : '');

const frame = () => new Promise<void>((r) => {
  // A hidden tab draws no frames: a timer stands in.
  const t = setTimeout(r, 50);
  requestAnimationFrame(() => { clearTimeout(t); r(); });
});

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

  /**
   * What moves on the surface, inside it and on its pseudo-elements (::backdrop, ::details-content) now, once its
   * styles are up to date; and what the app hands to `waitUntil`.
   */
  async #settle(waits: PromiseLike<unknown>[]): Promise<void> {
    await frame();
    const surface = this.o.surface();
    const moving = [...waits];
    for (const a of surface?.getAnimations?.({ subtree: true }) ?? []) {
      if (a.effect?.getComputedTiming().iterations !== Infinity && !HOLDS.has(propertyOf(a))) moving.push(ended(a));
    }
    const more = this.o.more?.();
    if (more) moving.push(sleep(more));
    await Promise.race([Promise.allSettled(moving), sleep(LIMIT)]);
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
}

/**
 * An animation's end: when it finishes, or by when it should have (a region's content stops being drawn when the
 * region closes, and the browser no longer advances what moves inside it).
 */
function ended(a: Animation): Promise<unknown> {
  const timing = a.effect?.getComputedTiming();
  const left = Number(timing?.endTime ?? 0) - Number(a.currentTime ?? 0);
  return Promise.race([a.finished, sleep(Math.max(0, left) + 100)]);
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

/** Run `fn` once what moves on `el` now has finished (its exit), or at once when nothing does. */
export function afterExit(el: Element, fn: () => void): void {
  void frame().then(async () => {
    const moving = el.getAnimations().filter((a) => propertyOf(a) && !HOLDS.has(propertyOf(a)));
    await Promise.race([Promise.allSettled(moving.map(ended)), sleep(LIMIT)]);
    fn();
  });
}
