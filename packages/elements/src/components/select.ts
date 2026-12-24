import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { HeldValue, normalizeOptions, textOf } from '../choices';
import { msg } from '../messages';
import { optionText, type OptionText } from '../option-text';
import { defineElement } from '../base';
import { RemoteRequest, fetchJson, field, pick } from '../remote';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { transitionSheet } from '../transition-sheet';
import inputCss from '../styles/input';
import selectCss from '../styles/select';
import listboxCss from '../styles/listbox';
import sheetCss from '../styles/sheet';
import { ListPicker } from '../list-picker';
import { COMPACT_QUERY, isCompact, onMobileChange } from '../sheet';
import { type TransitionEvents, type TransitionName } from '../transition';

export interface SelectOption extends OptionText { value: string; label?: string | undefined; disabled?: boolean }
/** One choice as it is drawn; `selected` is the mark of an `<option selected>`. */
type Choice = SelectOption & { label: string; group?: string | undefined; selected?: boolean };

export interface PmSelectEvents extends PmFormControlEvents, TransitionEvents {
  'pm-load': { options: (SelectOption & { group?: string | undefined })[] };
  'pm-load-error': { error: unknown };
}

/**
 * Native-backed select for picking one option from a short list, with the platform picker on phones.
 *
 * Options are light-DOM `<option>` / `<optgroup>` children (or the `options` property) mirrored into a native
 * `<select>`, so it keeps the platform picker on phones and full keyboard/autofill support on desktop (customizable
 * via `appearance: base-select` where supported). Set `placeholder` for an empty first choice. For search,
 * multi-select or creating values use `<pm-combobox>`.
 *
 * Native mobile (`mobile` on it or an ancestor, such as `<html mobile>`) on a phone: the choices open as Prismora's
 * bottom sheet (a themed list, swiped down to close, a search field for long lists) instead of the platform's menu.
 *
 * Language menus preserve each option's `lang` and `dir`. Add `data-keywords` to an option for aliases
 * in a searchable sheet, or use `keywords` in the options array.
 *
 * Options from an API: `src="/api/countries"` with `options-path`, `value-key`, `label-key` and `group-key` (or the
 * `loader` property and `mapOption`) loads them once on connect, showing a loading and an error state; `reload()`
 * loads them again.
 *
 * A `value` is kept while the options change: before they arrive, while the list is empty for a moment, and when it
 * lacks the value. Until an option has it the field is empty (the `placeholder`, or blank), sends nothing and is
 * missing when `required`. With no `value` and no `placeholder` it starts as a native select does: at the option
 * marked `selected`, else at the first one, and stays there while that one is offered. An option with an empty value
 * (`<option value="">Choose…</option>`) is a prompt: it can be on show, and a `required` select still needs a choice.
 * A `disabled` prompt sends nothing, as in a native select.
 * @tag pm-select
 * @fires pm-load - Options arrived from the server.
 * @fires pm-load-error - Loading options failed.
 * @fires pm-open-start - The list is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - The list has opened and its enter transition has finished.
 * @fires pm-close-start - The list is closing: still on screen while its exit runs.
 * @fires pm-close-end - The list has closed, after its exit transition.
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its list opens and closes (default scale, from the field; a phone sheet slides up). Where the platform's own list is shown (desktop), the platform opens and closes it: it moves by this choice, and the four events come from the themed list of native mode.
 * @example <pm-select label="Plan"><option value="pro">Pro</option><option value="team">Team</option></pm-select>
 */
