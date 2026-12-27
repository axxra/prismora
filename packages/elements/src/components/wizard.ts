import type { PmSteps } from './steps';
import { holds } from '../event-target';
import type { On } from '../listener';
import { endless } from '../attribute-properties';
import { composing } from '../composing';
import toneCss from '../styles/tone';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement, nextId } from '../base';
import buttonCss from '../styles/button';
import wizardCss from '../styles/wizard';
import { isSentence, sentence } from '../sentence';
import { slotState } from '../slot';
import './steps';
import { claimEnter } from '../enter-submit';

/** UI text; override any of it with the `strings` property (e.g. for translations). `{n}` and `{total}` are filled in. */
export const WIZARD_STRINGS = {
  back: 'Back',
  next: 'Next',
  finish: 'Finish',
  progress: 'Step {n} of {total}',
  steps: 'Progress',
} as const;
export type WizardStrings = Record<keyof typeof WIZARD_STRINGS, string>;

export interface PmWizardEvents {
  'pm-change': { index: number; previous: number };
  'pm-invalid': { index: number };
  'pm-finish': void;
}

/** A field a step checks: a native control that takes part in validation, or a form-associated element. */
interface Checked { willValidate?: boolean | undefined; checkValidity(): boolean; reportValidity(): boolean; validate?(): boolean }
type Field = Element & Checked;
const isField = (el: Element): el is Field => {
  const f: Element & Partial<Checked> = el;
  if (typeof f.checkValidity !== 'function' || typeof f.reportValidity !== 'function') return false;
  if (typeof f.willValidate === 'boolean') return f.willValidate;
  // An element that is form-associated but does not say whether it validates: it does unless it is disabled.
  return 'formAssociated' in el.constructor && el.constructor.formAssociated === true && !el.matches(':disabled');
};

/**
 * Wizard: a form in steps, with a step indicator, Back / Next / Finish and each step checked before the next.
 *
 * Put a `<pm-wizard-step label="…">` per step in it, with the step's fields inside. Next checks the fields of the
 * current step with the browser's own constraint validation (`required`, `type`, `pattern`, `min`, and the same on
 * Prismora's form controls): an invalid step stays, shows its messages, moves focus to the first invalid field and is
 * marked in the indicator. Back never checks. Enter in a text field goes to the next step, after the field has had the key: an open list chooses its option first. On the last step Finish
 * checks every step, fires `pm-finish` and, unless that is cancelled, submits the form the wizard is in. When the step
 * changes, focus moves to its title, so a screen reader reads where the person is ("Step 2 of 3").
 * @tag pm-wizard
 * @slot - `<pm-wizard-step>` elements, one per step.
 * @csspart base - The whole wizard.
 * @csspart steps - The step indicator (`<pm-steps>`).
 * @csspart body - The current step: its count, title and fields.
 * @csspart title - The current step's title.
 * @csspart footer - The row of buttons.
 * @fires pm-change - The current step changed (`index`, and the `previous` one). Cancel it to stay. When the current step itself is taken out, it tells which one is there now.
 * @fires pm-invalid - Next or Finish found an invalid field in step `index`.
 * @fires pm-finish - Finish was pressed and every step is valid. Cancel it to keep the form from being submitted.
 * @example <pm-wizard label="New project"><pm-wizard-step label="Project"><pm-input label="Name" required></pm-input></pm-wizard-step><pm-wizard-step label="Team"><pm-input label="Invite by email" type="email"></pm-input></pm-wizard-step></pm-wizard>
 */
export class PmWizard extends PmElement<PmWizardEvents> {
  static override componentName = 'wizard';
  static override styles = [...PmElement.styles, toneCss, buttonCss, wizardCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    current: { type: Number, converter: endless, reflect: true }, label: {}, strings: { attribute: false },
    _steps: { state: true }, _invalid: { state: true },
  };
  /** Index (0-based) of the step on show. It follows that step when others are added or taken out. */
  declare current: number;
  /** Accessible name of the wizard, e.g. "New project". */
  declare label?: string | undefined;
  /** UI text (Back, Next, Finish, "Step {n} of {total}"); see `WIZARD_STRINGS`. */
  declare strings: Partial<WizardStrings>;
  declare _steps: PmWizardStep[];
  declare _invalid: ReadonlySet<PmWizardStep | undefined>;
  /** The step on show with its number: none while `current` is a number that no step has (yet). */
  #open?: { step: PmWizardStep; at: number } | undefined;
  #id = nextId('wiz');
  /** The step changed by someone's action: focus its title once it is drawn. */
  #focusTitle = false;

