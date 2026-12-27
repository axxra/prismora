import type { On } from '../listener';
import { msg as translate } from '../messages';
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
import { ValueList } from '../value-list';
import { shownValues, withHidden } from '../choices';

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmCheckboxGroupEvents extends PmFormControlEvents { 'pm-input': never; 'pm-change': { value: string; values: string[] } }

/**
 * Checkbox group: choose any number of options under one label.
 *
 * Declare options as `<pm-choice value="x">` children. `value` is the chosen values joined with commas (`values`
 * is the list itself, right also when a value holds a comma); the form receives one entry per chosen value under `name`. `required` needs at least one choice; `min` / `max` limit how
 * many. `variant="card"` shows options as cards with an optional description.
 *
 * The chosen values are kept while the options change. One that no option has is not on screen, not sent and not
 * counted; it stays in `values`, and is ticked again when an option has it.
 * @tag pm-checkbox-group
 * @fires pm-change - The selection changed. `detail.values` lists the chosen values; `detail.value` joins them with commas.
 * @example <pm-checkbox-group label="Notify me about" name="topics" value="mentions"><pm-choice value="mentions">Mentions</pm-choice><pm-choice value="replies">Replies</pm-choice></pm-checkbox-group>
 */
export class PmCheckboxGroup extends PmChoiceGroup<PmCheckboxGroupEvents> {
  static override styles = [...PmChoiceGroup.styles, utilityCss, checkboxCss, helpersCss];
  static override componentName = 'checkbox-group';
  static override properties: PropertyDeclarations = { orientation: { reflect: true }, variant: { reflect: true }, min: { type: Number }, max: { type: Number }, values: { attribute: false, noAccessor: true, state: true } };
  declare orientation: 'vertical' | 'horizontal';
  /** list (default) or card. */
  declare variant?: 'list' | 'card' | undefined;
  /** Fewest options that must be chosen. */
  declare min?: number | undefined;
  /** Most options that can be chosen; the rest are disabled once reached. */
  declare max?: number | undefined;
  #items: { value: string; label: string; description: string; disabled: boolean }[] = [];
  /** The values of the options there are now. */
  #offered: ReadonlySet<string> = new Set();
  #observer?: MutationObserver | undefined;

  constructor() { super(); this.orientation = 'vertical'; }

  #chosen = new ValueList();
  /**
   * The chosen values as a list, each exactly as its option has it. Setting it sets `value` (joined with commas).
   * `value` is the short way to write a selection (`value="a,b"`, or a JSON array); read `values` when an option's
   * value can hold a comma. The list also holds a chosen value that no option has now.
   */
  get values(): string[] { return this.#chosen.read(this.value); }
  // Another list can have the same text (['a,b'] and ['a', 'b'] are both "a,b"): it is drawn and sent all the same.
  set values(v: string[]) { this.value = this.#chosen.write(v); this.requestUpdate(); }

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
    this.#offered = new Set(this.#items.map((i) => i.value));
  }
  /** The chosen values that are on screen: what is sent and counted (see choices.ts). */
  #shown() { return shownValues(this.values, this.#offered); }

  protected override get control() { return this.renderRoot?.querySelector<HTMLInputElement>('input') ?? null; }

  protected override syncFormValue() {
    const data = new FormData();
    if (this.name) for (const v of this.#shown()) data.append(this.name, v);
    this.setFormValue(data, this.#chosen.state(this.value));
  }
  protected override restore(text: string) { this.value = this.#chosen.write(text); }
  protected override syncValidity() {
    // Without an option there is no input to point at, and a required choice is missing all the same.
    const c = this.control ?? undefined;
    const n = this.#shown().length;
    const min = Math.max(this.min ?? 0, this.required ? 1 : 0);
    if (n < min) this.internals.setValidity({ valueMissing: true }, min === 1 ? translate(this, 'Please choose at least one option.') : translate(this, 'Please choose at least {n} options.', { n: min }), c);
    else if (this.max !== undefined && n > this.max) this.internals.setValidity({ rangeOverflow: true }, translate(this, 'Please choose at most {n} options.', { n: this.max }), c);
    else this.internals.setValidity({});
  }

  #toggle(value: string, on: boolean) {
    const set = new Set(this.#shown());
    if (on) set.add(value); else set.delete(value);
    // Keep the declared order.
    this.values = withHidden([...this.#offered].filter((v) => set.has(v)), this.values, this.#offered);
    this.onChange({ value: this.value, values: this.values });
  }
  override render() {
    const chosen = new Set(this.#shown());
    const full = this.max !== undefined && chosen.size >= this.max;
    const card = this.variant === 'card';
    return this.group(
      this.#items.map((it) => html`<label class="pm-check-label" ?data-card=${card} data-size=${ifDefined(this.size)}>
            <input type="checkbox" class="pm-checkbox" value=${it.value} .checked=${live(chosen.has(it.value))}
              ?disabled=${this.off || it.disabled || (full && !chosen.has(it.value))} aria-invalid=${this.showInvalid ? 'true' : nothing}
              @change=${(e: On<HTMLInputElement>) => { if (this.readonly) { e.currentTarget.checked = chosen.has(it.value); return; } this.#toggle(it.value, e.currentTarget.checked); }} />
            <span class="pm-check-text"><span>${it.label}</span>${it.description ? html`<span class="pm-check-desc">${it.description}</span>` : nothing}</span></label>`),
      card ? 'pm-choice-grid' : this.orientation === 'horizontal' ? 'pm-cluster' : 'pm-stack',
    );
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
const CHOICE_ATTRS = { value: String, description: String, disabled: Boolean } as const;
export interface PmChoice extends AttributeProps<typeof CHOICE_ATTRS> {}
attributeProperties(PmChoice, CHOICE_ATTRS);
defineElement('pm-choice', PmChoice);

declare global {
  interface HTMLElementTagNameMap {
    'pm-checkbox-group': PmCheckboxGroup;
    'pm-choice': PmChoice;
  }
}
