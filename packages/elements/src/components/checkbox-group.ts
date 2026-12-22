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

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmCheckboxGroupEvents extends PmFormControlEvents { 'pm-input': never; 'pm-change': { value: string; values: string[] } }

/**
 * Checkbox group: choose any number of options under one label.
 *
 * Declare options as `<pm-choice value="x">` children. `value` is the chosen values joined with commas (`values`
 * is the list itself, right also when a value holds a comma); the form receives one entry per chosen value under `name`. `required` needs at least one choice; `min` / `max` limit how
 * many. `variant="card"` shows options as cards with an optional description.
 * @tag pm-checkbox-group
 * @fires pm-change - The selection changed. `detail.values` lists the chosen values; `detail.value` joins them with commas.
 * @example <pm-checkbox-group label="Notify me about" name="topics" value="mentions"><pm-choice value="mentions">Mentions</pm-choice><pm-choice value="replies">Replies</pm-choice></pm-checkbox-group>
 */
export class PmCheckboxGroup extends PmChoiceGroup<PmCheckboxGroupEvents> {
  static override styles = [...PmChoiceGroup.styles, utilityCss, checkboxCss, helpersCss];
  static override componentName = 'checkbox-group';
  static override properties: PropertyDeclarations = { orientation: { reflect: true }, variant: { reflect: true }, min: { type: Number }, max: { type: Number } };
  declare orientation: 'vertical' | 'horizontal';
  /** list (default) or card. */
  declare variant?: 'list' | 'card' | undefined;
  /** Fewest options that must be chosen. */
  declare min?: number | undefined;
  /** Most options that can be chosen; the rest are disabled once reached. */
  declare max?: number | undefined;
  #items: { value: string; label: string; description: string; disabled: boolean }[] = [];
  #observer?: MutationObserver | undefined;

  constructor() { super(); this.orientation = 'vertical'; }

  #chosen = new ValueList();
  /**
   * The chosen values as a list, each exactly as its option has it. Setting it sets `value` (joined with commas).
   * `value` is the short way to write a selection (`value="a,b"`, or a JSON array); read `values` when an option's
   * value can hold a comma.
   */
  get values(): string[] { return this.#chosen.read(this.value); }
  // Another list can have the same text (['a,b'] and ['a', 'b'] are both "a,b"): it is drawn and sent all the same.
  set values(v: string[]) { this.value = this.#chosen.write(v); this.requestUpdate(); }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver((records) => { this.#read(records.some(optionGone)); this.requestUpdate(); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'description', 'disabled'] });
  }
  override disconnectedCallback(): void { super.disconnectedCallback(); this.#observer?.disconnect(); }
  /**
   * The options, from the `pm-choice` children. `reconcile`: an option was taken away, and a
   * choice of one that is no longer offered goes with it, so what is checked, what is sent and what `required` counts
   * stay one list. Only then: options that are still arriving (the parser, a framework's first render) take nothing.
   */
  #read(reconcile = false) {
    this.#items = [...this.querySelectorAll('pm-choice')].map((r) => ({
      value: r.getAttribute('value') ?? '', label: r.textContent?.trim() ?? '', description: r.getAttribute('description') ?? '', disabled: r.hasAttribute('disabled'),
    }));
    if (!reconcile) return;
    const offered = new Set(this.#items.map((i) => i.value));
    const chosen = this.values;
    const kept = chosen.filter((v) => offered.has(v));
    if (kept.length !== chosen.length) this.values = kept;
  }

  protected override get control() { return this.renderRoot?.querySelector<HTMLInputElement>('input') ?? null; }

  protected override syncFormValue() {
    const data = new FormData();
    if (this.name) for (const v of this.values) data.append(this.name, v);
    this.internals.setFormValue(data, this.#chosen.state(this.value));
  }
  protected override syncValidity() {
    const c = this.control;
    if (!c) return;
    const n = this.values.length;
    const min = Math.max(this.min ?? 0, this.required ? 1 : 0);
    if (this.error) this.internals.setValidity({ customError: true }, this.error, c);
    else if (n < min) this.internals.setValidity({ valueMissing: true }, min === 1 ? translate(this, 'Please choose at least one option.') : translate(this, 'Please choose at least {n} options.', { n: min }), c);
    else if (this.max !== undefined && n > this.max) this.internals.setValidity({ rangeOverflow: true }, translate(this, 'Please choose at most {n} options.', { n: this.max }), c);
    else this.internals.setValidity({});
  }

  #toggle(value: string, on: boolean) {
    const set = new Set(this.values);
    if (on) set.add(value); else set.delete(value);
    // Keep the declared order.
    this.values = this.#items.map((i) => i.value).filter((v) => set.has(v));
    this.onChange({ value: this.value, values: this.values });
  }
  override render() {
    const chosen = new Set(this.values);
    const full = this.max !== undefined && chosen.size >= this.max;
    const card = this.variant === 'card';
    const message = this.error || (this.showInvalid ? this.internals.validationMessage : '');
    return this.group(
      this.#items.map((it) => html`<label class="pm-check-label" ?data-card=${card} data-size=${ifDefined(this.size)}>
            <input type="checkbox" class="pm-checkbox" value=${it.value} .checked=${live(chosen.has(it.value))}
              ?disabled=${this.off || it.disabled || (full && !chosen.has(it.value))} aria-invalid=${message ? 'true' : nothing}
              @change=${(e: Event) => { if (this.readonly) { (e.target as HTMLInputElement).checked = chosen.has(it.value); return; } this.#toggle(it.value, (e.target as HTMLInputElement).checked); }} />
            <span class="pm-check-text"><span>${it.label}</span>${it.description ? html`<span class="pm-check-desc">${it.description}</span>` : nothing}</span></label>`),
      card ? 'pm-choice-grid' : this.orientation === 'horizontal' ? 'pm-cluster' : 'pm-stack',
    );
  }
}

/**
 * A change that takes an option away: a `pm-choice` removed (or a node holding one). A choice given another value is
 * not one taken away: it can be given its value back.
 */
const optionGone = (r: MutationRecord) => (r.attributeName === 'value' && r.target instanceof Element && r.target.localName === 'pm-choice') || [...r.removedNodes].some((n) => n instanceof Element && (n.localName === 'pm-choice' || !!n.querySelector('pm-choice')));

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