  constructor() {
    super();
    this.current = 0; this.strings = {}; this._steps = []; this._invalid = new Set();
    // An Enter that moves the wizard on is claimed on the way down, so the field does not submit the form with it,
    // and acted on on the way up, after the field: an open list has chosen its option, a date field has taken its text.
    this.addEventListener('keydown', this.#claim, { capture: true });
    this.addEventListener('keydown', this.#onKey);
    // A step marked invalid is unmarked as soon as its fields are fixed.
    this.addEventListener('input', this.#recheck);
    this.addEventListener('change', this.#recheck);
  }

  #t(key: keyof WizardStrings, vars: Record<string, unknown> = {}) {
    return (this.strings?.[key] ?? translate(this, WIZARD_STRINGS[key])).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
  }

  get #index() { return Math.min(Math.max(0, Math.floor(Number(this.current) || 0)), Math.max(0, this._steps.length - 1)); }

  /** The fields of a step that take part in validation. */
  #fields(i: number): Field[] {
    const step = this._steps[i];
    return step ? [...step.querySelectorAll('*')].filter(isField) : [];
  }

  #mark(i: number, invalid: boolean) {
    const step = this._steps[i];
    if (this._invalid.has(step) === invalid) return;
    const next = new Set(this._invalid);
    if (invalid) next.add(step); else next.delete(step);
    this._invalid = next;
  }

  /** Check the fields of step `index` (default: the current one); `report` shows the messages, focuses the first invalid field and fires `pm-invalid`. */
  validate(index = this.#index, report = true): boolean {
    const [first, ...others] = this.#fields(index).filter((f) => !f.checkValidity());
    this.#mark(index, !!first);
    if (!first) return true;
    if (report) {
      // Every invalid field shows its message; the first one is also focused and announced.
      for (const f of others) f.validate?.();
      // A Prismora field shows its own message and is described by it: focus it, without the browser's popup on top.
      // A native control has only the popup.
      if (first.validate) { first.validate(); if (first instanceof HTMLElement) first.focus(); } else first.reportValidity();
      this.emit('pm-invalid', { index });
    }
    return false;
  }

  /** Go to step `index`. Going forward checks every step on the way and stops at the first invalid one. */
  goTo(index: number): boolean {
    const from = this.#index;
    const to = Math.min(Math.max(0, Math.floor(index)), this._steps.length - 1);
    if (to === from || to < 0) return false;
    for (let i = from; i < to; i++) {
      if (!this.validate(i, false)) {
        // Its fields are shown first, so the first invalid one can take focus.
        if (i !== from) this.#show(i);
        void this.updateComplete.then(() => this.validate(i));
        return false;
      }
    }
    return this.#show(to);
  }

  #show(to: number): boolean {
    const previous = this.#index;
    if (!this.emit('pm-change', { index: to, previous }, { cancelable: true })) return false;
    this.#focusTitle = true;
    this.current = to;
    return true;
  }

