import { nextId, SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { byId, watchIds } from '../id-ref';
import { fallbackPosition } from '../position';
import { transitionSheet } from '../transition-sheet';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';
import tooltipCss from '../styles/tooltip';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { TRANSITIONS, followPopover, type TransitionEvents } from '../transition';

/** The events of `<pm-tooltip>`: those around its opening and closing. */
export interface PmTooltipEvents extends TransitionEvents {}

/**
 * Tooltip for a trigger referenced by `for`.
 *
 * Uses `popover="hint"` + interest (hover/focus/long-press), hoverable and Esc-dismissible (WCAG 1.4.13). Sets
 * `aria-describedby` (or `aria-labelledby` for icon-only triggers without a name).
 * @tag pm-tooltip
 * @attr {string} for - id of the trigger element.
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How it opens and closes (default fade; `custom`: the app animates in `pm-open-start` and `pm-close-start`).
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It has opened and its enter transition has finished.
 * @fires pm-close-start - It is closing: still on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 * @slot - Tooltip text.
 * @example <button id="bold" aria-label="Bold">B</button><pm-tooltip for="bold">Bold (⌘B)</pm-tooltip>
 */

export class PmTooltip extends SafeHTMLElement<PmTooltipEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmTooltipEvents;
  #trigger: HTMLElement | SVGElement | null = null;
  #unfollow?: (() => void) | undefined;
  #unwatch?: (() => void) | undefined;
  #showTimer = 0;
  #hideTimer = 0;
  static get observedAttributes() { return ['for']; }

  constructor() {
    super();
    // Once, not in connectedCallback: a tooltip moved in the page would gain a second pair, and the hide timer of one
    // could no longer be cancelled.
    this.addEventListener('pointerenter', () => clearTimeout(this.#hideTimer));
    this.addEventListener('pointerleave', () => this.#scheduleHide());
  }

  connectedCallback() {
    this.setAttribute('role', 'tooltip');
    const probe = document.createElement('div');
    probe.setAttribute('popover', 'hint');
    this.setAttribute('popover', probe.popover === 'hint' ? 'hint' : 'manual');
    this.#unfollow ??= followPopover(this, 'fade', () => this.#trigger);
    queueMicrotask(() => this.#wire());
  }
  disconnectedCallback() {
    // A timer that outlives the element would call showPopover() on it, which throws once it is out of the page.
    clearTimeout(this.#showTimer);
    clearTimeout(this.#hideTimer);
    this.#unwire();
    this.#unwatch?.();
    this.#unwatch = undefined;
    this.#unfollow?.();
    this.#unfollow = undefined;
  }
  attributeChangedCallback() { if (this.isConnected) { this.#unwire(); this.#wire(); } }

  /** Its trigger came later, or another element has its place. The one before it stays when something comes between them. */
  #seek = () => {
    const id = this.getAttribute('for');
    if (id ? byId(this, id) === this.#trigger : this.#trigger?.isConnected) return;
    this.#unwire();
    this.#hide();
    this.#wire();
  };
  #wire() {
    // Taken out again before its turn came.
    if (!this.isConnected) return;
    this.#unwatch ??= watchIds(this, this.#seek);
    // Not later: for an element that stands in the page already, `for` is read before it is connected.
    this.id ||= nextId('tip');
    const id = this.getAttribute('for');
    const before = this.previousElementSibling;
    this.#trigger = id ? byId(this, id) : before instanceof HTMLElement || before instanceof SVGElement ? before : null;
    const t = this.#trigger;
    if (!t) return;
    this.#describe(t);
    t.addEventListener('pointerenter', this.#scheduleShow);
    t.addEventListener('pointerleave', this.#scheduleHide);
    t.addEventListener('focusin', this.#showNow);
    t.addEventListener('focusout', this.#scheduleHide);
    t.addEventListener('keydown', this.#onKey);
  }
  /** What a screen reader hears of it: the name of a trigger that has none, else what it says besides the name. Its words, and the name, can be other ones each time it shows. */
  #describe(t: Element) {
    // An element names its control by its `label`.
    const label: unknown = Reflect.get(t, 'label') ?? t.getAttribute('label');
    const name = (t.getAttribute('aria-label') ?? (label ? String(label) : t.textContent) ?? '').trim();
    const text = (this.textContent ?? '').trim();
    if (!name && (t.getAttribute('aria-labelledby') ?? this.id) === this.id) t.setAttribute('aria-labelledby', this.id);
    else if (name !== text && !t.hasAttribute('aria-describedby')) t.setAttribute('aria-describedby', this.id);
    else if (name === text && t.getAttribute('aria-describedby') === this.id) t.removeAttribute('aria-describedby');
  }
  #unwire() {
    const t = this.#trigger;
    if (!t) return;
    for (const name of ['aria-labelledby', 'aria-describedby']) if (t.getAttribute(name) === this.id) t.removeAttribute(name);
    t.removeEventListener('pointerenter', this.#scheduleShow);
    t.removeEventListener('pointerleave', this.#scheduleHide);
    t.removeEventListener('focusin', this.#showNow);
    t.removeEventListener('focusout', this.#scheduleHide);
    t.removeEventListener('keydown', this.#onKey);
  }
  #scheduleShow = () => {
    clearTimeout(this.#hideTimer);
    this.#showTimer = window.setTimeout(this.#showNow, 350);
  };
  #scheduleHide = () => {
    clearTimeout(this.#showTimer);
    this.#hideTimer = window.setTimeout(() => this.#hide(), 150);
  };
  #showNow = () => {
    clearTimeout(this.#hideTimer);
    if (!this.isConnected || !this.#trigger?.isConnected || this.matches(':popover-open')) return;
    this.#describe(this.#trigger);
    try {
      this.showPopover(this.#trigger instanceof HTMLElement ? { source: this.#trigger } : undefined);
    } catch (e) {
      // Only a browser that rejects the options object gets the plain call; any other error is real.
      if (!(e instanceof TypeError)) throw e;
      this.showPopover();
    }
    fallbackPosition(this, this.#trigger, this.dataset['side'] === 'bottom' ? 'bottom' : 'top');
  };
  #hide() { if (this.matches(':popover-open')) this.hidePopover(); }
  /** Escape closes the tooltip and nothing else: a dialog or a bar around it takes the next one. */
  #onKey = (e: Event) => {
    if (!(e instanceof KeyboardEvent) || e.key !== 'Escape' || !this.matches(':popover-open')) return;
    e.preventDefault();
    this.#hide();
  };
}

const TOOLTIP_ATTRS = { for: String, transition: TRANSITIONS } as const;
export interface PmTooltip extends AttributeProps<typeof TOOLTIP_ATTRS>, ContextProps {}
attributeProperties(PmTooltip, TOOLTIP_ATTRS);
contextAttributes(PmTooltip);
ownClass(PmTooltip, 'pm-tooltip');
defineElement('pm-tooltip', PmTooltip, [], [transitionSheet, overlayCss, popoverCss, tooltipCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tooltip': PmTooltip;
  }
}
