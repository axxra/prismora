import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { reducedMotion, watchMotion } from '../reduced-motion';
import carouselCss from '../styles/carousel';
import { lineIcon, solidIcon } from '../named-icon';
import { AFTER, BEFORE } from '../shapes';
import { cssValue } from '../css-value';

const PAUSE = 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z';
const PLAY = 'M8 5.5v13l10.5-6.5z';

const SLOT = 'pm-slide-';
/** Where a slide begins in the track. */
const leftOf = (slide: Element | undefined) => (slide instanceof HTMLElement ? slide.offsetLeft : 0);
/** The slot of slide `i`: one each, so that the group around it is the carousel's and the slide itself stays as it is. */
const slotOf = (i: number) => `${SLOT}${i + 1}`;

export interface PmCarouselEvents { 'pm-change': { index: number }; 'pm-toggle': { paused: boolean } }

/**
 * Carousel built on native scroll-snap (swipe, trackpad and keyboard scrolling just work).
 *
 * Optional autoplay (`autoplay="5000"`) moves on every so many milliseconds. It waits while the pointer is over the
 * carousel, while it is off screen and while the tab is hidden; it stops for good once keyboard focus moves into it
 * (until Play is pressed); and it is off with reduced motion. The Play / Pause button (WCAG 2.2.2) shows whenever
 * autoplay can run; `paused`, `play()` and `stop()` drive it from code.
 *
 * Every child is a slide and stays what it is: a picture is read with its `alt`, a link is a link. The carousel puts a
 * group around it that says "2 of 5", or the slide's own `aria-label`.
 * @tag pm-carousel
 * @slot - Slides (any elements).
 * @fires pm-change - Active slide changed.
 * @fires pm-toggle - Autoplay was paused or resumed (`paused`).
 * @csspart track - The row of slides, which scrolls.
 * @csspart bar - The row under the slides, with the dots and the pause button.
 * @csspart dots - The dots, one for each page.
 * @csspart prev - The button to the slide before.
 * @csspart next - The button to the next slide.
 * @csspart pause - The button that stops and starts the slides that move by themselves.
 * @example <pm-carousel label="Featured" per-view="1"><img src="a.jpg" alt="…"><img src="b.jpg" alt="…"></pm-carousel>
 */
export class PmCarousel extends PmElement<PmCarouselEvents> {
  static override componentName = 'carousel';
  static override styles = [...PmElement.styles, carouselCss, css`
    :host { display: block; }
    .pm-carousel-track ::slotted(*) { scroll-snap-align: start; min-inline-size: 0; pointer-events: auto; }
    .pm-carousel-track { position: relative; }
    .pm-carousel-slide { display: contents; }
  `];
  static override properties: PropertyDeclarations = { prevLabel: { attribute: 'prev-label' }, nextLabel: { attribute: 'next-label' },
    label: {}, perView: { type: Number, attribute: 'per-view' }, gap: {}, loop: { type: Boolean }, autoplay: { type: Number },
    hideControls: { type: Boolean, attribute: 'hide-controls' }, hideDots: { type: Boolean, attribute: 'hide-dots' },
    paused: { type: Boolean, reflect: true }, pauseLabel: { attribute: 'pause-label' }, playLabel: { attribute: 'play-label' },
    _index: { state: true }, _names: { state: true }, _still: { state: true }, _shown: { state: true },
  };
  declare label: string;
  /** Name of the previous button (default "Previous slide"), for another language. */
  declare prevLabel?: string | undefined;
  /** Name of the next button (default "Next slide"). */
  declare nextLabel?: string | undefined;
  /**
   * Slides visible at once. Not set: the page's `--pm-carousel-per-view` (1 when it sets none), so a stylesheet can
   * show more on a wider screen (`@media (width >= 48rem) { pm-carousel { --pm-carousel-per-view: 3 } }`).
   */
  declare perView?: number | undefined;
  /** CSS gap between slides. */
  declare gap?: string | undefined;
  /** Wrap around at the ends. */
  declare loop: boolean;
  /** Autoplay interval in ms (0 = off; at least 1500). */
  declare autoplay: number;
  /** Autoplay is stopped (by the Play / Pause button, keyboard focus, or code). */
  declare paused: boolean;
  /** Name of the button while slides play (default "Pause slides"). */
  declare pauseLabel?: string | undefined;
  /** Name of the button while paused (default "Play slides"). */
  declare playLabel?: string | undefined;
  /** Hide the previous/next buttons. */
  declare hideControls: boolean;
  /** Hide the slide position dots. */
  declare hideDots: boolean;
  declare _index: number;
  /** What each slide is called, in order. */
  declare _names: string[];
  /** Reduced motion: autoplay does not run, so there is nothing to pause. */
  declare _still: boolean;
  declare _shown: number;
  #timer?: ReturnType<typeof setInterval> | undefined;
  #hovered = false;
  #visible = false;
  #unwatch?: () => void;
  #ro?: ResizeObserver | undefined;
  #children?: MutationObserver;

