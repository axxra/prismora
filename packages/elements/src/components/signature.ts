import type { On } from '../listener';
import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { watchTheme } from '../watch-ancestors';
import { PmFieldElement } from './field-element';
import buttonCss from '../styles/button';
import extrasCss from '../styles/extras';
import fieldCss from '../styles/field';
import { cssValue } from '../css-value';

type Point = { x: number; y: number };
type Size = { width: number; height: number };

const pixelRatio = () => Math.min(3, devicePixelRatio || 1);

export interface PmSignatureEvents { 'pm-change': { empty: boolean } }

/**
 * Signature pad: sign with a finger, pen or mouse. Form-associated; submits a PNG data URL.
 *
 * The ink follows the theme's text colour on screen and is exported dark on a transparent background. Keyboard
 * users cannot draw, so offer a typed-name alternative next to it when a signature is required.
 * @tag pm-signature
 * @fires pm-change - A stroke was finished or the pad was cleared.
 * @csspart canvas - The area that is drawn on.
 * @example <pm-signature label="Signature" name="signature" required></pm-signature>
 */
export class PmSignature extends PmFieldElement<PmSignatureEvents> {
  static override componentName = 'signature';
  static override styles = [...PmFieldElement.styles, toneCss, fieldCss, buttonCss, extrasCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    label: {}, name: { reflect: true }, hint: {}, error: {}, required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    height: {}, lineWidth: { type: Number, attribute: 'line-width' }, clearLabel: { attribute: 'clear-label' }, hideLabel: { type: Boolean, attribute: 'hide-label' }, strokes: { attribute: false, noAccessor: true, state: true }, _empty: { state: true },
  };
  /** Visible label (use `hide-label` to hide it visually). */
  declare label: string;
  /** Form field name: the PNG data URL is submitted under it. */
  declare name?: string | undefined;
  /** Help text under the pad. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** The form cannot be submitted until something is drawn. */
  declare required: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Height of the drawing area: any CSS length (default 10rem). */
  declare height?: string | undefined;
  /** Stroke thickness in pixels (default 2). */
  declare lineWidth: number;
  /** Text of the clear button. */
  declare clearLabel: string;
  declare _empty: boolean;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && this._empty && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please sign here.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('canvas'),
  });
  #strokes: Point[][] = [];
  #current: Point[] | null = null;
  /** The pointer that draws the line. */
  #by?: PointerEvent | undefined;
  #resize?: ResizeObserver | undefined;
  /** The pad as it was last laid out: a hidden one (a closed dialog, another step of a form) has no size of its own. */
  #pad: Size = { width: 0, height: 0 };
  /** The room the strokes take: the pad they were drawn on, or as far as the ones set by the app go. */
  #ink: Size = { width: 0, height: 0 };
  /** Strokes that need more room than the pad has (it was wider when they were drawn) are drawn smaller, all of them. */
  get #scale() { return Math.min(1, this.#pad.width / (this.#ink.width || 1), this.#pad.height / (this.#ink.height || 1)) || 1; }

  constructor() { super(); this.label = 'Signature'; this.required = false; this.disabled = false; this.lineWidth = 2; this.clearLabel = 'Clear'; this.hideLabel = false; this._empty = true; }

  get #canvas() { return this.renderRoot.querySelector<HTMLCanvasElement>('canvas'); }
  /** True while nothing has been drawn. */
  get empty(): boolean { return this._empty; }
  /** The strokes, as lists of points in CSS pixels (store these to redraw at any size: a smaller pad shows them smaller). */
  get strokes(): Point[][] { return this.#strokes.map((s) => s.map((p) => ({ ...p }))); }
  set strokes(v: Point[][]) {
    this.#strokes = (v || []).filter((s) => s.length).map((s) => s.map((p) => ({ x: p.x, y: p.y })));
    this._empty = !this.#strokes.length;
    this.#ink = { width: 0, height: 0 };
    for (const { x, y } of this.#strokes.flat()) this.#reach({ width: x + this.lineWidth, height: y + this.lineWidth });
    if (this.hasUpdated) { this.#paint(); this.#commit(false); }
  }

  #unfollow?: VoidFunction | undefined;
  override connectedCallback() {
    super.connectedCallback();
    // A canvas keeps the colours it was drawn with. The box goes to its new ones in a moment: drawn now, where nothing moves, and at the end of that.
    this.#unfollow = watchTheme(this, () => () => this.#paint());
    const pad = this.hasUpdated ? this.#canvas : null;
    if (pad) this.#resize?.observe(pad);
  }
  override firstUpdated() {
    // Nothing drawn is nothing sent: after Back the browser may have put a value of its own there, which nobody sees.
    if (this._empty) this.internals.setFormValue(null);
    else { this.#paint(); this.#commit(false); }
    const pad = this.#canvas;
    if (!pad || typeof ResizeObserver === 'undefined') return;
    this.#resize = new ResizeObserver(() => this.#paint());
    this.#resize.observe(pad);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); this.#unfollow?.(); }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (changed.get('lineWidth') === undefined || this._empty) return;
    this.#paint();
    this.#commit(false);
  }
  formResetCallback() { this.clear(false); this.resetDone(); }

  /** Remove everything that was drawn. */
  clear(notify = true) {
    this.#strokes = []; this.#current = null; this._empty = true;
    this.#ink = { width: 0, height: 0 };
    this.#paint();
    this.#commit(notify);
  }
  /** The signature as a PNG data URL (dark ink, transparent background), also while the pad is hidden; empty string when nothing is drawn. */
  toDataURL(): string {
    if (this._empty) return '';
    const out = document.createElement('canvas');
    const ratio = pixelRatio();
    // The size of the pad, and all of the ink where that was drawn on a larger one.
    out.width = Math.round(Math.max(this.#pad.width, this.#ink.width) * ratio);
    out.height = Math.round(Math.max(this.#pad.height, this.#ink.height) * ratio);
    this.#draw(out.getContext('2d'), ratio, '#111');
    return out.toDataURL('image/png');
  }

  #reach({ width, height }: Size) { this.#ink = { width: Math.max(this.#ink.width, width), height: Math.max(this.#ink.height, height) }; }
  #commit(notify: boolean) {
    this.internals.setFormValue(this._empty ? null : this.toDataURL(), null);
    this.field.sync();
    if (notify) { this.field.touch(); this.emit('pm-change', { empty: this._empty }); }
    this.requestUpdate();
  }
  #draw(ctx: CanvasRenderingContext2D | null, scale: number, colour: string) {
    if (!ctx) return;
    ctx.resetTransform();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(scale, scale);
    ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineWidth = this.lineWidth; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of this.#current ? [...this.#strokes, this.#current] : this.#strokes) {
      const [first, ...more] = s;
      const last = more.pop();
      if (!first) continue;
      ctx.beginPath();
      if (!last) { ctx.arc(first.x, first.y, this.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.moveTo(first.x, first.y);
      // Smooth the line through the midpoints of consecutive points.
      more.forEach((p, i) => { const next = more[i + 1] ?? last; ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2); });
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
  }
  #coloured = (e: TransitionEvent) => { if (e.propertyName === 'color') this.#paint(); };
  #paint() {
    const c = this.renderRoot?.querySelector<HTMLCanvasElement>('canvas');
    if (!c || !c.clientWidth) return;
    const first = !this.#pad.width;
    this.#pad = { width: c.clientWidth, height: c.clientHeight };
    const ratio = pixelRatio();
    const w = Math.round(c.clientWidth * ratio), h = Math.round(c.clientHeight * ratio);
    // Read before the canvas gets another size, which would have it worked out anew.
    const { color } = getComputedStyle(c);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.#draw(c.getContext('2d'), ratio * this.#scale, color);
    // Strokes that were set before the pad was ever shown: the picture in the form gets the pad's size now.
    if (first && !this._empty) this.internals.setFormValue(this.toDataURL(), null);
  }
  #point(pad: Element, e: PointerEvent): Point {
    const r = pad.getBoundingClientRect();
    const scale = this.#scale;
    return { x: Math.round((e.clientX - r.left) / scale * 10) / 10, y: Math.round((e.clientY - r.top) / scale * 10) / 10 };
  }
  #down = (e: On<HTMLCanvasElement, PointerEvent>) => {
    if (this.off || this.readonly || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    // One pointer draws a line. What else touches the pad meanwhile is a hand that rests on it; a pen takes over from that.
    const by = this.#by;
    if (by && e.currentTarget.hasPointerCapture(by.pointerId) && (e.pointerType !== 'pen' || by.pointerType === 'pen')) return;
    this.#by = e;
    e.currentTarget.setPointerCapture(e.pointerId);
    const scale = this.#scale;
    this.#reach({ width: this.#pad.width / scale, height: this.#pad.height / scale });
    this.#current = [this.#point(e.currentTarget, e)];
    this.#paint();
  };
  #move = (e: On<HTMLCanvasElement, PointerEvent>) => {
    if (!this.#current || e.pointerId !== this.#by?.pointerId) return;
    for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.#current.push(this.#point(e.currentTarget, ev));
    this.#paint();
  };
  #up = (e: PointerEvent) => {
    if (!this.#current || e.pointerId !== this.#by?.pointerId) return;
    this.#strokes.push(this.#current);
    this.#current = null;
    this._empty = false;
    this.#commit(true);
  };

  /** The browser took the pointer: a hand that came to rest beside the pen, a gesture of the system. It is no line. */
  #cancel = (e: PointerEvent) => {
    if (!this.#current || e.pointerId !== this.#by?.pointerId) return;
    this.#current = null;
    if (this._empty) this.#ink = { width: 0, height: 0 };
    this.#paint();
  };

  override render() {
    const [label, own] = this.named(this.label, 'Signature');
    const invalid = this.field.invalid;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel || !own ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${label}</span>
      <div class="pm-signature" part="base" @transitionend=${this.#coloured} ?data-invalid=${invalid} ?data-disabled=${this.off} ?data-readonly=${this.readonly} style=${this.height ? `--_height: ${cssValue(this.height)}` : nothing}>
        <canvas part="canvas" role="img" tabindex=${this.off ? -1 : 0} aria-labelledby="l" aria-describedby=${this.field.describedBy ?? nothing}
          aria-description=${this._empty ? (this.readonly ? translate(this, 'Empty.') : translate(this, 'Empty. Draw with a pointer or finger.')) : translate(this, 'Signed.')}
          @pointerdown=${this.#down} @pointermove=${this.#move} @pointerup=${this.#up} @pointercancel=${this.#cancel}></canvas>
        <span class="pm-signature-line"></span>
        ${this._empty ? html`<span class="pm-signature-hint" aria-hidden="true">${translate(this, 'Sign above the line')}</span>` : nothing}
        ${this._empty || this.off || this.readonly ? nothing : html`<button type="button" class="pm-button pm-signature-clear" data-variant="ghost" data-tone="neutral" data-size="sm" part="clear" @click=${() => this.clear()}>${defaultMessage(this, 'clear-label', this.clearLabel, 'Clear')}<span class="pm-visually-hidden"> ${label}</span></button>`}
      </div>
      ${this.field.messages()}
    </div>`;
  }
}

defineElement('pm-signature', PmSignature);

declare global {
  interface HTMLElementTagNameMap {
    'pm-signature': PmSignature;
  }
}
