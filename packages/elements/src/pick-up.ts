/** How long a finger holds still before it picks something up, in ms: longer than a tap, shorter than the browser's own long press. */
const HOLD = 280;
/** How far a finger may tremble while it holds, in px. Further is a swipe, which scrolls the page. */
const TREMBLE = 10;
/** How far a mouse moves before a click is a drag, in px. */
const START = 5;

export interface PickUpSteps {
  /** Pick it up. False when there is nothing to pick up any more. */
  lift(): boolean;
  /** The pointer is here now (also right after `lift`). */
  move(x: number, y: number): void;
  /** It is over. `dropped` is false when the browser took the pointer away or Escape was pressed: put it back. */
  end(dropped: boolean): void;
}

/**
 * Picking up a row or a card with a pointer, the same for every list that is put in order by hand. A mouse drags as
 * soon as it moves. A finger or a pen scrolls the page by moving, and picks up by holding still first; from a handle
 * (which has `touch-action: none`) it drags at once too.
 */
export class PickUp {
  #press?: AbortController | undefined;
  #lifted = false;
  readonly #steps: PickUpSteps;
  constructor(steps: PickUpSteps) { this.#steps = steps; }

  /**
   * The list's `touchmove` listener: the finger moves what it picked up, not the page. Listen before a finger comes
   * down: Safari does not ask a listener that is added later.
   */
  readonly touchmove = { handleEvent: (e: Event) => { if (this.#lifted) e.preventDefault(); }, passive: false };

  /** A press on something that can be picked up. `atOnce`: without holding still first. */
  down(e: PointerEvent, atOnce = e.pointerType === 'mouse') {
    if (e.button !== 0 || !e.isPrimary) return;
    this.cancel();
    const { pointerId, clientX: x, clientY: y } = e;
    const lift = (toX: number, toY: number) => {
      this.#lifted = this.#steps.lift();
      if (this.#lifted) this.#steps.move(toX, toY); else this.cancel();
    };
    const timer = atOnce ? undefined : setTimeout(lift, HOLD, x, y);
    this.#press = new AbortController();
    const { signal } = this.#press;
    signal.addEventListener('abort', () => clearTimeout(timer));
    const on = { capture: true, signal };
    window.addEventListener('pointermove', (to) => {
      if (to.pointerId !== pointerId) return;
      const far = Math.hypot(to.clientX - x, to.clientY - y);
      if (this.#lifted) this.#steps.move(to.clientX, to.clientY);
      else if (!atOnce && far > TREMBLE) this.cancel();
      else if (atOnce && far >= START) lift(to.clientX, to.clientY);
    }, on);
    for (const name of ['pointerup', 'pointercancel'] as const) window.addEventListener(name, (up) => { if (up.pointerId === pointerId) this.#end(name === 'pointerup'); }, on);
    // The browser's own drag of a picture, and its menu for a long press, would take the pointer away.
    window.addEventListener('dragstart', (own) => own.preventDefault(), on);
    window.addEventListener('contextmenu', (menu) => { if (this.#lifted) menu.preventDefault(); else this.cancel(); }, on);
    window.addEventListener('keydown', (key) => {
      if (key.key !== 'Escape' || !this.#lifted) return;
      key.preventDefault(); key.stopPropagation();
      this.cancel();
    }, on);
  }

  /** Take the gesture back: what was picked up goes to where it was. */
  cancel() { this.#end(false); }

  #end(dropped: boolean) {
    const lifted = this.#lifted;
    this.#lifted = false;
    this.#press?.abort();
    this.#press = undefined;
    if (!lifted) return;
    if (dropped) {
      // The click that follows a drag is no click on what was dragged.
      const click = new AbortController();
      window.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); }, { capture: true, signal: click.signal });
      setTimeout(() => click.abort());
    }
    this.#steps.end(dropped);
  }
}
