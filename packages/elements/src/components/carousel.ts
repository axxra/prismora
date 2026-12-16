import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import carouselCss from '../styles/carousel';

const icon = (d: string) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d=${d}/></svg>`;
const PAUSE = 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z';
const PLAY = 'M8 5.5v13l10.5-6.5z';
const chevron = (flip = false) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style=${flip ? 'scale: -1 1' : ''}><path d="M15 6l-6 6 6 6"/></svg>`;

export interface PmCarouselEvents { 'pm-change': { index: number }; 'pm-toggle': { paused: boolean } }

/** Whether the last input on the page was a key (not a pointer): keyboard focus, also where a browser does not
 * count focus moved by script after a key press as :focus-visible (WebKit). One pair of listeners for every carousel. */
let byKeyboard = false;
let watching = false;
const watchInput = () => {
  if (watching) return;
  watching = true;
  document.addEventListener('keydown', () => { byKeyboard = true; }, true);
  document.addEventListener('pointerdown', () => { byKeyboard = false; }, true);
};

/**
 * Carousel built on native scroll-snap (swipe, trackpad and keyboard scrolling just work).
 *
 * Optional autoplay (`autoplay="5000"`) moves on every so many milliseconds. It waits while the pointer is over the
 * carousel, while it is off screen and while the tab is hidden; it stops for good once keyboard focus moves into it
 * (until Play is pressed); and it is off with reduced motion. The Play / Pause button (WCAG 2.2.2) shows whenever
 * autoplay can run; `paused`, `play()` and `stop()` drive it from code.
 * @tag pm-carousel
 * @slot - Slides (any elements).
 * @fires pm-change - Active slide changed.
 * @fires pm-toggle - Autoplay was paused or resumed (`paused`).
 * @example <pm-carousel label="Featured" per-view="1"><img src="a.jpg" alt="…"><img src="b.jpg" alt="…"></pm-carousel>
 */
