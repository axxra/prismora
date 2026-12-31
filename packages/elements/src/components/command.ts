import { commandOf } from '../id-ref';
import type { On } from '../listener';
import { composing } from '../composing';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, SafeHTMLElement, nextId } from '../base';
import { defineShadow as defineElement } from '../register';
import { followLink } from '../follow-link';
import { lineIcon, namedIcon } from '../named-icon';
import { fold } from '../option-text';
import { SEARCH } from '../shapes';
import { isMac } from '../is-mac';
import { RemoteRequest, buildUrl, fetchJson, field, pick, type Loader } from '../remote';
import { shortcutKey } from '../shortcut-key';
import { openModal, pressOutside, restoreModal, whileModal } from '../top-layer';
import type { CloseReason } from './dialog';
import { ControlledPresence, type TransitionEvents, type TransitionName } from '../transition';
import { transitionSheet } from '../transition-sheet';
import badgeCss from '../styles/badge';
import commandCss from '../styles/command';
import dialogCss from '../styles/dialog';
import kbdCss from '../styles/kbd';
import listboxCss from '../styles/listbox';
import overlayCss from '../styles/overlay';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { focused } from '../focused';

/**
 * One entry of the palette. Laid out as a row: what stands before the text (`icon` or `image`), the text (`label`,
 * with `description` under it, and its `group` above it when the palette shows groups inline), and what follows it
 * (`badge`, `meta`, `shortcut`, `iconEnd`). Only `value` and `label` are needed; `renderItem` draws anything else.
 */
export interface CommandItem {
  value: string;
  label: string;
  /** A second line under the label, muted (a page's description in a docs search). The search matches it too. */
  description?: string | undefined;
  group?: string | undefined;
  /** Extra words that match the search (synonyms). */
  keywords?: string[] | undefined;
  /** Shortcut hint, e.g. "⌘ N". */
  shortcut?: string | undefined;
  /** Navigate here when chosen. */
  href?: string | undefined;
  disabled?: boolean | undefined;
  /** A registered icon's name (`registerIcons()` from `@prismora/elements/icon`), drawn before the text. */
  icon?: string | undefined;
  /** An image or avatar (a URL), drawn before the text in place of an icon. Decorative: the label names the item. */
  image?: string | undefined;
  /** Muted text at the end of the row: a section, a path, a type ("Docs", "/settings"). */
  meta?: string | undefined;
  /** A short badge after the label ("New", "Beta", a count). */
  badge?: string | undefined;
  /** A registered icon's name drawn at the end of the row (an arrow for a page, a mark for an outside link). */
  iconEnd?: string | undefined;
  /** Anything of the app's own, handed back in `renderItem` and in `pm-select` with the item. */
  data?: unknown;
}

/** What `renderItem` is told about the item it draws. */
export interface CommandItemState {
  /** The item is the one the keyboard is on (and Enter would choose). */
  active: boolean;
  /** What is typed in the search field. */
  query: string;
  /** Its place among the results shown, from 0. */
  index: number;
}

/**
 * Draws the inside of one result row: return a Lit template, a DOM node or text, or `undefined` for the palette's
 * own layout. The row around it (its role, keyboard focus, filtering, choosing and following `href`) stays the
 * palette's, so the content must not be interactive itself (no links or buttons inside an option).
 */
export type CommandItemRenderer = (item: CommandItem, state: CommandItemState) => unknown;

/** How a palette shows each item's `group`: a heading over its items (results kept together by group), or a small line over each item's label (results kept in the order of their score, across groups: a docs search). */
export type CommandGroupDisplay = 'heading' | 'inline';

/** Server search for the palette: `async (query, { signal }) => items` (raw items are mapped with `mapItem` / `*-key`). */
export type CommandLoader = Loader<string, unknown>;

/** Rows drawn at first, more than any screen shows. The rest follow as the list is scrolled or walked through, so a palette of thousands opens as fast as a short one. */
const ROWS = 100;

const begins = (text: string, i: number) => !/[\p{L}\p{M}\p{N}_]/u.test(text.charAt(i - 1));

/** Where `text` holds `query`: it is the whole text (5), its start (4), the start of a later word (3) or inside one (2). */
function place(text: string, query: string): number {
  if (text === query) return 5;
  let best = 0;
  for (let i = text.indexOf(query); i >= 0 && best < 3; i = text.indexOf(query, i + 1)) best = i ? begins(text, i) ? 3 : 2 : 4;
  return best;
}

