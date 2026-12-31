import { html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import { PmFormControl } from './form-control';
import { pressDefaultButton } from '../submit-button';
import inputCss from '../styles/input';

/**
 * Multi-line text input that grows with content (between `rows` and `max-rows`). `show-count` adds a live
 * character counter (announced politely near the limit).
 *
 * Ctrl/⌘+Enter submits the form by pressing its first submit button.
 * @tag pm-textarea
 * @csspart counter - The character counter (with `show-count`).
 * @example <pm-textarea label="Message" rows="4"></pm-textarea>
 */
export class PmTextarea extends PmFormControl {
  static override styles = [...PmFormControl.styles, inputCss];
  static override componentName = 'textarea';
  static override properties: PropertyDeclarations = {
    placeholder: {}, rows: { type: Number }, maxlength: { type: Number }, maxRows: { type: Number, attribute: 'max-rows' },
    showCount: { type: Boolean, attribute: 'show-count' }, autocomplete: {},
  };
  declare placeholder?: string | undefined;
  /** Visible lines before it starts to grow. */
  declare rows?: number | undefined;
  declare maxlength?: number | undefined;
  /** Stop growing after this many lines (then scroll). */
  declare maxRows?: number | undefined;
  /** Show "n / max" under the field. */
  declare showCount: boolean;
  /** Autofill hint (the HTML `autocomplete`). With `off` the browser does not keep the text for Back or a reload either. */
  declare autocomplete?: string | undefined;

  constructor() { super(); this.showCount = false; }

  #onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && this.internals.form) { e.preventDefault(); this.onDone(); pressDefaultButton(this.internals.form); }
  };
  /** The lines it starts with and those it grows to: a field that grows with its text (`field-sizing`) does not go by `rows`. Without either, the sheet says how high it is. */
  get #lines() {
    const { rows, maxRows } = this;
    const size = (end: 'min' | 'max', lines: number) => `${end}-block-size: max(var(--_h), ${lines}lh + 2 * var(--_py) + 2 * var(--pm-border-width, 1px));`;
    return (rows || maxRows ? size('min', Math.min(rows || 4, maxRows || Infinity)) : '') + (maxRows ? size('max', maxRows) : '') || nothing;
  }

  override render() {
    const n = this.value.length;
    const near = !!this.maxlength && n >= this.maxlength * 0.9;
    return this.field(html`<textarea
      data-control
      part="control"
      class="pm-input"
      data-size=${ifDefined(this.size)}
      id=${this.controlId}
      name=${ifDefined(this.name)}

      placeholder=${ifDefined(this.placeholder)}
      rows=${ifDefined(this.rows)}
      style=${this.#lines}
      maxlength=${ifDefined(this.maxlength)}
      autocomplete=${ifDefined(this.autocomplete)}
      ?required=${this.required}
      ?disabled=${this.off}
      ?readonly=${this.readonly}
      aria-invalid=${this.showInvalid ? 'true' : nothing}
      aria-describedby=${ifDefined([this.describedBy(), this.showCount ? `${this.controlId}-count` : ''].filter(Boolean).join(' ') || undefined)}
      @input=${this.onInput}
      @change=${this.onDone}
      @blur=${this.onBlur}
      @keydown=${this.#onKey}
    ></textarea>
    ${this.showCount ? html`<span class="pm-input-counter" part="counter" id=${`${this.controlId}-count`} ?data-over=${!!this.maxlength && n >= this.maxlength}
      aria-live=${near ? 'polite' : 'off'}>${this.maxlength ? `${n} / ${this.maxlength}` : n}</span>` : nothing}`, this.value);
  }
}

defineElement('pm-textarea', PmTextarea);

declare global {
  interface HTMLElementTagNameMap {
    'pm-textarea': PmTextarea;
  }
}
