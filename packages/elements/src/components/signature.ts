import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import buttonCss from '../styles/button';
import extrasCss from '../styles/extras';
import fieldCss from '../styles/field';

type Point = { x: number; y: number };

export interface PmSignatureEvents { 'pm-change': { empty: boolean } }

/**
 * Signature pad: sign with a finger, pen or mouse. Form-associated; submits a PNG data URL.
 *
 * The ink follows the theme's text colour on screen and is exported dark on a transparent background. Keyboard
 * users cannot draw, so offer a typed-name alternative next to it when a signature is required.
 * @tag pm-signature
 * @fires pm-change - A stroke was finished or the pad was cleared.
 * @example <pm-signature label="Signature" name="signature" required></pm-signature>
 */
export class PmSignature extends PmFieldElement<PmSignatureEvents> {
  static override componentName = 'signature';
  static override styles = [...PmFieldElement.styles, toneCss, fieldCss, buttonCss, extrasCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    label: {}, name: { reflect: true }, hint: {}, error: {}, required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    height: {}, lineWidth: { type: Number, attribute: 'line-width' }, clearLabel: { attribute: 'clear-label' }, hideLabel: { type: Boolean, attribute: 'hide-label' }, _empty: { state: true },
  };
  /** Visible label (use `hide-label` to hide it visually). */
  declare label: string;
  /** Form field name: the PNG data URL is submitted under it. */
  declare name?: string | undefined;
  /** Help text under the pad. */
  declare hint?: string | undefined;
  /** Custom error message. Setting it marks the field invalid. */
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
  #resize?: ResizeObserver | undefined;

  constructor() { super(); this.label = 'Signature'; this.required = false; this.disabled = false; this.lineWidth = 2; this.clearLabel = 'Clear'; this.hideLabel = false; this._empty = true; }

  get #canvas() { return this.renderRoot.querySelector<HTMLCanvasElement>('canvas')!; }
  /** True while nothing has been drawn. */
  get empty(): boolean { return this._empty; }
  /** The strokes, as lists of points in CSS pixels (store these to redraw at any size). */
  get strokes(): Point[][] { return this.#strokes.map((s) => s.map((p) => ({ ...p }))); }
  set strokes(v: Point[][]) { this.#strokes = (v ?? []).filter((s) => s.length).map((s) => s.map((p) => ({ x: p.x, y: p.y }))); this._empty = !this.#strokes.length; if (this.hasUpdated) { this.#paint(); this.#commit(false); } }

  override connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.#resize?.observe(this.#canvas);
  }
  override firstUpdated() {
    if (!this._empty) { this.#paint(); this.#commit(false); }
    if (typeof ResizeObserver === 'undefined') return;
    this.#resize = new ResizeObserver(() => this.#paint());
    this.#resize.observe(this.#canvas);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); }
  formResetCallback() { this.clear(false); this.resetDone(); }

  /** Remove everything that was drawn. */
  clear(notify = true) {
    this.#strokes = []; this.#current = null; this._empty = true;
    this.#paint();
    this.#commit(notify);
  }
  /** The signature as a PNG data URL (dark ink, transparent background); empty string when nothing is drawn. */
  toDataURL(): string {
    if (this._empty) return '';
    const src = this.#canvas;
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    this.#draw(out.getContext('2d')!, src.width / Math.max(1, src.clientWidth), '#111');
    return out.toDataURL('image/png');
  }

  #commit(notify: boolean) {
    this.internals.setFormValue(this._empty ? null : this.toDataURL());
    if (notify) { this.field.touch(); this.emit('pm-change', { empty: this._empty }); }
    this.requestUpdate();
  }
  #draw(ctx: CanvasRenderingContext2D, scale: number, colour: string) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineWidth = this.lineWidth; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const s of this.#current ? [...this.#strokes, this.#current] : this.#strokes) {
      if (s.length === 1) { ctx.beginPath(); ctx.arc(s[0]!.x, s[0]!.y, this.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); continue; }
      ctx.beginPath();
      ctx.moveTo(s[0]!.x, s[0]!.y);
      // Smooth the line through the midpoints of consecutive points.
      for (let i = 1; i < s.length - 1; i++) ctx.quadraticCurveTo(s[i]!.x, s[i]!.y, (s[i]!.x + s[i + 1]!.x) / 2, (s[i]!.y + s[i + 1]!.y) / 2);
      ctx.lineTo(s[s.length - 1]!.x, s[s.length - 1]!.y);
      ctx.stroke();
    }
  }
  #paint() {
    const c = this.renderRoot?.querySelector<HTMLCanvasElement>('canvas');
    if (!c || !c.clientWidth) return;
    const ratio = Math.min(3, devicePixelRatio || 1);
    const w = Math.round(c.clientWidth * ratio), h = Math.round(c.clientHeight * ratio);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.#draw(c.getContext('2d')!, ratio, getComputedStyle(c).color);
  }
  #point(e: PointerEvent): Point {
    const r = this.#canvas.getBoundingClientRect();
    return { x: Math.round((e.clientX - r.left) * 10) / 10, y: Math.round((e.clientY - r.top) * 10) / 10 };
  }
  #down = (e: PointerEvent) => {
    if (this.off || this.readonly || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    this.#canvas.setPointerCapture(e.pointerId);
    this.#current = [this.#point(e)];
    this.#paint();
  };
  #move = (e: PointerEvent) => {
    if (!this.#current) return;
    for (const ev of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) this.#current.push(this.#point(ev));
    this.#paint();
  };
  #up = () => {
    if (!this.#current) return;
    this.#strokes.push(this.#current);
    this.#current = null;
    this._empty = false;
    this.#commit(true);
  };

  override render() {
    const label = defaultMessage(this, 'label', this.label, 'Signature');
    const invalid = this.field.invalid;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${label}</span>
      <div class="pm-signature" part="base" ?data-invalid=${invalid} ?data-disabled=${this.off} ?data-readonly=${this.readonly} style=${this.height ? `--_height: ${this.height}` : nothing}>
        <canvas part="canvas" role="img" tabindex=${this.off ? -1 : 0} aria-labelledby="l" aria-describedby=${this.field.describedBy ?? nothing}
          aria-description=${this._empty ? (this.readonly ? translate(this, 'Empty.') : translate(this, 'Empty. Draw with a pointer or finger.')) : translate(this, 'Signed.')}
          @pointerdown=${this.#down} @pointermove=${this.#move} @pointerup=${this.#up} @pointercancel=${this.#up}></canvas>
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
