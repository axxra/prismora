import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import scrollAreaCss from '../styles/scroll-area';

type Edge = 'top' | 'bottom' | 'start' | 'end';

/**
 * The arrow of a side button, pointing to the end; the start one is the same turned round (and both turn for
 * right-to-left text, in the stylesheet). A pointer's help only: the box itself scrolls with the keyboard, and a
 * screen reader reads everything in it, so the buttons are hidden from both.
 */
const ARROW = html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;

export interface PmScrollAreaEvents {
  'pm-scroll-end': void;
}

/**
 * Scroll area: a box that scrolls, with thin themed scrollbars and edges that fade or shade where more is hidden.
 *
 * It is the `.pm-scroll-area` block as an element. The edges follow the scroll position in every browser (the plain
 * class needs scroll-driven animations for its fade): an edge fades, or shows a shadow with `edges="shadow"`, only
 * while content is hidden past it, whether the reader scrolls with a pointer, a wheel or the keyboard. While its
 * content overflows the box can be focused, so the arrow keys, Page Up / Page Down, Home and End scroll it; with a
 * `label` it is a named region. `pm-scroll-end` fires when the reader reaches the end (load the next page there).
 * Set the height with `--pm-scroll-height` (default 20rem).
 *
 * A row that swipes: `orientation="horizontal"` keeps what is inside on one row (a wrapping row of chips, tabs or
 * cards stays one) that the reader swipes or scrolls; `arrows` adds a button at each side while more is hidden past
 * it, which moves the row by most of its width. `when` is a media query for when it is a scroll area at all
 * (`when="(width < 40rem)"`: a row that swipes on a phone and lays out as usual on a wider screen). Without `when`,
 * and with the phone width Prismora's layouts use (`(width < 40rem)`), it is a row before its script runs, so nothing
 * moves when it starts; another query lays the row out once the script has read it.
 * @tag pm-scroll-area
 * @slot - The content that scrolls.
 * @csspart frame - The box around the scrolling part, which holds the edge shadows.
 * @csspart base - The scrolling part.
 * @cssprop --pm-scroll-height - Highest the box grows before it scrolls (default 20rem).
 * @cssprop --pm-scroll-fade - Length of an edge fade (default 1.5rem).
 * @cssprop --pm-scroll-shadow - Depth of an edge shadow (default 0.75rem).
 * @fires pm-scroll-end - The reader scrolled to the end of the content (once each time it is reached).
 * @csspart arrow - The buttons at each side that move a row (with `arrows`).
 * @example <pm-scroll-area label="Activity" style="--pm-scroll-height: 10rem"><p>Ada signed in</p><p>Invoice 1042 paid</p><p>Grace joined the team</p></pm-scroll-area>
 */
export class PmScrollArea extends PmElement<PmScrollAreaEvents> {
  static override componentName = 'scroll-area';
  static override styles = [...PmElement.styles, scrollAreaCss, css`
    :host { display: block; min-inline-size: 0; }
    :host([orientation="horizontal"]), :host([orientation="both"]) { inline-size: 100%; contain: inline-size; }
  `];
  static override properties: PropertyDeclarations = {
    label: {}, orientation: { reflect: true }, edges: { reflect: true }, arrows: { type: Boolean, reflect: true }, when: {},
    _more: { state: true }, _overflows: { state: true }, _on: { state: true },
  };
  /** Accessible name: with one, the box is a named region (landmark) that the reader can find and focus. */
  declare label?: string | undefined;
  /** Which way it scrolls: `vertical` (default), `horizontal` (a row) or `both`. */
  declare orientation: 'vertical' | 'horizontal' | 'both';
  /** What marks an edge with more content past it: `fade` (default), `shadow` or `none`. */
  declare edges: 'fade' | 'shadow' | 'none';
  /** A button at each side of a row while more is hidden past it, which moves the row by most of its width. */
  declare arrows: boolean;
  /** A media query for when it scrolls at all (`(width < 40rem)`); otherwise its content lays out as usual. Always when left out. */
  declare when?: string | undefined;
  declare _more: string;
  declare _overflows: boolean;
  declare _on: boolean;
  #mq?: MediaQueryList | undefined;

  #ro?: ResizeObserver | undefined;
  #mo?: MutationObserver | undefined;
  #atEnd = false;
  #frame = 0;

  constructor() {
    super();
    this.orientation = 'vertical'; this.edges = 'fade'; this.arrows = false; this._more = ''; this._overflows = false; this._on = true;
  }

  get #box() { return this.renderRoot.querySelector<HTMLElement>('.pm-scroll-area'); }