  constructor() {
    super();
    this.label = 'Carousel';
    this.loop = false;
    this.autoplay = 0;
    this.hideControls = false;
    this.hideDots = false;
    this._index = 0;
    this._names = [];
    this.paused = false;
    this._still = false;
    this._shown = 1;
    this.addEventListener('pointerenter', () => { this.#hovered = true; });
    this.addEventListener('pointerleave', () => { this.#hovered = false; });
  }

  // Keyboard focus inside stops rotation until Play is pressed (APG carousel); a click does not. Listened for inside
  // the shadow tree: a move between two of its own elements never reaches a listener on the host.
  #onFocusIn = (e: FocusEvent) => {
    this.requestUpdate();
    const target = e.composedPath()[0];
    if (!this.#auto || this.paused || !(target instanceof Element) || target.classList.contains('pm-carousel-pause')) return;
    if (target.matches(':focus-visible') || this.ownerDocument.documentElement.getAttribute('data-pm-input') === 'keyboard') this.stop();
  };

  /** Resume autoplay. */
  play() { this.#setPaused(false); }
  /** Stop autoplay. */
  stop() { this.#setPaused(true); }
  #setPaused(v: boolean) {
    if (v === this.paused) return;
    this.paused = v;
    this.emit('pm-toggle', { paused: v });
  }
  get #auto() { return this.autoplay > 0 && !this._still; }

  get #track() { return this.renderRoot.querySelector<HTMLElement>('.pm-carousel-track'); }
  #slides() { return [...this.children]; }
  get #pages() { return Math.max(1, this._names.length - Math.max(1, Math.floor(this.perView ?? this._shown)) + 1); }
  /** How many slides the page's stylesheet shows at once, read again when the carousel's width changes (a media query). */
  #readShown = () => {
    const n = Number.parseFloat(getComputedStyle(this).getPropertyValue('--pm-carousel-per-view'));
    const shown = Number.isFinite(n) && n > 0 ? n : 1;
    // On the next frame: a change of layout inside a resize callback would be one the observer cannot deliver.
    if (shown !== this._shown) requestAnimationFrame(() => { this._shown = shown; });
  };

  override connectedCallback() {
    super.connectedCallback();
    this.#unwatch = watchMotion(this, (visible, still) => {
      this.#visible = visible;
      this._still = still;
      this.#schedule();
    });
    this.#ro = new ResizeObserver(this.#readShown);
    this.#ro.observe(this);
    // Moved in the page, a row is at its start again, and says nothing of it. Until it is back, no place it is at counts.
    if (this.hasUpdated) { this.#target = this._index; beforePaint(this, this.#back); }
  }
  #back = () => {
    const left = this.#leftOf(this._index);
    return () => { this.#track?.scrollTo({ left, behavior: 'instant' }); this.#target = undefined; };
  };
  override disconnectedCallback() {
    super.disconnectedCallback(); clearInterval(this.#timer); clearTimeout(this.#release);
    this.#target = undefined;
    this.#ro?.disconnect();
    this.#unwatch?.();
  }

  override render() {
    const pages = this.#pages;
    const canPrev = this.loop || this._index > 0;
    const canNext = this.loop || this._index < pages - 1;
    // Only what the element was given: a value the page's stylesheet sets otherwise still applies.
    const style = `${this.perView ? `--pm-carousel-per-view: ${this.perView};` : ''}${this.gap ? ` --pm-carousel-gap: ${cssValue(this.gap)};` : ''}`;
    return html`<section class="pm-carousel" part="base" aria-roledescription=${translate(this, 'carousel')} aria-label=${defaultMessage(this, 'label', this.label, 'Carousel')} style=${style}
        @focusin=${this.#onFocusIn} @keydown=${this.#onKey}>
      ${this.hideControls ? nothing : html`
        <button type="button" class="pm-carousel-nav" data-dir="prev" part="prev" aria-label=${this.prevLabel ?? translate(this, 'Previous slide')} ?disabled=${!canPrev} @click=${() => this.prev()}>${lineIcon(BEFORE)}</button>
        <button type="button" class="pm-carousel-nav" data-dir="next" part="next" aria-label=${this.nextLabel ?? translate(this, 'Next slide')} ?disabled=${!canNext} @click=${() => this.next()}>${lineIcon(AFTER)}</button>`}
      <span class="pm-visually-hidden" aria-live="polite">${this.#moved && (this.paused || !this.#auto) ? translate(this, 'Slide {n} of {total}', { n: this._index + 1, total: pages }) : nothing}</span>
      <div class="pm-carousel-track" part="track" tabindex="0" @scrollend=${this.#onScroll} @scroll=${this.#onScrollThrottled}>
        ${this._names.map((name, i) => html`<div class="pm-carousel-slide" role="group" aria-roledescription=${translate(this, 'slide')} aria-label=${name}><slot name=${slotOf(i)}></slot></div>`)}<slot></slot>
      </div>
      ${(this.hideDots || pages < 2) && !this.#auto ? nothing : html`<div class="pm-carousel-bar" part="bar">
        <!-- Below the slides, not over them: never under an arrow, and never covering what a slide shows. -->
        ${this.#auto ? html`<button type="button" class="pm-carousel-pause" part="pause"
          aria-label=${this.paused ? (this.playLabel ?? translate(this, 'Play slides')) : (this.pauseLabel ?? translate(this, 'Pause slides'))}
          @click=${() => (this.paused ? this.play() : this.stop())}>${solidIcon(this.paused ? PLAY : PAUSE)}</button>` : nothing}
        ${this.hideDots || pages < 2 ? nothing : html`<div class="pm-carousel-dots" part="dots" role="group" aria-label=${translate(this, 'Choose slide')}>
          ${Array.from({ length: pages }, (_, i) => html`<button type="button" class="pm-carousel-dot" aria-label=${translate(this, 'Slide {n} of {total}', { n: i + 1, total: pages })}
            aria-current=${i === this._index ? 'true' : 'false'} @click=${() => this.goTo(i)}></button>`)}
        </div>`}
      </div>`}
    </section>`;
  }

  protected override firstUpdated() {
    this.#children = new MutationObserver((changes) => {
      // A slide that left is slotted by its new parent again, not by a name from here.
      for (const { removedNodes } of changes) {
        for (const n of removedNodes) if (n instanceof Element && n.parentNode !== this && n.slot.startsWith(SLOT)) n.removeAttribute('slot');
      }
      this.#read();
    });
    this.#children.observe(this, { childList: true });
    this.#read();
  }

  #named() { return this.#slides().map((s, i, all) => s.getAttribute('aria-label') ?? translate(this, '{count} of {total}', { count: i + 1, total: all.length })); }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!this.hasUpdated && !this.blind) this._names = this.#named();
  }
  #read() {
    const names = this.#named();
    if (names.join('\n') === this._names.join('\n')) this.#place(); else this._names = names;
    for (const s of this.#slides()) this.#children?.observe(s, { attributeFilter: ['aria-label', 'slot'] });
    this.#slide ??= this.#slides()[this._index];
    this.#schedule();
  }
  /** Each slide moves into its group once that is there, so none is ever without a place. */
  #place() { this.#slides().forEach((s, i) => { if (s.slot !== slotOf(i)) s.slot = slotOf(i); }); }

  #schedule() {
    clearInterval(this.#timer);
    if (this.isConnected && this.#visible && this.#auto && !this.paused) {
      this.#timer = setInterval(() => {
        if (this.#hovered || this.matches(':focus-within')) return;
        this.next(true);
      }, Math.max(1500, this.autoplay));
    }
  }

  protected override updated(changed: Map<string, unknown>) {
    if (changed.has('_names')) this.#place();
    if (changed.has('autoplay') || changed.has('paused') || changed.has('_still')) this.#schedule();
  }

  /** Where the row stands with a slide at its start. The track is the offset parent: offsets are scroll-independent and share the sign of scrollLeft in RTL. */
  #leftOf(index: number) {
    const slides = this.#slides();
    return leftOf(slides[index]) - leftOf(slides[0]);
  }
  /** Scroll to a page (0-based). */
  goTo(index: number) {
    const pages = this.#pages;
    const i = this.loop ? (index + pages) % pages : Math.min(pages - 1, Math.max(0, index));
    const slide = this.#slides()[i];
    const track = this.#track;
    if (!slide || !track) return;
    // Until the scroll gets there, the slides it passes are not the current one (no flicker, one pm-change).
    this.#target = i;
    clearTimeout(this.#release);
    this.#release = setTimeout(() => { this.#target = undefined; this.#onScroll(); }, 1200);
    track.scrollTo({ left: this.#leftOf(i), behavior: reducedMotion(this) ? 'instant' : 'smooth' });
    this.#setIndex(i, true);
  }
  next(auto = false) { this.goTo(this._index + 1 >= this.#pages && !this.loop && auto ? 0 : this._index + 1); }
  prev() { this.goTo(this._index - 1); }

  #slide?: Element | undefined;
  /** Another slide is on show, and that is said, but not while the slides move by themselves. */
  #moved = false;
  #setIndex(i: number, asked = false) {
    const slide = this.#slides()[i];
    const same = slide === this.#slide;
    this.#slide = slide;
    if (i === this._index) return;
    // The one on show has another number when the app puts some before it: nobody has moved.
    this.#moved = asked || !same;
    this._index = i;
    this.emit('pm-change', { index: i });
  }

  #target?: number | undefined;
  #release?: ReturnType<typeof setTimeout> | undefined;
  #scrollRaf = 0;
  #onScrollThrottled = () => {
    cancelAnimationFrame(this.#scrollRaf);
    this.#scrollRaf = requestAnimationFrame(() => this.#onScroll());
  };
  #onScroll = () => {
    const track = this.#track;
    if (!track) return;
    const slides = this.#slides();
    const left = track.scrollLeft;
    let best = 0;
    let dist = Infinity;
    slides.forEach((s, i) => {
      const d = Math.abs(leftOf(s) - leftOf(slides[0]) - left);
      if (d < dist) { dist = d; best = i; }
    });
    const at = Math.min(best, this.#pages - 1);
    if (this.#target !== undefined) {
      if (at !== this.#target) return;
      this.#target = undefined;
      clearTimeout(this.#release);
    }
    this.#setIndex(at);
  };

  #onKey = (e: KeyboardEvent) => {
    const [at] = e.composedPath();
    if (!(at instanceof Element && at.classList.contains('pm-carousel-track'))) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? this.prev() : this.next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? this.next() : this.prev(); }
    else if (e.key === 'Home') { e.preventDefault(); this.goTo(0); }
    else if (e.key === 'End') { e.preventDefault(); this.goTo(this.#pages - 1); }
  };
}

defineElement('pm-carousel', PmCarousel);

declare global {
  interface HTMLElementTagNameMap {
    'pm-carousel': PmCarousel;
  }
}
