import { lineIcon } from '../named-icon';
import { holdsFocus } from '../focused';
import { holds } from '../id-ref';
import type { On } from '../listener';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { deprecated } from '../deprecate';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { closeOnEscape } from '../picker-popup';
import { enableSheetDrag } from '../sheet';
import { transitionSheet } from '../transition-sheet';
import sheetCss from '../styles/sheet';
import colorPickerCss from '../styles/color-picker';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { inheritedBoolean } from '../attribute-properties';
import type { TransitionName } from '../transition';

export interface Hsva { h: number; s: number; v: number; a: number }
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const hex2 = (n: number) => Math.round(clamp(n, 0, 255)).toString(16).padStart(2, '0');

/** Parse #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() into HSVA (0–360, 0–1). */
export function parseColor(input: string): Hsva | undefined {
  let t = input.trim().toLowerCase();
  let r: number, g: number, b: number, a = 1;
  const m = t.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/);
  if (m) {
    [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (m[4]) a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4];
  } else {
    if (!t.startsWith('#')) t = `#${t}`;
    if (!/^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.test(t)) return undefined;
    let h = t.slice(1);
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const byte = (at: number) => parseInt(h.slice(at, at + 2), 16);
    [r, g, b] = [byte(0), byte(2), byte(4)];
    if (h.length === 8) a = parseInt(h.slice(6, 8), 16) / 255;
  }
  if (![r, g, b, a].every(Number.isFinite)) return undefined;
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b); const d = max - Math.min(r, g, b);
  let hue = 0;
  if (d) hue = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (hue * 60 + 360) % 360, s: max ? d / max : 0, v: max, a: clamp(a) };
}
function swatch(color: string) {
  const value = parseColor(color);
  return value ? toHex(value) : 'transparent';
}

export function hsvaToRgb({ h, s, v }: Hsva): [number, number, number] {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5) * 255, f(3) * 255, f(1) * 255];
}
/** "#rrggbb", or "#rrggbbaa" when alpha < 1. */
export function toHex(c: Hsva): string {
  const [r, g, b] = hsvaToRgb(c);
  return `#${hex2(r)}${hex2(g)}${hex2(b)}${c.a < 1 ? hex2(c.a * 255) : ''}`;
}

export interface PmColorPickerEvents extends PmFormControlEvents { 'pm-open': void; 'pm-close': void }

type EyeDropperCtor = new () => { open(): Promise<{ sRGBHex: string }> };
/** The colour pipette of the browser (Chromium). */
const eyeDropper = () => { const page: typeof globalThis & { EyeDropper?: EyeDropperCtor | undefined } = globalThis; return page.EyeDropper; };

