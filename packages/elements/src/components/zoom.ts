import { endless } from '../attribute-properties';
import { msg as translate } from '../messages';
import { css, html, nothing, svg, type PropertyDeclarations, type PropertyValues, type SVGTemplateResult } from 'lit';
import { PmElement, defineElement } from '../base';
import { reducedMotion } from '../reduced-motion';
import { beforePaint } from '../look';
import { lineIcon } from '../named-icon';
import { MINUS, PLUS } from '../shapes';
import zoomCss from '../styles/zoom';

export interface PmZoomEvents {
  'pm-zoom-change': { scale: number };
}

// The paths are `svg` templates: an `html` one would make them HTML elements, which draw nothing inside an <svg>.
const icon = (body: SVGTemplateResult) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const RESET = icon(svg`<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>`);

/** How far a drag goes before it pans: less is a click on what is inside. */
const DRAG_SLOP = 4;

/**
 * Zoom: a view of any content that the reader zooms and pans: an image, a diagram, a chart, a floor plan, a map.
 *
 * Zoom with the buttons, a pinch (touch or trackpad), Ctrl or ⌘ with the wheel, a double click or double tap, or the
 * keyboard (`+`, `-`, `0`); zoomed in, drag or use the arrow keys to pan, and the wheel pans too. The content never
 * leaves the view: it is held at its edges, and centred while it is smaller. At its smallest a swipe still scrolls
 * the page, so the view does not trap a phone reader. The content keeps its own size in the page (the view is as
 * tall as the content), and links and buttons in it still work: a press only pans once it moves.
 * @tag pm-zoom
 * @slot - The content to zoom: an `<img>`, an `<svg>`, a `<canvas>` or any markup.
 * @csspart base - The view (focusable, it takes the keyboard).
 * @csspart content - The part that is scaled and moved.
 * @csspart controls - The bar with the buttons and the zoom level.
 * @cssprop --pm-zoom-bg - Background of the view (default transparent).
 * @cssprop --pm-zoom-radius - Corner radius of the view.
 * @fires pm-zoom-change - The zoom level changed (`detail.scale`).
 * @example <pm-zoom label="Floor plan" max="6"><img src="/plans/floor-2.svg" alt="Second floor plan" width="800" height="500"></pm-zoom>
 */
export class PmZoom extends PmElement<PmZoomEvents> {
  static override componentName = 'zoom';
  static override styles = [...PmElement.styles, zoomCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    label: {}, scale: { type: Number, reflect: true }, min: { type: Number }, max: { type: Number, converter: endless }, step: { type: Number, converter: endless },
    wheel: {}, hideControls: { type: Boolean, attribute: 'hide-controls' },
    zoomInLabel: { attribute: 'zoom-in-label' }, zoomOutLabel: { attribute: 'zoom-out-label' }, resetLabel: { attribute: 'reset-label' },
    _x: { state: true }, _y: { state: true }, _over: { state: true }, _gesture: { state: true }, _dragging: { state: true },
  };
  /** Accessible name of the view (what it shows: "Floor plan"). */
  declare label?: string | undefined;
  /** Zoom level: 1 is the content's own size. Set it to zoom from code; it follows the reader's zooming. */
  declare scale: number;
  /** Smallest zoom level (default 1). */
  declare min: number;
  /** Largest zoom level (default 4). */
  declare max: number;
  /** How much one button press or key zooms, as a factor (default 1.5). */
  declare step: number;
  /** What the wheel does: `pan` (default: pans once zoomed in; Ctrl or ⌘ with the wheel zooms) or `zoom`. */
  declare wheel: 'pan' | 'zoom';
  /** Hides the bar with the buttons (the other ways to zoom stay). */
  declare hideControls: boolean;
  /** Label of the zoom-in button (default "Zoom in"). */
  declare zoomInLabel?: string | undefined;
  /** Label of the zoom-out button (default "Zoom out"). */
  declare zoomOutLabel?: string | undefined;
  /** Label of the reset button (default "Reset zoom"). */
  declare resetLabel?: string | undefined;
  declare _x: number;
  declare _y: number;
  /** The content is larger than the view. */
  declare _over: boolean;
  declare _gesture: boolean;
  declare _dragging: boolean;

