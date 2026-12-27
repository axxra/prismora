import type { On } from '../listener';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { Presence, regionTime, type TransitionEvents, type TransitionName } from '../transition';
import { PmElement, defineElement } from '../base';
import { regionSheet, transitionSheet } from '../transition-sheet';
import accordionCss from '../styles/accordion';

/**
 * Accordion. With `single`, opening one item closes the others.
 * @tag pm-accordion
 * @example <pm-accordion single><pm-accordion-item heading="Shipping">…</pm-accordion-item></pm-accordion>
 */
export class PmAccordion extends PmElement {
  static override componentName = 'accordion';
  static override styles = [...PmElement.styles, transitionSheet, regionSheet, accordionCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { single: { type: Boolean }, transition: { reflect: true } };
  /** Only one item open at a time. */
  declare single: boolean;
  /** How its items open and close, unless an item sets its own (see the Transitions docs); unset, they expand. */
  declare transition?: TransitionName | undefined;
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('transition')) for (const item of this.querySelectorAll<PmAccordionItem>(':scope > pm-accordion-item')) item.requestUpdate();
  }
  constructor() {
    super();
    this.single = false;
  }
  override render() {
    return html`<div part="base" class="pm-accordion"><slot></slot></div>`;
  }
}

export interface PmAccordionItemEvents extends TransitionEvents { 'pm-toggle': { open: boolean } }

/**
 * Accordion item built on `<details>` (find-in-page and keyboard for free).
 * @tag pm-accordion-item
 * @slot - The content that opens.
 * @slot heading - Rich heading (text with a badge or an icon), instead of the `heading` attribute.
 * @csspart base - The `<details>` element.
 * @csspart summary - The row that opens and closes the item.
 * @csspart content - The content that opens.
 * @fires pm-toggle - Before the item opens or closes (cancelable). `detail.open` is the new state. A search in the page opens it without asking.
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It has opened and its transition has finished.
 * @fires pm-close-start - It is closing: its content stays on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 */
export class PmAccordionItem extends PmElement<PmAccordionItemEvents> {
  static override styles = [...PmElement.styles, transitionSheet, regionSheet, accordionCss,
    css`:host { display: block; } :host(:not(:last-child)) .pm-accordion-item { border-block-end: var(--pm-border-width, 1px) solid var(--pm-color-border); } :host(:not(:first-child)) summary { border-start-start-radius: 0; border-start-end-radius: 0; } :host(:not(:last-child)) summary { border-end-start-radius: 0; border-end-end-radius: 0; } ::slotted([slot='heading']) { min-inline-size: 0; }`,
  ];
  static override properties: PropertyDeclarations = { heading: {}, open: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, transition: { reflect: true } };
  declare heading: string;
  /**
   * How it opens and closes: `expand` (unset: to its height), `none`, `fade`, `scale`, `slide-up`, `slide-down`,
   * `slide-start`, `slide-end` (the height changes at once, the content moves) or `custom`. Unset, the accordion's.
   */
  declare transition?: TransitionName | undefined;
  #drawnOpen: boolean | undefined;
  protected override firstUpdated() { this.#drawnOpen = this.open; }
  get #chosen(): TransitionName | undefined { return this.transition ?? this.closest?.('pm-accordion')?.transition; }
  #presence = new Presence(this, {
    surface: () => this.renderRoot?.querySelector('details'),
    name: () => this.#chosen ?? 'expand',
    parts: () => this.renderRoot?.querySelectorAll('details > [part="content"]') ?? [],
    more: () => { const d = this.renderRoot?.querySelector('details'); return d ? regionTime(d) : 0; },
  });
  declare open: boolean;
  /** Cannot be opened or closed by the user (its current state stays). */
  declare disabled: boolean;
  constructor() {
    super();
    this.heading = '';
    this.open = false;
    this.disabled = false;
  }
  #set(open: boolean) {
    this.open = open;
    const list = this.parentElement;
    if (!open || !(list instanceof PmAccordion) || !list.single) return;
    for (const item of list.querySelectorAll<PmAccordionItem>(':scope > pm-accordion-item')) if (item !== this) item.open = false;
  }
  #press(e: Event) {
    // A link or a button in the heading has its click for itself, as in any `<summary>`.
    for (const el of e.composedPath()) {
      if (el === e.currentTarget) break;
      if (el instanceof Element && el.matches('a[href], button, input, label, select, textarea')) return;
    }
    e.preventDefault();
    const open = !this.open;
    if (!this.disabled && this.emit('pm-toggle', { open }, { cancelable: true })) this.#set(open);
  }
  override render() {
    return html`<details class="pm-accordion-item" part="base" ?open=${this.open}
      data-transition=${this.#chosen ?? 'expand'}
      @toggle=${(e: On<HTMLDetailsElement>) => {
        const { open } = e.currentTarget;
        // A details open from the start says so once as it is drawn: that is not an opening.
        if (this.#drawnOpen) this.#drawnOpen = false; else void (open ? this.#presence.opened() : this.#presence.hidden());
        // The browser has opened it, for a text that it found in there.
        if (open !== this.open) { this.#set(open); this.emit('pm-toggle', { open }); }
      }}>
      <summary part="summary" tabindex=${this.disabled ? -1 : nothing} aria-disabled=${this.disabled ? 'true' : nothing}
        @click=${this.#press}><slot name="heading">${this.heading}</slot></summary>
      <div part="content"><slot></slot></div>
    </details>`;
  }
}

defineElement('pm-accordion', PmAccordion);
defineElement('pm-accordion-item', PmAccordionItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-accordion': PmAccordion;
    'pm-accordion-item': PmAccordionItem;
  }
}
