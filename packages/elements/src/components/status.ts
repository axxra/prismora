import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import statusCss from '../styles/status';

/**
 * Status: a coloured dot with a label, for the state of a service, a person or a job ("Operational", "Away").
 *
 * The colour comes from `tone`; the text says what it means, so the state never depends on colour alone.
 * `pulse` adds a ring that grows from the dot for things that are live right now.
 * @tag pm-status
 * @slot - The label. Without it, give `label` for screen readers.
 * @csspart dot - The dot.
 * @example <pm-status tone="success" pulse>Operational</pm-status>
 */
export class PmStatus extends PmElement {
  static override componentName = 'status';
  static override styles = [...PmElement.styles, statusCss, css`:host { display: inline-flex; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { pulse: { type: Boolean, reflect: true }, size: { reflect: true }, label: {} };
  /** A ring grows from the dot: the thing is live. Not shown with reduced motion. */
  declare pulse: boolean;
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Accessible name when there is no visible label. */
  declare label?: string | undefined;

  constructor() {
    super();
    this.pulse = false;
  }

  override render() {
    return html`<span class="pm-status" part="base" data-size=${this.size ?? nothing} ?data-pulse=${this.pulse}
      role=${this.label ? 'img' : nothing} aria-label=${this.label ?? nothing}><span class="pm-status-dot" part="dot"></span><slot></slot></span>`;
  }
}

defineElement('pm-status', PmStatus);

declare global {
  interface HTMLElementTagNameMap {
    'pm-status': PmStatus;
  }
}