/** Whether `text` holds the letters of `word` in order from the start of a word, each near the one before or at the start of a later word: "crpr" and "cp" in "create project". */
function abbreviates(text: string, word: string): boolean {
  for (let from = text.indexOf(word.charAt(0)); from >= 0; from = text.indexOf(word.charAt(0), from + 1)) {
    if (!begins(text, from)) continue;
    let k = 1;
    for (let i = from + 1, last = from; i < text.length && k < word.length; i++) {
      if (text[i] === word[k] && (i - last <= 3 || begins(text, i))) { k++; last = i; }
    }
    if (k === word.length) return true;
  }
  return false;
}

/**
 * How well an item answers a query: higher is better, 0 = not at all. Each word of the query must be in the item, in
 * any order. The label counts more than a keyword, a keyword more than the description, a word's start more than its
 * middle, and the query as one text more than its words apart. One word may also abbreviate the label. Case and
 * accents are ignored.
 */
export function commandScore(item: CommandItem, query: string): number {
  const q = fold(query).trim().replace(/\s+/g, ' ');
  if (!q) return 1;
  const label = fold(item.label);
  const keywords = (item.keywords ?? []).map(fold);
  const description = fold(item.description ?? '');
  const score = (text: string) => Math.max(place(label, text), ...keywords.map((k) => place(k, text) - 1.25), description.includes(text) ? 1 : 0);
  const words = q.split(' ');
  const whole = score(q);
  if (words.length === 1) return whole || (abbreviates(label, q) ? 0.5 : 0);
  const each = words.map(score);
  return Math.max(whole, each.includes(0) ? 0 : (each.reduce((sum, n) => sum + n, 0) / words.length) * 0.9);
}

export interface PmCommandEvents extends TransitionEvents {
  'pm-select': { value: string; item: CommandItem };
  'pm-open': void;
  'pm-close': void;
  'pm-request-close': { reason: CloseReason };
  'pm-load': { query: string; items: CommandItem[] };
  'pm-load-error': { query: string; error: unknown };
}

/**
 * Command palette (⌘K / Ctrl+K): a modal search over actions and pages, grouped, fuzzy-matched, keyboard driven.
 *
 * Items come from child `<pm-command-item>` elements or the `items` property. Open with the shortcut, `el.show()`,
 * or an invoker: `<pm-button commandfor="cmd" command="--open">`.
 *
 * Each item is a row: an icon (`icon`, a registered icon's name, or its own `<svg slot="icon">`) or an image or avatar
 * (`image`) before the text; the label, with a description under it (and its group over it with
 * `group-display="inline"`); then a badge (`badge`), muted text (`meta`: a section, a path), a shortcut and an icon at
 * the end (`icon-end`). Anything else is drawn two ways: a `<pm-command-item>` with markup of its own inside is shown
 * as written (any markup; its `label`, or its text, is what the search matches), and items given as data are drawn by
 * the `renderItem` property, `(item, { active, query, index }) => template | Node | string`, which returns
 * `undefined` for the palette's own layout. Keyboard, filtering, `aria-activedescendant` and links work the same
 * with custom content; the content must not hold links or buttons of its own.
 *
 * Server search: set `src` (`src="/api/search?q={query}"`, with `items-path`, `value-key`, `label-key`,
 * `description-key`, `group-key`, `href-key`, `icon-key`, `image-key`, `meta-key`) or the `loader` property
 * (`async (query, { signal }) => items`, `mapItem` to format).
 * Local commands still match instantly; server results follow under their own group (`results-group`), debounced,
 * with loading and error (Retry) states.
 *
 * An item with `href` is followed as a click on a link (`<a href>`), so a client router that handles link clicks
 * takes it without a full page load. The palette of a page that stays closes when the address becomes that of another
 * page, unless it has `keep-open`. An address that the app writes for the palette as it opens is its own.
 * @tag pm-command
 * @fires pm-select - An item was chosen. Cancel it to keep an item with `href` from opening.
 * @fires pm-open - Opened.
 * @fires pm-request-close - The user asked to close it (Escape, a press outside), or went on to another page (cancelable: `preventDefault()` keeps it open). `detail.reason` says how.
 * @fires pm-close - Closed, and the focus is back where it was. A command that moves the focus does it here.
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end; see `transition`).
 * @fires pm-open-end - It has opened and its enter transition has finished.
 * @fires pm-close-start - It is closing: still on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 * @fires pm-load - Server results arrived.
 * @fires pm-load-error - A server search failed.
 * @csspart dialog - The palette's dialog.
 * @csspart input - The search field.
 * @csspart icon - An item's icon before its text.
 * @csspart image - An item's image or avatar.
 * @csspart group - An item's group over its label (`group-display="inline"`).
 * @csspart badge - An item's badge.
 * @csspart meta - An item's muted text at the end of its row.
 * @csspart icon-end - An item's icon at the end of its row.
 * @example <pm-command><pm-command-item value="new" group="Actions" shortcut="⌘ N" icon="plus">New project</pm-command-item><pm-command-item value="settings" group="Pages" href="/settings" description="Profile and devices" meta="Page">Settings</pm-command-item></pm-command>
 */
