import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, SafeHTMLElement, defineElement } from '../base';
import { isMac } from '../is-mac';
import { RemoteRequest, buildUrl, fetchJson, field, pick, type Loader } from '../remote';
import { closeTopLayer, restoreModal } from '../top-layer';
import commandCss from '../styles/command';
import dialogCss from '../styles/dialog';
import kbdCss from '../styles/kbd';
import listboxCss from '../styles/listbox';
import overlayCss from '../styles/overlay';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

export interface CommandItem {
  value: string;
  label: string;
  /** A second line under the label, muted (a page's description in a docs search). The search matches it too. */
  description?: string;
  group?: string;
  /** Extra words that match the search (synonyms). */
  keywords?: string[];
  /** Shortcut hint, e.g. "⌘ N". */
  shortcut?: string;
  /** Navigate here when chosen. */
  href?: string;
  disabled?: boolean;
}

/** Server search for the palette: `async (query, { signal }) => items` (raw items are mapped with `mapItem` / `*-key`). */
export type CommandLoader = Loader<string, unknown>;

/**
 * Fuzzy score: substring beats subsequence; 0 = no match. The description matches as a whole word run only (scored
 * last): a long text holds the letters of almost any query in order.
 */
export function commandScore(item: CommandItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const hay = [item.label, ...(item.keywords ?? [])].join(' ').toLowerCase();
  const i = hay.indexOf(q);
  if (i === 0) return 4;
  if (i > 0) return hay[i - 1] === ' ' ? 3 : 2;
  let k = 0;
  for (const ch of hay) if (ch === q[k]) k++;
  if (k === q.length) return 1;
  return item.description?.toLowerCase().includes(q) ? 1 : 0;
}

export interface PmCommandEvents {
  'pm-select': { value: string; item: CommandItem };
  'pm-open': void;
  'pm-close': void;
  'pm-load': { query: string; items: CommandItem[] };
  'pm-load-error': { query: string; error: unknown };
}

/**
 * Command palette (⌘K / Ctrl+K): a modal search over actions and pages, grouped, fuzzy-matched, keyboard driven.
 *
 * Items come from child `<pm-command-item>` elements or the `items` property. Open with the shortcut, `el.show()`,
 * or an invoker: `<pm-button commandfor="cmd" command="--open">`.
 *
 * Server search: set `src` (`src="/api/search?q={query}"`, with `items-path`, `value-key`, `label-key`,
 * `description-key`, `group-key`, `href-key`) or the `loader` property (`async (query, { signal }) => items`, `mapItem` to format).
 * Local commands still match instantly; server results follow under their own group (`results-group`), debounced,
 * with loading and error (Retry) states.
 * @tag pm-command
 * An item with `href` is followed as a click on a link (`<a href>`), so a client router that handles link clicks
 * takes it without a full page load.
 * @fires pm-select - An item was chosen. Cancel it to keep an item with `href` from opening.
 * @fires pm-open - Opened.
 * @fires pm-close - Closed.
 * @fires pm-load - Server results arrived.
 * @fires pm-load-error - A server search failed.
 * @example <pm-command><pm-command-item value="new" group="Actions" shortcut="⌘ N">New project</pm-command-item><pm-command-item value="settings" group="Pages" href="/settings">Settings</pm-command-item></pm-command>
 */
