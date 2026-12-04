import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import carouselCss from '../styles/carousel';

const chevron = (flip = false) => html`<svg viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style=${flip ? 'scale: -1 1' : ''}><path d="M15 6l-6 6 6 6"/></svg>`;

export interface PmCarouselEvents { 'pm-change': { index: number } }

/**
 * Carousel built on native scroll-snap (swipe, trackpad and keyboard scrolling just work).
 * Optional autoplay pauses on hover/focus, offers a pause button (WCAG 2.2.2) and is off with reduced motion.
 * @tag pm-carousel
 * @slot - Slides (any elements).
 * @fires pm-change - Active slide changed.
 * @example <pm-carousel label="Featured" per-view="1"><img src="a.jpg" alt="…"><img src="b.jpg" alt="…"></pm-carousel>
 */
export class PmCarousel extends PmElement<PmCarouselEvents> {
  static override componentName = 'carousel';
  static override styles = [...PmElement.styles, carouselCss, css`
    :host { display: block; }
    .pm-carousel-track ::slotted(*) { scroll-snap-align: start; min-inline-size: 0; }
    .pm-carousel-track { position: relative; }
    .pm-carousel-track:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
    .pause { position: absolute; inset-block-start: var(--pm-space-2); inset-inline-end: var(--pm-space-2); z-index: 1; }
  `];
  static override properties: PropertyDeclarations = {
    label: {}, perView: { type: Number, attribute: 'per-view' }, gap: {}, loop: { type: Boolean }, autoplay: { type: Number },
    hideControls: { type: Boolean, attribute: 'hide-controls' }, hideDots: { type: Boolean, attribute: 'hide-dots' },
    _index: { state: true }, _count: { state: true }, _paused: { state: true },
  };
  declare label: string;
  /** Slides visible at once. */
  declare perView: number;
  /** CSS gap between slides. */
  declare gap?: string;
  /** Wrap around at the ends. */
  declare loop: boolean;
  /** Autoplay interval in ms (0 = off). */
  declare autoplay: number;
  /** Hide the previous/next buttons. */
  declare hideControls: boolean;
  /** Hide the slide position dots. */
  declare hideDots: boolean;
  declare _index: number;
  declare _count: number;
  declare _paused: boolean;
  #timer?: ReturnType<typeof setInterval>;
  #hovered = false;
  #io?: IntersectionObserver;

  constructor() {
    super();
    this.label = 'Carousel';
    this.perView = 1;
    this.loop = false;
    this.autoplay = 0;
    this.hideControls = false;
    this.hideDots = false;
    this._index = 0;
    this._count = 0;
    this._paused = false;
  }

  get #track() { return this.renderRoot.querySelector<HTMLElement>('.pm-carousel-track'); }
  #slides() { return [...this.children] as HTMLElement[]; }
  get #pages() { return Math.max(1, this._count - Math.max(1, Math.floor(this.perView)) + 1); }

  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('pointerenter', () => { this.#hovered = true; });
    this.addEventListener('pointerleave', () => { this.#hovered = false; });
  }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this.#timer); this.#io?.disconnect(); }

  override render() {
    const pages = this.#pages;
    const canPrev = this.loop || this._index > 0;
    const canNext = this.loop || this._index < pages - 1;
    const style = `--pm-carousel-per-view: ${this.perView};${this.gap ? ` --pm-carousel-gap: ${this.gap};` : ''}`;
    return html`<section class="pm-carousel" part="base" aria-roledescription="carousel" aria-label=${this.label} style=${style}
        @focusin=${() => this.requestUpdate()} @keydown=${this.#onKey}>
      ${this.autoplay > 0 ? html`<button type="button" class="pm-carousel-nav pause" part="pause" aria-label=${this._paused ? 'Play slides' : 'Pause slides'}
        @click=${() => { this._paused = !this._paused; this.#schedule(); }}>${this._paused ? '▶' : '❚❚'}</button>` : nothing}
      ${this.hideControls ? nothing : html`
        <button type="button" class="pm-carousel-nav" data-dir="prev" part="prev" aria-label="Previous slide" ?disabled=${!canPrev} @click=${() => this.prev()}>${chevron()}</button>
        <button type="button" class="pm-carousel-nav" data-dir="next" part="next" aria-label="Next slide" ?disabled=${!canNext} @click=${() => this.next()}>${chevron(true)}</button>`}
      <div class="pm-carousel-track" part="track" tabindex="0" aria-live=${this.autoplay > 0 && !this._paused ? 'off' : 'polite'} @scrollend=${this.#onScroll} @scroll=${this.#onScrollThrottled}>
        <slot @slotchange=${this.#setup}></slot>
      </div>
      ${this.hideDots || pages < 2 ? nothing : html`<div class="pm-carousel-dots" part="dots" role="group" aria-label="Choose slide">
        ${Array.from({ length: pages }, (_, i) => html`<button type="button" class="pm-carousel-dot" aria-label=${`Slide ${i + 1} of ${pages}`}
          aria-current=${i === this._index ? 'true' : 'false'} @click=${() => this.goTo(i)}></button>`)}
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
    if (this.autoplay > 0 && !this._paused && !reducedMotion(this)) {
      this.#timer = setInterval(() => {
        if (this.#hovered || this.matches(':focus-within') || document.hidden) return;
        this.next(true);
      }, Math.max(1500, this.autoplay));
    }
  }

  protected override updated(changed: Map<string, unknown>) {
    if (changed.has('autoplay')) this.#schedule();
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
    this.#setIndex(Math.min(best, this.#pages - 1));
  };

  #onKey = (e: KeyboardEvent) => {
    if (!(e.composedPath()[0] as Element)?.classList?.contains('pm-carousel-track')) return;
    const rtl = getComputedStyle(this).direction === 'rtl';
    if (e.key === 'ArrowRight') { e.preventDefault(); rtl ? this.prev() : this.next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); rtl ? this.next() : this.prev(); }
  };
}

defineElement('pm-carousel', PmCarousel);

declare global {
  interface HTMLElementTagNameMap {
    'pm-carousel': PmCarousel;
  }
}
