import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, type Size, defineElement } from '../base';
import { HeldValue, textOf } from '../choices';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import fieldCss from '../styles/field';
import segmentedCss from '../styles/segmented';
import { NO_OVERFLOW, overflowOf, overflowRowCss, revealInRow, rowArrow, sameOverflow, stepRow, type Overflow } from '../overflow-row';
import { placeIndicator } from '../indicator';
import { beforePaint } from '../look';
import { childrenState } from '../slot';

export interface PmSegmentedEvents { 'pm-change': { value: string } }

/**
 * Segmented control: pick one of a few options (view switchers, filters). Radio-group semantics, form-associated.
 *
 * More options than fit scroll sideways: arrows with a mouse, a swipe on touch (the edges fade where it goes on), and
 * the chosen option is brought to the middle of the row.
 *
 * The first option is chosen until a `value` is set, and stays so while it is there. A `value` is kept while the
 * options change: when none has it, nothing is chosen or sent, and when one has it again it is chosen again.
 * @tag pm-segmented
 * @slot - `pm-segment` elements.
 * @fires pm-change - Selection changed.
 * @example <pm-segmented label="View" value="grid"><pm-segment value="list">List</pm-segment><pm-segment value="grid">Grid</pm-segment><pm-segment value="board">Board</pm-segment></pm-segmented>
 */
export class PmSegmented extends PmFieldElement<PmSegmentedEvents> {
  static override componentName = 'segmented';
  static override styles = [...PmFieldElement.styles, fieldCss, segmentedCss, overflowRowCss, css`:host { display: inline-flex; vertical-align: middle; max-inline-size: 100%; min-inline-size: 0; }
    .pm-seg-box { position: relative; display: inline-flex; max-inline-size: 100%; min-inline-size: 0; } :host([full]) .pm-seg-box { display: flex; flex: 1; } .pm-field { min-inline-size: 0; grid-template-columns: minmax(0, 1fr); } :host([full]) { display: flex; } :host([full]) .pm-segmented { flex: 1; } :host([full]) .pm-segmented ::slotted(*) { flex: 1; } .pm-field { justify-items: start; } :host([full]) .pm-field { justify-items: stretch; flex: 1; }`];
  static override properties: PropertyDeclarations = { hint: {}, error: {}, required: { type: Boolean, reflect: true },
    value: { reflect: true }, name: { reflect: true }, label: {}, size: { reflect: true }, full: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    _over: { state: true },
  };
  declare _over: Overflow;
  #ro?: ResizeObserver | undefined;
  /** Value of the chosen segment (the first enabled one when unset). */
  declare value?: string | undefined;
  /** Form field name: the value is submitted under it. */
  declare name?: string | undefined;
  /** Accessible name of the group. */
  declare label?: string | undefined;
  /** Control size. */
  declare size?: Size | undefined;
  /** Stretch to the container width. */
  declare full: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Help text under the field, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** The form cannot be submitted until a value is chosen. */
  declare required: boolean;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.#shown()?.value && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please choose an option.'), anchor: () => this.#segments().find((s) => s.tabIndex === 0),
  });
  /** The default is read when first connected: `value` is reflected, so on a move the attribute is the current one. */
  #default?: string | null;
  /** What the app or a person set, apart from the first segment's value that `value` has while nobody did. */
  #held = new HeldValue();
  constructor() { super(); this.full = false; this.disabled = false; this.required = false; this._over = NO_OVERFLOW; }

  // An equal value counts too: an app that sets the segment on show holds it.
  override requestUpdate(...args: Parameters<PmFieldElement['requestUpdate']>): void {
    if (args[0] === 'value') this.#held.heard(this.value);
    super.requestUpdate(...args);
  }

  override connectedCallback() {
    super.connectedCallback();
    if (this.#default !== undefined) { this.requestUpdate(); return; }
    this.#default = this.getAttribute('value');
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('click', this.#activate);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#ro?.disconnect(); this.#ro = undefined; this.#reveal = 'now'; }

  #row() { return this.renderRoot?.querySelector<HTMLElement>('.pm-segmented') ?? null; }
  #setOver = (over = overflowOf(this.#row())) => { if (!sameOverflow(over, this._over)) this._over = over; };
  /** The chosen option is still to come to the middle of the row: at once when the row is first laid out, then after each choice. */
  #reveal: 'now' | 'smooth' | undefined = 'now';
  /** What follows from the sizes of the row and its options. The raised mark slides to the chosen one. */
  #look = () => {
    const row = this.#row();
    const chosen = this.#segments().find((s) => s.checked);
    const over = overflowOf(row);
    const place = placeIndicator(row, chosen);
    const laid = !!row?.clientWidth;
    const reveal = laid && this.#reveal && revealInRow(row, chosen, this.#reveal === 'smooth');
    return () => {
      this.#setOver(over);
      place?.();
      if (reveal) reveal();
      if (laid) this.#reveal = undefined;
    };
  };

  formResetCallback() { this.value = this.#default ?? undefined; this.resetDone(); }
  protected override restore(text: string) { this.value = text; }

  #segments() { return [...this.children].filter((e): e is PmSegment => e instanceof PmSegment); }
  /** The segment on show (see choices.ts): the one of the held value, or the first that can be chosen while nobody set one. */
  #shown(segs = this.#segments()) { return this.#held.shown(segs, (before) => before ?? segs.find((s) => !s.disabled)); }

  override render() {
    const group = html`<div class="pm-seg-box">${rowArrow('left', this._over, () => this.#step('left'))}<div class="pm-segmented" part="base" role="radiogroup" aria-label=${this.named(this.label)[0] || nothing} aria-disabled=${this.off ? 'true' : nothing}
      aria-readonly=${this.readonly ? 'true' : nothing} aria-required=${this.required ? 'true' : nothing} aria-invalid=${this.field.invalid ? 'true' : nothing} aria-describedby=${this.field.describedBy ?? nothing}
      data-size=${this.size ?? nothing} ?data-full=${this.full} ?data-over-left=${this._over.left} ?data-over-right=${this._over.right}
      @scroll=${() => this.#setOver()}><slot @slotchange=${childrenState(this).changed}></slot></div>${rowArrow('right', this._over, () => this.#step('right'))}</div>`;
    return this.hint || this.field.message ? html`<div class="pm-field" part="field">${group}${this.field.messages()}</div>` : group;
  }

  #step(side: 'left' | 'right') { const row = this.#row(); if (row) stepRow(row, side); }

  #observe() {
    const row = this.#row();
    if (!row || typeof ResizeObserver === 'undefined') return;
    // The row's own size and its options' (a label that loads late, a row that was hidden).
    this.#ro = new ResizeObserver(() => this.#look()());
    this.#ro.observe(row);
  }

  /** The segment on show is sent. A held value that no segment has is not; as the form's state it still comes back with the page. */
  protected override syncFormValue() {
    const shown = this.#shown();
    if (!this.#held.value) this.#held.take(this, shown?.value ?? this.#held.value);
    this.setFormValue(shown ? textOf(shown.value) : null, textOf(this.value));
  }
  protected override updated(changed: PropertyValues<this>) {
    if (this.isConnected && !this.#ro) this.#observe();
    if (changed.has('value') && changed.get('value') !== undefined) this.#reveal ??= 'smooth';
    this.#sync();
    super.updated(changed);
  }

  #sync() {
    const segs = this.#segments();
    const shown = this.#shown(segs);
    const focusable = shown && !shown.disabled ? shown : segs.find((s) => !s.disabled);
    for (const s of segs) {
      this.#ro?.observe(s);
      s.checked = s === shown;
      s.groupDisabled = this.off;
      s.groupReadonly = this.readonly;
      s.tabIndex = s === focusable && !this.off ? 0 : -1;
    }
    beforePaint(this, this.#look);
  }

  #select(seg: PmSegment, focus = false) {
    if (seg.disabled || this.off) return;
    if (focus) seg.focus();
    if (seg === this.#shown() || this.readonly) return;
    const value = this.value = textOf(seg.value);
    this.field.touch();
    this.emit('pm-change', { value });
  }

  #activate = (e: Event) => {
    const seg = (e.target as Element).closest?.('pm-segment');
    if (seg instanceof PmSegment) {
      if (e.type === 'keydown') e.preventDefault();
      this.#select(seg);
    }
  };

  #onKey = (e: KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') return this.#activate(e);
    const segs = this.#segments().filter((s) => !s.disabled);
    const i = segs.findIndex((s) => s.tabIndex === 0);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key];
    let next: PmSegment | undefined;
    if (step) next = segs[(i + step + segs.length) % segs.length];
    else if (e.key === 'Home') next = segs[0];
    else if (e.key === 'End') next = segs[segs.length - 1];
    if (!next) return;
    e.preventDefault();
    this.#select(next, true);
  };
}