export class PmCommand extends PmElement<PmCommandEvents> {
  static override componentName = 'command';
  static override styles = [...PmElement.styles, overlayCss, dialogCss, listboxCss, kbdCss, commandCss, css`:host { display: contents; }`];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true }, items: { attribute: false }, placeholder: {}, label: {}, shortcut: {}, emptyText: { attribute: 'empty-text' },
    src: {}, loader: { attribute: false }, mapItem: { attribute: false }, itemsPath: { attribute: 'items-path' }, valueKey: { attribute: 'value-key' },
    labelKey: { attribute: 'label-key' }, descriptionKey: { attribute: 'description-key' }, groupKey: { attribute: 'group-key' }, hrefKey: { attribute: 'href-key' }, resultsGroup: { attribute: 'results-group' },
    debounce: { type: Number }, minChars: { type: Number, attribute: 'min-chars' },
    _query: { state: true }, _active: { state: true }, _remote: { state: true },
  };
  declare open: boolean;
  declare items: CommandItem[];
  declare placeholder: string;
  declare label: string;
  /** Global shortcut ("mod+k" by default; "mod" is ⌘ on Apple, Ctrl elsewhere). Set to "" to disable. */
  declare shortcut: string;
  declare emptyText: string;
  /** Search URL; `{query}` is replaced with the URL-encoded text. Response: JSON. */
  declare src?: string;
  /** Your own search function (takes precedence over `src`). */
  declare loader?: CommandLoader;
  /** Turn one server item into a command item. */
  declare mapItem?: (item: unknown) => CommandItem;
  /** Where the list is in the response (dotted path; empty = the response itself). */
  declare itemsPath?: string;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string;
  /** Item field for the second line under the label (default `description`). */
  declare descriptionKey?: string;
  /** Item field for the group heading (default: `results-group`). */
  declare groupKey?: string;
  /** Item field for a link to open (default `href`, then `url`). */
  declare hrefKey?: string;
  /** Group heading for server results without their own group. */
  declare resultsGroup: string;
  /** Milliseconds to wait after typing before searching the server. */
  declare debounce: number;
  /** Characters needed before searching the server. */
  declare minChars: number;
  declare _remote: CommandItem[];
  declare _query: string;
  declare _active: number;
  #mo?: MutationObserver;
  #returnFocus?: HTMLElement | null;

  constructor() {
    super();
    this.open = false; this.items = []; this.placeholder = 'Type a command or search…'; this.label = 'Command palette';
    this.resultsGroup = 'Results'; this.debounce = 200; this.minChars = 1; this._remote = [];
    this.shortcut = 'mod+k'; this.emptyText = 'No results'; this._query = ''; this._active = 0;
    // Invoker commands: <pm-button commandfor="cmd" command="--open|--close|--toggle">
    this.addEventListener('command', (e) => {
      const cmd = (e as Event & { command?: string }).command;
      if (cmd === '--open' || cmd === 'show-modal') this.show();
      else if (cmd === '--close' || cmd === 'close') this.hide();
      else if (cmd === '--toggle') this.toggle();
    });
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#read();
    this.#mo = new MutationObserver(() => this.#read());
    this.#mo.observe(this, { childList: true, subtree: true, attributes: true, characterData: true });
    document.addEventListener('keydown', this.#onGlobalKey);
    // Moved in the page while open: modal again (the browser dropped it from the top layer when it left).
    if (this.open) restoreModal(this.renderRoot?.querySelector('dialog'));
  }

  override disconnectedCallback() { super.disconnectedCallback(); this.#mo?.disconnect(); document.removeEventListener('keydown', this.#onGlobalKey); }

  #search = new RemoteRequest<string, CommandItem[]>(this, {
    debounce: () => this.debounce,
    run: async (query, ctx) => {
      const data = this.loader ? await this.loader(query, ctx) : await fetchJson(buildUrl(this.src!, { query, q: query }), ctx.signal);
      const list = pick(data, this.itemsPath);
      if (!Array.isArray(list)) throw new Error(`Expected a list${this.itemsPath ? ` at "${this.itemsPath}"` : ''} in the search response`);
      return list.map((item) => this.mapItem?.(item) ?? this.#toItem(item));
    },
    done: (items, query) => { this._remote = items; this.emit('pm-load', { query, items }); },
    failed: (error, query) => this.emit('pm-load-error', { query, error }),
  });
  #toItem(item: unknown): CommandItem {
    if (item == null || typeof item !== 'object') return { value: String(item), label: String(item), group: this.resultsGroup };
    const value = String(field(item, [this.valueKey, 'value', 'id']) ?? '');
    const href = field(item, [this.hrefKey, 'href', 'url']);
    const description = field(item, [this.descriptionKey, 'description']);
    return {
      value, label: String(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value),
      ...(description != null && description !== '' ? { description: String(description) } : {}),
      group: String(field(item, [this.groupKey, 'group']) ?? this.resultsGroup),
      ...(href ? { href: String(href) } : {}),
    };
  }
  #onQuery(q: string) {
    this._query = q;
    this._active = 0;
    if (!this.loader && !this.src) return;
    if (q.trim().length >= this.minChars) this.#search.request(q.trim());
    else { this.#search.cancel(); this._remote = []; }
  }

  #read() {
    const els = [...this.querySelectorAll('pm-command-item')];
    if (!els.length) return;
    this.items = els.map((e) => ({
      value: e.getAttribute('value') ?? e.textContent!.trim(), label: e.textContent!.trim(), group: e.getAttribute('group') ?? undefined,
      description: e.getAttribute('description') || undefined,
      keywords: e.getAttribute('keywords')?.split(/[\s,]+/).filter(Boolean), shortcut: e.getAttribute('shortcut') ?? undefined,
      href: e.getAttribute('href') ?? undefined, disabled: e.hasAttribute('disabled'),
    }));
  }

  #onGlobalKey = (e: KeyboardEvent) => {
    if (!this.shortcut || e.defaultPrevented) return;
    const parts = this.shortcut.toLowerCase().split('+');
    const key = parts.pop();
    const mod = parts.includes('mod');
    const modOk = mod ? (isMac() ? e.metaKey : e.ctrlKey) : !(e.metaKey || e.ctrlKey);
    if (modOk && e.key.toLowerCase() === key && e.shiftKey === parts.includes('shift') && e.altKey === parts.includes('alt')) {
      e.preventDefault();
      this.open ? this.hide() : this.show();
    }
  };

  /** Open the palette. */
  show() { this.open = true; }
  /** Close the palette. */
  hide() { this.open = false; }
  /** Open the palette when closed, close it when open. */
  toggle() { this.open = !this.open; }

  get #dialog() { return this.renderRoot.querySelector<HTMLDialogElement>('dialog'); }
  get #results() {
    return this.items.map((item, i) => ({ item, score: commandScore(item, this._query), i }))
      .filter((r) => r.score > 0)
      .sort((a, b) => (this._query ? b.score - a.score : 0) || a.i - b.i)
      .map((r) => r.item)
      // Server results are already filtered and ranked by the server.
      .concat(this._query.trim() ? this._remote.map((it) => ({ ...it, group: it.group ?? this.resultsGroup })) : []);
  }
  /** Results ordered by group (first appearance), for display and keyboard order. */
  get #ordered() {
    const groups = new Map<string, CommandItem[]>();
    for (const it of this.#results) { const g = it.group ?? ''; if (!groups.has(g)) groups.set(g, []); groups.get(g)!.push(it); }
    return [...groups.entries()];
  }

  protected override updated(changed: PropertyValues<this>) {
    if (!changed.has('open')) { this.renderRoot.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' }); return; }
    const d = this.#dialog;
    if (!d) return;
    if (this.open && !d.open) {
      this.#returnFocus = (document.activeElement as HTMLElement | null);
      this._query = '';
      this._active = 0;
      this._remote = [];
      d.showModal();
      this.renderRoot.querySelector<HTMLInputElement>('input')?.focus();
      this.emit('pm-open');
    } else if (!this.open && d.open) {
      closeTopLayer(d, () => d.close());
    }
  }

  #onClose = () => {
    this.open = false;
    this.emit('pm-close');
    this.#returnFocus?.focus?.();
  };

  #choose(item: CommandItem) {
    if (item.disabled) return;
    const ok = this.emit('pm-select', { value: item.value, item }, { cancelable: true });
    this.hide();
    if (ok && item.href) this.#follow(item.href);
  }

  /**
   * Follows a link as a click on a real `<a href>`, not `location.assign()`: a client router (Fyrqo, Next, SvelteKit…)
   * listens for link clicks and takes it without a full page load, and one that calls `preventDefault()` keeps the
   * page. It is put in the body (not inside the palette, whose children are its items, and which may be in a shadow
   * root where a router would see only the host), hidden, and removed at once.
   */
  #follow(href: string) {
    const link = document.createElement('a');
    link.href = href;
    link.hidden = true;
    document.body.append(link);
    try { link.click(); } finally { link.remove(); }
  }

  #onKey(e: KeyboardEvent) {
    const flat = this.#ordered.flatMap(([, items]) => items);
    const enabled = (i: number) => flat[i] && !flat[i]!.disabled;
    const move = (dir: 1 | -1) => {
      for (let n = 1; n <= flat.length; n++) { const i = (this._active + dir * n + flat.length) % flat.length; if (enabled(i)) { this._active = i; return; } }
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); this._active = 0; }
    else if (e.key === 'Enter') { e.preventDefault(); const it = flat[this._active]; if (it) this.#choose(it); }
  }

  override render() {
    const ordered = this.#ordered;
    let idx = -1;
    const flat = ordered.flatMap(([, items]) => items);
    if (this._active >= flat.length) this._active = Math.max(0, flat.length - 1);
    const activeId = flat.length ? `cmd-opt-${this._active}` : undefined;
    return html`<dialog class="pm-surface pm-dialog pm-command" part="dialog" aria-label=${this.label} @close=${this.#onClose}
        @click=${(e: MouseEvent) => { if (e.target === e.currentTarget) this.hide(); }}>
      <div class="pm-command-search">
        <svg viewBox="0 0 24 24" width="1.15em" height="1.15em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input part="input" type="text" role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-autocomplete="list" autocomplete="off" spellcheck="false"
          aria-label=${this.label} placeholder=${this.placeholder} .value=${this._query} aria-activedescendant=${activeId ?? nothing}
          @input=${(e: Event) => this.#onQuery((e.target as HTMLInputElement).value)} @keydown=${this.#onKey} />
      </div>
      <div class="pm-listbox" role="listbox" id="cmd-list" aria-label="Results">
        ${ordered.map(([group, items], gi) => html`<div role="group" aria-labelledby=${group ? `cmd-g-${gi}` : nothing}>
          ${group ? html`<div class="pm-listbox-group" id=${`cmd-g-${gi}`} role="presentation">${group}</div>` : nothing}
          ${items.map((it) => { idx++; const i = idx; return html`<div class="pm-option" role="option" id=${`cmd-opt-${i}`} aria-selected=${i === this._active ? 'true' : 'false'}
            aria-disabled=${it.disabled ? 'true' : nothing} ?data-active=${i === this._active}
            @pointermove=${() => { if (this._active !== i && !it.disabled) this._active = i; }} @click=${() => this.#choose(it)}>
            ${it.description
              ? html`<span class="pm-command-text"><span class="pm-option-label">${it.label}</span><span class="pm-command-description">${it.description}</span></span>`
              : html`<span class="pm-option-label">${it.label}</span>`}${it.shortcut ? html`<kbd class="pm-kbd" aria-hidden="true">${it.shortcut}</kbd>` : nothing}</div>`; })}
        </div>`)}
      </div>
      ${this.#search.pending
        ? html`<div class="pm-listbox-empty" role="status">Searching…</div>`
        : this.#search.error
          ? html`<div class="pm-listbox-empty" role="status" data-error>Couldn't load results. <button type="button" class="pm-listbox-retry" @click=${() => this.#search.retry()}>Retry</button></div>`
          : flat.length ? nothing : html`<div class="pm-listbox-empty" role="status">${this.emptyText}</div>`}
      <div class="pm-command-foot" aria-hidden="true"><span><kbd class="pm-kbd">↑</kbd> <kbd class="pm-kbd">↓</kbd> navigate</span><span><kbd class="pm-kbd">↵</kbd> select</span><span><kbd class="pm-kbd">esc</kbd> close</span></div>
    </dialog>`;
  }
}

/**
 * An action in a command palette (data only, not rendered itself).
 * @tag pm-command-item
 * @attr {string} value - Value reported in pm-select (defaults to the text).
 * @attr {string} group - Group heading.
 * @attr {string} description - A second line under the label, muted (at most two lines). The search matches it too.
 * @attr {string} keywords - Extra search words, space or comma separated.
 * @attr {string} shortcut - Shortcut hint shown on the right, e.g. "Ctrl N".
 * @attr {string} href - Navigate here when chosen.
 * @attr {boolean} disabled
 * @example <pm-command-item value="logout" group="Account" keywords="sign out">Log out</pm-command-item>
 */
export class PmCommandItem extends SafeHTMLElement {}

defineElement('pm-command', PmCommand);
const COMMAND_ITEM_ATTRS = { value: String, group: String, description: String, keywords: String, shortcut: String, href: String, disabled: Boolean } as const;
export interface PmCommandItem extends AttributeProps<typeof COMMAND_ITEM_ATTRS> {}
attributeProperties(PmCommandItem, COMMAND_ITEM_ATTRS);
defineElement('pm-command-item', PmCommandItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-command': PmCommand;
    'pm-command-item': PmCommandItem;
  }
}