  /** Scroll back to the start (the top, or the start of a row). */
  scrollToStart(smooth = true) { this.#box?.scrollTo({ top: 0, left: 0, behavior: smooth && !reducedMotion(this) ? 'smooth' : 'auto' }); }
  /** Scroll to the end (the bottom, or the end of a row). */
  scrollToEnd(smooth = true) {
    const b = this.#box;
    if (!b) return;
    const rtl = getComputedStyle(b).direction === 'rtl';
    const left = this.orientation === 'vertical' ? 0 : (rtl ? -1 : 1) * b.scrollWidth;
    b.scrollTo({ top: this.orientation === 'horizontal' ? 0 : b.scrollHeight, left, behavior: smooth && !reducedMotion(this) ? 'smooth' : 'auto' });
  }

  override connectedCallback() {
    super.connectedCallback();
    if (typeof ResizeObserver === 'function') this.#ro = new ResizeObserver(() => this.#measure());
    // Content that grows without changing the box's size (a row added at the end) is seen through the slot's nodes.
    if (typeof MutationObserver === 'function') {
      this.#mo = new MutationObserver(() => this.#measure());
      this.#mo.observe(this, { childList: true, subtree: true, characterData: true });
    }
    if (this.hasUpdated) { this.#watch(); this.#observe(); }
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#mo?.disconnect();
    this.#mq?.removeEventListener('change', this.#onMedia);
    cancelAnimationFrame(this.#frame);
  }
  protected override firstUpdated() {
    if (this.when && this.hasAttribute('data-pm-ssr')) this.#watch();
    this.#observe();
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // A media query may need a different set of arrow buttons. Hydrate the existing row
    // before enabling viewport-dependent changes.
    if (changed.has('when') && (this.hasUpdated || !this.hasAttribute('data-pm-ssr'))) this.#watch();
  }
  protected override updated() {
    // Off: the host says so, for its own styles and for a stylesheet that lays the content out as usual.
    this.toggleAttribute('data-off', !this._on);
    this.#measure();
  }

  /** Follows the `when` media query: on while it matches (always without one). */
  #watch() {
    this.#mq?.removeEventListener('change', this.#onMedia);
    this.#mq = this.when ? matchMedia(this.when) : undefined;
    this.#mq?.addEventListener('change', this.#onMedia);
    this._on = this.#mq?.matches ?? true;
  }
  #onMedia = () => { this._on = this.#mq?.matches ?? true; };

  /** Moves a row by most of its width, toward its start (-1) or its end (1). */
  #page(toward: -1 | 1) {
    const b = this.#box;
    if (!b) return;
    const rtl = getComputedStyle(b).direction === 'rtl';
    b.scrollBy({ left: toward * (rtl ? -1 : 1) * b.clientWidth * 0.8, behavior: reducedMotion(this) ? 'auto' : 'smooth' });
  }

  #observe() {
    const b = this.#box;
    if (!b || !this.#ro) return;
    this.#ro.observe(b);
    for (const el of this.children) this.#ro.observe(el);
    this.#measure();
  }

  /** Which edges have content past them, in logical terms (scrollLeft runs negative in a right-to-left box). */
  #measure = () => {
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(() => {
      const b = this.#box;
      if (!b) return;
      if (!this._on) { this._more = ''; this._overflows = false; return; }
      const slack = 1;
      const x = Math.abs(b.scrollLeft);
      const more: Edge[] = [];
      const block = this.orientation !== 'horizontal';
      const inline = this.orientation !== 'vertical';
      if (block && b.scrollTop > slack) more.push('top');
      if (block && b.scrollHeight - b.clientHeight - b.scrollTop > slack) more.push('bottom');
      if (inline && x > slack) more.push('start');
      if (inline && b.scrollWidth - b.clientWidth - x > slack) more.push('end');
      const text = more.join(' ');
      if (text !== this._more) this._more = text;
      const overflows = (block && b.scrollHeight - b.clientHeight > slack) || (inline && b.scrollWidth - b.clientWidth > slack);
      if (overflows !== this._overflows) this._overflows = overflows;
      // The end is reached: once, until the reader moves away from it again (or more content arrives).
      const atEnd = overflows && !more.includes(this.orientation === 'horizontal' ? 'end' : 'bottom');
      if (atEnd && !this.#atEnd) this.emit('pm-scroll-end', undefined, { cancelable: false });
      this.#atEnd = atEnd;
    });
  };

  override render() {
    const more = this.edges === 'none' ? '' : this._more;
    // Focusable only while there is something to scroll: an extra tab stop that does nothing helps no one.
    const row = this.arrows && this.orientation !== 'vertical';
    return html`<div class="pm-scroll-frame" part="frame" data-more=${this.edges === 'shadow' ? more : nothing}>
      <div class="pm-scroll-area" part="base" data-orientation=${this.orientation === 'both' ? nothing : this.orientation} ?data-off=${!this._on}
        data-edges=${this.edges} data-more=${this.edges === 'fade' ? more : nothing}
        tabindex=${this._on && this._overflows ? '0' : nothing} role=${this.label ? 'region' : nothing} aria-label=${this.label ?? nothing}
        @scroll=${this.#measure}><slot @slotchange=${() => this.#observe()}></slot></div>
      ${this.edges === 'shadow' ? (['top', 'bottom', 'start', 'end'] as const).map((side) => html`<span class="pm-scroll-edge" data-side=${side} aria-hidden="true"></span>`) : nothing}
      ${row ? (['start', 'end'] as const).map((side) => html`<button type="button" class="pm-scroll-arrow" part="arrow" data-side=${side}
        ?hidden=${!this._on} ?data-shown=${this._on && this._more.split(' ').includes(side)} tabindex="-1" aria-hidden="true"
        @click=${() => this.#page(side === 'start' ? -1 : 1)}>${ARROW}</button>`) : nothing}
    </div>`;
  }
}

defineElement('pm-scroll-area', PmScrollArea);

declare global {
  interface HTMLElementTagNameMap {
    'pm-scroll-area': PmScrollArea;
  }
}