export class PmCommand extends PmElement<PmCommandEvents> {
  static override componentName = 'command';
  // An item written as markup is shown as written, laid out as a row like the palette's own.
  static override styles = [...PmElement.styles, transitionSheet, overlayCss, dialogCss, listboxCss, kbdCss, badgeCss, commandCss, css`:host { display: contents; }
    ::slotted(pm-command-item) { display: flex; flex: 1; align-items: center; gap: var(--pm-space-3); min-inline-size: 0; padding-block: var(--pm-space-1-5); }`];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true }, keepOpen: { type: Boolean, attribute: 'keep-open', reflect: true }, items: { type: Array, attribute: false }, placeholder: {}, label: {}, shortcut: {}, emptyText: { attribute: 'empty-text' },
    src: {}, loader: { attribute: false }, mapItem: { attribute: false }, itemsPath: { attribute: 'items-path' }, valueKey: { attribute: 'value-key' },
    labelKey: { attribute: 'label-key' }, descriptionKey: { attribute: 'description-key' }, groupKey: { attribute: 'group-key' }, hrefKey: { attribute: 'href-key' }, resultsGroup: { attribute: 'results-group' },
    iconKey: { attribute: 'icon-key' }, imageKey: { attribute: 'image-key' }, metaKey: { attribute: 'meta-key' },
    transition: { reflect: true },
    groupDisplay: { attribute: 'group-display', reflect: true }, renderItem: { attribute: false },
    debounce: { type: Number }, minChars: { type: Number, attribute: 'min-chars' },
    _query: { state: true }, _active: { state: true }, _remote: { state: true }, _rows: { state: true },
  };
  declare open: boolean;
  /** Stay open when the address becomes that of another page. */
  declare keepOpen: boolean;
  /** The commands, instead of or next to `<pm-command-item>` children. */
  declare items: CommandItem[];
  declare placeholder: string;
  declare label: string;
  /** Global shortcut ("mod+k" by default; "mod" is ⌘ on Apple, Ctrl elsewhere). Set to "" to disable. */
  declare shortcut: string;
  /** Shown instead of "No results" (after typing) and "Nothing here" (a palette without commands). */
  declare emptyText: string;
  /** Search URL; `{query}` is replaced with the URL-encoded text. Response: JSON. */
  declare src?: string | undefined;
  /** Your own search function (takes precedence over `src`). */
  declare loader?: CommandLoader | undefined;
  /** Turn one server item into a command item. */
  declare mapItem?: ((item: unknown) => CommandItem) | undefined;
  /** Where the list is in the response (dotted path; empty = the response itself). */
  declare itemsPath?: string | undefined;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string | undefined;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string | undefined;
  /** Item field for the second line under the label (default `description`). */
  declare descriptionKey?: string | undefined;
  /** Item field for the group heading (default: `results-group`). */
  declare groupKey?: string | undefined;
  /** Item field for a link to open (default `href`, then `url`). */
  declare hrefKey?: string | undefined;
  /** Item field for the name of a registered icon before the text (default `icon`). */
  declare iconKey?: string | undefined;
  /** Item field for an image or avatar URL before the text (default `image`, then `avatar`). */
  declare imageKey?: string | undefined;
  /** Item field for muted text at the end of the row (default `meta`). */
  declare metaKey?: string | undefined;
  /** Group heading for server results without their own group. */
  declare resultsGroup: string;
  /** heading (default): each group under its heading. inline: results in the order of their score, each with its group as a small line over its label. */
  declare groupDisplay?: CommandGroupDisplay | undefined;
  /** Draw the inside of each result row yourself: `(item, { active, query, index }) => template | Node | string | undefined`. */
  declare renderItem?: CommandItemRenderer | undefined;
  /** Milliseconds to wait after typing before searching the server. */
  declare debounce: number;
  /** Characters needed before searching the server. */
  declare minChars: number;
  declare _remote: CommandItem[];
  declare _query: string;
  /** The item that the arrow keys or the pointer went to. Without one, or when it is gone: the first that can be chosen. */
  declare _active: CommandItem | undefined;
  declare _rows: number;
  #mo?: MutationObserver | undefined;
  #returnFocus?: (Element & Partial<HTMLOrSVGElement>) | null | undefined;

  constructor() {
    super();
    this.open = false; this.keepOpen = false; this.items = []; this.placeholder = 'Type a command or search…'; this.label = 'Command palette';
    this.resultsGroup = 'Results'; this.debounce = 200; this.minChars = 1; this._remote = [];
    this.shortcut = 'mod+k'; this.emptyText = 'No results'; this._query = ''; this._rows = ROWS;
    // Invoker commands: <pm-button commandfor="cmd" command="--open|--close|--toggle">
    this.addEventListener('command', (e) => {
      const cmd = commandOf(e);
      if (cmd === '--open' || cmd === 'show-modal') this.show();
      else if (cmd === '--close' || cmd === 'close') this.hide();
      else if (cmd === '--toggle') this.toggle();
    });
  }

  override connectedCallback() {
    super.connectedCallback();
    this.#read();
    // The slot an item written as markup is shown through is the palette's own doing, not a change to read again.
    this.#mo = new MutationObserver((records) => { if (records.some((r) => r.attributeName !== 'slot' && r.attributeName !== 'data-pm-slot')) this.#read(); });
    this.#mo.observe(this, { childList: true, subtree: true, attributes: true, characterData: true });
    document.addEventListener('keydown', this.#onGlobalKey);
    // Moved in the page while open: modal again (the browser dropped it from the top layer when it left).
    if (this.open) this.#watch();
    // A queued update can finish after removal. Apply any pending change to the native dialog now.
    this.requestUpdate('open');
  }

  override disconnectedCallback() { super.disconnectedCallback(); this.#mo?.disconnect(); this.#unwatch?.(); document.removeEventListener('keydown', this.#onGlobalKey); }
  #unwatch?: VoidFunction | undefined;
  /** What asks to close it while it is open: Escape, and another page's address. */
  #watch() {
    const d = this.#dialog;
    if (!d?.open) return;
    restoreModal(d);
    this.#unwatch?.();
    this.#unwatch = whileModal(d, this, (reason) => { if (reason === 'escape' || !this.keepOpen) this.#ask(reason); });
  }

  #search = new RemoteRequest<string, CommandItem[]>(this, {
    debounce: () => this.debounce,
    run: async (query, ctx) => {
      const data = this.loader ? await this.loader(query, ctx) : await fetchJson(buildUrl(this.src ?? '', { query, q: query }), ctx.signal);
      const list = pick(data, this.itemsPath);
      if (!Array.isArray(list)) throw new Error(`Expected a list${this.itemsPath ? ` at "${this.itemsPath}"` : ''} in the search response`);
      return list.map((item) => this.mapItem?.(item) ?? this.#toItem(item));
    },
    done: (items, query) => { this._remote = items; this.emit('pm-load', { query, items }); },
    // What is there answers another text.
    failed: (error, query) => { this._remote = []; this.emit('pm-load-error', { query, error }); },
  });
  #toItem(item: unknown): CommandItem {
    if (item == null || typeof item !== 'object') return { value: String(item), label: String(item) };
    const value = String(field(item, [this.valueKey, 'value', 'id']) ?? '');
    const href = field(item, [this.hrefKey, 'href', 'url']);
    const text = (keys: (string | undefined)[]) => {
      const v = field(item, keys);
      return v != null && v !== '' ? String(v) : undefined;
    };
    const description = text([this.descriptionKey, 'description']);
    const icon = text([this.iconKey, 'icon']);
    const image = text([this.imageKey, 'image', 'avatar']);
    const meta = text([this.metaKey, 'meta']);
    return {
      value, label: String(field(item, [this.labelKey, 'label', 'name', 'title']) ?? value),
      ...(description ? { description } : {}),
      group: text([this.groupKey, 'group']),
      ...(href ? { href: String(href) } : {}),
      ...(icon ? { icon } : {}), ...(image ? { image } : {}), ...(meta ? { meta } : {}),
    };
  }
  #onQuery(q: string) {
    this._query = q;
    this._active = undefined;
    this._rows = ROWS;
    if (!this.loader && !this.src) return;
    if (q.trim().length >= this.minChars) this.#search.request(q.trim());
    else this.#forget();
  }
  /** Nothing is asked of the server any more, and nothing is left of what it said. */
  #forget() { this.#search.cancel(); this.#search.error = undefined; this._remote = []; }

  /** Light-DOM items drawn as written, by the item they stand for: the name of the slot each one is shown through. */
  #written = new WeakMap<CommandItem, string>();
  /** Light-DOM items with an icon of their own markup (`<svg slot="icon">`): a copy drawn in the row, by item. */
  #iconMarkup = new WeakMap<CommandItem, Node>();

  /** The items that its children gave. They go when the last child goes; items given as data stay. */
  #own?: CommandItem[];

  #read() {
    const els = [...this.querySelectorAll<PmCommandItem>(':scope > pm-command-item')];
    if (!els.length && this.items !== this.#own) return;
    this.items = this.#own = els.map((e) => {
      const iconEl = e.querySelector(':scope > [slot="icon"]');
      // Its own markup beyond an icon: shown as written (any markup), through a slot of the row.
      const written = [...e.children].some((c) => c !== iconEl);
      // The text that names it: its label, else its text without the icon's.
      const text = [...e.childNodes].filter((n) => n !== iconEl).map((n) => n.textContent ?? '').join('').replace(/\s+/g, ' ').trim();
      const label = e.getAttribute('label') || text;
      const attr = (name: string) => e.getAttribute(name) || undefined;
      const item: CommandItem = {
        value: e.getAttribute('value') ?? label, label, group: attr('group'), description: attr('description'),
        keywords: e.getAttribute('keywords')?.split(/[\s,]+/).filter(Boolean), shortcut: attr('shortcut'),
        href: attr('href'), disabled: e.hasAttribute('disabled'),
        icon: attr('icon'), image: attr('image'), meta: attr('meta'), badge: attr('badge'), iconEnd: attr('icon-end'),
      };
      if (written) {
        e.dataset['pmSlot'] ||= nextId('pm-command-item');
        if (e.slot !== e.dataset['pmSlot']) e.slot = e.dataset['pmSlot'];
        this.#written.set(item, e.dataset['pmSlot']);
      } else {
        if (e.hasAttribute('slot')) e.removeAttribute('slot');
        if (iconEl) this.#iconMarkup.set(item, iconEl.cloneNode(true));
      }
      return item;
    });
  }

  #onGlobalKey = (e: KeyboardEvent) => {
    if (!this.shortcut || e.defaultPrevented) return;
    const parts = this.shortcut.toLowerCase().split('+');
    const key = parts.pop();
    const mod = parts.includes('mod');
    const modOk = mod ? (isMac() ? e.metaKey : e.ctrlKey) : !(e.metaKey || e.ctrlKey);
    if (modOk && shortcutKey(e) === key && e.shiftKey === parts.includes('shift') && e.altKey === parts.includes('alt')) {
      e.preventDefault();
      this.open ? this.hide() : this.show();
    }
  };

  /**
   * How it opens and closes: `none`, `fade`, `scale` (unset), `slide-up`, `slide-down`, `slide-start`, `slide-end`,
   * `expand` or `custom` (the app animates in `pm-open-start` and `pm-close-start`).
   */
  declare transition?: TransitionName | undefined;
  #presence = new ControlledPresence(this, { surface: () => this.#dialog, name: () => this.transition ?? 'scale' });
  /** Open the palette. */
  show() { this.open = true; }
  /** Close the palette. */
  hide() { this.open = false; }
  /** Open the palette when closed, close it when open. */
  toggle() { this.open = !this.open; }

  get #dialog() { return this.renderRoot.querySelector<HTMLDialogElement>('dialog'); }
  get #results() {
    const group = this._remote.length ? defaultMessage(this, 'results-group', this.resultsGroup, 'Results') : '';
    return this.items.map((item, i) => ({ item, score: commandScore(item, this._query), i }))
      .filter((r) => r.score > 0)
      .sort((a, b) => (this._query ? b.score - a.score : 0) || a.i - b.i)
      .map((r) => r.item)
      // Server results are already filtered and ranked by the server.
      .concat(this._query.trim() ? this._remote.map((it) => ({ ...it, group: it.group ?? group })) : []);
  }
  /** Results ordered by group (first appearance), as they are drawn, and all of them in keyboard order. */
  #groups: [group: string, items: CommandItem[]][] = [];
  #flat: CommandItem[] = [];
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // A step of the highlight and more rows leave the results as they are. To find them among thousands takes longer than to draw them.
    if (changed.size && [...changed.keys()].every((key) => key === '_active' || key === '_rows')) return;
    const groups = new Map<string, CommandItem[]>();
    // Inline groups: one run of results in score order, each item labelled with its own group.
    for (const it of this.#results) { const g = this.groupDisplay === 'inline' ? '' : it.group ?? ''; const run = groups.get(g); if (run) run.push(it); else groups.set(g, [it]); }
    this.#groups = [...groups];
    this.#flat = this.#groups.flatMap(([, items]) => items);
  }
  /** The place of the active item. Results that arrive move it, or bring it again as another object. */
  get #at() {
    const on = this._active;
    let at = on ? this.#flat.indexOf(on) : -1;
    if (on && at < 0) at = this.#flat.findIndex((it) => it.value === on.value);
    const it = this.#flat[at];
    return it && !it.disabled ? at : this.#flat.findIndex((one) => !one.disabled);
  }

  protected override updated(changed: PropertyValues<this>) {
    if (!changed.has('open')) {
      // Not for more rows alone: they are drawn while the list is being scrolled away from the active one.
      if (changed.size > 1 || !changed.has('_rows')) this.renderRoot.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
      return;
    }
    const d = this.#dialog;
    if (!d?.isConnected) return;
    if (this.open && !d.open) {
      this.#returnFocus = focused();
      this.#anew();
      openModal(d);
      this.#watch();
      this.renderRoot.querySelector<HTMLInputElement>('input')?.focus();
      this.emit('pm-open');
      void this.#presence.opened();
    } else if (this.open && this.#presence.closing) {
      this.#presence.cancel();
      this.#anew();
      void this.#presence.opened();
    } else if (!this.open && d.open && !this.#presence.closing) {
      // On screen, modal, until its exit has run; focus goes back after that.
      void this.#presence.close(() => d.close());
    }
  }

  /** What was typed and found the last time is gone. */
  #anew() {
    this._query = '';
    this._active = undefined;
    this._rows = ROWS;
    this.#forget();
  }

  #ask(reason: CloseReason) { if (this.open && this.emit('pm-request-close', { reason }, { cancelable: true })) this.hide(); }
  #outside = pressOutside(() => true, () => this.#ask('backdrop'));
  /** Escape closes it as everything else does: with its exit, and the events around it. */
  #onCancel = (e: Event) => { e.preventDefault(); this.#ask('escape'); };

  /** Firefox and Safari make the dialog itself a stop of the Tab key: what is typed there would go nowhere. */
  #toField = () => { this.renderRoot.querySelector('input')?.focus(); };
  #onClose = () => {
    // Opened again before this close was heard: it is not closed.
    if (this.#dialog?.open) return;
    this.#unwatch?.();
    this.open = false;
    // Given back before the app hears of the close, and not taken from where the app has put it.
    if (!document.activeElement || document.activeElement === document.body) this.#returnFocus?.focus?.();
    this.emit('pm-close');
  };

  #choose(item: CommandItem) {
    // Pressed again while it closes, it has been chosen already.
    if (item.disabled || !this.open) return;
    const ok = this.emit('pm-select', { value: item.value, item }, { cancelable: true });
    this.hide();
    if (ok && item.href) followLink(item.href);
  }

  #onKey(e: KeyboardEvent) {
    if (composing(e)) return;
    // What was typed a moment ago counts.
    this.settle();
    const flat = this.#flat;
    const at = this.#at;
    const move = (dir: 1 | -1) => {
      for (let n = 1; n <= flat.length; n++) { const it = flat[(at + dir * n + flat.length) % flat.length]; if (it && !it.disabled) { this._active = it; return; } }
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); this._active = undefined; }
    else if (e.key === 'Enter') { e.preventDefault(); const it = flat[at]; if (it) this.#choose(it); }
  }

  #onScroll(list: Element, count: number) {
    if (this._rows < count && list.scrollTop + 2 * list.clientHeight > list.scrollHeight) this._rows += ROWS;
  }

  /** The inside of one result row: the app's `renderItem`, an item written as markup, or the palette's own layout. */
  #content(it: CommandItem, state: CommandItemState) {
    const custom = this.renderItem?.(it, state);
    if (custom !== undefined) return custom;
    const slot = this.#written.get(it);
    if (slot) return html`<slot name=${slot}></slot>`;
    const markup = this.#iconMarkup.get(it);
    const start = it.image
      ? html`<img class="pm-command-image" part="image" src=${it.image} alt="" loading="lazy" decoding="async" />`
      : it.icon ? html`<span class="pm-command-icon" part="icon" aria-hidden="true">${namedIcon(it.icon)}</span>`
        : markup ? html`<span class="pm-command-icon" part="icon" aria-hidden="true">${markup}</span>` : nothing;
    const inlineGroup = this.groupDisplay === 'inline' && it.group;
    const text = it.description || inlineGroup
      ? html`<span class="pm-command-text">${inlineGroup ? html`<span class="pm-command-group" part="group">${it.group}</span>` : nothing}<span class="pm-option-label">${it.label}</span>${it.description ? html`<span class="pm-command-description">${it.description}</span>` : nothing}</span>`
      : html`<span class="pm-option-label">${it.label}</span>`;
    return html`${start}${text}${it.badge ? html`<span class="pm-badge" part="badge">${it.badge}</span>` : nothing}${
      it.meta ? html`<span class="pm-command-meta" part="meta"><bdi>${it.meta}</bdi></span>` : nothing}${
      it.shortcut ? html`<kbd class="pm-kbd" aria-hidden="true"><bdi>${it.shortcut}</bdi></kbd>` : nothing}${
      it.iconEnd ? html`<span class="pm-command-icon pm-command-end" part="icon-end" aria-hidden="true">${namedIcon(it.iconEnd)}</span>` : nothing}`;
  }

  override render() {
    let idx = -1;
    const flat = this.#flat;
    const at = this.#at;
    const rows = Math.max(this._rows, at + 1);
    const size = rows < flat.length ? flat.length : undefined;
    const { pending } = this.#search;
    const failed = !pending && !!this.#search.error;
    // The number of results is for a screen reader. It hears what changes in a status that is there already.
    const status = pending ? translate(this, 'Searching…') : failed ? translate(this, "Couldn't load results.")
      : !flat.length ? defaultMessage(this, 'empty-text', this.emptyText, 'No results', this._query.trim() ? 'No results' : 'Nothing here') : this._query.trim() ? translate(this, 'Results: {count}', { count: flat.length }) : '';
    return html`<dialog class="pm-surface pm-dialog pm-command" part="dialog" aria-label=${defaultMessage(this, 'label', this.label, 'Command palette')} data-transition=${this.transition ?? nothing} @close=${this.#onClose}
        @cancel=${this.#onCancel} @focus=${this.#toField} @pointerdown=${this.#outside.down} @click=${this.#outside.click}>
      <div class="pm-command-search">
        ${lineIcon(SEARCH)}
        <input part="input" name="search" type="text" role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-autocomplete="list" autocomplete="off" spellcheck="false"
          aria-label=${defaultMessage(this, 'label', this.label, 'Command palette')} placeholder=${defaultMessage(this, 'placeholder', this.placeholder, 'Type a command or search…')} .value=${this._query} aria-activedescendant=${at < 0 ? nothing : `cmd-opt-${at}`}
          @input=${(e: On<HTMLInputElement>) => this.#onQuery(e.currentTarget.value)} @keydown=${this.#onKey} />
      </div>
      <div class="pm-listbox" role="listbox" id="cmd-list" aria-label=${defaultMessage(this, 'results-group', this.resultsGroup, 'Results')}
          @scroll=${(e: On<Element>) => this.#onScroll(e.currentTarget, flat.length)}>
        ${this.#groups.map(([group, items], gi) => idx + 1 >= rows ? nothing : html`<div role="group" aria-labelledby=${group ? `cmd-g-${gi}` : nothing}>
          ${group ? html`<div class="pm-listbox-group" id=${`cmd-g-${gi}`} role="presentation">${group}</div>` : nothing}
          ${items.slice(0, rows - idx - 1).map((it) => { idx++; const i = idx; return html`<div class="pm-option" role="option" id=${`cmd-opt-${i}`} aria-selected=${i === at ? 'true' : 'false'}
            aria-setsize=${size ?? nothing} aria-posinset=${size ? i + 1 : nothing} aria-disabled=${it.disabled ? 'true' : nothing} ?data-active=${i === at}
            @pointermove=${() => { if (i !== at && !it.disabled) this._active = it; }} @click=${() => this.#choose(it)}>
            ${this.#content(it, { active: i === at, query: this._query, index: i })}</div>`; })}
        </div>`)}
      </div>
      <div class=${flat.length && !pending && !failed ? 'pm-visually-hidden' : 'pm-listbox-empty'} role="status" ?data-error=${failed}>${status}${failed
        ? html` <button type="button" class="pm-listbox-retry" @click=${() => this.#search.retry()}>${translate(this, 'Retry')}</button>` : nothing}</div>
      <div class="pm-command-foot" aria-hidden="true"><span><kbd class="pm-kbd">↑</kbd> <kbd class="pm-kbd">↓</kbd> ${translate(this, 'navigate')}</span><span><kbd class="pm-kbd">↵</kbd> ${translate(this, 'select')}</span><span><kbd class="pm-kbd">esc</kbd> ${translate(this, 'close')}</span></div>
    </dialog>`;
  }
}

/**
 * An action in a command palette: its attributes are drawn by the palette as a row, or its own markup is shown as
 * written.
 *
 * Text alone (with an optional `<svg slot="icon">` or `<img slot="icon">`) is the label, and the attributes add the
 * rest of the row. Any other markup inside (an avatar and two lines, a colour swatch, a status) is shown as written,
 * laid out as a row; `label` is then what the search matches and what `pm-select` reports.
 * @tag pm-command-item
 * @attr {string} value - Value reported in pm-select (defaults to the label).
 * @attr {string} label - The text the search matches, when the item holds markup of its own (defaults to its text).
 * @attr {string} group - Group heading.
 * @attr {string} description - A second line under the label, muted (at most two lines). The search matches it too.
 * @attr {string} icon - A registered icon's name, drawn before the text (or put an `<svg slot="icon">` inside).
 * @attr {string} image - An image or avatar URL, drawn before the text.
 * @attr {string} meta - Muted text at the end of the row: a section, a path, a type.
 * @attr {string} badge - A short badge after the label ("New", "Beta").
 * @attr {string} icon-end - A registered icon's name, drawn at the end of the row.
 * @attr {string} keywords - Extra search words, space or comma separated.
 * @attr {string} shortcut - Shortcut hint shown on the right, e.g. "Ctrl N".
 * @attr {string} href - Navigate here when chosen.
 * @attr {boolean} disabled
 * @slot - The label as text, or any markup, shown as written.
 * @slot icon - An icon of your own markup (`<svg>`, `<img>`), drawn before the label.
 * @example <pm-command-item value="logout" group="Account" keywords="sign out" icon="log-out">Log out</pm-command-item>
 */
export class PmCommandItem extends SafeHTMLElement {}

defineElement('pm-command', PmCommand);
const COMMAND_ITEM_ATTRS = { value: String, label: String, group: String, description: String, keywords: String, shortcut: String, href: String, disabled: Boolean,
  icon: String, image: String, meta: String, badge: String, 'icon-end': String } as const;
export interface PmCommandItem extends AttributeProps<typeof COMMAND_ITEM_ATTRS> {}
attributeProperties(PmCommandItem, COMMAND_ITEM_ATTRS);
defineElement('pm-command-item', PmCommandItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-command': PmCommand;
    'pm-command-item': PmCommandItem;
  }
}
