import { holds } from '../event-target';
import type { On } from '../listener';
import { composing } from '../composing';
import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import inputCss from '../styles/input';

export interface PmInlineEditEvents {
  'pm-change': { value: string; previous: string };
  'pm-cancel': { value: string };
}

/**
 * Inline edit: text that turns into an input in place, for renaming a project, a title or a table cell.
 *
 * Click the text or its pencil button (or focus it and press Enter) to edit. Enter or the tick saves, Escape or the
 * cross cancels, and leaving the field saves. Empty values are refused when `required` is set. Your code stores the
 * value: listen for `pm-change`.
 * @tag pm-inline-edit
 * @fires pm-change - A new value was saved.
 * @fires pm-cancel - Editing ended without a new value: it was cancelled, or the text was left as it was.
 * @csspart base - The text shown while not editing.
 * @csspart input - The input shown while editing.
 * @example <pm-inline-edit label="Project name" value="Website redesign"></pm-inline-edit>
 */
export class PmInlineEdit extends PmElement<PmInlineEditEvents> {
  static override componentName = 'inline-edit';
  static override styles = [...PmElement.styles, toneCss, buttonCss, inputCss, css`
    :host { display: inline-flex; max-inline-size: 100%; vertical-align: middle; }
    .view { display: inline-flex; align-items: center; gap: var(--pm-space-1); max-inline-size: 100%; }
    .pencil { opacity: 0; }
    .view:hover .pencil, .pencil:focus-visible { opacity: 1; }
    @media (hover: none) { .pencil { opacity: 1; } }
    .edit { display: inline-flex; align-items: center; gap: var(--pm-space-1); max-inline-size: 100%; }
    .edit .pm-input { inline-size: var(--pm-inline-edit-width, 16rem); min-inline-size: 0; font: inherit; }
    .err { color: var(--pm-color-danger-text); font-size: var(--pm-font-size-xs); }
  `];
  static override properties: PropertyDeclarations = {
    value: {}, label: {}, placeholder: {}, required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, maxlength: { type: Number },
    saveLabel: { attribute: 'save-label' }, cancelLabel: { attribute: 'cancel-label' },
    _editing: { state: true }, _error: { state: true },
  };
  /** The current text. */
  declare value: string;
  /** Accessible name, e.g. "Project name" (required for accessibility). */
  declare label: string;
  /** Shown while the value is empty. */
  declare placeholder?: string | undefined;
  /** Refuse to save an empty value. */
  declare required: boolean;
  /** Not editable. */
  declare disabled: boolean;
  /** Longest allowed value, in characters. */
  declare maxlength?: number | undefined;
  /** Accessible name of the save (tick) button. */
  declare saveLabel: string;
  /** Accessible name of the cancel (cross) button. */
  declare cancelLabel: string;
  declare _editing: boolean;
  declare _error: boolean;
  #draft = '';
  /** The text that the person was given to change. */
  #given = '';

  constructor() { super(); this.value = ''; this.label = 'Text'; this.required = false; this.disabled = false; this.saveLabel = 'Save'; this.cancelLabel = 'Cancel'; this._editing = false; this._error = false; }

  /** True while the input is shown. */
  get editing() { return this._editing; }
  /** Show the input and select its text. */
  async edit() {
    if (this.disabled || this._editing) return;
    this.#draft = this.#given = this.value;
    this._error = false;
    this._editing = true;
    await this.updateComplete;
    const input = this.renderRoot.querySelector<HTMLInputElement>('input');
    input?.focus();
    input?.select();
  }
  /** Save what was typed. Returns false when the value is refused. A text that was not changed is left as it is, with `pm-cancel`. */
  save(): boolean { return this.#save(true); }
  #save(refocus: boolean) {
    if (!this._editing) return true;
    const next = this.#draft.trim(), previous = this.value;
    const untouched = this.#draft === this.#given;
    if (this.required && !(untouched ? this.#given : next)) { this._error = true; return false; }
    // Nothing to save. Also when the app has another value by now: the person has not said a word about it.
    if (untouched || next === previous) { this.#cancel(refocus); return true; }
    this._editing = false;
    this._error = false;
    this.value = next;
    this.emit('pm-change', { value: next, previous });
    if (refocus) this.#refocus();
    return true;
  }
  /** Leave the input without saving. */
  cancel() { this.#cancel(true); }
  #cancel(refocus: boolean) {
    if (!this._editing) return;
    this._editing = false;
    this._error = false;
    this.emit('pm-cancel', { value: this.value });
    if (refocus) this.#refocus();
  }
  #refocus() { this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.text')?.focus()); }

  #onKey(e: KeyboardEvent) {
    if (composing(e)) return;
    if (e.key === 'Enter') { e.preventDefault(); this.save(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.cancel(); }
  }
  #onLeave(e: FocusEvent) {
    // Moving to the tick or cross is not leaving.
    if (holds(this.renderRoot, e.relatedTarget)) return;
    if (!this.#save(false)) this.#cancel(false);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Locked while it is open: what was typed can no longer be saved.
    if (this.disabled) this._editing = this._error = false;
  }

  override render() {
    const label = defaultMessage(this, 'label', this.label, 'Text');
    const icon = (d: string) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}/></svg>`;
    if (this._editing) {
      // The focus stays in the text while a button is pressed. (Safari gives a button no focus: the text would be left, and saved, before the cross hears of the press.)
      const keep = (e: Event) => e.preventDefault();
      return html`<span class="edit" @focusout=${this.#onLeave}>
        <input class="pm-input" part="input" data-size="sm" .value=${this.#draft} aria-label=${label} placeholder=${this.placeholder ?? nothing}
          maxlength=${this.maxlength ?? nothing} aria-invalid=${this._error ? 'true' : nothing} aria-describedby=${this._error ? 'err' : nothing}
          @input=${(e: On<HTMLInputElement>) => { this.#draft = e.currentTarget.value; if (this._error) this._error = false; }}
          @keydown=${this.#onKey}>
        <button type="button" class="pm-button" data-variant="soft" data-size="sm" data-icon aria-label=${defaultMessage(this, 'save-label', this.saveLabel, 'Save')} @mousedown=${keep} @click=${() => this.save()}>${icon('M5 12.5l4.5 4.5L19 7.5')}</button>
        <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label=${defaultMessage(this, 'cancel-label', this.cancelLabel, 'Cancel')} @mousedown=${keep} @click=${() => this.cancel()}>${icon('M6 6l12 12M18 6L6 18')}</button>
        ${this._error ? html`<span class="err" id="err" role="alert">${translate(this, '{label} cannot be empty.', { label })}</span>` : nothing}
      </span>`;
    }
    const value = this.value || (this.placeholder ?? translate(this, 'Empty'));
    return html`<span class="view">
      <span class="text pm-input-text" part="base" role="button" tabindex=${this.disabled ? -1 : 0} aria-label=${translate(this, '{label}: {value}. Edit', { label, value })}
        aria-disabled=${this.disabled ? 'true' : nothing} ?data-empty=${!this.value} @click=${() => this.edit()}
        @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'F2') { e.preventDefault(); this.edit(); } }}>${value}</span>
      ${this.disabled ? nothing : html`<button type="button" class="pm-button pencil" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon tabindex="-1" aria-hidden="true" @click=${() => this.edit()}>${icon('M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3zM14 7l3 3')}</button>`}
    </span>`;
  }
}

defineElement('pm-inline-edit', PmInlineEdit);

declare global {
  interface HTMLElementTagNameMap {
    'pm-inline-edit': PmInlineEdit;
  }
}
