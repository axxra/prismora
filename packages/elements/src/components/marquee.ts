import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { watchMotion } from '../reduced-motion';
import { writesChildren } from '../own-children';
import marqueeCss from '../styles/marquee';

/** What an app gave an element as properties, for its copy: a clone has the attributes alone. */
function give(from: Element, to: Element | undefined): void {
  if (!(from instanceof PmElement) || !to) return;
  const given: typeof PmElement.elementProperties = Reflect.get(from.constructor, 'elementProperties');
  for (const [key, { state }] of given) {
    const value: unknown = Reflect.get(from, key);
    if (!state && value !== Reflect.get(to, key)) Reflect.set(to, key, value);
  }
}

/**
 * Marquee: a row of items that scrolls by without end, for customer logos, testimonials or a ticker.
 *
 * Put the items in it. To loop without a gap the element adds copies of them after your own (marked
 * `data-pm-copy`, hidden from assistive technology and from the keyboard); your items are not moved or changed.
 * Links and buttons work wherever they are pressed: your own items stand in for the copy the pointer is on.
 * It waits offscreen and in hidden tabs. By default it also pauses on hover and while focus is inside.
 * A "Pause" button appears on keyboard focus.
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
  static override styles = [...PmElement.styles, marqueeCss, css`:host { display: block; min-inline-size: 0; max-inline-size: 100%; } :host(:not([vertical])) { inline-size: 100%; contain: inline-size; } .pm-marquee-inner { -webkit-tap-highlight-color: transparent; }`];
  static override properties: PropertyDeclarations = {
    label: {}, speed: { type: Number }, vertical: { type: Boolean, reflect: true }, reverse: { type: Boolean, reflect: true },
    pause: { reflect: true }, paused: { type: Boolean, reflect: true }, fade: { type: Boolean, reflect: true },
    pauseLabel: { attribute: 'pause-label' }, playLabel: { attribute: 'play-label' },
    _shift: { state: true }, _calm: { state: true }, _runs: { state: true },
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
  /** How many copies of the row there are. */
  declare _runs: number;

  #ro?: ResizeObserver | undefined;
  #unwatch?: () => void;
  #visible = false;
  /** The items changed: they are copied again, also when there are as many as before. */
  #stale = false;
  /** How many copies come before the page's own items. */
  #at = 0;

  constructor() {
    super();
    this.speed = 40; this.vertical = false; this.reverse = false; this.paused = false; this.fade = false; this._shift = 0; this._calm = false; this._runs = 0;
  }

  /** Stop the movement. */
  stop() { this.paused = true; }
  /** Start it again. */
  play() { this.paused = false; }
  /** Copy the items again. Call it after changing something inside an item; added and removed items are seen without it. */
  refresh() { this.#stale = true; this.#look()?.(); }

  override connectedCallback() {
    super.connectedCallback();
    this.#unwatch = watchMotion(this, (visible, still) => {
      this._calm = still;
      this.#visible = visible;
      this.requestUpdate();
    });
    if (typeof ResizeObserver === 'function') {
      this.#ro = new ResizeObserver(() => this.#look()?.());
      this.#ro.observe(this);
    }
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#unwatch?.();
  }
  protected override firstUpdated() {
    const track = this.renderRoot.querySelector('.pm-marquee-track');
    if (track) this.#ro?.observe(track);
  }
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('vertical') || changed.has('_calm')) beforePaint(this, this.#look);
  }

  #items() { return [...this.children].filter((c) => !c.hasAttribute('data-pm-copy') && !c.hasAttribute('slot')); }

  /** Width of one run, and as many copies as it takes to fill the box plus one run. */
  #look = () => {
    const track = this.renderRoot?.querySelector<HTMLElement>('.pm-marquee-track');
    const box = this.renderRoot?.querySelector<HTMLElement>('.pm-marquee-view');
    if (!track || !box) return;
    const size = this.vertical ? track.offsetHeight : track.offsetWidth;
    const room = this.vertical ? box.clientHeight : box.clientWidth;
    const gap = Number.parseFloat(getComputedStyle(track).columnGap) || 0;
    const items = this.#items();
    const runs = size > 0 && items.length && !this._calm ? Math.min(12, Math.ceil(room / (size + gap))) : 0;
    return () => {
      this.#copy(items, runs);
      this._shift = size + gap;
      this._runs = runs;
    };
  };
  #copy(items: Element[], runs: number) {
    const copies = this.querySelectorAll(':scope > [data-pm-copy]');
    if (!this.#stale && copies.length === runs * items.length) return;
    this.#stale = false;
    for (const c of copies) c.remove();
    for (let r = 0; r < runs; r++) {
      for (const item of items) {
        const copy = item.cloneNode(true);
        if (!(copy instanceof Element)) continue;
        const twins = [copy, ...copy.querySelectorAll('*')];
        [item, ...item.querySelectorAll('*')].forEach((el, i) => give(el, twins[i]));
        copy.setAttribute('data-pm-copy', '');
        copy.setAttribute('aria-hidden', 'true');
        copy.setAttribute('slot', `copy-${r + 1}`);
        copy.toggleAttribute('inert', true);
        copy.removeAttribute('id');
        for (const el of copy.querySelectorAll('[id]')) el.removeAttribute('id');
        this.append(copy);
      }
    }
  }

  /**
   * The page's own items change places with the copy under the pointer. All rows look alike, so nothing is seen, and
   * what is hovered, clicked or opened in a new tab is the real thing, with its listeners.
   */
  #swap(e: Event) {
    const row = e.target;
    const own = this.renderRoot.querySelector<HTMLElement>('.pm-marquee-track');
    if (!own || !(row instanceof HTMLElement) || row === own || row.parentNode !== own.parentNode) return;
    const copy = Number(row.dataset['copy']);
    this.#at = copy > this.#at ? copy : copy - 1;
    own.style.order = String(2 * this.#at + 1);
  }
  /** A finger is not there before it presses: its tap goes to the item that has just taken the copy's place. */
  #over = (e: PointerEvent) => { if (e.pointerType !== 'touch') this.#swap(e); };
  #click = (e: MouseEvent) => {
    const own = this.#items();
    if (own.some((item) => e.composedPath().includes(item))) return;
    this.#swap(e);
    const hit = (tree: Node | null | undefined) => (tree instanceof Document || tree instanceof ShadowRoot ? tree.elementFromPoint(e.clientX, e.clientY) : null);
    let at = hit(this.getRootNode());
    if (!at || !own.some((item) => item.contains(at))) return;
    // The control of an element is in its shadow tree.
    for (let inner = hit(at.shadowRoot); inner && inner !== at; inner = hit(at.shadowRoot)) at = inner;
    e.stopPropagation();
    at.dispatchEvent(new MouseEvent('click', e));
  };

  override render() {
    const run = this._shift > 0 && !this._calm;
    const time = run ? this._shift / Math.max(1, this.speed) : 0;
    // Standing still it is a row the reader scrolls: focusable, so the arrow keys can scroll it.
    return html`<div class="pm-marquee-view" part="base" role="group" aria-label=${this.label ?? nothing} tabindex=${this._calm ? '0' : nothing}
      ?data-vertical=${this.vertical} ?data-reverse=${this.reverse} ?data-fade=${this.fade} ?data-paused=${this.paused || !this.#visible} ?data-run=${run} ?data-still=${this._calm}
      data-pause=${this.pause ?? 'hover'} style=${`--_shift:${this._shift}px;--_time:${time}s`}>
      <button type="button" class="pm-marquee-toggle" aria-pressed=${this.paused ? 'true' : 'false'} @click=${() => { this.paused = !this.paused; }}>${this.paused ? (this.playLabel ?? translate(this, 'Play')) : (this.pauseLabel ?? translate(this, 'Pause'))}</button>
      <div class="pm-marquee-inner" @pointerover=${this.#over} @click=${this.#click}>
        <div class="pm-marquee-track" part="track"><slot @slotchange=${() => { this.#stale = true; beforePaint(this, this.#look); }}></slot></div>
        ${Array.from({ length: this._runs }, (_, i) => html`<div class="pm-marquee-track" part="track" data-copy=${i + 1} aria-hidden="true" style="order: ${2 * i + 2}"><slot name="copy-${i + 1}"></slot></div>`)}
      </div>
    </div>`;
  }
}

writesChildren(PmMarquee);
defineElement('pm-marquee', PmMarquee);

declare global {
  interface HTMLElementTagNameMap {
    'pm-marquee': PmMarquee;
  }
}
