import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import accordionCss from '../styles/accordion';

/**
 * Accordion. With `single`, opening one item closes the others.
 * @tag pm-accordion
 * @example <pm-accordion single><pm-accordion-item heading="Shipping">…</pm-accordion-item></pm-accordion>
 */
export class PmAccordion extends PmElement {
  static override componentName = 'accordion';
  static override styles = [...PmElement.styles, accordionCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { single: { type: Boolean } };
  /** Only one item open at a time. */
  declare single: boolean;
  constructor() {
    super();
    this.single = false;
    this.addEventListener('pm-toggle', (e) => {
      const src = e.target as PmAccordionItem;
      if (!this.single || !src.open) return;
      for (const item of this.querySelectorAll<PmAccordionItem>(':scope > pm-accordion-item')) {
        if (item !== src) item.open = false;
      }
    });
  }
  override render() {
    return html`<div part="base" class="pm-accordion"><slot></slot></div>`;
  }
}

export interface PmAccordionItemEvents { 'pm-toggle': { open: boolean } }

/**
 * Accordion item built on `<details>` (find-in-page and keyboard for free).
 * @tag pm-accordion-item
 * @slot - The content that opens.
 * @slot heading - Rich heading (text with a badge or an icon), instead of the `heading` attribute.
 * @csspart base - The `<details>` element.
 * @csspart summary - The row that opens and closes the item.
 * @csspart content - The content that opens.
 * @fires pm-toggle - The item opened or closed.
 */
export class PmAccordionItem extends PmElement<PmAccordionItemEvents> {
  static override styles = [...PmElement.styles, accordionCss,
    css`:host { display: block; } :host(:not(:last-child)) .pm-accordion-item { border-block-end: 1px solid var(--pm-color-border); }`,
  ];
  static override properties: PropertyDeclarations = { heading: {}, open: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true } };
  declare heading: string;
  declare open: boolean;
  /** Cannot be opened or closed by the user (its current state stays). */
  declare disabled: boolean;
  constructor() {
    super();
    this.heading = '';
    this.open = false;
    this.disabled = false;
  }
  override render() {
    return html`<details class="pm-accordion-item" part="base" ?open=${this.open}
      @toggle=${(e: Event) => {
        const open = (e.target as HTMLDetailsElement).open;
        if (open !== this.open) {
          this.open = open;
          this.emit('pm-toggle', { open });
        }
      }}>
      <summary part="summary" tabindex=${this.disabled ? -1 : nothing} aria-disabled=${this.disabled ? 'true' : nothing}
        @click=${(e: Event) => { if (this.disabled) e.preventDefault(); }}><slot name="heading">${this.heading}</slot></summary>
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
