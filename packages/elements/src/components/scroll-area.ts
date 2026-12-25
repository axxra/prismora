import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { reducedMotion } from '../reduced-motion';
import { lineIcon } from '../named-icon';
import { AFTER, BEFORE } from '../shapes';
import scrollAreaCss from '../styles/scroll-area';

type Edge = 'top' | 'bottom' | 'start' | 'end';

/** What says that more is on its way, or that it failed, is no content that was added. */
const NEWS = 'pm-spinner, pm-skeleton, pm-alert, [role="status"], [role="alert"]';
/** How many elements of content are in it. A box with nothing in it but news is news, and an area inside is one element: it tells of its own end. */
const count = (parent: Element): number => {
  let all = 0;
  // By neighbour: some browsers take three times as long to go through `children`.
  for (let el = parent.firstElementChild; el; el = el.nextElementSibling) {
    if (el.matches(NEWS)) continue;
    const area = el.localName === 'pm-scroll-area';
    const inside = area ? 0 : count(el);
    if (area || inside || !el.firstElementChild || Array.from(el.childNodes).some((node) => node instanceof Text && node.data.trim())) all += 1 + inside;
  }
  return all;
};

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
 * `label` it is a named region. `pm-scroll-end` fires when the end is in view (load the next page there).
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
 * @fires pm-scroll-end - The end of the content is in view: once each time that the reader scrolls there, at the start when all of it fits, and again when there is more content than before and the end is still in view. Content that is replaced, or taken out and put back, is not more, and a cleared list that is filled again is told of only once it has more than it had. An area that was empty or hidden starts anew. A spinner, a skeleton, an alert, what has the role `status` or `alert`, and a box with nothing else in it do not count.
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
  /** How much content there is, and whether that has to be counted again. */
  #count = 0;
  #stale = true;
  /** How much there was when the end was told of last. Only more than that is told of while the end stays in view. */
  #told = 0;

  constructor() {
    super();
    this.orientation = 'vertical'; this.edges = 'fade'; this.arrows = false; this._more = ''; this._overflows = false; this._on = true;
  }

  get #box() { return this.renderRoot?.querySelector<HTMLElement>('.pm-scroll-area'); }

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
      this.#mo = new MutationObserver(() => { this.#stale = true; this.#measure(); });
      this.#mo.observe(this, { childList: true, subtree: true, characterData: true });
    }
    this.#stale = true;
    if (this.hasUpdated) { this.#watch(); this.#observe(); }
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#mo?.disconnect();
    this.#mq?.removeEventListener('change', this.#onMedia);
  }
  protected override firstUpdated() {
    this.#observe();
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('when') && !this.blind) this.#watch();
  }
  protected override updated() {
    // The host says which, for its own styles and for a stylesheet that lays the content out as a row or as usual.
    this.toggleAttribute('data-off', !this._on);
    this.toggleAttribute('data-on', this._on);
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

  #measure = () => beforePaint(this, this.#look);
  /** Which edges have content past them, in logical terms (scrollLeft runs negative in a right-to-left box). */
  #look = () => {
    const b = this.#box;
    if (!b) return;
    if (!this._on) return () => { this._more = ''; this._overflows = false; };
    const slack = 1;
    const x = Math.abs(b.scrollLeft);
    const more: Edge[] = [];
    const block = this.orientation !== 'horizontal';
    const inline = this.orientation !== 'vertical';
    if (block && b.scrollTop > slack) more.push('top');
    if (block && b.scrollHeight - b.clientHeight - b.scrollTop > slack) more.push('bottom');
    if (inline && x > slack) more.push('start');
    if (inline && b.scrollWidth - b.clientWidth - x > slack) more.push('end');
    const overflows = (block && b.scrollHeight - b.clientHeight > slack) || (inline && b.scrollWidth - b.clientWidth > slack);
    const shown = b.clientHeight > 0 && (overflows || this.childElementCount > 0);
    // Content that fits has its end in view from the start.
    const atEnd = shown && !more.includes(this.orientation === 'horizontal' ? 'end' : 'bottom');
    if (atEnd && this.#stale) { this.#count = count(this); this.#stale = false; }
    return () => {
      this._more = more.join(' ');
      this._overflows = overflows;
      // The end is reached: once, until the reader moves away from it, or there is more content than there ever was
      // since and it is still in view. What was hidden and comes back, or is drawn again, is never more: an app that
      // takes something out while it loads is not asked for ever.
      const tell = atEnd && (!this.#atEnd || this.#count > this.#told);
      this.#atEnd = atEnd;
      if (!tell) return;
      this.#told = this.#count;
      this.emit('pm-scroll-end');
    };
  };

  override render() {
    const more = this.edges === 'none' ? '' : this._more;
    // Focusable only while there is something to scroll: an extra tab stop that does nothing helps no one.
    // The buttons are a pointer's help: the box scrolls with the keyboard and is read whole, so they are hidden from both.
    const row = this.arrows && this.orientation !== 'vertical';
    return html`<div class="pm-scroll-frame" part="frame" data-more=${this.edges === 'shadow' ? more : nothing}>
      <div class="pm-scroll-area" part="base" data-orientation=${this.orientation === 'both' ? nothing : this.orientation} ?data-off=${!this._on}
        data-edges=${this.edges} data-more=${this.edges === 'fade' ? more : nothing}
        tabindex=${this._on && this._overflows ? '0' : nothing} role=${this.label ? 'region' : nothing} aria-label=${this.label ?? nothing}
        @scroll=${this.#measure}><slot @slotchange=${() => this.#observe()}></slot></div>
      ${this.edges === 'shadow' ? (['top', 'bottom', 'start', 'end'] as const).map((side) => html`<span class="pm-scroll-edge" data-side=${side} aria-hidden="true"></span>`) : nothing}
      ${row ? (['start', 'end'] as const).map((side) => html`<button type="button" class="pm-scroll-arrow" part="arrow" data-side=${side}
        ?hidden=${!this._on} ?data-shown=${this._on && this._more.split(' ').includes(side)} tabindex="-1" aria-hidden="true"
        @click=${() => this.#page(side === 'start' ? -1 : 1)}>${lineIcon(side === 'start' ? BEFORE : AFTER)}</button>`) : nothing}
    </div>`;
  }
}

// In the page too: how a row lays its content out is a rule for the page's elements, which the element's own sheet does not reach.
defineElement('pm-scroll-area', PmScrollArea, [], [scrollAreaCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-scroll-area': PmScrollArea;
  }
}
