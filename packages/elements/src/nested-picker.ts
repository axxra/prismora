import { css, html, nothing, type PropertyDeclarations } from 'lit';
import type { Size } from './base';
import { FieldValidity } from './field-validity';
import { attachBelow, hidePopup, showPopup } from './floating';
import { defaultMessage, msg as translate } from './messages';
import { enableSheetDrag } from './sheet';
import fieldCss from './styles/field';
import inputCss from './styles/input';
import listboxCss from './styles/listbox';
import pickersCss from './styles/pickers';
import sheetCss from './styles/sheet';
import { transitionSheet } from './transition-sheet';
import { PmFieldElement } from './components/field-element';

/**
 * A field whose button opens a list of nested options (cascader, tree select): its label, the button with the choice,
 * and the popup that opens and closes. What is in the list, and the keys that move in it, are the element's own.
 */
export abstract class PmNestedPicker<E extends object = Record<never, never>> extends PmFieldElement<E> {
  static override shadowRootOptions = { ...PmFieldElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmFieldElement.styles, transitionSheet, fieldCss, inputCss, listboxCss, sheetCss, pickersCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { _open: { state: true } };

  abstract value: string;
  abstract placeholder: string;
  abstract hint?: string | undefined;
  abstract error?: string | undefined;
  abstract size?: Size | undefined;
  abstract required: boolean;
  abstract hideLabel: boolean;
  declare _open: boolean;

  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.off && !this.readonly && !this.answered(),
    missingMessage: () => translate(this, 'Please choose an option.'), anchor: () => this.#button,
  });
  /** The value when first connected (a move in the page is not a new default). */
  #default?: string | undefined;
  #detach?: (() => void) | undefined;

  /** Whether an option has the value. */
  protected abstract answered(): boolean;
  /** The list is about to open: where it starts. */
  protected abstract begin(): void;
  protected abstract onKey: (e: KeyboardEvent) => void;

  constructor() { super(); this._open = false; }
  override connectedCallback() { super.connectedCallback(); this.#default ??= this.value; this.addEventListener('focusout', this.#onFocusOut); }
  override disconnectedCallback() { super.disconnectedCallback(); this.removeEventListener('focusout', this.#onFocusOut); this.#release(); }
  formResetCallback() { this.value = this.#default ?? ''; this.resetDone(); }

  get #button() { return this.renderRoot.querySelector<HTMLElement>('button'); }
  #release() { this.#detach?.(); this.#detach = undefined; }
  #onFocusOut = () => { queueMicrotask(() => { if (!this.matches(':focus-within')) this.closeList(); }); };
  protected openList(): void {
    if (this._open || this.off || this.readonly) return;
    this.begin();
    this._open = true;
  }
  protected closeList(focus = false): void {
    if (!this._open) return;
    this._open = false;
    if (focus) this.#button?.focus();
  }

  /** After a draw: the popup is under the button, or a sheet on a phone. Whether it is open. */
  protected placeList(matchWidth = true): boolean {
    const popup = this.renderRoot.querySelector<HTMLElement>('.pm-listbox-popup');
    const button = this.#button;
    if (!popup || !button) return false;
    if (this._open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, button, { matchWidth, sheet: true, drag: (el) => enableSheetDrag(el, () => this.closeList(true)) });
    } else { this.#release(); hidePopup(popup); }
    return this._open;
  }

  /** The label, and the button with the choice. `list` is the id of what it opens, `active` that of the option the keys are at. */
  protected trigger([label, own]: [name: string, shown: boolean], list: string, active: string | undefined, text: string | undefined, count: unknown = nothing) {
    return html`<span class=${this.hideLabel || !own ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${label}</span>
      <button type="button" class="pm-input pm-picker-trigger" part="base" data-size=${this.size ?? nothing} role="combobox" aria-haspopup="tree" aria-expanded=${String(this._open)} aria-controls=${list}
        aria-labelledby="l v" aria-describedby=${this.field.describedBy ?? nothing} aria-invalid=${this.field.invalid ? 'true' : nothing} aria-readonly=${this.readonly ? 'true' : nothing} ?disabled=${this.off}
        aria-activedescendant=${this._open && active ? active : nothing}
        @click=${() => (this._open ? this.closeList() : this.openList())} @keydown=${this.onKey}>
        <span class="pm-picker-value" id="v" ?data-placeholder=${!text}>${text || defaultMessage(this, 'placeholder', this.placeholder, 'Select…')}</span>${count}
      </button>`;
  }
}
