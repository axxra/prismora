import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { byId, invokerOf, watchIds } from '../id-ref';
import { fallbackPosition } from '../position';
import { transitionSheet } from '../transition-sheet';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';
import sheetCss from '../styles/sheet';
import { enableSheetDrag, isCompact } from '../sheet';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { TRANSITIONS, followPopover, type TransitionEvents } from '../transition';
import { focusAsked, holdsFocus } from '../focused';

type Placement = 'bottom' | 'top' | 'start' | 'end';

/** The events of `<pm-popover>`: those around its opening and closing. */
export interface PmPopoverEvents extends TransitionEvents {}

/**
 * Non-modal popover panel. Trigger with native `popovertarget="id"` on any button.
 *
 * `trigger="hover"` turns it into a hover card: it opens when the element named by `for` is hovered or focused and
 * stays open while the pointer is over the card, so its content can be read and clicked. Keep hover cards
 * supplementary: touch users reach the same content by following the link. `class="pm-mega"` lays the panel out as
 * a wide grid of link groups for a navigation (mega) menu.
 *
 * Native mobile (`mobile` on it or an ancestor, such as `<html mobile>`) on a phone: it opens as a bottom sheet,
 * swiped down to close, instead of a panel beside its button (a hover card stays a card).
 *
 * `for` names an element in the popover's own tree: inside a shadow root, the one in that shadow root.
 *
 * As it opens, an element in it with `autofocus` gets the focus; without one the focus stays on the button.
 * @tag pm-popover
 * @attr {'auto' | 'manual'} popover - Light-dismiss behaviour (default auto).
 * @attr {'click' | 'hover'} trigger - How it opens: by its `popovertarget` button (default), or on hover and focus of the `for` element.
 * @attr {string} for - id of the element that opens a hover card.
 * @attr {'bottom' | 'top' | 'start' | 'end'} placement - Side of the trigger it opens on (default bottom); flips when there is no room.
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How it opens and closes (default scale, from its trigger; `custom`: the app animates in `pm-open-start` and `pm-close-start`).
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It has opened and its enter transition has finished.
 * @fires pm-close-start - It is closing: still on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 *
 * Regions are plain markup inside it: a `<header>` (a title and a line under it), a
 * `<div class="pm-popover-body">` and a `<footer>` for actions. With a body, the header and footer stay in place
 * and the body scrolls when the popover is as tall as the screen (or as its own `max-block-size`).
 * @slot - Panel content: anything, or a `<header>`, a `.pm-popover-body` and a `<footer>`.
 * @example <button popovertarget="share">Share</button><pm-popover id="share">…</pm-popover>
 */

export class PmPopover extends SafeHTMLElement<PmPopoverEvents> {
  static get observedAttributes() { return ['trigger', 'for', 'placement']; }
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmPopoverEvents;
  #unfollow?: (() => void) | undefined;
  #unwatch?: (() => void) | undefined;
  #anchor: HTMLElement | null = null;
  #showTimer = 0;
  #hideTimer = 0;

