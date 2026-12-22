import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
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
 * loads them again. A `value` set before they arrive is kept.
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
  // The sheet's trigger: a button that looks like the select (its text, the chevron).
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, selectCss, listboxCss, sheetCss, css`
    .pm-select[data-trigger] { display: flex; align-items: center; inline-size: 100%; text-align: start; background-image: var(--pm-chevron, var(--_chevron));
      background-repeat: no-repeat; background-size: 1em; background-position: right var(--_px) center; padding-inline-end: calc(var(--_px) + 1.5em); }
    .pm-select[data-trigger]:dir(rtl) { background-position: left var(--_px) center; }
    .pm-select[data-trigger] > span { flex: 1; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .pm-select[data-trigger][data-empty] > span { color: var(--pm-color-fg-muted); }
  `];
  static override componentName = 'select';
  static override properties: PropertyDeclarations = {
    transition: { reflect: true },
    placeholder: {}, autocomplete: {}, options: { type: Array }, src: {}, loader: { attribute: false }, mapOption: { attribute: false },
    optionsPath: { attribute: 'options-path' }, valueKey: { attribute: 'value-key' }, labelKey: { attribute: 'label-key' }, groupKey: { attribute: 'group-key' },
  };
  /** Empty first choice shown until a value is picked (required selects then fail validation until chosen). */
  /** How its list opens and closes (see the Transitions docs); unset, it scales from the field. */
  declare transition?: TransitionName | undefined;
  declare placeholder?: string | undefined;
  /** Browser autofill hint, as on a native select (e.g. "country", "shipping country"). */
  declare autocomplete?: string | undefined;
  /** Choices as data: strings, `{ value, label, disabled }`, or `{ group, options: [...] }`. */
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
      return list.map((item) => this.mapOption?.(item) ?? this.#toOption(item));
    },
    done: (opts) => {
      const groups = new Map<string | undefined, SelectOption[]>();
      for (const o of opts) { if (!groups.has(o.group)) groups.set(o.group, []); groups.get(o.group)!.push(o); }
      this.options = [...groups].flatMap(([g, list]): NonNullable<PmSelect['options']> => (g ? [{ group: g, options: list }] : list));
      this.#read(true, true);
      this.emit('pm-load', { options: opts });
    },
    failed: (error) => this.emit('pm-load-error', { error }),
  });
  #toOption(item: unknown): SelectOption & { group?: string | undefined } {
    if (item == null || typeof item !== 'object') return { value: String(item), label: String(item) };
    const value = String(field(item, [this.valueKey, 'value', 'id']) ?? '');
    const group = field(item, [this.groupKey, 'group']);
    return { value, label: String(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value), ...(group != null ? { group: String(group) } : {}),
      ...((item as { disabled?: unknown }).disabled ? { disabled: true } : {}) };
  }
  /** Load the options from `src` / `loader` again. */
  reload() { if (this.src || this.loader) this.#remote.request(null, true); }
  #observer?: MutationObserver | undefined;
  #options: (SelectOption & { group?: string | undefined })[] = [];
  /** Native mobile on a phone: a bottom sheet of the choices instead of the platform's menu. */
  #sheet = false;
  #compact?: MediaQueryList | undefined;
  #offMobile?: (() => void) | undefined;
  #checkSheet = () => { const next = isCompact(this); if (next !== this.#sheet) { this.#sheet = next; this.#picker.close(); this.requestUpdate(); } };
  #picker = new ListPicker(this as never, {
    options: () => this.#options.map((o) => ({ ...o, label: o.label ?? o.value, hint: o.group })),
    value: () => this.value ?? '',
    choose: (v) => { if (this.readonly) return; this.value = v; this.emit('pm-input', { value: v }); this.onChange(); },
    label: () => this.label ?? this.placeholder ?? msg(this, 'Options'),
    searchable: () => this.#options.length > 12,
  });

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver((records) => { this.#read(records.some(optionGone)); this.requestUpdate(); });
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

  /** The sheet's trigger is a button: a required select with no choice is missing a value all the same. */
  protected override syncValidity() {
    if (!this.#sheet) { super.syncValidity(); return; }
    const anchor = this.control ?? undefined;
    if (this.error) this.internals.setValidity({ customError: true }, this.error, anchor);
    else if (this.required && !this.value && !this.off) this.internals.setValidity({ valueMissing: true }, msg(this, 'Please select an item in the list.'), anchor);
    else this.internals.setValidity({});
  }

  #sheetTrigger() {
    const a = this.#picker.triggerAttrs();
    const chosen = this.#options.find((o) => o.value === this.value);
    const text = chosen ? (chosen.label ?? chosen.value) : this.#remote.loading ? msg(this, 'Loading…') : (this.placeholder ?? '');
    return html`<button type="button" data-control data-trigger part="control" class="pm-select" id=${this.controlId}
      data-size=${ifDefined(this.size)} ?data-empty=${!chosen} ?disabled=${this.off} role="combobox" aria-haspopup="listbox"
      aria-expanded=${a.expanded} aria-controls=${a.controls} aria-activedescendant=${a.active ?? nothing}
      aria-required=${this.required ? 'true' : nothing} aria-invalid=${this.showInvalid ? 'true' : nothing}
      aria-describedby=${ifDefined(this.describedBy())} aria-readonly=${this.readonly ? 'true' : nothing}
      @click=${(e: Event) => { if (!this.readonly) this.#picker.toggle(e.currentTarget as HTMLElement); }}
      @keydown=${(e: KeyboardEvent) => { if (!this.readonly) this.#picker.onKey(e, e.currentTarget as HTMLElement); }}
      @blur=${this.onBlur}><span lang=${chosen?.lang || nothing} dir=${chosen?.dir || nothing}>${text}</span></button>${this.#picker.render()}`;
  }

  /**
   * The options, from `options` or the `<option>` children. `reconcile`: the options were replaced (`options` set,
   * an option removed, a list loaded), so a value that is no longer offered goes: what the
   * select shows, what it holds and what it sends stay one. It becomes the placeholder (empty, which `required`
   * refuses), else the first option that can be chosen, as a native select shows. Options still arriving (the parser,
   * a list loading) are not a replacement. A completed empty response clears the old value.
   */
  #read(reconcile = false, loaded = false) {
    const replacing = loaded || this.#options.length > 0;
    const opts = [...this.querySelectorAll('option')];
    const norm = (o: string | SelectOption, group?: string) => (typeof o === 'string' ? { value: o, label: o, group } : { ...o, label: o.label ?? o.value, group });
    this.#options = this.options?.length
      ? this.options.flatMap((o) => (typeof o === 'object' && 'group' in o ? o.options.map((x) => norm(x, o.group)) : [norm(o)]))
      : opts.map((o) => ({ ...optionText(o), value: o.value, label: o.label || o.textContent?.trim() || o.value, disabled: o.disabled || !!o.closest('optgroup:disabled'), group: (o.parentElement as HTMLOptGroupElement | null)?.closest('optgroup')?.label }));
    if (!this.value && !this.placeholder && !((this.src || this.loader) && !this.options?.length)) {
      const selected = opts.find((o) => !o.disabled && o.selected && o.hasAttribute('selected'))?.value ?? this.#options.find(o => !o.disabled)?.value;
      if (selected !== undefined) this.value = selected;
    }
    if (reconcile && this.value && (replacing || this.#options.length) && (loaded || !this.#remote.loading) && !this.#options.some((o) => o.value === this.value)) {
      this.value = this.placeholder ? '' : (this.#options.find((o) => !o.disabled)?.value ?? '');
    }
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if ((changed.has('src') || changed.has('loader')) && (this.src || this.loader)) this.#remote.request(null, true);
    if (changed.has('options')) {
      if (typeof this.options === 'string') { try { this.options = JSON.parse(this.options); } catch { this.options = []; } }
      this.#read(true);
    }
  }

  #groups(): [string | undefined, SelectOption[]][] {
    const out: [string | undefined, SelectOption[]][] = [];
    for (const o of this.#options) {
      const last = out[out.length - 1];
      if (last && last[0] === o.group) last[1].push(o); else out.push([o.group, [o]]);
    }
    return out;
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    // The options are drawn by `selected` attributes, and an `<option>` reused for another value (a list replaced or
    // loaded) can keep the browser's earlier choice in Firefox: the select then shows one value and holds another.
    const select = this.renderRoot.querySelector('select');
    const value = this.value ?? '';
    if (select && select.value !== value && [...select.options].some((o) => o.value === value)) select.value = value;
  }

  override render() {
    if (this.#sheet) return this.field(this.#sheetTrigger());
    const chosen = this.#options.find((o) => o.value === this.value);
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
    >
      ${this.#remote.loading && !this.#options.length ? html`<option value="" selected disabled>${msg(this, 'Loading…')}</option>`
        : this.#remote.error && !this.#options.length ? html`<option value="" selected disabled>${msg(this, "Couldn't load options")}</option>` : nothing}
      ${this.placeholder ? html`<option value="" ?selected=${!this.value} disabled hidden>${this.placeholder}</option>` : nothing}
      ${this.#groups().map(([g, list]) => {
        const items = list.map((o) => html`<option lang=${o.lang || nothing} dir=${o.dir || nothing} value=${o.value} ?disabled=${o.disabled} ?selected=${o.value === this.value}>${o.label}</option>`);
        return g ? html`<optgroup label=${g}>${items}</optgroup>` : items;
      })}
    </select>`);
  }
}

/** A change that takes an option away: an `<option>` or `<optgroup>` removed (or a node holding one). */
const optionGone = (r: MutationRecord) => (r.target instanceof HTMLOptionElement
  || (r.type === 'characterData' && r.target.parentElement instanceof HTMLOptionElement))
  || [...r.removedNodes].some((n) => n instanceof Element && (n.localName === 'option' || n.localName === 'optgroup' || !!n.querySelector('option')));

defineElement('pm-select', PmSelect);

declare global {
  interface HTMLElementTagNameMap {
    'pm-select': PmSelect;
  }
}
