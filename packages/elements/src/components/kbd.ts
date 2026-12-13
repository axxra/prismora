import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import kbdCss from '../styles/kbd';

/**
 * Keyboard key or shortcut.
 * @tag pm-kbd
 * @slot - Key label, e.g. ⌘ or Ctrl.
 * @example <pm-kbd>⌘</pm-kbd> <pm-kbd>K</pm-kbd>
 */
export class PmKbd extends PmElement {
  static override componentName = 'kbd';
  static override styles = [...PmElement.styles, kbdCss, css`:host { display: inline-flex; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { size: { reflect: true } };
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  override render() {
    return html`<kbd class="pm-kbd" part="base" data-size=${this.size ?? nothing}><slot></slot></kbd>`;
  }
}

defineElement('pm-kbd', PmKbd);

declare global {
  interface HTMLElementTagNameMap {
    'pm-kbd': PmKbd;
  }
}