export class PmCarousel extends PmElement<PmCarouselEvents> {
  static override componentName = 'carousel';
  static override styles = [...PmElement.styles, carouselCss, css`
    :host { display: block; }
    .pm-carousel-track ::slotted(*) { scroll-snap-align: start; min-inline-size: 0; }
    .pm-carousel-track { position: relative; }
    .pm-carousel-track:focus-visible { outline: var(--pm-ring); outline-offset: var(--pm-ring-offset); }
  `];
  static override properties: PropertyDeclarations = { prevLabel: { attribute: 'prev-label' }, nextLabel: { attribute: 'next-label' },
    label: {}, perView: { type: Number, attribute: 'per-view' }, gap: {}, loop: { type: Boolean }, autoplay: { type: Number },
    hideControls: { type: Boolean, attribute: 'hide-controls' }, hideDots: { type: Boolean, attribute: 'hide-dots' },
    paused: { type: Boolean, reflect: true }, pauseLabel: { attribute: 'pause-label' }, playLabel: { attribute: 'play-label' },
    _index: { state: true }, _count: { state: true }, _still: { state: true }, _shown: { state: true },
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
  declare _count: number;
  /** Reduced motion: autoplay does not run, so there is nothing to pause. */
  declare _still: boolean;
  declare _shown: number;
  #timer?: ReturnType<typeof setInterval> | undefined;
  #hovered = false;
  #visible = true;
  #io?: IntersectionObserver | undefined;
  #mo?: MutationObserver | undefined;
  #ro?: ResizeObserver | undefined;
  #mq?: MediaQueryList | undefined;

  constructor() {
    super();
    this.label = 'Carousel';
    this.loop = false;
    this.autoplay = 0;
    this.hideControls = false;
    this.hideDots = false;
    this._index = 0;
    this._count = 0;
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
    const t = e.composedPath()[0] as Element;
    if (this.#auto && !this.paused && (t?.matches?.(':focus-visible') || byKeyboard) && !t.classList.contains('pm-carousel-pause')) this.stop();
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
  #onMotion = () => { this._still = reducedMotion(this); this.#schedule(); };

  get #track() { return this.renderRoot.querySelector<HTMLElement>('.pm-carousel-track'); }
  #slides() { return [...this.children] as HTMLElement[]; }
  get #pages() { return Math.max(1, this._count - Math.max(1, Math.floor(this.perView ?? this._shown)) + 1); }
  /** How many slides the page's stylesheet shows at once, read again when the carousel's width changes (a media query). */
  #readShown = () => {
    const n = Number.parseFloat(getComputedStyle(this).getPropertyValue('--pm-carousel-per-view'));
    const shown = Number.isFinite(n) && n > 0 ? n : 1;
    // On the next frame: a change of layout inside a resize callback would be one the observer cannot deliver.
    if (shown !== this._shown) requestAnimationFrame(() => { this._shown = shown; });
  };

  override connectedCallback() {
    super.connectedCallback();
    watchInput();
    this.#io = new IntersectionObserver(([e]) => { this.#visible = !!e?.isIntersecting; });
    this.#io.observe(this);
    // Reduced motion can change while the page is open: the system setting, or data-motion on the page.
    this.#mq = matchMedia('(prefers-reduced-motion: reduce)');
    this.#mq.addEventListener('change', this.#onMotion);
    this.#mo = new MutationObserver(this.#onMotion);
    this.#mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    this._still = reducedMotion(this);
    this.#ro = new ResizeObserver(this.#readShown);
    this.#ro.observe(this);
  }
  override disconnectedCallback() {
    super.disconnectedCallback(); clearInterval(this.#timer); clearTimeout(this.#release);
    this.#ro?.disconnect();
    this.#io?.disconnect(); this.#mo?.disconnect(); this.#mq?.removeEventListener('change', this.#onMotion);
  }

  override render() {
    const pages = this.#pages;
    const canPrev = this.loop || this._index > 0;
    const canNext = this.loop || this._index < pages - 1;
    // Only what the element was given: a value the page's stylesheet sets otherwise still applies.
    const style = `${this.perView ? `--pm-carousel-per-view: ${this.perView};` : ''}${this.gap ? ` --pm-carousel-gap: ${this.gap};` : ''}`;
    return html`<section class="pm-carousel" part="base" aria-roledescription="carousel" aria-label=${this.label} style=${style}
        @focusin=${this.#onFocusIn} @keydown=${this.#onKey}>
      ${this.hideControls ? nothing : html`
        <button type="button" class="pm-carousel-nav" data-dir="prev" part="prev" aria-label=${this.prevLabel ?? 'Previous slide'} ?disabled=${!canPrev} @click=${() => this.prev()}>${chevron()}</button>
        <button type="button" class="pm-carousel-nav" data-dir="next" part="next" aria-label=${this.nextLabel ?? 'Next slide'} ?disabled=${!canNext} @click=${() => this.next()}>${chevron(true)}</button>`}
      <div class="pm-carousel-track" part="track" tabindex="0" aria-live=${this.#auto && !this.paused ? 'off' : 'polite'} @scrollend=${this.#onScroll} @scroll=${this.#onScrollThrottled}>
        <slot @slotchange=${this.#setup}></slot>
      </div>
      ${(this.hideDots || pages < 2) && !this.#auto ? nothing : html`<div class="pm-carousel-bar" part="bar">
        <!-- Below the slides, not over them: never under an arrow, and never covering what a slide shows. -->
        ${this.#auto ? html`<button type="button" class="pm-carousel-pause" part="pause"
          aria-label=${this.paused ? (this.playLabel ?? 'Play slides') : (this.pauseLabel ?? 'Pause slides')}
          @click=${() => (this.paused ? this.play() : this.stop())}>${icon(this.paused ? PLAY : PAUSE)}</button>` : nothing}
        ${this.hideDots || pages < 2 ? nothing : html`<div class="pm-carousel-dots" part="dots" role="group" aria-label="Choose slide">
          ${Array.from({ length: pages }, (_, i) => html`<button type="button" class="pm-carousel-dot" aria-label=${`Slide ${i + 1} of ${pages}`}
            aria-current=${i === this._index ? 'true' : 'false'} @click=${() => this.goTo(i)}></button>`)}
        </div>`}
      </div>`}
    </section>`;
  }

  #setup = () => {
    const slides = this.#slides();
    this._count = slides.length;
    slides.forEach((s, i) => {
      s.setAttribute('role', 'group');
      s.setAttribute('aria-roledescription', 'slide');
      if (!s.hasAttribute('aria-label')) s.setAttribute('aria-label', `${i + 1} of ${slides.length}`);
    });
    this.#schedule();
  };

  #schedule() {
    clearInterval(this.#timer);
    if (this.#auto && !this.paused) {
      this.#timer = setInterval(() => {
        if (this.#hovered || !this.#visible || this.matches(':focus-within') || document.hidden) return;
        this.next(true);
      }, Math.max(1500, this.autoplay));
    }
  }

  protected override updated(changed: Map<string, unknown>) {
    if (changed.has('autoplay') || changed.has('paused') || changed.has('_still')) this.#schedule();
  }

  /** Scroll to a page (0-based). */
  goTo(index: number) {
    const pages = this.#pages;
    const i = this.loop ? (index + pages) % pages : Math.min(pages - 1, Math.max(0, index));
    const slide = this.#slides()[i];
    const track = this.#track;
    if (!slide || !track) return;
    const first = this.#slides()[0]!;
    // Track is the offset parent: offsets are scroll-independent and share the sign of scrollLeft in RTL.
    // Until the scroll gets there, the slides it passes are not the current one (no flicker, one pm-change).
    this.#target = i;
    clearTimeout(this.#release);
    this.#release = setTimeout(() => { this.#target = undefined; this.#onScroll(); }, 1200);
    track.scrollTo({ left: slide.offsetLeft - first.offsetLeft, behavior: reducedMotion(this) ? 'instant' : 'smooth' });
    this.#setIndex(i);
  }
  next(auto = false) { this.goTo(this._index + 1 >= this.#pages && !this.loop && auto ? 0 : this._index + 1); }
  prev() { this.goTo(this._index - 1); }

  #setIndex(i: number) {
    if (i === this._index) return;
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
      const d = Math.abs(s.offsetLeft - slides[0]!.offsetLeft - left);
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
    if (!(e.composedPath()[0] as Element)?.classList?.contains('pm-carousel-track')) return;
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
