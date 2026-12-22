import toneCss from '../styles/tone';
import { css, html, nothing, svg, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import statusCss from '../styles/status';
import { namedIcon } from '../named-icon';
import { showFilled, slotHidden } from '../slot';

const ICONS = {
  success: svg`<path d="M20 6 9 17l-5-5" />`,
  error: svg`<path d="M18 6 6 18M6 6l12 12" />`,
  warning: svg`<path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />`,
  info: svg`<circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" />`,
};
const TONES = { success: 'success', error: 'danger', warning: 'warning', info: 'info' } as const;

/**
 * Result: what happened after an action, as a whole block. Payment went through, the import failed, the page
 * is missing, access is denied.
 *
 * `status` picks the icon and colour. Put the next steps (buttons, links) in it. An error is announced at once
 * (`role="alert"`), the others politely. For a list with nothing in it yet, use `<pm-empty-state>`.
 * @tag pm-result
 * @slot - Actions: what the person can do next.
 * @slot icon - Your own icon or illustration.
 * @slot extra - Details under the actions (an order summary, an error log).
 * @csspart base - The block.
 * @csspart icon - The icon circle.
 * @csspart actions - The row of actions (drawn only when there are any).
 * @csspart extra - The details under the actions (drawn only when there are any).
 * @example <pm-result status="success" heading="Payment received" description="We emailed your receipt to ada@example.com."><pm-button href="/orders">View order</pm-button></pm-result>
 */
export class PmResult extends PmElement {
  static override componentName = 'result';
  static override styles = [...PmElement.styles, toneCss, statusCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    status: { reflect: true }, heading: {}, description: {}, code: {}, icon: {}, headingLevel: { type: Number, attribute: 'heading-level' },
  };
  /** Outcome: sets the icon and the colour (default `info`). */
  declare status?: 'success' | 'error' | 'warning' | 'info' | undefined;
  /** The headline, e.g. "Payment received". */
  declare heading?: string | undefined;
  /** One or two sentences under the headline. */
  declare description?: string | undefined;
  /** A short code above the headline, e.g. "404" or "Error 500". */
  declare code?: string | undefined;
  /** Registered icon name instead of the status icon (see `registerIcons`). */
  declare icon?: string | undefined;
  /** Heading level of the headline, 1 to 6 (default 2). Use 1 when the result is the whole page. */
  declare headingLevel?: number | undefined;

  override render() {
    const status = this.status && this.status in ICONS ? this.status : 'info';
    const level = Math.min(6, Math.max(1, Number(this.headingLevel) || 2));
    return html`<div class="pm-result" part="base" data-tone=${this.themedValue('tone') ?? TONES[status]} role=${status === 'error' ? 'alert' : 'status'}>
      <span class="pm-result-icon" part="icon" aria-hidden="true"><slot name="icon">${this.icon ? namedIcon(this.icon)
        : html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[status]}</svg>`}</slot></span>
      ${this.code ? html`<span class="pm-result-code">${this.code}</span>` : nothing}
      ${this.heading ? html`<div class="pm-result-title" role="heading" aria-level=${level}>${this.heading}</div>` : nothing}
      ${this.description ? html`<p class="pm-result-text">${this.description}</p>` : nothing}
      <div class="pm-result-actions" part="actions" .hidden=${slotHidden(this)}><slot @slotchange=${showFilled}></slot></div>
      <div class="pm-result-extra" part="extra" .hidden=${slotHidden(this, 'extra')}><slot name="extra" @slotchange=${showFilled}></slot></div>
    </div>`;
  }
}

defineElement('pm-result', PmResult);

declare global {
  interface HTMLElementTagNameMap {
    'pm-result': PmResult;
  }
}
