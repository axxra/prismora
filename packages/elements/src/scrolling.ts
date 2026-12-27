import type { On } from './listener';
import type { ReactiveController, ReactiveControllerHost } from 'lit';

/*
 * Row hover pauses while rows move under a still pointer: the table's own scroll, or the page (or any outer area)
 * scrolling the table past. Each hover change there repaints the whole table layer (in a table, row backgrounds and
 * shadows are painted with the section), so a hover that follows every row the pointer crosses makes the scroll lag
 * and stutter. Rows get `data-scrolling` on their scroll area while a scroll runs and until 150 ms after it.
 */

const QUIET_MS = 150;
const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

function mark(el: HTMLElement): void {
  if (!el.hasAttribute('data-scrolling')) el.setAttribute('data-scrolling', '');
  clearTimeout(timers.get(el));
  timers.set(el, setTimeout(() => el.removeAttribute('data-scrolling'), QUIET_MS));
}

/** For a scroll area's own `scroll` listener (inside a shadow root, its scroll never reaches the window). */
export function markScrolling(e: On<HTMLElement>): void { mark(e.currentTarget); }

type Host = ReactiveControllerHost & HTMLElement & { renderRoot: ParentNode };
const hosts = new Set<Host>();
// One listener for every table: a page scroll (or an outer area's) is caught at the window in the capture phase.
const onOuterScroll = () => {
  for (const h of hosts) { const area = h.renderRoot.querySelector<HTMLElement>('[part="scroll"]'); if (area) mark(area); }
};

/** Marks the host's `[part="scroll"]` area while anything around it scrolls. */
export class OuterScrollController implements ReactiveController {
  constructor(private readonly host: Host) { host.addController(this); }
  hostConnected(): void {
    if (!hosts.size && typeof window !== 'undefined') window.addEventListener('scroll', onOuterScroll, { capture: true, passive: true });
    hosts.add(this.host);
  }
  hostDisconnected(): void {
    hosts.delete(this.host);
    if (!hosts.size && typeof window !== 'undefined') window.removeEventListener('scroll', onOuterScroll, { capture: true });
  }
}

/**
 * Says when the end of a list comes in view, where more of it is loaded: once for the rows it has, and again when the
 * reader has been away from the end, so a request that failed is made again. Rows that come in above, as in a live list,
 * and the same ones in another order have the end that was said already.
 */
export class EndOfList {
  #said: { count: number; first: string; last: string } | undefined;
  /** `count`: how many rows the list has, or 0 while their end is not in view. `key`: which row is there. True when that is to be said now. */
  reached(count: number, key: (index: number) => string): boolean {
    const said = this.#said;
    const now = this.#said = count ? { count, first: key(0), last: key(count - 1) } : undefined;
    if (!now || !said) return !!now;
    if (count !== said.count) return count < said.count || now.last !== said.last;
    if (now.first === said.first || now.last === said.last) return false;
    for (let i = 0; i < count; i++) { const row = key(i); if (row === said.first || row === said.last) return false; }
    return true;
  }
}

/**
 * Below this overflow a height limit is dropped (`data-fit` on the scroll area): about one wheel notch. A box that
 * scrolls less than a notch takes the first notch, then the browser keeps the rest of that gesture on the box (now at
 * its end), so the page seems stuck, jumps a notch later, and every change of direction goes back into the box first.
 */
export const MIN_INNER_SCROLL = 128;

/** Lets `area` grow to its content when it would only scroll a sliver (see `MIN_INNER_SCROLL`): what to change, after a look at it. */
export function fitShortOverflow(area: HTMLElement | null | undefined): VoidFunction | undefined {
  if (!area) return;
  const short = () => { const extra = area.scrollHeight - area.clientHeight; return extra > 0 && extra < MIN_INNER_SCROLL; };
  if (!area.hasAttribute('data-fit')) return short() ? () => area.setAttribute('data-fit', '') : undefined;
  return () => {
    // Grown to its content it does not say how much would overflow.
    area.removeAttribute('data-fit');
    if (short()) area.setAttribute('data-fit', '');
    else if (area.scrollTop) area.scrollTop = 0;
  };
}