  #pointers = new Map<number, { x: number; y: number }>();
  #press?: { id: number; x: number; y: number; panning: boolean } | undefined;
  #pinch?: { distance: number; mid: { x: number; y: number } } | undefined;
  #lastTap = 0;
  /** When a double tap zoomed. */
  #tapped = 0;
  #ro?: ResizeObserver | undefined;

  constructor() {
    super();
    this.scale = 1; this.min = 1; this.max = 4; this.step = 1.5; this.wheel = 'pan'; this.hideControls = false;
    this._x = 0; this._y = 0; this._over = false; this._gesture = false; this._dragging = false;
  }

  get #view() { return this.renderRoot?.querySelector<HTMLElement>('.pm-zoom'); }
  get #content() { return this.renderRoot.querySelector<HTMLElement>('.pm-zoom-content'); }

  /** Zooms in one step, around the centre of the view. */
  zoomIn() { this.zoomTo(this.scale * this.step); }
  /** Zooms out one step, around the centre of the view. */
  zoomOut() { this.zoomTo(this.scale / this.step); }
  /** Back to the smallest zoom level, the content in its place. */
  reset() { this.zoomTo(this.min); }
  /**
   * Zooms to `scale`, keeping the point `at` (in the view's own pixels, from its top-left corner) where it is; the
   * centre of the view without one.
   */
  zoomTo(scale: number, at?: { x: number; y: number }) {
    const view = this.#view;
    const next = this.#clampScale(scale);
    if (!view) { this.scale = next; return; }
    const p = at ?? { x: view.clientWidth / 2, y: view.clientHeight / 2 };
    const ratio = next / this.scale;
    this.#place(next, p.x - (p.x - this._x) * ratio, p.y - (p.y - this._y) * ratio);
  }

  override connectedCallback() {
    super.connectedCallback();
    if (typeof ResizeObserver === 'function') this.#ro = new ResizeObserver(() => this.#place(this.scale, this._x, this._y, false));
    if (this.hasUpdated) this.#watch();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.removeEventListener('click', this.#suppressClick, true);
  }

  protected override firstUpdated() {
    // A scale it starts with is around the centre too, as one that is set later.
    const view = this.#view;
    if (view && this.scale !== 1) beforePaint(this, () => {
      const [x, y] = [view.clientWidth, view.clientHeight].map((size) => (size - size * this.scale) / 2);
      return () => { this.#place(this.scale, x ?? 0, y ?? 0, false); };
    });
    this.#watch();
  }

  /** The view, and what is in it: a picture that has loaded can be larger than the room there is. */
  #watch() { for (const part of [this.#view, this.#content]) if (part) this.#ro?.observe(part); }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // A scale set from outside (an attribute, a property) zooms around the centre, inside the limits. New limits
    // (`min`, `max`) do the same to the scale there is: it does not wait outside them for the next gesture.
    if ((changed.has('scale') || changed.has('min') || changed.has('max')) && !this.#placing) {
      const before = changed.has('scale') ? changed.get('scale') : this.scale;
      const next = this.#clampScale(this.scale);
      const view = this.#view;
      if (view && typeof before === 'number' && before > 0) {
        const c = { x: view.clientWidth / 2, y: view.clientHeight / 2 };
        const r = next / before;
        this.#moveTo(next, c.x - (c.x - this._x) * r, c.y - (c.y - this._y) * r);
      }
      this.scale = next;
    }
  }

  #placing = false;

