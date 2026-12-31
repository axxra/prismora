import type { On } from '../listener';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import splitterCss from '../styles/splitter';

export interface PmSplitterEvents { 'pm-resize': { position: number } }

/**
 * Resizable split view (window splitter pattern). Two panes, a draggable separator with arrow-key support
 * (±1%, Shift ±10%, Home/End to the limits, Enter to collapse/restore).
 *
 * Without a drag, a press on the separator goes to `min`, the next to `max`, and one more back to where it was.
 *
 * `collapse="start"` or `collapse="end"` folds that pane away: the other fills the whole box and the separator goes,
 * until the attribute is removed (a panel the reader closes, or one pane at a time on a narrow screen). The folded
 * pane stays in the document, so what it holds (a frame's page, an editor) keeps its state. `flush` draws no frame:
 * for a split view that fills a window, or one inside another's pane.
 * @tag pm-splitter
 * @slot start - First pane.
 * @slot end - Second pane.
 * @attr {'start' | 'end'} collapse - The pane folded away; the other fills the box.
 * @attr {boolean} flush - No border or background of its own.
 * @fires pm-resize - Position changed. `detail.position` is the percent of the first pane.
 * @csspart separator - The bar between the panes, which is dragged.
 * @example <pm-splitter position="30" label="Sidebar"><nav slot="start">…</nav><main slot="end">…</main></pm-splitter>
 */
export class PmSplitter extends PmElement<PmSplitterEvents> {
  static override componentName = 'splitter';
  static override styles = [...PmElement.styles, splitterCss, css`:host { display: block; min-block-size: 12rem; } .pm-splitter { block-size: 100%; }`];
  static override properties: PropertyDeclarations = {
    position: { type: Number, reflect: true }, min: { type: Number }, max: { type: Number },
    orientation: { reflect: true }, label: {}, disabled: { type: Boolean, reflect: true },
    collapse: { reflect: true }, flush: { type: Boolean, reflect: true },
  };
  /** Size of the first pane in percent. */
  declare position: number;
  declare min: number;
  declare max: number;
  /** horizontal = side by side (vertical bar); vertical = stacked. */
  declare orientation: 'horizontal' | 'vertical';
  /** Accessible name of the separator (names the first pane). */
  declare label?: string | undefined;
  declare disabled: boolean;
  /** The pane folded away (the other fills the box), or none. */
  declare collapse?: 'start' | 'end' | undefined;
  /** No border or background of its own. */
  declare flush: boolean;
  #restore = 50;
  constructor() { super(); this.position = 50; this.min = 10; this.max = 90; this.orientation = 'horizontal'; this.disabled = false; this.flush = false; }

  /** A place within the limits, as the bar can have it: to a tenth of a percent. */
  #fit(p: number) { return Math.round(Math.min(this.max, Math.max(this.min, p)) * 10) / 10; }
  #set(p: number) {
    const v = this.#fit(p);
    if (v === this.position) return;
    this.position = v;
    this.emit('pm-resize', { position: v });
  }

  #onPointer(e: On<HTMLElement, PointerEvent>) {
    const bar = e.currentTarget;
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-splitter');
    if (!box || this.disabled || e.button !== 0) return;
    bar.setPointerCapture(e.pointerId);
    const vert = this.orientation === 'vertical';
    const rtl = getComputedStyle(this).direction === 'rtl';
    // A hand that trembles on the bar does not drag it.
    let dragged = false;
    const move = (ev: PointerEvent) => {
      dragged ||= Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 3;
      if (!dragged) return;
      const r = box.getBoundingClientRect();
      const p = vert ? (ev.clientY - r.top) / r.height : rtl ? (r.right - ev.clientX) / r.width : (ev.clientX - r.left) / r.width;
      this.#set(p * 100);
    };
    const up = (ev: PointerEvent) => {
      bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); box.removeAttribute('data-dragging');
      if (!dragged && ev.type === 'pointerup') this.#next();
    };
    box.setAttribute('data-dragging', '');
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', up);
    bar.addEventListener('pointercancel', up);
    e.preventDefault();
    bar.focus();
  }

  /** A press on the bar without a drag: to its least, to its greatest, and back to where it was. */
  #next() {
    const { position } = this;
    const [min, max] = [this.#fit(this.min), this.#fit(this.max)];
    if (position > min && position < max) this.#restore = position;
    this.#set(position <= min ? max : position < max ? min : this.#restore);
  }

  #onKey(e: KeyboardEvent) {
    if (this.disabled) return;
    const step = e.shiftKey ? 10 : 1;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const vert = this.orientation === 'vertical';
    const dec = vert ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
    const inc = vert ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === dec) this.#set(this.position - step);
    else if (e.key === inc) this.#set(this.position + step);
    else if (e.key === 'Home') this.#set(this.min);
    else if (e.key === 'End') this.#set(this.max);
    else if (e.key === 'Enter') {
      if (this.position > this.#fit(this.min)) { this.#restore = this.position; this.#set(this.min); } else this.#set(this.#restore);
    } else return;
    e.preventDefault();
  }

  override render() {
    const at = this.#fit(this.position);
    const folded = this.collapse === 'start' || this.collapse === 'end' ? this.collapse : undefined;
    return html`<div class="pm-splitter" part="base" data-orientation=${this.orientation} data-collapse=${folded ?? nothing} ?data-flush=${this.flush} style=${`--_pos: ${at}%`}>
      <div class="pm-splitter-pane" part="start" ?hidden=${folded === 'start'}><slot name="start"></slot></div>
      <div class="pm-splitter-bar" part="separator" role="separator" ?hidden=${folded !== undefined} tabindex=${this.disabled ? -1 : 0}
        aria-orientation=${this.orientation === 'vertical' ? 'horizontal' : 'vertical'} aria-label=${this.label ?? translate(this, 'Resize')}
        aria-valuenow=${at} aria-valuemin=${this.min} aria-valuemax=${this.max} aria-disabled=${this.disabled ? 'true' : 'false'}
        @pointerdown=${this.#onPointer} @keydown=${this.#onKey}></div>
      <div class="pm-splitter-pane" part="end" ?hidden=${folded === 'end'}><slot name="end"></slot></div>
    </div>`;
  }
}

defineElement('pm-splitter', PmSplitter);

declare global {
  interface HTMLElementTagNameMap {
    'pm-splitter': PmSplitter;
  }
}