/**
 * One option of a segmented control.
 * @tag pm-segment
 * @slot - Label (text and/or icon).
 * @example <pm-segment value="grid">Grid</pm-segment>
 */
export class PmSegment extends PmElement {
  static override componentName = 'segment';
  static override styles = [...PmFieldElement.styles, segmentedCss, css`:host { display: inline-flex; border-radius: var(--_corner, var(--pm-radius-control)); outline: none; } :host(:focus-visible) .pm-segment { outline: var(--pm-ring); outline-offset: var(--pm-ring-inset); } @media (forced-colors: active) { :host(:focus-visible) .pm-segment:is([aria-checked="true"], [data-checked]) { outline-color: HighlightText; } } .pm-segment { inline-size: 100%; }`];
  static override properties: PropertyDeclarations = {
    value: { reflect: true }, disabled: { type: Boolean, reflect: true }, label: {},
    checked: { type: Boolean, attribute: false }, groupDisabled: { type: Boolean, attribute: false }, groupReadonly: { type: Boolean, attribute: false },
  };
  declare value: string;
  declare disabled: boolean;
  /** Accessible name for icon-only segments. */
  declare label?: string | undefined;
  declare checked: boolean;
  declare groupDisabled: boolean;
  declare groupReadonly: boolean;
  /** The `aria-label` on the host came from `label` (one the page wrote is not touched). */
  #named = false;
  constructor() { super(); this.value = ''; this.disabled = false; this.checked = false; this.groupDisabled = false; this.groupReadonly = false; }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'radio'); }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // As it starts the control has read it already.
    if (this.hasUpdated && (changed.has('value') || changed.has('disabled')) && this.parentElement instanceof PmSegmented) this.parentElement.requestUpdate();
  }
  protected override updated() {
    this.setAttribute('aria-checked', String(this.checked));
    if (this.label) { this.setAttribute('aria-label', this.label); this.#named = true; }
    else if (this.#named) { this.removeAttribute('aria-label'); this.#named = false; }
    if (this.disabled || this.groupDisabled) this.setAttribute('aria-disabled', 'true');
    else this.removeAttribute('aria-disabled');
  }
  override render() {
    return html`<span class="pm-segment" part="base" ?data-checked=${this.checked} ?data-disabled=${this.disabled || this.groupDisabled} ?data-readonly=${this.groupReadonly}><slot></slot></span>`;
  }
}

defineElement('pm-segmented', PmSegmented);
defineElement('pm-segment', PmSegment);

declare global {
  interface HTMLElementTagNameMap {
    'pm-segmented': PmSegmented;
    'pm-segment': PmSegment;
  }
}
