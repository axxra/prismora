import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import fieldCss from '../styles/field';
import segmentedCss from '../styles/segmented';

export interface PmSegmentedEvents { 'pm-change': { value: string } }

/**
 * Segmented control: pick one of a few options (view switchers, filters). Radio-group semantics, form-associated.
 * @tag pm-segmented
 * @slot - `pm-segment` elements.
 * @fires pm-change - Selection changed.
 * @example <pm-segmented label="View" value="grid"><pm-segment value="list">List</pm-segment><pm-segment value="grid">Grid</pm-segment><pm-segment value="board">Board</pm-segment></pm-segmented>
 */
export class PmSegmented extends PmFieldElement<PmSegmentedEvents> {
  static override componentName = 'segmented';
  static override styles = [...PmFieldElement.styles, fieldCss, segmentedCss, css`:host { display: inline-flex; max-inline-size: 100%; } .pm-field { min-inline-size: 0; grid-template-columns: minmax(0, 1fr); } :host([full]) { display: flex; } :host([full]) .pm-segmented { flex: 1; } :host([full]) .pm-segmented ::slotted(*) { flex: 1; } .pm-field { justify-items: start; } :host([full]) .pm-field { justify-items: stretch; flex: 1; }`];
  static override properties: PropertyDeclarations = { hint: {}, error: {}, required: { type: Boolean, reflect: true },
    value: { reflect: true }, name: { reflect: true }, label: {}, size: { reflect: true }, full: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
  };
  /** Value of the chosen segment (the first enabled one when unset). */
  declare value?: string;
  /** Form field name: the value is submitted under it. */
  declare name?: string;
  /** Accessible name of the group. */
  declare label?: string;
  /** Control size. */
  declare size?: 'sm' | 'md' | 'lg';
  /** Stretch to the container width. */
  declare full: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Help text under the field, linked to it for screen readers. */
  declare hint?: string;
  /** Custom error message. Setting it marks the field invalid. */
  declare error?: string;
  /** The form cannot be submitted until a value is chosen. */
  declare required: boolean;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.value && !this.disabled && !this.readonly,
    missingMessage: 'Please choose an option.', anchor: () => this.#segments().find((s) => s.tabIndex === 0),
  });
  #default?: string;
  constructor() { super(); this.full = false; this.disabled = false; this.required = false; }

  override connectedCallback() {
    super.connectedCallback();
    this.#default = this.getAttribute('value') ?? undefined;
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('click', this.#onClick);
  }

  formResetCallback() { this.value = this.#default; this.field.reset(); }
  formStateRestoreCallback(v: string) { this.value = v; }
  formDisabledCallback(d: boolean) { this.disabled = d; }

  #segments() { return [...this.children].filter((e): e is PmSegment => e instanceof PmSegment); }

  override render() {
    const group = html`<div class="pm-segmented" part="base" role="radiogroup" aria-label=${this.label ?? nothing} aria-disabled=${this.disabled ? 'true' : nothing}
      aria-readonly=${this.readonly ? 'true' : nothing} aria-required=${this.required ? 'true' : nothing} aria-invalid=${this.field.invalid ? 'true' : nothing} aria-describedby=${this.field.describedBy ?? nothing}
      data-size=${this.size ?? nothing} ?data-full=${this.full}><slot @slotchange=${this.#sync}></slot></div>`;
    return this.hint || this.field.message ? html`<div class="pm-field" part="field">${group}${this.field.messages()}</div>` : group;
  }

  protected override updated() {
    this.#sync();
    this.internals.setFormValue(this.value ?? null);
  }

  #sync = () => {
    const segs = this.#segments();
    if (this.value === undefined && segs.length) this.value = segs.find((s) => !s.disabled)?.value;
    const focusable = segs.find((s) => s.value === this.value && !s.disabled) ?? segs.find((s) => !s.disabled);
    for (const s of segs) {
      s.checked = s.value === this.value;
      s.groupDisabled = this.disabled;
      s.tabIndex = s === focusable && !this.disabled ? 0 : -1;
    }
  };

  #select(seg: PmSegment, focus = false) {
    if (seg.disabled || this.disabled) return;
    if (focus) seg.focus();
    if (seg.value === this.value || this.readonly) return;
    this.value = seg.value;
    this.field.touch();
    this.emit('pm-change', { value: this.value });
  }

  #onClick = (e: Event) => {
    const seg = (e.target as Element).closest?.('pm-segment');
    if (seg instanceof PmSegment) this.#select(seg);
  };

  #onKey = (e: KeyboardEvent) => {
    const segs = this.#segments().filter((s) => !s.disabled);
    const i = segs.findIndex((s) => s.value === this.value);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key];
    let next: PmSegment | undefined;
    if (step) next = segs[(i + step + segs.length) % segs.length];
    else if (e.key === 'Home') next = segs[0];
    else if (e.key === 'End') next = segs[segs.length - 1];
    else if (e.key === ' ' || e.key === 'Enter') { const t = (e.target as Element).closest?.('pm-segment'); if (t instanceof PmSegment) { e.preventDefault(); this.#select(t); } return; }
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
  static override styles = [...PmFieldElement.styles, segmentedCss, css`:host { display: inline-flex; border-radius: var(--pm-radius-control, var(--pm-radius-md)); outline: none; } :host(:focus-visible) .pm-segment { outline: 2px solid var(--pm-color-ring); outline-offset: 1px; } .pm-segment { inline-size: 100%; }`];
  static override properties: PropertyDeclarations = {
    value: { reflect: true }, disabled: { type: Boolean, reflect: true }, label: {},
    checked: { attribute: false }, groupDisabled: { attribute: false },
  };
  declare value: string;
  declare disabled: boolean;
  /** Accessible name for icon-only segments. */
  declare label?: string;
  declare checked: boolean;
  declare groupDisabled: boolean;
  /** The `aria-label` on the host came from `label` (one the page wrote is not touched). */
  #named = false;
  constructor() { super(); this.value = ''; this.disabled = false; this.checked = false; this.groupDisabled = false; }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'radio'); }
  protected override updated() {
    this.setAttribute('aria-checked', String(this.checked));
    if (this.label) { this.setAttribute('aria-label', this.label); this.#named = true; }
    else if (this.#named) { this.removeAttribute('aria-label'); this.#named = false; }
    if (this.disabled || this.groupDisabled) this.setAttribute('aria-disabled', 'true');
    else this.removeAttribute('aria-disabled');
  }
  override render() {
    return html`<span class="pm-segment" part="base" ?data-checked=${this.checked} ?data-disabled=${this.disabled || this.groupDisabled}><slot></slot></span>`;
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
