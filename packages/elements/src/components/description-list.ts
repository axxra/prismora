import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import dlCss from '../styles/description-list';

/**
 * Description list: label and value pairs for detail views (an order, a profile, an invoice).
 *
 * Labels sit beside values, and stand above them where a column is narrow (a phone, a side panel) or with
 * `layout="vertical"`. Plain HTML alternative: `<dl class="pm-dl"><div><dt>Plan</dt><dd>Pro</dd></div></dl>`.
 * @tag pm-description-list
 * @slot - `<pm-description-item>` elements.
 * @example <pm-description-list divided><pm-description-item label="Plan">Pro</pm-description-item><pm-description-item label="Renews">1 March 2027</pm-description-item></pm-description-list>
 */
export class PmDescriptionList extends PmElement {
  static override componentName = 'description-list';
  static override styles = [...PmElement.styles, dlCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = { layout: { reflect: true }, columns: { type: Number, reflect: true }, divided: { type: Boolean, reflect: true }, label: {} };
  /** horizontal (default: label beside value) or vertical (label above value). */
  declare layout?: 'horizontal' | 'vertical' | undefined;
  /** At most this many columns of pairs (default 1): as many as fit, each at least 16rem wide. */
  declare columns?: number | undefined;
  /** Draw a line between rows. */
  declare divided?: boolean | undefined;
  /** Accessible name for the list. */
  declare label?: string | undefined;

  /** The items draw the list's layout: they are drawn again when it changes. */
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('layout') || changed.has('divided')) for (const item of this.querySelectorAll<PmDescriptionItem>('pm-description-item')) item.requestUpdate();
  }

  override render() {
    return html`<div class="pm-dl" part="base" role="list" aria-label=${this.label ?? nothing} ?data-divided=${this.divided} style=${this.columns ? `--pm-dl-columns:${this.columns}` : nothing}><slot></slot></div>`;
  }
}

/**
 * One label and value pair in a `<pm-description-list>`.
 * @tag pm-description-item
 * @slot - The value (text, a badge, a link).
 * @slot label - Rich label, instead of the `label` attribute.
 */
export class PmDescriptionItem extends PmElement {
  static override styles = [...PmElement.styles, dlCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = { label: {} };
  declare label?: string | undefined;

  override connectedCallback() { super.connectedCallback(); if (!this.hasAttribute('role')) this.setAttribute('role', 'listitem'); }

  protected override updated() {
    // A streaming renderer has no parent tree. Read inherited options when attached.
    const list = this.closest('pm-description-list');
    const item = this.renderRoot.querySelector<HTMLElement>('.pm-dl-item');
    if (!item) return;
    if (list?.layout !== item.dataset['layout']) {
      if (list?.layout) item.dataset['layout'] = list.layout;
      else item.removeAttribute('data-layout');
    }
    item.toggleAttribute('data-divided', !!list?.divided);
  }

  override render() {
    return html`<div class="pm-dl-item" part="base">
      <span class="pm-dl-label" part="label"><slot name="label">${this.label}</slot></span>
      <span class="pm-dl-value" part="value"><slot></slot></span>
    </div>`;
  }
}

defineElement('pm-description-list', PmDescriptionList);
defineElement('pm-description-item', PmDescriptionItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-description-list': PmDescriptionList;
    'pm-description-item': PmDescriptionItem;
  }
}