/**
 * Colour picker: a swatch + hex field with a popup (or `inline` panel) holding a saturation/brightness area, hue and
 * optional `alpha` sliders, preset `swatches` and the EyeDropper where supported.
 *
 * Value is "#rrggbb" ("#rrggbbaa" with alpha) and is submitted with forms. Keys on the area: arrows ±1%, Shift ±10%.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-color-picker
 * @fires pm-open - The popup opened.
 * @fires pm-close - The popup closed.
 * @csspart panel - What is in the panel: the area, the sliders and the swatches.
 * @csspart area - The square in which saturation and brightness are picked.
 * @csspart trigger - The swatch that opens the panel.
 * @example <pm-color-picker label="Brand colour" value="#7c5cff" swatches="#7c5cff,#0ea5e9,#22c55e,#f59e0b,#ef4444"></pm-color-picker>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its panel opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmColorPicker extends PmFormControl<PmColorPickerEvents> {
  static override componentName = 'color-picker';
  // The swatch in the field stays small, and what is pressed around it is never smaller than 24 px. On touch screens it
  // grows to the touch size, above the field. Its corners are a chip's at every size, and follow a field that is rounder
  // than that: a fifth of the field's height keeps them inside of its line.
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, listboxCss, sheetCss, colorPickerCss, css`
    .pm-input-group > .pm-input { padding-inline-start: calc(var(--_h) + var(--pm-space-1)); font-family: var(--pm-font-mono); text-transform: lowercase; }
    .swatch-btn { position: absolute; z-index: 1; inset-inline-start: calc(-1 * var(--_reach)); display: grid; place-items: center; inline-size: var(--_target); block-size: var(--_target); border-radius: max(min(var(--pm-radius-chip), var(--pm-radius-control)), min(var(--pm-radius-control), var(--_h) / 2) - var(--_h) * .2); background: none; box-shadow: none; }
    .swatch-btn > .pm-color-preview { inline-size: calc(var(--_h) * .7); block-size: calc(var(--_h) * .7); border-radius: inherit; }
    .swatch-btn::after { content: ""; position: absolute; inset: min(0px, (100% - var(--pm-touch-min-sm, 0px)) / 2); }
    .popup { padding: var(--pm-space-3); }
    .popup[data-sheet] { padding: calc(var(--pm-space-6) + var(--pm-space-1)) var(--pm-space-4) max(var(--pm-space-4), var(--pm-safe-bottom, 0px)); }
    .popup[data-sheet]:popover-open { display: grid; justify-items: center; }
  `];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    mobile: { reflect: true, converter: inheritedBoolean },
    alpha: { type: Boolean }, inline: { type: Boolean, reflect: true }, swatches: { type: Object, converter: (text: string | null) => text }, placeholder: {},
    open: { type: Boolean, reflect: true }, _hsva: { state: true }, _text: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Native mobile pattern on phones; not set means as the ancestors say, `false` opts out. */
  declare mobile?: boolean | undefined;
  /** Allow transparency (adds an alpha slider; value becomes #rrggbbaa when not opaque). */
  declare alpha: boolean;
  /** Render the panel inline instead of in a popup. */
  declare inline: boolean;
  /** Preset colours: comma-separated or a JSON array. */
  declare swatches?: string | string[] | undefined;
  declare placeholder?: string | undefined;
  /** The popup is open. Setting it opens or closes it. */
  declare open: boolean;
  declare _hsva: Hsva;
  declare _text?: string | undefined;
  #detach?: (() => void) | undefined;
  #dragging = false;

  constructor() { super(); this.alpha = false; this.inline = false; this.open = false; this._hsva = { h: 0, s: 0, v: 0, a: 1 }; }

  get #swatchList(): string[] {
    const s = this.swatches;
    if (!s) return [];
    if (Array.isArray(s)) return s;
    try { const j = JSON.parse(s); if (Array.isArray(j)) return j; } catch { /* comma list */ }
    return s.split(',').map((x) => x.trim()).filter(Boolean);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Typed text belongs to the value it was typed over: a value set from outside (or a form reset) replaces it.
    if (changed.has('value')) this._text = undefined;
    if (this.open && (this.off || this.readonly || this.inline)) this.open = false;
    if (changed.has('value') && !this.#dragging) {
      const c = parseColor(this.value);
      if (c && toHex(c) !== toHex(this._hsva)) this._hsva = this.alpha ? c : { ...c, a: 1 };
    }
  }

  protected override syncValidity(set?: PropertyKey) {
    const c = this.control;
    if (!c) return;
    // Typed text belongs to the value it was typed over: one that a script has just set replaces it.
    if (set === 'value') this._text = undefined;
    if (this._text !== undefined && this._text.trim() && !parseColor(this._text)) this.internals.setValidity({ customError: true }, translate(this, 'Enter a colour like #7c5cff.'), c);
    else if (this.required && !this.value) this.internals.setValidity({ valueMissing: true }, translate(this, 'Please choose a colour.'), c);
    else this.internals.setValidity({});
  }

  #set(c: Hsva, commit: boolean) {
    this._hsva = c;
    const hex = toHex(this.alpha ? c : { ...c, a: 1 });
    this._text = undefined;
    if (hex !== this.value) { this.value = hex; this.emit('pm-input', { value: hex }); }
    if (commit) this.emit('pm-change', { value: this.value });
  }

  #commitText() {
    if (this._text === undefined) return;
    const c = parseColor(this._text);
    if (c) this.#set(this.alpha ? c : { ...c, a: 1 }, true);
    else if (!this._text.trim() && this.value) { this.value = ''; this._text = undefined; this.emit('pm-change', { value: '' }); }
  }

  #escape = closeOnEscape(this);
  /** Open the popup. */
  show() { if (!this.off && !this.readonly && !this.inline) this.open = true; }
  /** Close the popup; `focus` moves focus back to the field. */
  hide(focus = false) { this.open = false; if (focus) this.control?.focus(); }
  /** Open the popup when closed, close it when open. */
  toggle() { if (this.open) this.hide(); else this.show(); }
  /**
   * Close the popup.
   * @deprecated Use `hide()`: `open` is the property that says whether the popup is open.
   */
  close(focus = false) { deprecated('pm-color-picker `close()`', '0.3.0', '`hide()`'); this.hide(focus); }

  #shown = false;
  /** The popup opened or closed: tell the page once per change. */
  #announce() {
    if (this.open === this.#shown) return;
    this.#shown = this.open;
    this.emit(this.open ? 'pm-open' : 'pm-close');
  }

  override formResetCallback() { this._text = undefined; super.formResetCallback(); }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.inline) return;
    const popup = this.renderRoot.querySelector<HTMLElement>('.popup');
    const anchor = this.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!popup || !anchor) return;
    if (this.open) {
      showPopup(popup);
      if (!this.#detach) {
        const off = attachBelow(popup, anchor, { matchWidth: false, sheet: true });
        const drag = enableSheetDrag(popup, () => this.hide(true), { beside: () => { this.hide(); anchor.querySelector('button')?.focus(); } });
        this.#detach = () => { off(); drag(); };
      }
      if (changed.has('open')) this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.pm-color-area-thumb')?.focus());
    } else { this.#detach?.(); this.#detach = undefined; hidePopup(popup); }
    this.#announce();
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#detach?.(); }

  #areaPointer(e: On<HTMLElement, PointerEvent>) {
    if (this.off || this.readonly) return;
    const area = e.currentTarget;
    const move = (ev: PointerEvent) => {
      const r = area.getBoundingClientRect();
      this.#set({ ...this._hsva, s: clamp((ev.clientX - r.left) / r.width), v: clamp(1 - (ev.clientY - r.top) / r.height) }, false);
    };
    area.setPointerCapture(e.pointerId);
    this.#dragging = true;
    move(e);
    const up = () => {
      this.#dragging = false;
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', up);
      area.removeEventListener('pointercancel', up);
      this.emit('pm-change', { value: this.value });
    };
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', up);
    area.addEventListener('pointercancel', up);
    area.querySelector<HTMLElement>('.pm-color-area-thumb')?.focus();
  }

  #areaKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.1 : 0.01;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const c = { ...this._hsva };
    if (e.key === 'ArrowRight') c.s = clamp(c.s + (rtl ? -step : step));
    else if (e.key === 'ArrowLeft') c.s = clamp(c.s - (rtl ? -step : step));
    else if (e.key === 'ArrowUp') c.v = clamp(c.v + step);
    else if (e.key === 'ArrowDown') c.v = clamp(c.v - step);
    else if (e.key === 'Enter' && !this.inline) { e.preventDefault(); this.hide(true); return; }
    else return;
    e.preventDefault();
    this.#set(c, true);
  }

  async #eyedrop() {
    const ED = eyeDropper();
    if (!ED) return;
    try { const r = await new ED().open(); const c = parseColor(r.sRGBHex); if (c) this.#set({ ...c, a: this._hsva.a }, true); } catch { /* cancelled */ }
  }

  #panel() {
    const c = this._hsva;
    const [r, g, b] = hsvaToRgb(c);
    const solid = `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
    const hasEye = typeof eyeDropper() === 'function';
    const sw = this.#swatchList;
    const dis = this.off || this.readonly;
    return html`<div class="pm-color-panel" part="panel">
      <div class="pm-color-area" part="area" style=${`--_hue: ${Math.round(c.h)}`} @pointerdown=${this.#areaPointer}>
        <span class="pm-color-area-thumb" role="slider" tabindex=${dis ? -1 : 0} aria-label=${translate(this, 'Saturation and brightness')}
          aria-valuetext=${translate(this, 'Saturation {saturation}%, brightness {brightness}%', { saturation: Math.round(c.s * 100), brightness: Math.round(c.v * 100) })}
          aria-valuenow=${Math.round(c.s * 100)} aria-valuemin="0" aria-valuemax="100" aria-disabled=${dis ? 'true' : nothing}
          style=${`left: ${c.s * 100}%; top: ${(1 - c.v) * 100}%; background: ${solid}`} @keydown=${this.#areaKey}></span>
      </div>
      <div class="pm-color-sliders">
        ${hasEye ? html`<button type="button" class="pm-input-action" aria-label=${translate(this, 'Pick a colour from the screen')} ?disabled=${dis} @click=${this.#eyedrop}>
          ${lineIcon('M2 22l1-1h3l9-9M3 21v-3l9-9M15 6l3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4z')}</button>` : nothing}
        <div class="pm-color-tracks">
          <input type="range" class="pm-color-hue" aria-label=${translate(this, 'Hue')} min="0" max="360" step="1" .value=${live(String(Math.round(c.h)))} ?disabled=${dis}
            @input=${(e: On<HTMLInputElement>) => this.#set({ ...this._hsva, h: +e.currentTarget.value }, false)}
            @change=${() => this.emit('pm-change', { value: this.value })} />
          ${this.alpha ? html`<input type="range" class="pm-color-alpha" aria-label=${translate(this, 'Opacity')} min="0" max="100" step="1" style=${`--_solid: ${solid}`}
            .value=${live(String(Math.round(c.a * 100)))} ?disabled=${dis} aria-valuetext=${`${Math.round(c.a * 100)}%`}
            @input=${(e: On<HTMLInputElement>) => this.#set({ ...this._hsva, a: +e.currentTarget.value / 100 }, false)}
            @change=${() => this.emit('pm-change', { value: this.value })} />` : nothing}
        </div>
        <span class="pm-color-preview" style=${`--_c: ${swatch(this.value)}`} aria-hidden="true"></span>
      </div>
      ${sw.length ? html`<div class="pm-color-swatches" role="group" aria-label=${translate(this, 'Preset colours')}>${sw.map((s) => html`<button type="button" class="pm-color-swatch"
        style=${`--_c: ${swatch(s)}`} aria-label=${s} aria-pressed=${s.toLowerCase() === this.value.toLowerCase() ? 'true' : 'false'} ?disabled=${dis}
        @click=${() => { const p = parseColor(s); if (p) this.#set(this.alpha ? p : { ...p, a: 1 }, true); }}></button>`)}</div>` : nothing}
    </div>`;
  }

  override render() {
    const field = html`<div class="pm-input-group" @keydown=${this.#escape}>
        <button type="button" class="pm-color-swatch swatch-btn" part="trigger"
          aria-label=${this.inline ? translate(this, 'Current colour') : translate(this, 'Open colour picker')} aria-haspopup=${this.inline ? nothing : 'dialog'} aria-expanded=${this.inline ? nothing : this.open ? 'true' : 'false'}
          ?disabled=${this.off || this.readonly} tabindex=${this.inline ? -1 : 0} @click=${() => this.toggle()}><span class="pm-color-preview" style=${`--_c: ${swatch(this.value)}`} aria-hidden="true"></span></button>
        <input data-control part="control" class="pm-input" id=${this.controlId} type="text" autocomplete="off" spellcheck="false"
          .value=${live(this._text ?? this.value)} placeholder=${ifDefined(this.placeholder ?? '#000000')} maxlength="32"
          data-size=${ifDefined(this.size)} ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
          aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())}
          @input=${(e: On<HTMLInputElement>) => { this._text = e.currentTarget.value; }} @change=${() => this.#commitText()}
          @blur=${() => { this.#commitText(); this.onBlur(); }}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') this.#commitText(); else if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); this.show(); } }} />
      </div>`;
    if (this.inline) return this.field(html`${this.#panel()}${field}`);
    return this.field(html`${field}
      <div class="pm-listbox-popup popup" popover="manual" part="popup" role="dialog" aria-label=${this.label ? translate(this, 'Choose {label}', { label: this.label }) : translate(this, 'Choose colour')}
        @keydown=${this.#escape}
        @focusout=${(e: FocusEvent) => { if (holds(this.renderRoot, e.relatedTarget) || holds(this, e.relatedTarget)) return; requestAnimationFrame(() => { if (!holdsFocus(this)) this.hide(); }); }}>
        ${this.open ? this.#panel() : nothing}
      </div>`);
  }
}

defineElement('pm-color-picker', PmColorPicker);

declare global {
  interface HTMLElementTagNameMap {
    'pm-color-picker': PmColorPicker;
  }
}