export class PmSelect extends PmFormControl<PmSelectEvents> {
  // The sheet's trigger: a button that looks like the select. Its arrow is every trigger's (recipes.css).
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, selectCss, listboxCss, sheetCss, css`
    .pm-select[data-trigger] { display: flex; align-items: center; gap: var(--pm-space-2); inline-size: 100%; text-align: start; }
    .pm-select[data-trigger][data-empty] > span { color: var(--pm-color-fg-muted); }
  `];
  static override componentName = 'select';
  static override properties: PropertyDeclarations = {
    transition: { reflect: true },
    placeholder: {}, autocomplete: {}, options: { type: Array }, src: {}, loader: { attribute: false }, mapOption: { attribute: false },
    optionsPath: { attribute: 'options-path' }, valueKey: { attribute: 'value-key' }, labelKey: { attribute: 'label-key' }, groupKey: { attribute: 'group-key' },
  };
  /** How its list opens and closes (see the Transitions docs); unset, it scales from the field. */
  declare transition?: TransitionName | undefined;
  /** Empty first choice shown until a value is picked (required selects then fail validation until chosen). */
  declare placeholder?: string | undefined;
  /** Browser autofill hint, as on a native select (e.g. "country", "shipping country"). */
  declare autocomplete?: string | undefined;
  /** Choices as data: strings, `{ value, label, disabled }`, or `{ group, options: [...] }`. Values are compared as text: `1` is the same as `"1"`. */
  declare options?: (string | SelectOption | { group: string; options: (string | SelectOption)[] })[];
  /** URL of the options (JSON). */
  declare src?: string | undefined;
  /** Your own options loader (takes precedence over `src`): `async ({ signal }) => items`. */
  declare loader?: (ctx: { signal: AbortSignal }) => Promise<unknown>;
  /** Turn one server item into an option. */
  declare mapOption?: (item: unknown) => SelectOption & { group?: string };
  /** Where the list is in the response (dotted path; empty = the response itself). */
  declare optionsPath?: string | undefined;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string | undefined;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string | undefined;
  /** Item field for the group (`<optgroup>`) label (default `group`). */
  declare groupKey?: string | undefined;
  #remote = new RemoteRequest<null, (SelectOption & { group?: string | undefined })[]>(this, {
    run: async (_q, ctx) => {
      const data = this.loader ? await this.loader(ctx) : await fetchJson(this.src!, ctx.signal);
      const list = pick(data, this.optionsPath);
      if (!Array.isArray(list)) throw new Error(`Expected a list${this.optionsPath ? ` at "${this.optionsPath}"` : ''} of options`);
      return normalizeOptions(list.map((item) => this.mapOption?.(item) ?? this.#toOption(item)));
    },
    done: (opts) => {
      const groups = new Map<string | undefined, SelectOption[]>();
      for (const o of opts) { if (!groups.has(o.group)) groups.set(o.group, []); groups.get(o.group)!.push(o); }
      this.options = [...groups].flatMap(([g, list]): NonNullable<PmSelect['options']> => (g ? [{ group: g, options: list }] : list));
      this.emit('pm-load', { options: opts });
    },
    failed: (error) => this.emit('pm-load-error', { error }),
  });
  #toOption(item: unknown): SelectOption & { group?: string | undefined } | string {
    if (item == null || typeof item !== 'object') return textOf(item);
    const value = textOf(field(item, [this.valueKey, 'value', 'id']));
    const group = field(item, [this.groupKey, 'group']);
    return { value, label: textOf(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value), ...(group != null ? { group: String(group) } : {}),
      ...((item as { disabled?: unknown }).disabled ? { disabled: true } : {}) };
  }
  /** Load the options from `src` / `loader` again. */
  reload() { if (this.src || this.loader) this.#remote.request(null, true); }
  #observer?: MutationObserver | undefined;
  #options: Choice[] = [];
  /** The option on show: the one of the held value, or the default. Undefined: the field is empty. */
  #shown: Choice | undefined;
  /** What the app or a person set, apart from the default that `value` has while nobody did. */
  #held = new HeldValue();
  /** Native mobile on a phone: a bottom sheet of the choices instead of the platform's menu. */
  #sheet = false;
  #compact?: MediaQueryList | undefined;
  #offMobile?: (() => void) | undefined;
  #checkSheet = () => { const next = isCompact(this); if (next !== this.#sheet) { this.#sheet = next; this.#picker.close(); this.requestUpdate(); } };
  #picker = new ListPicker(this as never, {
    options: () => this.#options.map((o) => ({ ...o, hint: o.group })),
    value: () => this.#shown?.value,
    choose: (v) => { if (this.readonly) return; this.value = v; this.emit('pm-input', { value: v }); this.onChange(); },
    label: () => this.label ?? this.placeholder ?? msg(this, 'Options'),
    searchable: () => this.#options.length > 12,
  });

  // An equal value counts too: an app that sets the option on show holds it. Other options are read at once: a form
  // that is sent in the same step has their value. (`#held` is not there yet when the base class starts `value` as empty.)
  override requestUpdate(...args: Parameters<PmFormControl['requestUpdate']>): void {
    if (#held in this) {
      if (args[0] === 'value') this.#held.heard(this.value);
      else if (args[0] === 'options') this.#read();
    }
    super.requestUpdate(...args);
  }

  override connectedCallback(): void {
    // The base class writes an empty value where there is none: nobody set that one.
    this.#held.own(() => super.connectedCallback());
    this.#read();
    this.#observer = new MutationObserver((changes) => {
      // Its own attributes are its properties, which ask for a draw themselves.
      if (changes.some((c) => c.target !== this || c.type !== 'attributes')) { this.#read(); this.requestUpdate(); }
    });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true });
    this.#compact = matchMedia(COMPACT_QUERY);
    this.#compact.addEventListener('change', this.#checkSheet);
    this.#offMobile = onMobileChange(this.#checkSheet);
    this.#sheet = isCompact(this);
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#compact?.removeEventListener('change', this.#checkSheet);
    this.#offMobile?.();
  }

  /** Back to the `value` of the markup, or to the default when it has none. */
  protected override toDefault() {
    super.toDefault();
    if (!this.hasAttribute('value')) this.#held.value = undefined;
  }

  /**
   * What is on show is sent. An empty field and a prompt that cannot be chosen are not, as in a native select. A held
   * value that is not offered still comes back with the page, as the form's state.
   */
  protected override syncFormValue() {
    this.#show();
    const shown = this.#shown;
    this.setFormValue(shown && (shown.value || !shown.disabled) ? shown.value : null, textOf(this.value));
  }

  /** Missing is an empty field and a prompt, wherever it is in the list. A sheet's trigger, a button, knows of neither. */
  protected override syncValidity() {
    const anchor = this.control ?? undefined;
    if (!this.required || this.off || this.#shown?.value) this.internals.setValidity({});
    // A native select that finds itself empty says so in the reader's language.
    else if (!this.#sheet && !anchor?.validity.valid) super.syncValidity();
    else this.internals.setValidity({ valueMissing: true }, msg(this, 'Please select an item in the list.'), anchor);
  }

  #sheetTrigger() {
    const a = this.#picker.triggerAttrs();
    const chosen = this.#shown;
    const text = chosen ? chosen.label : this.#remote.loading ? msg(this, 'Loading…') : (this.placeholder ?? '');
    return html`<button type="button" data-control data-trigger part="control" class="pm-select" id=${this.controlId}
      data-size=${ifDefined(this.size)} ?data-empty=${!chosen} ?disabled=${this.off} role="combobox" aria-haspopup="listbox"
      aria-expanded=${a.expanded} aria-controls=${a.controls} aria-activedescendant=${a.active ?? nothing}
      aria-required=${this.required ? 'true' : nothing} aria-invalid=${this.showInvalid ? 'true' : nothing}
      aria-describedby=${ifDefined(this.describedBy())} aria-readonly=${this.readonly ? 'true' : nothing}
      @click=${(e: Event) => { if (!this.readonly) this.#picker.toggle(e.currentTarget as HTMLElement); }}
      @keydown=${(e: KeyboardEvent) => { if (!this.readonly) this.#picker.onKey(e, e.currentTarget as HTMLElement); }}
      @blur=${this.onBlur}><span lang=${chosen?.lang || nothing} dir=${chosen?.dir || nothing}>${text}</span></button>${this.#picker.render()}`;
  }

  /** The options, from `options` or the `<option>` children, and the one that is on show among them. */
  #read() {
    this.#options = this.options?.length
      ? this.options.flatMap((o): Choice[] => (typeof o === 'object' && 'options' in o ? normalizeOptions(o.options).map((x) => ({ ...x, group: o.group })) : normalizeOptions([o])))
      : [...this.querySelectorAll('option')].map((o) => ({ ...optionText(o), value: o.value, label: o.label || o.textContent?.trim() || o.value, disabled: o.disabled || !!o.closest('optgroup:disabled'),
        selected: o.selected && o.hasAttribute('selected'), group: (o.parentElement as HTMLOptGroupElement | null)?.closest('optgroup')?.label }));
    this.#show();
  }

  /**
   * The option on show (see choices.ts). While nobody set a value it is the default a native select has, and `value` is
   * its value: the last one marked `selected`, even when it is disabled, else the first one that can be chosen. A
   * prompt that comes first is taken without a mark: data has no way to mark one.
   */
  #show() {
    const none = this.placeholder || ((this.src || this.loader) && !this.options?.length);
    this.#shown = this.#held.shown(this.#options, (before) => (none ? undefined
      : this.#options.filter((o) => o.selected).at(-1) ?? before ?? this.#options.find((o, i) => !o.disabled || (!i && !o.value))));
    if (!this.#held.value) this.#held.take(this, this.#shown?.value ?? '');
  }

  /** The option under the mouse has the focus, as the active row of every other list: the keys go on from it. */
  readonly #point = (e: PointerEvent) => {
    const option = e.target;
    if (e.pointerType !== 'touch' && option instanceof HTMLOptionElement && !option.disabled && !option.matches(':focus')) option.focus({ preventScroll: true });
  };

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if ((changed.has('src') || changed.has('loader')) && (this.src || this.loader)) this.#remote.request(null, true);
    this.#show();
  }

  #groups(): [string | undefined, Choice[]][] {
    const out: [string | undefined, Choice[]][] = [];
    for (const o of this.#options) {
      const last = out[out.length - 1];
      if (last && last[0] === o.group) last[1].push(o); else out.push([o.group, [o]]);
    }
    return out;
  }

  protected override updated(changed: PropertyValues<this>): void {
    // The options are drawn by `selected` attributes. The browser keeps the choice of a person before them, Firefox
    // that of an `<option>` reused for another value, and an empty field has none. Before the validity is read.
    const select = this.renderRoot.querySelector('select');
    if (select) {
      const drawn = select.querySelector<HTMLOptionElement>('option[selected]');
      if (!drawn) select.selectedIndex = -1;
      else if (!drawn.selected) drawn.selected = true;
    }
    super.updated(changed);
  }

  override render() {
    if (this.#sheet) return this.field(this.#sheetTrigger());
    const chosen = this.#shown;
    const status = this.#options.length ? '' : this.#remote.loading ? msg(this, 'Loading…') : this.#remote.error ? msg(this, "Couldn't load options") : '';
    // Exactly one option is marked, or none: a placeholder stays while the options load, unless a value waits for them.
    const told = !!status && (!this.placeholder || !!this.value);
    // The button is the browser's own way to draw what is chosen, and lets it be cut short. It only draws: the select
    // is what is pressed, and `inert` says so to what reads the page. A browser that has no such way leaves the button
    // out: so none of its attributes has a value of ours, which Lit would look for.
    return this.field(html`<select
      data-control
      lang=${chosen?.lang || nothing} dir=${chosen?.dir || nothing}
      part="control"
      class="pm-select"
      data-transition=${ifDefined(this.transition)}
      id=${this.controlId}
      name=${ifDefined(this.name)}
      autocomplete=${ifDefined(this.autocomplete as never)}
      data-size=${ifDefined(this.size)}
      ?required=${this.required}
      ?disabled=${this.off}
      aria-invalid=${this.showInvalid ? 'true' : nothing}
      aria-describedby=${ifDefined(this.describedBy())}
      aria-busy=${this.#remote.loading ? 'true' : nothing}
      aria-readonly=${this.readonly ? 'true' : nothing}
      @input=${this.onInput}
      @change=${() => this.onChange()}
      @pointermove=${this.#point}
    ><button inert>${chosen?.label ?? (told ? status : this.placeholder)}</button>
      ${status ? html`<option value="" ?selected=${told} disabled>${status}</option>` : nothing}
      ${this.placeholder ? html`<option value="" ?selected=${!chosen && !told} disabled hidden>${this.placeholder}</option>` : nothing}
      ${this.#groups().map(([g, list]) => {
        const items = list.map((o) => html`<option lang=${o.lang || nothing} dir=${o.dir || nothing} value=${o.value} ?disabled=${o.disabled} ?selected=${o === chosen}>${o.label}</option>`);
        return g ? html`<optgroup label=${g}>${items}</optgroup>` : items;
      })}
    </select>`);
  }
}

defineElement('pm-select', PmSelect);

declare global {
  interface HTMLElementTagNameMap {
    'pm-select': PmSelect;
  }
}