  connectedCallback() {
    if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto');
    this.addEventListener('toggle', this.#onToggle);
    this.addEventListener('beforetoggle', this.#onBefore);
    this.#undrag ??= enableSheetDrag(this, () => { try { this.hidePopover(); } catch { /* closed */ } });
    this.addEventListener('pointerenter', this.#keep);
    this.addEventListener('pointerleave', this.#leave);
    this.addEventListener('focusout', this.#leave);
    this.#unfollow ??= followPopover(this, 'scale', () => this.#anchor ?? invokerOf(this));
    this.#sync();
    queueMicrotask(() => this.#wire());
  }
  disconnectedCallback() {
    this.removeEventListener('toggle', this.#onToggle);
    this.removeEventListener('beforetoggle', this.#onBefore);
    this.#undrag?.(); this.#undrag = undefined;
    this.#unfollow?.(); this.#unfollow = undefined;
    this.removeEventListener('pointerenter', this.#keep);
    this.removeEventListener('pointerleave', this.#leave);
    this.removeEventListener('focusout', this.#leave);
    this.#unwatch?.(); this.#unwatch = undefined;
    this.#unwire();
  }
  attributeChangedCallback() { if (this.isConnected) { this.#sync(); this.#unwire(); this.#wire(); } }

  #undrag?: (() => void) | undefined;
  /** Sheet or panel, decided before the first frame so it never jumps. */
  #onBefore = (e: ToggleEvent) => {
    if (e.newState !== 'open') return;
    if (!this.#hover && isCompact(this)) {
      this.setAttribute('data-sheet', '');
      for (const k of ['top', 'left', 'right', 'bottom', 'inset', 'position'] as const) this.style[k] = '';
    } else this.removeAttribute('data-sheet');
  };
  get #hover() { return this.getAttribute('trigger') === 'hover'; }
  get #placement(): Placement {
    const p = this.getAttribute('placement');
    return p === 'top' || p === 'start' || p === 'end' ? p : 'bottom';
  }
  #sync() {
    if (this.#placement === 'bottom') this.removeAttribute('data-placement'); else this.setAttribute('data-placement', this.#placement);
  }
  /** Its trigger came later, or another element has its place. */
  #seek = () => {
    if (!this.#hover || byId(this, this.getAttribute('for')) === this.#anchor) return;
    this.#unwire();
    if (this.matches(':popover-open')) this.hidePopover();
    this.#wire();
  };
  #wire() {
    if (!this.#hover || !this.isConnected) return;
    this.#unwatch ??= watchIds(this, this.#seek);
    const id = this.getAttribute('for');
    // In the popover's own tree: two components that each name a button `who` inside their shadow root get their own.
    this.#anchor = byId(this, id);
    const a = this.#anchor;
    if (!a) return;
    a.addEventListener('pointerenter', this.#enter);
    a.addEventListener('pointerleave', this.#leave);
    a.addEventListener('focusin', this.#enter);
    a.addEventListener('focusout', this.#leave);
    a.addEventListener('keydown', this.#onKey);
  }
  #unwire() {
    clearTimeout(this.#showTimer); clearTimeout(this.#hideTimer);
    const a = this.#anchor;
    if (!a) return;
    a.removeEventListener('pointerenter', this.#enter);
    a.removeEventListener('pointerleave', this.#leave);
    a.removeEventListener('focusin', this.#enter);
    a.removeEventListener('focusout', this.#leave);
    a.removeEventListener('keydown', this.#onKey);
    this.#anchor = null;
  }
  #enter = (e: Event) => {
    // Touch has no hover: the trigger keeps its own action (usually a link).
    if (e instanceof PointerEvent && e.pointerType === 'touch') return;
    clearTimeout(this.#hideTimer);
    this.#showTimer = window.setTimeout(() => {
      if (this.matches(':popover-open') || !this.#anchor?.isConnected) return;
      // `source` makes the trigger the anchor for CSS anchor positioning.
      try { this.showPopover({ source: this.#anchor }); } catch { try { this.showPopover(); } catch { return; } }
      fallbackPosition(this, this.#anchor, this.#placement);
    }, e.type === 'focusin' ? 0 : 300);
  };
  #keep = () => { if (this.#hover) clearTimeout(this.#hideTimer); };
  #leave = () => {
    if (!this.#hover) return;
    clearTimeout(this.#showTimer);
    this.#hideTimer = window.setTimeout(() => {
      // Still in use: pointer over the card or the trigger, or focus inside the card.
      if (this.matches(':hover') || this.#anchor?.matches(':hover') || holdsFocus(this)) return;
      try { if (this.matches(':popover-open')) this.hidePopover(); } catch { /* already closed */ }
    }, 200);
  };
  #onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !this.matches(':popover-open')) return;
    // The card and nothing else: a dialog or a bar around it takes the next one.
    e.preventDefault();
    clearTimeout(this.#showTimer);
    this.hidePopover();
  };
  #onToggle = (e: ToggleEvent) => {
    if (e.newState !== 'open' || this.#hover) return;
    if (!holdsFocus(this)) focusAsked(this);
    if (this.hasAttribute('data-sheet')) return;
    const invoker = invokerOf(this);
    if (invoker) fallbackPosition(this, invoker, this.#placement);
  };
}

const POPOVER_ATTRS = { trigger: ['click', 'hover'], for: String, placement: ['bottom', 'top', 'start', 'end'], transition: TRANSITIONS } as const;
export interface PmPopover extends AttributeProps<typeof POPOVER_ATTRS>, ContextProps {}
attributeProperties(PmPopover, POPOVER_ATTRS);
contextAttributes(PmPopover);
ownClass(PmPopover, 'pm-popover');
defineElement('pm-popover', PmPopover, [], [transitionSheet, overlayCss, popoverCss, sheetCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-popover': PmPopover;
  }
}
