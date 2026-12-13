import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import marqueeCss from '../styles/marquee';

/**
 * Marquee: a row of items that scrolls by without end, for customer logos, testimonials or a ticker.
 *
 * Put the items in it. To loop without a gap the element adds copies of them after your own (marked
 * `data-pm-copy`, hidden from assistive technology and from the keyboard); your items are not moved or changed.
 * It pauses while the pointer is over it or focus is inside it, and a "Pause" button appears on keyboard focus.
 * With reduced motion (the system setting, or `motion="none"` / `"reduced"`) it does not move: the items become a
 * row the reader scrolls. A sideways marquee is as wide as its container (its items never widen a grid or flex
 * parent); `vertical` needs a height: set `--pm-marquee-size`.
 * @tag pm-marquee
 * @slot - The items (logos, cards, text).
 * @csspart base - The clipping container.
 * @csspart track - One run of the items.
 * @cssprop --pm-marquee-gap - Space between items.
 * @cssprop --pm-marquee-size - Height of a vertical marquee.
 * @cssprop --pm-marquee-fade - Width of the faded edges with `fade` (default 10%).
 * @example <pm-marquee label="Customers" fade><span>Acme</span><span>Globex</span><span>Initech</span><span>Umbrella</span></pm-marquee>
 */
export class PmMarquee extends PmElement {
  static override componentName = 'marquee';
  static override styles = [...PmElement.styles, marqueeCss, css`:host { display: block; min-inline-size: 0; max-inline-size: 100%; } :host(:not([vertical])) { inline-size: 100%; contain: inline-size; }`];
  static override properties: PropertyDeclarations = {
    label: {}, speed: { type: Number }, vertical: { type: Boolean, reflect: true }, reverse: { type: Boolean, reflect: true },
    pause: { reflect: true }, paused: { type: Boolean, reflect: true }, fade: { type: Boolean, reflect: true },
    pauseLabel: { attribute: 'pause-label' }, playLabel: { attribute: 'play-label' },
    _shift: { state: true }, _calm: { state: true },
  };
  /** Accessible name of the group, e.g. "Customers". */
  declare label?: string | undefined;
  /** Speed in pixels per second (default 40). */
  declare speed: number;
  /** Scroll upwards instead of sideways. */
  declare vertical: boolean;
  /** Scroll the other way. */
  declare reverse: boolean;
  /** `hover` (default) pauses under the pointer and while focus is inside; `never` keeps moving. */
  declare pause?: 'hover' | 'never' | undefined;
  /** Stopped. Set it, or call `stop()` and `play()`. */
  declare paused: boolean;
  /** Fade the two edges out. */
  declare fade: boolean;
  /** Text of the pause button (default "Pause"). */
  declare pauseLabel?: string | undefined;
  /** Text of the button while paused (default "Play"). */
  declare playLabel?: string | undefined;
  declare _shift: number;
  declare _calm: boolean;

  #ro?: ResizeObserver | undefined;
  #mq?: MediaQueryList | undefined;
  #onMotion = () => { this._calm = !!this.#mq?.matches; this.#measure(true); };
  #busy = false;

  constructor() {
    super();
    this.speed = 40; this.vertical = false; this.reverse = false; this.paused = false; this.fade = false; this._shift = 0; this._calm = false;
  }

  /** Stop the movement. */
  stop() { this.paused = true; }
  /** Start it again. */
  play() { this.paused = false; }
  /** Copy the items again. Call it after changing something inside an item; added and removed items are seen without it. */
  refresh() { this.#measure(true); }

  override connectedCallback() {
    super.connectedCallback();
    if (typeof matchMedia === 'function') {
      this.#mq = matchMedia('(prefers-reduced-motion: reduce)');
      this._calm = this.#mq.matches;
      this.#mq.addEventListener('change', this.#onMotion);
    }
    if (typeof ResizeObserver === 'function') {
      this.#ro = new ResizeObserver(() => this.#measure());
      this.#ro.observe(this);
    }
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#mq?.removeEventListener('change', this.#onMotion);
  }
  protected override firstUpdated() {
    const track = this.renderRoot.querySelector('.pm-marquee-track');
    if (track) this.#ro?.observe(track);
    this.#measure();
  }
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('vertical')) this.#measure();
  }

  /** No movement: asked for by the page (`motion`, here or further up) or by the reader's system setting (`_calm` redraws when that changes). */
  get #still() { return reducedMotion(this); }
  #items() { return [...this.children].filter((c) => !c.hasAttribute('data-pm-copy') && !c.hasAttribute('slot')); }

  /** Width of one run, and as many copies as it takes to fill the box plus one run. */
  #measure(rebuild = false) {
    if (this.#busy) return;
    const track = this.renderRoot.querySelector<HTMLElement>('.pm-marquee-track');
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-marquee-view');
    if (!track || !box) return;
    const size = this.vertical ? track.offsetHeight : track.offsetWidth;
    const room = this.vertical ? box.clientHeight : box.clientWidth;
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    const items = this.#items();
    const runs = size > 0 && items.length && !this.#still ? Math.min(12, Math.ceil(room / (size + gap))) : 0;
    const copies = this.querySelectorAll(':scope > [data-pm-copy]');
    if (rebuild || copies.length !== runs * items.length) {
      this.#busy = true;
      for (const c of copies) c.remove();
      for (let r = 0; r < runs; r++) {
        for (const item of items) {
          const copy = item.cloneNode(true) as HTMLElement;
          copy.setAttribute('data-pm-copy', '');
          copy.setAttribute('aria-hidden', 'true');
          copy.setAttribute('slot', 'copy');
          copy.inert = true;
          copy.removeAttribute('id');
          for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
          this.append(copy);
        }
      }
      queueMicrotask(() => { this.#busy = false; });
    }
    this._shift = size + gap;
  }

  override render() {
    const run = this._shift > 0 && !this.#still;
    const time = run ? this._shift / Math.max(1, this.speed) : 0;
    // Standing still it is a row the reader scrolls: focusable, so the arrow keys can scroll it.
    return html`<div class="pm-marquee-view" part="base" role="group" aria-label=${this.label ?? nothing} tabindex=${this.#still ? '0' : nothing}
      ?data-vertical=${this.vertical} ?data-reverse=${this.reverse} ?data-fade=${this.fade} ?data-paused=${this.paused} ?data-run=${run} ?data-still=${this.#still}
      data-pause=${this.pause ?? 'hover'} style=${`--_shift:${this._shift}px;--_time:${time}s`}>
      <button type="button" class="pm-marquee-toggle" aria-pressed=${this.paused ? 'true' : 'false'} @click=${() => { this.paused = !this.paused; }}>${this.paused ? (this.playLabel ?? 'Play') : (this.pauseLabel ?? 'Pause')}</button>
      <div class="pm-marquee-inner">
        <div class="pm-marquee-track" part="track"><slot @slotchange=${() => this.#measure(true)}></slot></div>
        <div class="pm-marquee-track" part="track" data-copy aria-hidden="true"><slot name="copy"></slot></div>
      </div>
    </div>`;
  }
}

defineElement('pm-marquee', PmMarquee);

declare global {
  interface HTMLElementTagNameMap {
    'pm-marquee': PmMarquee;
  }
}
