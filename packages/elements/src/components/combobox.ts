import type { On } from '../listener';
import { composing, held } from '../composing';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defaultMessage, msg } from '../messages';
import { fold, optionText, type OptionText } from '../option-text';
import { defineShadow as defineElement } from '../register';
import { followLink } from '../follow-link';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { RemoteRequest, buildUrl, fetchJson, field, pick, type Loader } from '../remote';
import { transitionSheet } from '../transition-sheet';
import comboboxCss from '../styles/combobox';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import tagCss from '../styles/tag';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { ValueList } from '../value-list';
import { normalizeOptions, shownOptions, textOf } from '../choices';
import { PanelPresence, type TransitionEvents, type TransitionName } from '../transition';
import { arrowIcon, lineIcon } from '../named-icon';
import { CHECK, CLOSE, PLUS } from '../shapes';

export interface ComboboxOption extends OptionText {
  value: string;
  label: string;
  /** Secondary text shown at the end of the row. */
  description?: string | undefined;
  /** Group heading. */
  group?: string | undefined;
  disabled?: boolean | undefined;
  /** A link: choosing the option opens it (as a click on a link, so a client router takes it). */
  href?: string | undefined;
}

type Row = { kind: 'option'; option: ComboboxOption } | { kind: 'create'; query: string };

/** Loader for server-side search: return options, or raw items that `mapOption` / the `*-key` attributes turn into options. */
export type ComboboxLoader = Loader<string, unknown>;


export interface PmComboboxEvents extends PmFormControlEvents, TransitionEvents {
  /** Not fired: typing searches (`pm-search`), choosing changes the value (`pm-change`). */
  'pm-input': never;
  /** `values` is the chosen values as a list (one or none without `multiple`); `value` joins them with commas. */
  'pm-change': { value: string; values: string[] };
  'pm-search': { query: string };
  'pm-create': { value: string };
  'pm-load': { query: string; options: ComboboxOption[] };
  'pm-load-error': { query: string; error: unknown };
}

/**
 * Combobox / autocomplete: a searchable select.
 *
 * Single or `multiple` (selections become tags; `value` joins them with commas, `values` lists them), `creatable` entries, `clearable` and grouped options. Options come
 * from child `<option>` / `<optgroup>` elements or the `options` property. Keyboard: ↓/↑ move, Enter selects, Esc
 * closes, Backspace removes the last tag.
 *
 * Options keep `lang` and `dir`. The default search also matches language tags, values and
 * `data-keywords` aliases (`keywords` on an options object).
 *
 * Server-side search: set `src` to a URL template (`src="/api/users?q={query}"`) and say where the list is in the
 * JSON (`options-path="data"`) and which fields to use (`value-key="id" label-key="name"`), or set the `loader`
 * property to your own `async (query, { signal }) => items` and optionally `mapOption` to format each item.
 * Requests are debounced (`debounce`, default 250 ms), start after `min-chars` characters, cancel when superseded,
 * and show loading, empty and error (with Retry) states. Selected values keep their labels across searches.
 * Without either, you can still filter yourself: `filter="none"`, listen for `pm-search` and set `options`.
 *
 * The value is kept while the options change. While no option has it, the field is empty, submits nothing and is
 * missing when `required`. With `src`, `loader`, `filter="none"` or `creatable` the options are not all there is to
 * choose from, so there a value stays on show and is submitted without its option.
 *
 * Links: `<a href>` children are options that open their link when chosen (a version switcher, "jump to page"). The
 * text is the label, `data-description` the hint at the end of the row, `data-group` the heading it is listed under
 * (a site's sections) and `data-value` the value (default the `href`); without a `value`, the link marked
 * `aria-current` is the chosen one. Choosing one fires `pm-change` and
 * then clicks the link, so a client router takes it without a full page load; cancel `pm-change` to open it yourself.
 * Until the element is defined the current link stands in the field, and with no script at all every link shows as a
 * list, so the choice works without JavaScript. An option given by `options` with an `href` opens it the same way.
 * @tag pm-combobox
 * @fires pm-change - An option was chosen (or the value cleared). Cancel it to keep a link option from opening.
 * @fires pm-search - The query changed.
 * @fires pm-create - A new entry was created (with `creatable`).
 * @fires pm-load - Server results arrived.
 * @fires pm-load-error - A server search failed.
 * @fires pm-open-start - The list is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - The list has opened and its enter transition has finished.
 * @fires pm-close-start - The list is closing: still on screen while its exit runs.
 * @fires pm-close-end - The list has closed, after its exit transition.
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its list opens and closes (default scale, from the field; a phone sheet slides up).
 * @csspart box - The box around the chosen tags and the field.
 * @csspart tag - A chosen value (with `multiple`).
 * @example <pm-combobox label="Country" placeholder="Search…"><option value="de">Germany</option><option value="fr">France</option><option value="jp">Japan</option></pm-combobox>
 */