  #clampScale(s: number) {
    const min = Math.max(0.05, this.min || 1);
    const max = Math.max(min, this.max || 4);
    return Math.min(max, Math.max(min, Number.isFinite(s) ? s : min));
  }

  /** Moves the content to where it may sit at `scale`: held at the view's edges, centred while smaller than the view. */
  #moveTo(scale: number, x: number, y: number) {
    const view = this.#view;
    const content = this.#content;
    if (!view || !content) return;
    const vw = view.clientWidth;
    const vh = view.clientHeight;
    const w = content.offsetWidth * scale;
    const h = content.offsetHeight * scale;
    const fit = (pos: number, size: number, room: number) => (size <= room ? (room - size) / 2 : Math.min(0, Math.max(room - size, pos)));
    this._x = fit(x, w, vw); this._y = fit(y, h, vh);
    this._over = w > vw + 1 || h > vh + 1;
  }

  /** There is something to pan to. A content that fits, or is at its smallest, leaves the swipe and the arrows to the page. */
  get #pans() { return this._over && this.scale > this.#clampScale(this.min); }

  #place(scale: number, x: number, y: number, announce = true) {
    const next = this.#clampScale(scale);
    this.#moveTo(next, x, y);
    const changed = next !== this.scale;
    this.#placing = true;
    this.scale = next;
    this.updateComplete.then(() => { this.#placing = false; });
    if (changed && announce) this.emit('pm-zoom-change', { scale: next });
  }

  #point(e: { clientX: number; clientY: number }) {
    const r = this.#view!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  #onWheel = (e: WheelEvent) => {
    // Ctrl or ⌘ with the wheel, and a trackpad pinch (which browsers send as a wheel with Ctrl), zoom at the pointer.
    if (e.ctrlKey || e.metaKey || this.wheel === 'zoom') {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      this._gesture = true;
      this.zoomTo(this.scale * Math.exp(-e.deltaY * unit * 0.0025), this.#point(e));
      this.#settle();
      return;
    }
    // Zoomed in, the wheel pans; at an edge it lets the page scroll on.
    if (!this.#pans) return;
    const before = { x: this._x, y: this._y };
    this._gesture = true;
    this.#place(this.scale, this._x - e.deltaX, this._y - e.deltaY);
    if (before.x !== this._x || before.y !== this._y) e.preventDefault();
    this.#settle();
  };

  #settleTimer = 0;
  /** Turns the smooth transition back on once a gesture has stopped. */
  #settle() {
    clearTimeout(this.#settleTimer);
    this.#settleTimer = window.setTimeout(() => { this._gesture = false; }, 120);
  }

  /** A press on the buttons is theirs, not a pan or a double click on the view. */
  #onBar = (e: Event) => !!(e.target as Element | null)?.closest?.('.pm-zoom-bar');

  #onPointerDown = (e: PointerEvent) => {
    if ((e.pointerType === 'mouse' && e.button !== 0) || this.#onBar(e)) return;
    this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.#pointers.size === 2) {
      const [a, b] = [...this.#pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      this.#pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y), mid: this.#point({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 }) };
      this.#press = undefined;
      this._gesture = true;
      for (const id of this.#pointers.keys()) this.#capture(id);
      return;
    }
    this.#press = { id: e.pointerId, x: e.clientX, y: e.clientY, panning: false };
  };

  /** Keeps a pointer's moves coming here when it leaves the view (a pointer that already ended cannot be captured). */
  #capture(id: number) {
    try { this.#view?.setPointerCapture(id); } catch { /* ended already */ }
  }

  #onPointerMove = (e: PointerEvent) => {
    if (!this.#pointers.has(e.pointerId)) return;
    const prev = this.#pointers.get(e.pointerId)!;
    this.#pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.#pinch && this.#pointers.size >= 2) {
      const [a, b] = [...this.#pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = this.#point({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      if (this.#pinch.distance > 0) {
        const next = this.#clampScale(this.scale * (distance / this.#pinch.distance));
        const r = next / this.scale;
        // Zoom around the fingers' midpoint, and follow it as the fingers move together.
        this.#place(next, mid.x - (this.#pinch.mid.x - this._x) * r, mid.y - (this.#pinch.mid.y - this._y) * r);
      }
      this.#pinch = { distance, mid };
      return;
    }
    const press = this.#press;
    if (!press || press.id !== e.pointerId || !this.#pans) return;
    if (!press.panning) {
      if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < DRAG_SLOP) return;
      press.panning = true;
      this._dragging = true;
      this._gesture = true;
      this.#capture(e.pointerId);
    }
    this.#place(this.scale, this._x + (e.clientX - prev.x), this._y + (e.clientY - prev.y));
  };

  #suppressClick = (c: Event) => { c.preventDefault(); c.stopPropagation(); };

  #onPointerUp = (e: PointerEvent) => {
    const press = this.#press;
    this.#pointers.delete(e.pointerId);
    if (this.#pointers.size < 2) this.#pinch = undefined;
    if (press?.id === e.pointerId) {
      // A pan is not a click on what is under the pointer.
      if (press.panning && e.type === 'pointerup') {
        this.addEventListener('click', this.#suppressClick, { capture: true, once: true });
        // A finger pan often produces no click. Do not consume a later tap or key press.
        setTimeout(() => this.removeEventListener('click', this.#suppressClick, true), 0);
      }
      else if (e.pointerType === 'touch' && e.type === 'pointerup') this.#tap(e);
      this.#press = undefined;
    }
    if (!this.#pointers.size) { this._dragging = false; this.#settle(); }
  };

  /** Two taps close together zoom in there, or back out when zoomed in. */
  #tap(e: PointerEvent) {
    const now = e.timeStamp;
    if (now - this.#lastTap < 300) { this.#lastTap = 0; this.#tapped = now; this.#toggleAt(this.#point(e)); }
    else this.#lastTap = now;
  }

  #toggleAt(p: { x: number; y: number }) {
    if (this.scale > this.#clampScale(this.min)) this.reset();
    else this.zoomTo(this.scale * this.step * this.step, p);
  }

  #onDblClick = (e: MouseEvent) => {
    // Browsers send it after a double tap too, which has zoomed already.
    if (e.timeStamp - this.#tapped < 500 || this.#onBar(e)) return;
    e.preventDefault();
    this.#toggleAt(this.#point(e));
  };

  #onKey = (e: KeyboardEvent) => {
    const view = this.#view;
    if (!view || e.target !== view || e.altKey || e.ctrlKey || e.metaKey) return;
    const panStep = Math.max(24, Math.min(view.clientWidth, view.clientHeight) / 8);
    const rtl = getComputedStyle(view).direction === 'rtl';
    const pan = (dx: number, dy: number) => this.#place(this.scale, this._x + dx, this._y + dy);
    if (e.key.startsWith('Arrow') && !this.#pans) return;
    switch (e.key) {
      case '+': case '=': this.zoomIn(); break;
      case '-': case '_': this.zoomOut(); break;
      case '0': this.reset(); break;
      case 'ArrowLeft': pan(rtl ? -panStep : panStep, 0); break;
      case 'ArrowRight': pan(rtl ? panStep : -panStep, 0); break;
      case 'ArrowUp': pan(0, panStep); break;
      case 'ArrowDown': pan(0, -panStep); break;
      default: return;
    }
    e.preventDefault();
  };

  override render() {
    const min = this.#clampScale(this.min);
    const zoomed = this.scale > min;
    const atMax = this.scale >= Math.max(min, this.max || 4);
    const percent = `${Math.round(this.scale * 100)}%`;
    return html`<div class="pm-zoom" part="base" tabindex="0" role="group" aria-roledescription=${translate(this, 'zoomable view')}
        aria-label=${this.label ?? nothing} aria-keyshortcuts="+ - 0"
        ?data-zoomed=${this.#pans} ?data-dragging=${this._dragging} ?data-gesture=${this._gesture || reducedMotion(this)}
        @wheel=${{ handleEvent: this.#onWheel, passive: false }} @pointerdown=${this.#onPointerDown} @pointermove=${this.#onPointerMove}
        @pointerup=${this.#onPointerUp} @pointercancel=${this.#onPointerUp} @dblclick=${this.#onDblClick} @keydown=${this.#onKey}
        @dragstart=${(e: DragEvent) => e.preventDefault()}>
      <div class="pm-zoom-content" part="content" style=${`transform: translate(${this._x}px, ${this._y}px) scale(${this.scale})`}><slot></slot></div>
      ${this.hideControls ? nothing : html`<div class="pm-zoom-bar" part="controls" role="toolbar" aria-label=${this.label ? translate(this, 'Zoom {label}', { label: this.label }) : translate(this, 'Zoom')}>
        <button type="button" class="pm-zoom-btn" aria-label=${this.zoomOutLabel ?? translate(this, 'Zoom out')} ?disabled=${!zoomed} @click=${() => this.zoomOut()}>${lineIcon(MINUS)}</button>
        <output class="pm-zoom-level" aria-live="polite">${percent}</output>
        <button type="button" class="pm-zoom-btn" aria-label=${this.zoomInLabel ?? translate(this, 'Zoom in')} ?disabled=${atMax} @click=${() => this.zoomIn()}>${lineIcon(PLUS)}</button>
        <button type="button" class="pm-zoom-btn" aria-label=${this.resetLabel ?? translate(this, 'Reset zoom')} ?disabled=${!zoomed} @click=${() => this.reset()}>${RESET}</button>
      </div>`}
    </div>`;
  }
}

defineElement('pm-zoom', PmZoom);

declare global {
  interface HTMLElementTagNameMap {
    'pm-zoom': PmZoom;
  }
}
