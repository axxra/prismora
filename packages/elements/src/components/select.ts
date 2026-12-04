import { html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import { RemoteRequest, fetchJson, field, pick } from '../remote';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import inputCss from '../styles/input';
import selectCss from '../styles/select';

export interface SelectOption { value: string; label?: string; disabled?: boolean }

export interface PmSelectEvents extends PmFormControlEvents {
  'pm-load': { options: (SelectOption & { group?: string })[] };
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
 * Options from an API: `src="/api/countries"` with `options-path`, `value-key`, `label-key` and `group-key` (or the
 * `loader` property and `mapOption`) loads them once on connect, showing a loading and an error state; `reload()`
 * loads them again. A `value` set before they arrive is kept.
 * @tag pm-select
 * @fires pm-load - Options arrived from the server.
 * @fires pm-load-error - Loading options failed.
 * @example <pm-select label="Plan"><option value="pro">Pro</option><option value="team">Team</option></pm-select>
 */
export class PmSelect extends PmFormControl<PmSelectEvents> {
  static override styles = [...PmFormControl.styles, inputCss, selectCss];
  static override componentName = 'select';
  static override properties: PropertyDeclarations = {
    placeholder: {}, autocomplete: {}, options: { type: Array }, src: {}, loader: { attribute: false }, mapOption: { attribute: false },
    optionsPath: { attribute: 'options-path' }, valueKey: { attribute: 'value-key' }, labelKey: { attribute: 'label-key' }, groupKey: { attribute: 'group-key' },
  };
  /** Empty first choice shown until a value is picked (required selects then fail validation until chosen). */
  declare placeholder?: string;
  /** Browser autofill hint, as on a native select (e.g. "country", "shipping country"). */
  declare autocomplete?: string;
  /** Choices as data: strings, `{ value, label, disabled }`, or `{ group, options: [...] }`. */
  declare options?: (string | SelectOption | { group: string; options: (string | SelectOption)[] })[];
  /** URL of the options (JSON). */
  declare src?: string;
  /** Your own options loader (takes precedence over `src`): `async ({ signal }) => items`. */
  declare loader?: (ctx: { signal: AbortSignal }) => Promise<unknown>;
  /** Turn one server item into an option. */
  declare mapOption?: (item: unknown) => SelectOption & { group?: string };
  /** Where the list is in the response (dotted path; empty = the response itself). */
  declare optionsPath?: string;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string;
  /** Item field for the group (`<optgroup>`) label (default `group`). */
  declare groupKey?: string;
  #remote = new RemoteRequest<null, (SelectOption & { group?: string })[]>(this, {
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
      this.emit('pm-load', { options: opts });
    },
    failed: (error) => this.emit('pm-load-error', { error }),
  });
  #toOption(item: unknown): SelectOption & { group?: string } {
    if (item == null || typeof item !== 'object') return { value: String(item), label: String(item) };
    const value = String(field(item, [this.valueKey, 'value', 'id']) ?? '');
    const group = field(item, [this.groupKey, 'group']);
    return { value, label: String(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value), ...(group != null ? { group: String(group) } : {}),
      ...((item as { disabled?: unknown }).disabled ? { disabled: true } : {}) };
  }
  /** Load the options from `src` / `loader` again. */
  reload() { if (this.src || this.loader) this.#remote.request(null, true); }
  #observer?: MutationObserver;
  #options: (SelectOption & { group?: string })[] = [];

  override connectedCallback(): void {
    super.connectedCallback();
    this.#read();
    this.#observer = new MutationObserver(() => { this.#read(); this.requestUpdate(); });
    this.#observer.observe(this, { childList: true, subtree: true, characterData: true, attributes: true });
  }
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#observer?.disconnect();
  }

  #read() {
    const opts = [...this.querySelectorAll('option')];
    const norm = (o: string | SelectOption, group?: string) => (typeof o === 'string' ? { value: o, label: o, group } : { ...o, label: o.label ?? o.value, group });
    this.#options = this.options?.length
      ? this.options.flatMap((o) => (typeof o === 'object' && 'group' in o ? o.options.map((x) => norm(x, o.group)) : [norm(o)]))
      : opts.map((o) => ({ value: o.value, label: o.textContent?.trim() ?? o.value, disabled: o.disabled, group: (o.parentElement as HTMLOptGroupElement | null)?.closest('optgroup')?.label }));
    if (!this.value && !this.placeholder && !((this.src || this.loader) && !this.options?.length)) {
      const selected = opts.find((o) => o.selected && o.hasAttribute('selected'))?.value ?? this.#options[0]?.value;
      if (selected !== undefined) this.value = selected;
    }
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if ((changed.has('src') || changed.has('loader')) && (this.src || this.loader)) this.#remote.request(null, true);
    if (changed.has('options')) {
      if (typeof this.options === 'string') { try { this.options = JSON.parse(this.options); } catch { this.options = []; } }
      this.#read();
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

  override render() {
    return this.field(html`<select
      data-control
      part="control"
      class="pm-select"
      id=${this.controlId}
      name=${ifDefined(this.name)}
      autocomplete=${ifDefined(this.autocomplete as never)}
      data-size=${ifDefined(this.size)}
      ?required=${this.required}
      ?disabled=${this.disabled}
      aria-invalid=${this.showInvalid ? 'true' : nothing}
      aria-describedby=${ifDefined(this.describedBy())}
      aria-busy=${this.#remote.loading ? 'true' : nothing}
      aria-readonly=${this.readonly ? 'true' : nothing}
      @input=${this.onInput}
      @change=${this.onChange}
    >
      ${this.#remote.loading && !this.#options.length ? html`<option value="" selected disabled>Loading…</option>`
        : this.#remote.error && !this.#options.length ? html`<option value="" selected disabled>Couldn't load options</option>` : nothing}
      ${this.placeholder ? html`<option value="" ?selected=${!this.value} disabled hidden>${this.placeholder}</option>` : nothing}
      ${this.#groups().map(([g, list]) => {
        const items = list.map((o) => html`<option value=${o.value} ?disabled=${o.disabled} ?selected=${o.value === this.value}>${o.label}</option>`);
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