export class PmCombobox extends PmFormControl<PmComboboxEvents> {
  static override componentName = 'combobox';
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, tagCss, listboxCss, comboboxCss, css``];
  static override properties: PropertyDeclarations = {
    transition: { reflect: true },
    options: { type: Array, attribute: false }, values: { attribute: false, noAccessor: true, state: true },
    multiple: { type: Boolean, reflect: true },
    placeholder: {},
    creatable: { type: Boolean },
    clearable: { type: Boolean },
    filter: {},
    loading: { type: Boolean },
    emptyText: { attribute: 'empty-text' },
    src: {},
    loader: { attribute: false },
    mapOption: { attribute: false },
    optionsPath: { attribute: 'options-path' },
    valueKey: { attribute: 'value-key' },
    labelKey: { attribute: 'label-key' },
    descriptionKey: { attribute: 'description-key' },
    groupKey: { attribute: 'group-key' },
    debounce: { type: Number },
    minChars: { type: Number, attribute: 'min-chars' },
    _open: { state: true },
    _query: { state: true },
    _active: { state: true },
    _typing: { state: true },
  };
  /** Options (alternative to child `<option>` elements). Values are compared as text: `1` is the same as `"1"`. */
  declare options: ComboboxOption[];
  /**
   * The selected values as a list: the tags with `multiple`, otherwise the one choice (or none). Setting it sets
   * `value` (joined with commas); read `values` when an option's value can hold a comma. The list also holds a
   * value that no option has now.
   */
  get values(): string[] { return this.#chosen.read(this.value, this.multiple); }
  // Another list can have the same text (['a,b'] and ['a', 'b'] are both "a,b"): it is drawn and sent all the same.
  set values(v: string[]) { this.value = this.#chosen.write(v); this.requestUpdate(); }
  /** The tags behind `value`: kept as a list, so a value that holds a comma stays one. */
  #chosen = new ValueList();
  declare multiple: boolean;
  /** How its list opens and closes (see the Transitions docs); unset, it scales from the field. */
  declare transition?: TransitionName | undefined;
  declare placeholder?: string | undefined;
  /** Offer "Create …" for queries that match nothing. */
  declare creatable: boolean;
  /** Show a button that clears the value. */
  declare clearable: boolean;
  /** `contains` (default), `starts-with`, or `none` (you filter, e.g. server-side on pm-search). */
  declare filter: 'contains' | 'starts-with' | 'none';
  /**
   * Show a loading row (async search). Set it at once in `pm-search`: until it is off again, Enter waits for the new
   * options and takes none of those before.
   */
  declare loading: boolean;
  /** Shown instead of "No results" (after typing) and "Nothing here" (a list without options). */
  declare emptyText: string;
  /** Search URL; `{query}` is replaced with the URL-encoded text (e.g. `/api/users?q={query}`). Response: JSON. */
  declare src?: string | undefined;
  /** Your own search function (takes precedence over `src`): `async (query, { signal }) => items`. */
  declare loader?: ComboboxLoader | undefined;
  /** Turn one server item into an option (default: read the `*-key` fields; strings become value and label). */
  declare mapOption?: ((item: unknown) => ComboboxOption) | undefined;
  /** Where the list is in the response, as a dotted path (e.g. `data.items`); empty = the response itself. */
  declare optionsPath?: string | undefined;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string | undefined;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string | undefined;
  /** Item field for the secondary text (default `description`). */
  declare descriptionKey?: string | undefined;
  /** Item field for the group heading (default `group`). */
  declare groupKey?: string | undefined;
  /** Milliseconds to wait after typing before searching the server. */
  declare debounce: number;
  /** Characters needed before searching the server (0 = load as soon as it opens). */
  declare minChars: number;
  declare _open: boolean;
  declare _query: string;
  declare _active: number;
  declare _typing: boolean;
  #listId = `${this.controlId}-list`;
  /** The options of the held values on show: what is submitted, counted and removed (see choices.ts). */
  #shown: ComboboxOption[] = [];
  #isShown(v: string) { return this.#shown.some((o) => o.value === v); }
  #loadedFor?: string | undefined;
  #remote = new RemoteRequest<string, ComboboxOption[]>(this, {
    debounce: () => this.debounce,
    run: async (query, ctx) => {
      const data = this.loader ? await this.loader(query, ctx) : await fetchJson(buildUrl(this.src ?? '', { query, q: query }), ctx.signal);
      const list = pick(data, this.optionsPath);
      if (!Array.isArray(list)) throw new Error(`Expected a list${this.optionsPath ? ` at "${this.optionsPath}"` : ''} in the search response`);
      return normalizeOptions(list.map((item) => this.mapOption?.(item) ?? this.#toOption(item)));
    },
    done: (options, query) => {
      this.#loadedFor = query;
      this.options = options;
      this.emit('pm-load', { query, options });
    },
    failed: (error, query) => { this.#entered = ''; this.emit('pm-load-error', { query, error }); },
  });
  get #isRemote() { return !!(this.loader || this.src); }
  /** The options are what a server or the app found for the text, not a list that is searched here. */
  get #found() { return this.#isRemote || this.filter === 'none'; }
  /** The answer to what is typed is on its way. */
  get #waiting() { return this.loading || this.#remote.pending; }
  /** What was typed when Enter came before that answer: it is taken once the answer is there, also in a field that was left. */
  #entered = '';
  /** The option a person went to, by key or pointer: the highlight stays on it when the list changes. */
  #on?: string | undefined;
  get #options(): ComboboxOption[] { return normalizeOptions(this.options); }
  #toOption(item: unknown): ComboboxOption | string {
    if (item == null || typeof item !== 'object') return textOf(item);
    const value = textOf(field(item, [this.valueKey, 'value', 'id']));
    const desc = field(item, [this.descriptionKey, 'description']);
    const group = field(item, [this.groupKey, 'group']);
    return {
      value,
      label: textOf(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value),
      ...(desc != null ? { description: String(desc) } : {}),
      ...(group != null ? { group: String(group) } : {}),
      ...(pick(item, 'disabled') ? { disabled: true } : {}),
    };
  }
  /** Search the server now (e.g. after changing `src`). */
  search(query = this._query) { if (this.#isRemote) this.#remote.request(query, true); }
  #mo?: MutationObserver | undefined;
  #detach?: (() => void) | undefined;
  #panel = new PanelPresence(this, () => 'scale');

  constructor() {
    super();
    this.options = [];
    this.multiple = false;
    this.creatable = false;
    this.clearable = false;
    this.filter = 'contains';
    this.loading = false;
    this.emptyText = 'No results';
    this._open = false;
    this._query = '';
    this._active = -1;
    this._typing = false;
    this.debounce = 250;
    this.minChars = 1;
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#readChildren();
    this.#mo = new MutationObserver((changes) => {
      // Of its own attributes only `value` counts here: without one the page's current link is the choice.
      if (changes.some((c) => c.target !== this || c.type !== 'attributes' || c.attributeName === 'value')) this.#readChildren();
    });
    this.#mo.observe(this, { childList: true, subtree: true, attributes: true, characterData: true });
    this.addEventListener('focusout', this.#onFocusOut);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#mo?.disconnect(); this.#close(); this.#panel.disconnect(); }

  #childOptions = false;
  #readChildren() {
    let current: string | undefined;
    const opts = [...this.querySelectorAll<HTMLOptionElement | HTMLAnchorElement>('option, :scope > a[href]')].map((o): ComboboxOption => {
      if (o instanceof HTMLOptionElement) {
        return {
          ...optionText(o), value: o.value,
          label: o.label || o.textContent?.trim() || o.value,
          disabled: o.disabled,
          group: o.parentElement instanceof HTMLOptGroupElement ? o.parentElement.label : undefined,
          description: o.dataset['description'],
        };
      }
      const href = o.getAttribute('href') ?? '';
      const value = o.dataset['value'] ?? href;
      const mark = o.getAttribute('aria-current');
      if (mark !== null && mark !== 'false') current = value;
      return { ...optionText(o), value, label: o.textContent?.trim() || value, href, description: o.dataset['description'], group: o.dataset['group'], disabled: o.getAttribute('aria-disabled') === 'true' };
    });
    if (opts.length || this.#childOptions) this.options = opts;
    this.#childOptions = !!opts.length;
    // The page marks where it is: the current link is the choice, unless the author set a value.
    if (current !== undefined && !this.multiple && !this.hasAttribute('value') && this.value !== current) this.value = current;
  }

  /** What was typed goes. */
  #forget() { this._query = this.#entered = ''; this._typing = false; }
  override formResetCallback() { this.#forget(); super.formResetCallback(); }

  protected override willUpdate(changed: PropertyValues<this>): void {
    super.willUpdate(changed);
    this.#show();
    // A value set from outside wins over half-typed text, as in the pickers: the field shows the new value.
    if (changed.has('value')) this.#forget();
    if (this.off || this.readonly) this.#entered = '';
    // "Create" is a row only once the answer is there.
    if (this._open && (changed.has('options') || (this._active < 0 && this.#rows.length))) this.#goTo((o) => o.value === this.#on);
  }

  /**
   * The options on show for the value and the list there are now. The matches of a search, and a list people add to, are
   * not all there is to choose from: a value without an option stays there, with the option it had or as it is written.
   */
  #show() {
    const open = this.#found || this.creatable;
    this.#shown = shownOptions(this.values, open ? [...this.#options, ...this.#shown, ...normalizeOptions(this.values)] : this.#options);
  }
  protected override syncFormValue() {
    this.#show();
    if (this.multiple) {
      const data = new FormData();
      if (this.name) for (const o of this.#shown) data.append(this.name, o.value);
      this.setFormValue(this.name && this.#shown.length ? data : null, this.#chosen.state(this.value));
    } else this.setFormValue(this.#shown[0]?.value ?? null, this.values[0] ?? '');
  }
  protected override restore(text: string) { this.value = this.multiple ? this.#chosen.write(text) : text; }
  protected override syncValidity() {
    const anchor = this.control ?? undefined;
    if (this.required && !this.#shown.length) this.internals.setValidity({ valueMissing: true }, msg(this, 'Please choose an option.'), anchor);
    else this.internals.setValidity({});
  }

  /** The option that is exactly this text. */
  #exact(q: string, among = this.#options) { return among.find((o) => fold(o.label) === q || fold(o.value) === q); }
  get #rows(): Row[] {
    const q = this._typing ? fold(this._query.trim()) : '';
    const match = (o: ComboboxOption) => !q || this.#found
      || (this.filter === 'starts-with' ? fold(o.label).startsWith(q) : fold(`${o.label} ${o.value} ${o.lang ?? ''} ${o.keywords ?? ''}`).includes(q));
    const rows: Row[] = this.#options.filter(match).map((option) => ({ kind: 'option', option }));
    // The answer that is on its way may have it. One that is chosen is not new, whatever a server says.
    if (this.creatable && q && !this.#waiting && !this.#exact(q)) {
      const option = this.#exact(q, this.#shown);
      rows.push(option ? { kind: 'option', option } : { kind: 'create', query: this._query.trim() });
    }
    return rows;
  }
  /** Takes the option that is exactly this text, or a new one: nobody has seen what else the answer to it has. */
  #take(text: string) {
    const q = fold(text);
    const option = this.#exact(q, this.#shown) ?? this.#exact(q);
    this.#entered = !option && this.#waiting ? text : '';
    if (option) this.#choose({ kind: 'option', option }, true);
    else if (this.creatable && !this.#entered) this.#choose({ kind: 'create', query: text });
    else if (this._open) this.#loadAll();
  }

  #open() {
    if (this._open || this.off || this.readonly) return;
    this._open = true;
    this.#goTo((o) => this.#isShown(o.value));
    // What the last search found may lack the choice, the list that is on its way has it.
    this.#on ??= this.#shown[0]?.value;
    this.#loadAll();
  }
  #close() {
    if (!this._open) return;
    this._open = this._typing = false;
    this._active = -1;
    this._query = '';
  }
  /** With nothing typed the list is the whole one, not what the last search found. A text that was entered has its answer first. */
  #loadAll() {
    const asked = this.#remote.pending ? this.#remote.query : this.#loadedFor;
    if (this.#isRemote && this.minChars <= 0 && !this._typing && !this.#entered && asked !== '') this.#remote.request('', true);
  }

  /** A person goes to a row. */
  #move(rows: Row[], i: number) {
    const row = rows[i];
    this._active = i;
    this.#on = row?.kind === 'option' ? row.option.value : undefined;
  }
  /** The highlight goes to this option, or else to the first one, which the next list may replace. */
  #goTo(is: (option: ComboboxOption) => boolean) {
    const rows = this.#rows;
    this.#move(rows, rows.findIndex((r) => r.kind === 'option' && is(r.option)));
    if (this._active < 0) this._active = this.#nextEnabled(rows, -1, 1);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const popup = this.renderRoot.querySelector<HTMLElement>('.pm-listbox-popup');
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-combobox');
    if (!popup || !box) return;
    this.#panel.sync(popup);
    if (this._open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, box);
      this.renderRoot.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
    } else {
      this.#detach?.();
      this.#detach = undefined;
      hidePopup(popup);
    }
    // Taken out of the page, it asks again when it is put back.
    if (this.#entered && !this.#waiting && this.isConnected) this.#take(this.#entered);
  }

  #nextEnabled(rows: Row[], from: number, dir: 1 | -1): number {
    const n = rows.length;
    return rows.map((_, i) => (from + dir * (i + 1) + n) % n).find((k) => { const r = rows[k]; return r?.kind === 'create' || !r?.option.disabled; }) ?? -1;
  }

  /** `unseen`: a text that was entered, not a row in the list. A tag that has it already stays. */
  #choose(row: Row, unseen = false) {
    let value: string;
    this.#entered = '';
    if (row.kind === 'create') {
      value = row.query;
      if (!this.#options.some((o) => o.value === value)) this.options = [...this.#options, { value, label: value }];
      this.emit('pm-create', { value });
    } else {
      if (row.option.disabled) return;
      value = row.option.value;
      this.#shown.push(row.option);
    }
    if (this.multiple) {
      const held = this.values.includes(value);
      const stays = held && unseen;
      if (!stays) this.values = held ? this.values.filter((v) => v !== value) : [...this.values, value];
      this.#forget();
      this.#goTo((o) => o.value === value);
      if (!stays) this.emit('pm-change', { value: this.value, values: this.values });
      if (this._open) this.#loadAll();
    } else {
      this.value = value;
      this.#close();
      const href = row.kind === 'option' ? row.option.href : undefined;
      if (this.emit('pm-change', { value, values: [value] }, { cancelable: href !== undefined }) && href !== undefined) this.#follow(href);
    }
  }

  /** Opens a link option: its own `<a>` child when it has one (so its `target` and `download` hold), else a link made for it. */
  #follow(href: string) {
    const own = [...this.querySelectorAll<HTMLAnchorElement>(':scope > a[href]')].find((a) => a.getAttribute('href') === href);
    if (own) own.click(); else followLink(href);
  }

  #remove(gone: ComboboxOption[]) {
    if (this.readonly || this.off) return;
    this.values = this.values.filter((v) => !gone.some((o) => o.value === v));
    this.emit('pm-change', { value: this.value, values: this.values });
    this.control?.focus();
  }
  /** What is on show goes. A value that is not offered was not there to be cleared. */
  #clear() { this.#forget(); this.#remove(this.#shown); }

  #onInput(e: On<HTMLInputElement>) {
    this._query = e.currentTarget.value;
    this._typing = true;
    this.#entered = '';
    this.emit('pm-search', { query: this._query });
    if (this.#isRemote) {
      if (this._query.trim().length >= this.minChars) this.#remote.request(this._query.trim());
      else { this.#remote.cancel(); this.options = []; this.#loadedFor = undefined; }
    }
    this.#open();
    this.#goTo(() => false);
  }

  #onKey(e: KeyboardEvent) {
    if (composing(e) || held(e)) return;
    if (this.clearable && !this.multiple && this.#shown.length && this._typing && !this._query.trim() && (e.key === 'Enter' || e.key === 'Tab')) {
      if (e.key === 'Enter') e.preventDefault();
      this.#close();
      this.#clear();
      return;
    }
    const rows = this.#rows;
    const row = rows[this._active];
    const text = this._typing ? this._query.trim() : '';
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        if (!this._open) this.#open(); else this.#move(rows, this.#nextEnabled(rows, this._active, 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (this._open) this.#move(rows, this.#nextEnabled(rows, this._active, -1)); else { this.#open(); this.#move(rows, this.#nextEnabled(rows, 0, -1)); }
        break;
      case 'Enter':
        if (!this._open) break;
        // While the answer is on its way the first row may be one that an older text found, or there is none yet.
        if (text && this.#waiting && (this.#found ? this.#on === undefined : !row)) this.#take(text);
        else if (row) this.#choose(row);
        else break;
        e.preventDefault();
        break;
      case 'Escape':
        if (this._open) { e.preventDefault(); e.stopPropagation(); this.#close(); }
        this.#forget();
        break;
      case 'Backspace':
        if (this.multiple && !this._query && this.#shown.length) this.#remove(this.#shown.slice(-1));
        break;
      case 'Tab':
        this.#close();
        break;
    }
  }

  #onFocusOut = ({ relatedTarget: to }: FocusEvent) => {
    if (to instanceof Node && (this.contains(to) || this.renderRoot.contains(to))) return;
    this.#close();
    this.onBlur();
  };

  #highlight(label: string) {
    const q = this._typing ? this._query.trim() : '';
    const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return label;
    return html`${label.slice(0, i)}<mark>${label.slice(i, i + q.length)}</mark>${label.slice(i + q.length)}`;
  }

  override render() {
    const rows = this.#rows;
    const chosen = this._typing || this.multiple ? undefined : this.#shown[0];
    const hasValue = this.#shown.length > 0;
    const activeId = this._open && this._active >= 0 ? `${this.#listId}-${this._active}` : undefined;
    let lastGroup: string | undefined;
    const list = rows.map((r, i) => {
      const id = `${this.#listId}-${i}`;
      if (r.kind === 'create') {
        return html`<li class="pm-option" role="option" id=${id} aria-selected="false" ?data-active=${i === this._active}
          @pointerdown=${(e: Event) => e.preventDefault()} @pointermove=${() => { if (this._active !== i) this.#move(rows, i); }} @click=${() => this.#choose(r)}>
          <span class="pm-option-check" aria-hidden="true">${lineIcon(PLUS)}</span><span class="pm-option-label">${msg(this, 'Create “{query}”', { query: r.query })}</span></li>`;
      }
      const o = r.option;
      const header = o.group && o.group !== lastGroup ? html`<li class="pm-listbox-group" role="presentation">${o.group}</li>` : nothing;
      lastGroup = o.group;
      return html`${header}<li class="pm-option" role="option" lang=${o.lang || nothing} dir=${o.dir || nothing} id=${id} aria-selected=${this.#isShown(o.value) ? 'true' : 'false'}
        aria-disabled=${o.disabled ? 'true' : nothing} ?data-active=${i === this._active}
        @pointerdown=${(e: Event) => e.preventDefault()} @pointermove=${() => { if (this._active !== i && !o.disabled) this.#move(rows, i); }} @click=${() => this.#choose(r)}>
        <span class="pm-option-check">${lineIcon(CHECK)}</span><span class="pm-option-label">${this.#highlight(o.label)}</span>
        ${o.description ? html`<span class="pm-option-hint">${o.description}</span>` : nothing}</li>`;
    });
    const remote = this.#isRemote;
    const tooShort = remote && this._query.trim().length < this.minChars && !rows.length;
    const failed = remote && !!this.#remote.error && !this.#remote.pending;
    const status = this.#waiting ? msg(this, 'Loading…') : failed ? msg(this, "Couldn't load results.") : tooShort
      ? (this.minChars > 1 ? msg(this, 'Type at least {n} characters to search', { n: this.minChars }) : msg(this, 'Type to search')) : rows.length ? '' : defaultMessage(this, 'empty-text', this.emptyText, 'No results', this._query.trim() ? 'No results' : 'Nothing here');
    return this.field(html`<div class="pm-input pm-combobox" part="box" data-size=${ifDefined(this.size)} ?data-invalid=${this.showInvalid} ?data-disabled=${this.off} ?data-readonly=${this.readonly}
        @click=${() => { this.control?.focus(); this.#open(); }}>
        ${this.multiple ? this.#shown.map((o) => html`<span class="pm-tag" data-size="sm" part="tag"><bdi class="pm-tag-label" lang=${o.lang || nothing} dir=${o.dir || nothing}>${o.label}</bdi><button type="button" class="pm-tag-remove"
          aria-label=${msg(this, 'Remove {label}', { label: o.label })} tabindex="-1" ?disabled=${this.off} @click=${(e: Event) => { e.stopPropagation(); this.#remove([o]); }}>${lineIcon(CLOSE)}</button></span>`) : nothing}
        <input data-control part="control" id=${this.controlId} role="combobox" type="text" autocomplete="off" spellcheck="false"
          lang=${chosen?.lang || nothing} dir=${chosen?.dir || nothing} placeholder=${ifDefined(hasValue && this.multiple ? undefined : this.placeholder)}
          aria-expanded=${this._open ? 'true' : 'false'} aria-controls=${this.#listId} aria-autocomplete="list" aria-haspopup="listbox" aria-busy=${this.#remote.pending ? 'true' : nothing}
          aria-activedescendant=${ifDefined(activeId)} aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())}
          ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
          @input=${this.#onInput} @keydown=${this.#onKey} />
        <span class="pm-combobox-icon">${this.clearable && hasValue && !this.off && !this.readonly
          ? html`<button type="button" class="pm-input-action pm-combobox-clear" aria-label=${msg(this, 'Clear selection')} @click=${(e: Event) => { e.stopPropagation(); this.#clear(); }}>${lineIcon(CLOSE)}</button>`
          : arrowIcon()}</span>
      </div>
      <div class="pm-listbox-popup" popover="manual" part="popup">
        <ul class="pm-listbox" role="listbox" id=${this.#listId} aria-label=${this.named || nothing} aria-multiselectable=${this.multiple ? 'true' : nothing}>${list}</ul>
        <div class=${status ? 'pm-listbox-empty' : nothing} role="status" ?data-error=${failed}>${status}${failed
          ? html` <button type="button" class="pm-listbox-retry" @pointerdown=${(e: Event) => e.preventDefault()} @click=${() => this.#remote.retry()}>${msg(this, 'Retry')}</button>` : nothing}</div>
      </div>`, chosen?.label ?? this._query);
  }
}

defineElement('pm-combobox', PmCombobox);

declare global {
  interface HTMLElementTagNameMap {
    'pm-combobox': PmCombobox;
  }
}
