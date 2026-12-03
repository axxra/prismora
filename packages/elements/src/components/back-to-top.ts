import { css, html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import helpersCss from '../styles/helpers';

/**
 * Back to top: a floating button that appears after the page has been scrolled and returns to the top
 * (instantly when the user prefers reduced motion). Focus moves to the top of the page as well.
 * @tag pm-back-to-top
 * @slot - Custom icon or text.
 * @example <pm-back-to-top></pm-back-to-top>
 */
export class PmBackToTop extends PmElement {
  static override componentName = 'back-to-top';
  static override styles = [...PmElement.styles, buttonCss, helpersCss, css`:host { display: contents; }`];
  static override properties: PropertyDeclarations = { threshold: { type: Number }, label: {}, position: { reflect: true }, _shown: { state: true } };
  /** Pixels scrolled before the button appears (default 600). */
  declare threshold: number;
  /** Accessible name (default "Back to top"). */
  declare label?: string;
  /** Corner: end (default), start or center. */
  declare position?: 'end' | 'start' | 'center';
  declare _shown: boolean;

  constructor() { super(); this.threshold = 600; this._shown = false; }
  #onScroll = () => { const on = scrollY >= this.threshold; if (on !== this._shown) this._shown = on; };
  override connectedCallback() { super.connectedCallback(); addEventListener('scroll', this.#onScroll, { passive: true }); this.#onScroll(); }
  override disconnectedCallback() { super.disconnectedCallback(); removeEventListener('scroll', this.#onScroll); }

  #go() {
    scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    // Keyboard users continue from the top, not from a button that is about to hide.
    const target = document.querySelector<HTMLElement>('main, [role="main"]') ?? document.body;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  override render() {
    return html`<button type="button" part="base" class="pm-button pm-fab pm-back-to-top" data-icon data-variant="soft" data-position=${this.position ?? 'end'}
      ?data-hidden=${!this._shown} aria-label=${this.label ?? 'Back to top'} @click=${this.#go}>
      <slot><svg viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></slot>
    </button>`;
  }
}

defineElement('pm-back-to-top', PmBackToTop);
