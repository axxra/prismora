import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import scrollAreaCss from '../styles/scroll-area';

type Edge = 'top' | 'bottom' | 'start' | 'end';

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
 * @tag pm-scroll-area
 * @slot - The content that scrolls.
 * @csspart frame - The box around the scrolling part, which holds the edge shadows.
 * @csspart base - The scrolling part.
 * @cssprop --pm-scroll-height - Highest the box grows before it scrolls (default 20rem).
 * @cssprop --pm-scroll-fade - Length of an edge fade (default 1.5rem).
 * @cssprop --pm-scroll-shadow - Depth of an edge shadow (default 0.75rem).
 * @fires pm-scroll-end - The reader scrolled to the end of the content (once each time it is reached).
 * @example <pm-scroll-area label="Activity" style="--pm-scroll-height: 10rem"><p>Ada signed in</p><p>Invoice 1042 paid</p><p>Grace joined the team</p></pm-scroll-area>
 */
export class PmScrollArea extends PmElement<PmScrollAreaEvents> {
  static override componentName = 'scroll-area';
  static override styles = [...PmElement.styles, scrollAreaCss, css`
    :host { display: block; min-inline-size: 0; }
    :host([orientation="horizontal"]), :host([orientation="both"]) { inline-size: 100%; contain: inline-size; }
  `];
  static override properties: PropertyDeclarations = {
    label: {}, orientation: { reflect: true }, edges: { reflect: true },
    _more: { state: true }, _overflows: { state: true },
  };
  /** Accessible name: with one, the box is a named region (landmark) that the reader can find and focus. */
  declare label?: string | undefined;
  /** Which way it scrolls: `vertical` (default), `horizontal` (a row) or `both`. */
  declare orientation: 'vertical' | 'horizontal' | 'both';
  /** What marks an edge with more content past it: `fade` (default), `shadow` or `none`. */
  declare edges: 'fade' | 'shadow' | 'none';
  declare _more: string;
  declare _overflows: boolean;

  #ro?: ResizeObserver | undefined;
  #mo?: MutationObserver | undefined;
  #atEnd = false;
  #frame = 0;

  constructor() {
    super();
    this.orientation = 'vertical'; this.edges = 'fade'; this._more = ''; this._overflows = false;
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
    if (this.hasUpdated) this.#observe();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#mo?.disconnect();
    cancelAnimationFrame(this.#frame);
  }
  protected override firstUpdated() { this.#observe(); }
  protected override updated() { this.#measure(); }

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
    return html`<div class="pm-scroll-frame" part="frame" data-more=${this.edges === 'shadow' ? more : nothing}>
      <div class="pm-scroll-area" part="base" data-orientation=${this.orientation === 'both' ? nothing : this.orientation}
        data-edges=${this.edges} data-more=${this.edges === 'fade' ? more : nothing}
        tabindex=${this._overflows ? '0' : nothing} role=${this.label ? 'region' : nothing} aria-label=${this.label ?? nothing}
        @scroll=${this.#measure}><slot @slotchange=${() => this.#observe()}></slot></div>
      ${this.edges === 'shadow' ? (['top', 'bottom', 'start', 'end'] as const).map((side) => html`<span class="pm-scroll-edge" data-side=${side} aria-hidden="true"></span>`) : nothing}
    </div>`;
  }
}

defineElement('pm-scroll-area', PmScrollArea);

declare global {
  interface HTMLElementTagNameMap {
    'pm-scroll-area': PmScrollArea;
  }
}