  /** The next step, after checking this one (Finish on the last step). */
  next(): boolean { return this.#index >= this._steps.length - 1 ? this.finish() : this.goTo(this.#index + 1); }
  /** The step before, without checking this one. */
  back(): boolean { return this.#index > 0 && this.#show(this.#index - 1); }

  /** Check every step; when all are valid fire `pm-finish` and, unless it is cancelled, submit the form around the wizard. */
  finish(): boolean {
    for (let i = 0; i < this._steps.length; i++) {
      if (this.validate(i, false)) continue;
      if (i !== this.#index) this.#show(i);
      void this.updateComplete.then(() => this.validate(i));
      return false;
    }
    if (!this.emit('pm-finish', undefined, { cancelable: true })) return false;
    this.closest('form')?.requestSubmit();
    return true;
  }

  /** An Enter in a text field of a step: the wizard's, as it would submit a one-page form. Buttons, text areas and the like keep theirs. */
  #mine(e: KeyboardEvent): boolean {
    if (e.key !== 'Enter' || e.defaultPrevented || composing(e) || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return false;
    const target = e.composedPath()[0];
    if (!(target instanceof HTMLInputElement) || ['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'color', 'range'].includes(target.type)) return false;
    return this._steps.some((s) => holds(s, e.target));
  }
  #claim = (e: KeyboardEvent) => { if (this.#mine(e)) claimEnter(e); };
  #onKey = (e: KeyboardEvent) => {
    // A field that used the key (a combobox choosing the highlighted option) has prevented its default: not a move.
    if (!this.#mine(e)) return;
    e.preventDefault();
    e.stopPropagation();
    this.next();
  };

  #recheck = () => {
    const i = this.#index;
    if (this._invalid.has(this._steps[i]) && this.#fields(i).every((f) => f.checkValidity())) this.#mark(i, false);
  };

  #sync() {
    const steps = [...this.children].filter((c): c is PmWizardStep => c instanceof PmWizardStep);
    if (steps.length === this._steps.length && steps.every((s, i) => s === this._steps[i])) return;
    this._steps = steps;
    // The step on show stays, whatever its number is now, unless the app set another one too. The one that takes the
    // place of a step that is gone is news for the app.
    const open = this.#open;
    if (!open || !steps.length || this.current !== open.at) return;
    const here = steps.indexOf(open.step);
    this.current = here < 0 ? this.#index : here;
    if (here < 0) this.emit('pm-change', { index: this.current, previous: open.at });
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!this.hasUpdated) this.#sync();
  }

  protected override updated(changed: PropertyValues<this>) {
    const at = this.#index;
    const step = this._steps[at];
    this.#open = step && at === this.current ? { step, at } : undefined;
    for (const s of this._steps) { s.hidden = s !== step; s.toggleAttribute('data-invalid', this._invalid.has(s)); }
    if (this.#focusTitle && changed.has('current')) {
      this.#focusTitle = false;
      this.renderRoot.querySelector<HTMLElement>('.pm-wizard-title')?.focus();
    }
  }

  /** Next is one step also when it is double-clicked: the second press would come to the Finish of the last step. */
  #press = (e: MouseEvent) => { if (e.detail < 2) this.next(); };

  override render() {
    const steps = this._steps;
    const at = this.#index;
    const step = steps[at];
    const last = at >= steps.length - 1;
    return html`<div class="pm-wizard" part="base" role="group" aria-label=${this.label ?? nothing}>
      <pm-steps part="steps" .current=${at} clickable label=${this.#t('steps')} @pm-change=${(e: On<PmSteps, CustomEvent<{ index: number }>>) => {
        // The indicator's own event stays inside: the wizard fires its own.
        e.stopPropagation();
        const want = e.detail.index;
        e.currentTarget.current = at;
        if (!this.goTo(want)) this.requestUpdate();
      }}>
        ${steps.map((s) => html`<pm-step label=${s.label ?? ''} description=${s.description ?? nothing} status=${this._invalid.has(s) ? 'error' : nothing}></pm-step>`)}
      </pm-steps>
      <div class="pm-wizard-body" part="body">
        ${step ? html`<div class="pm-wizard-head">
          <p class="pm-wizard-count" id=${`${this.#id}-n`}>${this.#t('progress', { n: at + 1, total: steps.length })}</p>
          <h2 class="pm-wizard-title" part="title" tabindex="-1" aria-describedby=${`${this.#id}-n`}>${step.label}</h2>
        </div>` : nothing}
        <slot @slotchange=${() => this.#sync()}></slot>
      </div>
      <div class="pm-wizard-footer" part="footer">
        ${at > 0 ? html`<button type="button" class="pm-button pm-wizard-back" data-variant="outline" data-tone="neutral" @click=${() => this.back()}>${this.#t('back')}</button>` : nothing}
        <button type="button" class="pm-button pm-wizard-next" @click=${this.#press}>${this.#t(last ? 'finish' : 'next')}</button>
      </div>
    </div>`;
  }
}

/**
 * One step of a `<pm-wizard>`: its title in the step indicator and the fields it holds.
 * @tag pm-wizard-step
 * @slot - The step's fields and text.
 * @example <pm-wizard-step label="Team" description="Who works on it"><pm-input label="Invite by email" type="email"></pm-input></pm-wizard-step>
 */
export class PmWizardStep extends PmElement {
  static override componentName = 'wizard-step';
  static override styles = [...PmElement.styles, sentence, css`:host { display: grid; gap: var(--pm-space-4); min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = { label: {}, description: {} };
  /** Title of the step, in the indicator and above its fields. */
  declare label?: string | undefined;
  /** A line under the title in the indicator. */
  declare description?: string | undefined;

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // The wizard draws the indicator from its steps' titles, and has read them as they start.
    if (this.hasUpdated && this.parentElement instanceof PmWizard) this.parentElement.requestUpdate();
  }

  override render() {
    const text = slotState(this, () => !this.blind && isSentence(this));
    return html`<slot ?data-text=${text.value} @slotchange=${text.changed}></slot>`;
  }
}

defineElement('pm-wizard', PmWizard);
defineElement('pm-wizard-step', PmWizardStep);

declare global {
  interface HTMLElementTagNameMap {
    'pm-wizard': PmWizard;
    'pm-wizard-step': PmWizardStep;
  }
}
