import { css, html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { slotState } from '../slot';
import separatorCss from '../styles/separator';

/**
 * Divider (separator), optionally labelled.
 * @tag pm-divider
 * @slot - Optional label, e.g. "or".
 * @example <pm-divider>or continue with</pm-divider>
 */
export class PmDivider extends PmElement {
  static override componentName = 'divider';
  static override styles = [...PmElement.styles, separatorCss, css`
    :host { display: block; margin-block: var(--pm-divider-space, var(--pm-space-4)); }
    :host([orientation='vertical']) { display: inline-flex; align-self: stretch; margin-block: 0; margin-inline: var(--pm-divider-space, var(--pm-space-3)); }
  `];
  static override properties: PropertyDeclarations = { orientation: { reflect: true } };
  declare orientation: 'horizontal' | 'vertical';
  constructor() { super(); this.orientation = 'horizontal'; }
  override render() {
    const empty = slotState(this, () => !this.textContent?.trim() && !this.children?.length);
    return html`<div class="pm-separator" part="base" role="separator" aria-orientation=${this.orientation} ?data-empty=${empty.value}><slot @slotchange=${empty.changed}></slot></div>`;
  }

  protected override firstUpdated() {
    if (this.hasAttribute('data-pm-ssr') && (this.textContent?.trim() || this.children.length)) {
      this.renderRoot.querySelector('[data-empty]')?.removeAttribute('data-empty');
    }
  }
}

defineElement('pm-divider', PmDivider);

declare global {
  interface HTMLElementTagNameMap {
    'pm-divider': PmDivider;
  }
}
