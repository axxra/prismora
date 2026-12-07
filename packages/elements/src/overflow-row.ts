import { css, html, nothing, type TemplateResult } from 'lit';
import { reducedMotion } from './reduced-motion';

/**
 * A row that scrolls sideways when its items do not fit (segmented controls, tabs): with a mouse, arrow buttons at
 * an edge that has more; on touch a swipe, the edges fading where the row goes on; and the chosen item brought to
 * the middle of the row when it is picked, so it is never left half hidden at an edge.
 */

/** Which physical edges have more to scroll to (left and right, whatever the direction of the text). */
export interface Overflow { left: boolean; right: boolean }
export const NO_OVERFLOW: Overflow = { left: false, right: false };

export function overflowOf(row: HTMLElement | null | undefined): Overflow {
  if (!row) return NO_OVERFLOW;
  const max = row.scrollWidth - row.clientWidth;
  if (max <= 1) return NO_OVERFLOW;
  const x = Math.abs(row.scrollLeft);
  const start = x > 1, end = max - x > 1;
  return getComputedStyle(row).direction === 'rtl' ? { left: end, right: start } : { left: start, right: end };
}

export const sameOverflow = (a: Overflow, b: Overflow) => a.left === b.left && a.right === b.right;

const behavior = (el: Element, smooth: boolean): ScrollBehavior => (smooth && !reducedMotion(el) ? 'smooth' : 'auto');

/** Scroll the row about three quarters of its width towards a physical side. */
export function stepRow(row: HTMLElement, side: 'left' | 'right'): void {
  row.scrollBy({ left: (side === 'left' ? -1 : 1) * row.clientWidth * 0.75, behavior: behavior(row, true) });
}

/** Bring an item of the row to its middle (only the row scrolls, never the page). */
export function revealInRow(row: HTMLElement | null | undefined, item: Element | null | undefined, smooth = true): void {
  if (!row || !item || row.scrollWidth - row.clientWidth <= 1) return;
  const r = row.getBoundingClientRect(), i = item.getBoundingClientRect();
  if (!r.width || !i.width) return;
  const delta = i.left + i.width / 2 - (r.left + r.width / 2);
  if (Math.abs(delta) > 1) row.scrollBy({ left: delta, behavior: behavior(row, smooth) });
}

/** The arrow for one side: shown only while that side has more, and only where there is a mouse (see the styles). */
export function rowArrow(side: 'left' | 'right', over: Overflow, onClick: () => void): TemplateResult {
  return html`<button type="button" class="pm-row-arrow" part="scroll-button" data-side=${side} tabindex="-1" aria-hidden="true"
    ?hidden=${!over[side]} @click=${onClick}><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style=${side === 'right' ? 'scale:-1 1' : nothing}><path d="M15 6l-6 6 6 6"/></svg></button>`;
}

/**
 * The styles: put `data-over-left` / `data-over-right` on the scrolling row (it fades there) and the arrows in a
 * positioned box around it. On a touch screen there are no arrows: the row is swiped, the fades say there is more.
 */
export const overflowRowCss = css`
  [data-over-left], [data-over-right] {
    --_fl: 0px; --_fr: 0px;
    mask-image: linear-gradient(to right, transparent, #000 var(--_fl), #000 calc(100% - var(--_fr)), transparent);
    scrollbar-width: none;
    overscroll-behavior-inline: contain;
  }
  [data-over-left] { --_fl: 1.75rem; }
  [data-over-right] { --_fr: 1.75rem; }
  .pm-row-arrow {
    position: absolute; z-index: 2; inset-block: 0; margin-block: auto; block-size: 1.75rem; inline-size: 1.75rem;
    display: grid; place-items: center; padding: 0; border: 0; border-radius: 50%;
    background: var(--pm-sf-raise-bg); color: var(--pm-color-fg);
    box-shadow: var(--pm-sf-raise), 0 0 0 1px var(--pm-sf-border);
    cursor: pointer; font-size: var(--pm-font-size-sm);
    transition: opacity var(--pm-duration-fast) var(--pm-ease-standard), scale var(--pm-duration-fast) var(--pm-ease-standard);
  }
  .pm-row-arrow[data-side='left'] { left: 2px; }
  .pm-row-arrow[data-side='right'] { right: 2px; }
  .pm-row-arrow[hidden] { display: none; }
  .pm-row-arrow:active { scale: 0.92; }
  .pm-row-arrow:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  @media not ((hover: hover) and (pointer: fine)) { .pm-row-arrow { display: none; } }
`;
