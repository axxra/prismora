import utilityCss from '../styles/utilities';
import { html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { SafeHTMLElement, defineElement } from '../light-element';
import { PmChoiceGroup } from './choice-group';
import type { PmFormControlEvents } from './form-control';
import checkboxCss from '../styles/checkbox';
import helpersCss from '../styles/helpers';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmRadioGroupEvents extends PmFormControlEvents { 'pm-input': never }

/**
 * Radio group: choose one option from a short list.
 *
 * Declare choices as `<pm-radio value="x">Label</pm-radio>` children; the group renders native radios in one shadow
 * root so arrow-key navigation and `name` grouping work natively. `variant="card"` shows each choice as a selectable
 * card; add `description` to a `<pm-radio>` for a second line.
 * @tag pm-radio-group
 * @example <pm-radio-group label="Plan" name="plan" value="pro"><pm-radio value="free">Free</pm-radio><pm-radio value="pro">Pro</pm-radio></pm-radio-group>
 */
export class PmRadioGroup extends PmChoiceGroup<PmRadioGroupEvents> {
  static override styles = [...PmChoiceGroup.styles, utilityCss, checkboxCss, helpersCss];
  static override componentName = 'radio-group';
  static override properties: PropertyDeclarations = { orientation: { reflect: true }, variant: { reflect: true } };
  declare orientation: 'vertical' | 'horizontal';
  /** list (default) or card. */
  declare variant?: 'list' | 'card' | undefined;
  #items: { value: string; label: string; description: string; disabled: boolean }[] = [];
  #observer?: MutationObserver | undefined;

  constructor() {
    super();
    this.orientation = 'vertical';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver(() => { this.#read(); this.requestUpdate(); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'description', 'disabled'] });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
  }
  #read() {
    const replacing = this.#items.length > 0;
    this.#items = [...this.querySelectorAll('pm-radio')].map((r) => ({
      value: r.getAttribute('value') ?? '',
      label: r.textContent?.trim() ?? '',
      description: r.getAttribute('description') ?? '',
      disabled: r.hasAttribute('disabled'),
    }));
    if (replacing && this.value && !this.#items.some(i => i.value === this.value)) this.value = '';
  }

  protected override get control() {
    return this.renderRoot?.querySelector<HTMLInputElement>('input') ?? null;
  }

  override render() {
    const name = this.controlId;
    return this.group(
      this.#items.map(
      (it, i) => html`<label class="pm-check-label" ?data-card=${this.variant === 'card'} data-size=${ifDefined(this.size)}>
            <input type="radio" class="pm-radio" name=${name} value=${it.value}
              .checked=${live(it.value === this.value)}
              ?disabled=${this.off || it.disabled}
              ?required=${this.required && i === 0}
              @click=${(e: Event) => { if (this.readonly) e.preventDefault(); }}
              @change=${() => { if (this.readonly) { this.requestUpdate(); return; } this.value = it.value; this.onChange(); }} />
            <span class="pm-check-text"><span>${it.label}</span>${it.description ? html`<span class="pm-check-desc">${it.description}</span>` : nothing}</span></label>`,
        ),
      this.variant === 'card' ? 'pm-choice-grid' : this.orientation === 'horizontal' ? 'pm-cluster' : 'pm-stack',
    );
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
const RADIO_ATTRS = { value: String, description: String, disabled: Boolean } as const;
export interface PmRadio extends AttributeProps<typeof RADIO_ATTRS> {}
attributeProperties(PmRadio, RADIO_ATTRS);
defineElement('pm-radio', PmRadio);

declare global {
  interface HTMLElementTagNameMap {
    'pm-radio-group': PmRadioGroup;
    'pm-radio': PmRadio;
  }
}
