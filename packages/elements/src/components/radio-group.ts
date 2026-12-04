import { html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { SafeHTMLElement, defineElement } from '../base';
import { PmFormControl } from './form-control';
import checkboxCss from '../styles/checkbox';
import helpersCss from '../styles/helpers';

/**
 * Radio group: choose one option from a short list.
 *
 * Declare choices as `<pm-radio value="x">Label</pm-radio>` children; the group renders native radios in one shadow
 * root so arrow-key navigation and `name` grouping work natively. `variant="card"` shows each choice as a selectable
 * card; add `description` to a `<pm-radio>` for a second line.
 * @tag pm-radio-group
 * @example <pm-radio-group label="Plan" name="plan" value="pro"><pm-radio value="free">Free</pm-radio><pm-radio value="pro">Pro</pm-radio></pm-radio-group>
 */
export class PmRadioGroup extends PmFormControl {
  static override styles = [...PmFormControl.styles, checkboxCss, helpersCss];
  static override componentName = 'radio-group';
  static override properties: PropertyDeclarations = { orientation: { reflect: true }, variant: { reflect: true } };
  declare orientation: 'vertical' | 'horizontal';
  /** list (default) or card. */
  declare variant?: 'list' | 'card';
  #items: { value: string; label: string; description: string; disabled: boolean }[] = [];
  #observer?: MutationObserver;

  constructor() {
    super();
    this.orientation = 'vertical';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver(() => { this.#read(); this.requestUpdate(); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
  }
  #read() {
    this.#items = [...this.querySelectorAll('pm-radio')].map((r) => ({
      value: r.getAttribute('value') ?? '',
      label: r.textContent?.trim() ?? '',
      description: r.getAttribute('description') ?? '',
      disabled: r.hasAttribute('disabled'),
    }));
  }

  protected override get control() {
    return this.renderRoot?.querySelector<HTMLInputElement>('input') ?? null;
  }

  override render() {
    const name = this.controlId;
    return html`<fieldset class="pm-field" part="field" style="border:0;margin:0;padding:0;min-inline-size:0"
      aria-describedby=${ifDefined(this.describedBy())}>
      ${this.label ? html`<legend class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} part="label"
            style="padding:0;margin-block-end:var(--pm-space-1-5);font-size:var(--pm-font-size-sm);font-weight:var(--pm-font-weight-medium)">${this.label}${this.required ? html`<span aria-hidden="true" style="color:var(--pm-color-danger-text)"> *</span>` : nothing}</legend>` : nothing}
      <div class=${this.variant === 'card' ? 'pm-choice-grid' : this.orientation === 'horizontal' ? 'pm-cluster' : 'pm-stack'} style="--pm-gap:var(--pm-space-2)">
        ${this.#items.map(
          (it, i) => html`<label class="pm-check-label" ?data-card=${this.variant === 'card'}>
            <input type="radio" class="pm-radio" name=${name} value=${it.value}
              .checked=${live(it.value === this.value)}
              ?disabled=${this.disabled || it.disabled}
              ?required=${this.required && i === 0}
              @change=${() => { this.value = it.value; this.onChange(); }} />
            <span class="pm-check-text"><span>${it.label}</span>${it.description ? html`<span class="pm-check-desc">${it.description}</span>` : nothing}</span></label>`,
        )}
      </div>
      ${this.hint ? html`<span class="pm-hint" id=${`${this.controlId}-hint`}>${this.hint}</span>` : nothing}
    </fieldset>`;
  }
}

/**
 * Choice declaration for `pm-radio-group` (renders nothing itself).
 * @tag pm-radio
 * @attr {string} value - Value submitted when chosen.
 * @attr {string} description - Second line under the label (card variant).
 * @attr {boolean} disabled - Disable this choice.
 * @slot - Choice label (text).
 */
export class PmRadio extends SafeHTMLElement {
  // Not in the constructor: an element that gives itself an attribute there cannot be made with `createElement`,
  // which is how React, Vue, Solid and Angular make it.
  connectedCallback() { this.hidden = true; }
}

defineElement('pm-radio-group', PmRadioGroup);
defineElement('pm-radio', PmRadio);
