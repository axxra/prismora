import { endless } from '../attribute-properties';
import { msg as translate } from '../messages';
import { css, html, type PropertyDeclarations } from 'lit';
import { byId } from '../id-ref';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { reducedMotion } from '../reduced-motion';
import { lineIcon } from '../named-icon';
import { RISE } from '../shapes';
import buttonCss from '../styles/button';
import helpersCss from '../styles/helpers';

/**
 * Back to top: a floating button that appears after the page has been scrolled and returns to the top
 * (instantly when the user prefers reduced motion). Focus moves to the top of the page as well.
 *
 * For a scrolling panel instead of the page, put the element inside the panel and set `target` to the panel's id: the
 * button then floats in the panel's bottom corner.
 * @tag pm-back-to-top
 * @slot - Custom icon or text.
 * @example <pm-back-to-top></pm-back-to-top>
 */
export class PmBackToTop extends PmElement {
  static override componentName = 'back-to-top';
  static override styles = [...PmElement.styles, buttonCss, helpersCss, css`:host { display: contents; }`];
  static override properties: PropertyDeclarations = { threshold: { type: Number, converter: endless }, label: {}, position: { reflect: true }, target: {}, _shown: { state: true } };
  /** Pixels scrolled before the button appears (default 600). */
  declare threshold: number;
  /** Accessible name (default "Back to top"). */
  declare label?: string | undefined;
  /** Corner: end (default), start or center. */
  declare position?: 'end' | 'start' | 'center' | undefined;
  /** Id of a scrolling element to watch and scroll instead of the page. */
  declare target?: string | undefined;
  declare _shown: boolean;

  constructor() { super(); this.threshold = 600; this._shown = false; }
  #watched: HTMLElement | Window | null = null;
  get #box(): HTMLElement | null { return byId(this, this.target); }
  #look = () => {
    const shown = (this.#box?.scrollTop ?? scrollY) >= this.threshold;
    return () => { this._shown = shown; };
  };
  #onScroll = () => this.#look()();
  #watch() {
    this.#watched?.removeEventListener('scroll', this.#onScroll);
    this.#watched = this.#box ?? window;
    this.#watched.addEventListener('scroll', this.#onScroll, { passive: true });
    beforePaint(this, this.#look);
  }
  override connectedCallback() { super.connectedCallback(); this.#watch(); }
  override disconnectedCallback() { super.disconnectedCallback(); this.#watched?.removeEventListener('scroll', this.#onScroll); this.#watched = null; }
  override updated(changed: Map<string, unknown>) { if (changed.has('target') && this.isConnected) this.#watch(); }

  #go() {
    const box = this.#box;
    (box ?? window).scrollTo({ top: 0, behavior: reducedMotion(this) ? 'auto' : 'smooth' });
    // Keyboard users continue from the top, not from a button that is about to hide.
    const target = box ?? document.querySelector<HTMLElement>('main, [role="main"]') ?? document.body;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  }

  override render() {
    return html`<button type="button" part="base" class="pm-button pm-fab pm-back-to-top" data-icon data-variant="soft" data-position=${this.position ?? 'end'} ?data-contained=${!!this.target}
      ?data-hidden=${!this._shown} aria-label=${this.label ?? translate(this, 'Back to top')} @click=${this.#go}>
      <slot>${lineIcon(RISE)}</slot>
    </button>`;
  }
}

defineElement('pm-back-to-top', PmBackToTop);

declare global {
  interface HTMLElementTagNameMap {
    'pm-back-to-top': PmBackToTop;
  }
}
