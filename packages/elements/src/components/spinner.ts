import { defaultMessage } from '../messages';
import { css, html, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import spinnerCss from '../styles/spinner';

/**
 * Loading spinner (announces as a status).
 * @tag pm-spinner
 * @example <pm-spinner label="Loading results"></pm-spinner>
 */
export class PmSpinner extends PmElement {
  static override componentName = 'spinner';
  static override styles = [...PmElement.styles, spinnerCss, css`:host { display: inline-flex; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { label: {}, size: { reflect: true } };
  declare label: string;
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  constructor() {
    super();
    this.label = 'Loading';
  }
  override render() {
    return html`<span part="base" class="pm-spinner" role="status" aria-label=${defaultMessage(this, 'label', this.label, 'Loading')} data-size=${ifDefined(this.size)}></span>`;
  }
}

defineElement('pm-spinner', PmSpinner);

declare global {
  interface HTMLElementTagNameMap {
    'pm-spinner': PmSpinner;
  }
}
