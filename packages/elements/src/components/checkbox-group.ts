import { html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { SafeHTMLElement, defineElement } from '../base';
import { PmFormControl } from './form-control';
import checkboxCss from '../styles/checkbox';
import helpersCss from '../styles/helpers';

/**
 * Checkbox group: choose any number of options under one label.
 *
 * Declare options as `<pm-choice value="x">` children. `value` is the chosen values joined with commas; the form
 * receives one entry per chosen value under `name`. `required` needs at least one choice; `min` / `max` limit how
 * many. `variant="card"` shows options as cards with an optional description.
 * @tag pm-checkbox-group
 * @fires pm-change - The selection changed. detail: { value, values }
 * @example <pm-checkbox-group label="Notify me about" name="topics" value="mentions"><pm-choice value="mentions">Mentions</pm-choice><pm-choice value="replies">Replies</pm-choice></pm-checkbox-group>
 */
export class PmCheckboxGroup extends PmFormControl {
  static override styles = [...PmFormControl.styles, checkboxCss, helpersCss];
  static override componentName = 'checkbox-group';
  static override properties: PropertyDeclarations = { orientation: { reflect: true }, variant: { reflect: true }, min: { type: Number }, max: { type: Number } };
  declare orientation: 'vertical' | 'horizontal';
  /** list (default) or card. */
  declare variant?: 'list' | 'card';
  /** Fewest options that must be chosen. */
  declare min?: number;
  /** Most options that can be chosen; the rest are disabled once reached. */
  declare max?: number;
  #items: { value: string; label: string; description: string; disabled: boolean }[] = [];
  #observer?: MutationObserver;

  constructor() { super(); this.orientation = 'vertical'; }

  /** The chosen values. */
  get values(): string[] { return this.value ? this.value.split(',').filter(Boolean) : []; }
  set values(v: string[]) { this.value = v.join(','); }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver(() => { this.#read(); this.requestUpdate(); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'description', 'disabled'] });
  }
  override disconnectedCallback(): void { super.disconnectedCallback(); this.#observer?.disconnect(); }
  #read() {
    this.#items = [...this.querySelectorAll('pm-choice')].map((r) => ({
      value: r.getAttribute('value') ?? '', label: r.textContent?.trim() ?? '', description: r.getAttribute('description') ?? '', disabled: r.hasAttribute('disabled'),
    }));
  }

  protected override get control() { return this.renderRoot?.querySelector<HTMLInputElement>('input') ?? null; }

  protected override syncFormValue() {
    const data = new FormData();
    if (this.name) for (const v of this.values) data.append(this.name, v);
    this.internals.setFormValue(data, this.value);
  }
  protected override syncValidity() {
    const c = this.control;
    if (!c) return;
    const n = this.values.length;
    const min = Math.max(this.min ?? 0, this.required ? 1 : 0);
    if (this.error) this.internals.setValidity({ customError: true }, this.error, c);
    else if (n < min) this.internals.setValidity({ valueMissing: true }, min === 1 ? 'Please choose at least one option.' : `Please choose at least ${min} options.`, c);
    else if (this.max !== undefined && n > this.max) this.internals.setValidity({ rangeOverflow: true }, `Please choose at most ${this.max} options.`, c);
    else this.internals.setValidity({});
  }

  #toggle(value: string, on: boolean) {
    const set = new Set(this.values);
    if (on) set.add(value); else set.delete(value);
    // Keep the declared order.
    this.values = this.#items.map((i) => i.value).filter((v) => set.has(v));
    this.onChange();
  }
  protected override onChange() {
    super.onChange();
  }

  override render() {
    const chosen = new Set(this.values);
    const full = this.max !== undefined && chosen.size >= this.max;
    const card = this.variant === 'card';
    const message = this.error || (this.showInvalid ? this.internals.validationMessage : '');
    return html`<fieldset class="pm-field" part="field" style="border:0;margin:0;padding:0;min-inline-size:0" aria-describedby=${ifDefined(this.describedBy())}>
      ${this.label ? html`<legend class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} part="label"
            style="padding:0;margin-block-end:var(--pm-space-1-5);font-size:var(--pm-font-size-sm);font-weight:var(--pm-font-weight-medium)">${this.label}${this.required ? html`<span aria-hidden="true" style="color:var(--pm-color-danger-text)"> *</span>` : nothing}</legend>` : nothing}
      <div class=${card ? 'pm-choice-grid' : this.orientation === 'horizontal' ? 'pm-cluster' : 'pm-stack'} style="--pm-gap:var(--pm-space-2)">
        ${this.#items.map((it) => html`<label class="pm-check-label" ?data-card=${card}>
            <input type="checkbox" class="pm-checkbox" value=${it.value} .checked=${live(chosen.has(it.value))}
              ?disabled=${this.disabled || it.disabled || (full && !chosen.has(it.value))} aria-invalid=${message ? 'true' : nothing}
              @change=${(e: Event) => { if (this.readonly) { (e.target as HTMLInputElement).checked = chosen.has(it.value); return; } this.#toggle(it.value, (e.target as HTMLInputElement).checked); }} />
            <span class="pm-check-text"><span>${it.label}</span>${it.description ? html`<span class="pm-check-desc">${it.description}</span>` : nothing}</span></label>`)}
      </div>
      ${this.hint ? html`<span class="pm-hint" id=${`${this.controlId}-hint`}>${this.hint}</span>` : nothing}
      ${message ? html`<span class="pm-error" id=${`${this.controlId}-err`} role="alert">${message}</span>` : nothing}
    </fieldset>`;
  }
}

/**
 * Option declaration for `pm-checkbox-group` (renders nothing itself).
 * @tag pm-choice
 * @attr {string} value - Value submitted when chosen.
 * @attr {string} description - Second line under the label (card variant).
 * @attr {boolean} disabled - Disable this option.
 * @slot - Option label (text).
 */
export class PmChoice extends SafeHTMLElement {
  // Not in the constructor: an element that gives itself an attribute there cannot be made with `createElement`,
  // which is how React, Vue, Solid and Angular make it.
  connectedCallback() { this.hidden = true; }
}

defineElement('pm-checkbox-group', PmCheckboxGroup);
defineElement('pm-choice', PmChoice);
