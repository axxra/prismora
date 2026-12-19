import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { buildUrl, fetchJson, field, isAbort, pick } from '../remote';
import treeCss from '../styles/tree';
import { namedIcon } from '../named-icon';

/** One tree item as data (for `appendItems`, `loader` results via `mapItem`). */
export interface TreeItemData {
  label: string;
  value?: string | undefined;
  /** Has children that load on first expand. */
  lazy?: boolean | undefined;
  /** Registered icon name. */
  icon?: string | undefined;
  children?: TreeItemData[] | undefined;
}

export interface PmTreeEvents {
  'pm-select': { value: string; item: PmTreeItem };
  'pm-check': { values: string[]; item: PmTreeItem; checked: boolean };
  'pm-load': { item: PmTreeItem; value: string };
  'pm-load-error': { item: PmTreeItem; value: string; error: unknown };
}

/**
 * Tree view (file browsers, nested navigation).
 *
 * Full keyboard support per the WAI-ARIA tree pattern: ↑/↓ move, → expands or enters, ← collapses or goes to the
 * parent, Home/End, Enter/Space select, type-ahead. `selection="checkbox"`: tri-state checkboxes that cascade to
 * children and parents (Space toggles; `values` lists checked leaves). `filter` shows matching items and their
 * ancestors, highlighted. `lazy` items load children on first expand (`pm-load`).
 *
 * Children from an API: set `src` (`src="/api/folders/{value}/children"`, `{value}` is the expanded item's value)
 * or the `loader` property (`async (item, { signal }) => items`); the tree then builds the child items itself from
 * `label-key`, `value-key`, `lazy-key` (has children to load), `icon-key` and `children-key` (nested items), or from
 * `mapItem`. Failures collapse the item again and fire `pm-load-error`.
 *
 * Controls inside an item (a button or an input in its `end` or `label` slot) keep their own clicks and keys: they
 * neither select the item nor move through the tree.
 * @tag pm-tree
 * @slot - `pm-tree-item` elements (nest them for children).
 * @fires pm-select - An item was selected.
 * @fires pm-check - Checkboxes changed.
 * @fires pm-load - A `lazy` item was expanded for the first time; append its children (done for you with `src` / `loader`).
 * @fires pm-load-error - Loading children failed.
 * @example <pm-tree label="Files"><pm-tree-item label="src" expanded><pm-tree-item label="index.ts" value="src/index.ts"></pm-tree-item></pm-tree-item><pm-tree-item label="README.md"></pm-tree-item></pm-tree>
 */
export class PmTree extends PmElement<PmTreeEvents> {
  static override componentName = 'tree';
  static override styles = [...PmElement.styles, treeCss, css`:host { display: block; } .pm-tree-empty { margin: 0; padding: var(--pm-space-3); color: var(--pm-color-fg-muted); font-size: var(--pm-font-size-sm); }`];
  static override properties: PropertyDeclarations = { label: {}, value: { reflect: true }, selection: { reflect: true }, filter: {}, emptyText: { attribute: 'empty-text' }, _empty: { state: true },
    src: {}, loader: { attribute: false }, mapItem: { attribute: false }, childrenPath: { attribute: 'children-path' }, labelKey: { attribute: 'label-key' },
    valueKey: { attribute: 'value-key' }, lazyKey: { attribute: 'lazy-key' }, iconKey: { attribute: 'icon-key' }, childrenKey: { attribute: 'children-key' } };
  declare label?: string | undefined;
  /** Value of the selected item. */
  declare value?: string | undefined;
  /** `single` (default) or `checkbox` (tri-state, cascading). */
  declare selection?: 'single' | 'checkbox' | undefined;
  /** Show only items whose label contains this text (plus their ancestors). */
  declare filter?: string | undefined;
  /** Shown when the filter matches nothing. */
  declare emptyText?: string | undefined;
  declare _empty: boolean;
  /** URL for an item's children; `{value}` is replaced with the expanded item's value. Response: JSON. */
  declare src?: string | undefined;
  /** Your own children loader (takes precedence over `src`): `async ({ value, item }, { signal }) => items`. */
  declare loader?: (parent: { value: string; item: PmTreeItem }, ctx: { signal: AbortSignal }) => Promise<unknown>;
  /** Turn one server item into tree item data. */
  declare mapItem?: ((item: unknown) => TreeItemData) | undefined;
  /** Where the list is in the response (dotted path; empty = the response itself). */
  declare childrenPath?: string | undefined;
  /** Item field for the label (default `label`, then `name`, then `title`). */
  declare labelKey?: string | undefined;
  /** Item field for the value (default `value`, then `id`). */
  declare valueKey?: string | undefined;
  /** Item field that says it has children to load on expand (default `lazy`, then `hasChildren`). */
  declare lazyKey?: string | undefined;
  /** Item field with a registered icon name (default `icon`). */
  declare iconKey?: string | undefined;
  /** Item field with nested child items (default `children`). */
  declare childrenKey?: string | undefined;
  #loads = new AbortController();
  #saved = new Map<PmTreeItem, boolean>();
  #seeded = false;

  get #checkbox() { return this.selection === 'checkbox'; }
  /** Values of checked leaf items (checkbox mode). */
  get values(): string[] { return [...this.querySelectorAll<PmTreeItem>('pm-tree-item')].filter((i) => i.checked && i.isLeaf).map((i) => i.itemValue); }
  /** Check the leaves with these values (checkbox mode). */
  set values(v: string[]) {
    const want = new Set(v);
    for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) if (i.isLeaf) i.checked = want.has(i.itemValue);
    this.#derive();
  }

  /** Check or uncheck an item and everything under it; parents become checked, unchecked or mixed. */
  setChecked(item: PmTreeItem, checked: boolean) {
    if (item.disabled) return;
    item.checked = checked;
    item.indeterminate = false;
    for (const d of item.querySelectorAll<PmTreeItem>('pm-tree-item')) if (!d.disabled) { d.checked = checked; d.indeterminate = false; }
    this.#derive();
    this.emit('pm-check', { values: this.values, item, checked });
  }
  /** Recompute branch states bottom-up from their children. */
  #derive() {
    const all = [...this.querySelectorAll<PmTreeItem>('pm-tree-item')].reverse();
    for (const it of all) {
      const kids = it.childItems();
      if (!kids.length) continue;
      const on = kids.filter((k) => k.checked).length;
      const mixed = kids.some((k) => k.indeterminate);
      it.checked = on === kids.length && !mixed;
      it.indeterminate = !it.checked && (on > 0 || mixed);
    }
  }
  #applyFilter(all: PmTreeItem[]) {
    const q = this.filter?.trim().toLowerCase() ?? '';
    if (!q) {
      if (this.#saved.size) { for (const [it, exp] of this.#saved) it.expanded = exp; this.#saved.clear(); }
      for (const it of all) it.hidden = false;
      this._empty = false;
      return;
    }
    const show = new Set<PmTreeItem>();
    for (const it of all) {
      if (!it.labelText.toLowerCase().includes(q)) continue;
      show.add(it);
      let p = it.parentElement;
      while (p instanceof PmTreeItem) {
        show.add(p);
        if (!this.#saved.has(p)) this.#saved.set(p, p.expanded);
        p.expanded = true;
        p = p.parentElement;
      }
    }
    for (const it of all) it.hidden = !show.has(it);
    this._empty = show.size === 0;
  }
  #typed = '';
  #typedTimer?: ReturnType<typeof setTimeout> | undefined;

  override connectedCallback() {
    super.connectedCallback();
    this.setAttribute('role', 'tree');
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pm-tree-activate', this.#onActivate);
    this.addEventListener('focusin', this.#onFocus);
    this.addEventListener('pm-load', this.#onLoad);
    this.#loads = new AbortController();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#loads.abort();
  }

  #toData(raw: unknown): TreeItemData {
    if (this.mapItem) return this.mapItem(raw);
    if (raw == null || typeof raw !== 'object') return { label: String(raw), value: String(raw) };
    const label = String(field(raw, [this.labelKey, 'label', 'name', 'title']) ?? '');
    const kids = field(raw, [this.childrenKey, 'children']);
    const icon = field(raw, [this.iconKey, 'icon']);
    return {
      label, value: String(field(raw, [this.valueKey, 'value', 'id']) ?? label),
      lazy: !!field(raw, [this.lazyKey, 'lazy', 'hasChildren']), ...(icon ? { icon: String(icon) } : {}),
      ...(Array.isArray(kids) ? { children: kids.map((k) => this.#toData(k)) } : {}),
    };
  }
  /** Append tree items built from data to a parent item (or the tree). */
  appendItems(parent: HTMLElement, items: TreeItemData[]) {
    const make = (d: TreeItemData): PmTreeItem => {
      const el = document.createElement('pm-tree-item') as PmTreeItem;
      el.label = d.label;
      if (d.value !== undefined) el.value = d.value;
      if (d.lazy) el.lazy = true;
      if (d.icon) el.icon = d.icon;
      for (const c of d.children ?? []) el.append(make(c));
      return el;
    };
    parent.append(...items.map(make));
  }
  // An item fires both on itself (light DOM, so the target is the item): read from it, not from the event's detail.
  #onLoad = async (e: Event) => {
    const item = e.target;
    if (!(item instanceof PmTreeItem) || (!this.loader && !this.src)) return;
    const value = item.itemValue;
    const signal = this.#loads.signal;
    try {
      const data = this.loader ? await this.loader({ value, item }, { signal }) : await fetchJson(buildUrl(this.src!, { value }), signal);
      const list = pick(data, this.childrenPath);
      if (!Array.isArray(list)) throw new Error(`Expected a list${this.childrenPath ? ` at "${this.childrenPath}"` : ''} of children`);
      if (list.length) this.appendItems(item, list.map((x) => this.#toData(x)));
      else { item.lazy = false; item.expanded = false; }
      item.loading = false;
    } catch (error) {
      if (isAbort(error)) return;
      item.loading = false;
      item.expanded = false;
      this.emit('pm-load-error', { item, value, error });
    }
  };

  override render() {
    if (this.label) this.setAttribute('aria-label', this.label);
    if (this.#checkbox) this.setAttribute('aria-multiselectable', 'true'); else this.removeAttribute('aria-multiselectable');
    return html`<div class="pm-tree" part="base"><slot @slotchange=${this.#sync}></slot>
      ${this._empty ? html`<p class="pm-tree-empty" role="status">${this.emptyText ?? translate(this, 'No matches')}</p>` : nothing}</div>`;
  }

  protected override updated() { this.#sync(); }

  /** Items currently visible (ancestors expanded), in order. */
  visibleItems(): PmTreeItem[] {
    const out: PmTreeItem[] = [];
    const walk = (parent: Element) => {
      for (const c of parent.children) {
        if (!(c instanceof PmTreeItem) || c.hidden) continue;
        out.push(c);
        if (c.expanded) walk(c);
      }
    };
    walk(this);
    return out;
  }

  #sync = () => {
    const all = [...this.querySelectorAll('pm-tree-item')] as PmTreeItem[];
    if (this.value !== undefined && !this.#checkbox) for (const it of all) it.selected = it.itemValue === this.value;
    if (this.#checkbox) {
      if (!this.#seeded) { for (const it of all) if (it.checked) for (const d of it.querySelectorAll<PmTreeItem>('pm-tree-item')) d.checked = true; this.#seeded = true; }
      this.#derive();
    }
    this.#applyFilter(all);
    for (const it of all) it.requestUpdate();
    const visible = this.visibleItems();
    const active = visible.find((i) => i.selected) ?? visible[0];
    for (const it of all) it.tabIndex = it === active ? 0 : -1;
  };

  #focusItem(it: PmTreeItem | undefined) {
    if (!it) return;
    for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) i.tabIndex = -1;
    it.tabIndex = 0;
    it.focus();
  }

  #onFocus = (e: FocusEvent) => {
    const it = (e.target as Element).closest?.('pm-tree-item');
    if (it instanceof PmTreeItem) for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) i.tabIndex = i === it ? 0 : -1;
  };

  #onActivate = (e: Event) => {
    const item = e.target;
    if (!(item instanceof PmTreeItem)) return;
    if (this.#checkbox) this.setChecked(item, !item.checked);
    else this.select(item);
  };

  /** Select an item (emits pm-select). */
  select(item: PmTreeItem) {
    if (item.disabled) return;
    for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) i.selected = i === item;
    this.value = item.itemValue;
    this.emit('pm-select', { value: item.itemValue, item });
  }

  #onKey = (e: KeyboardEvent) => {
    // A field inside an item (an inline rename) keeps its keys: typing, arrows and Enter are its own.
    if (editable(e.composedPath()[0])) return;
    const cur = (e.target as Element).closest?.('pm-tree-item');
    if (!(cur instanceof PmTreeItem)) return;
    const vis = this.visibleItems();
    const i = vis.indexOf(cur);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const key = rtl ? ({ ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft' } as Record<string, string>)[e.key] ?? e.key : e.key;
    const parent = cur.parentElement instanceof PmTreeItem ? cur.parentElement : undefined;
    switch (key) {
      case 'ArrowDown': this.#focusItem(vis[i + 1]); break;
      case 'ArrowUp': this.#focusItem(vis[i - 1]); break;
      case 'Home': this.#focusItem(vis[0]); break;
      case 'End': this.#focusItem(vis[vis.length - 1]); break;
      case 'ArrowRight':
        if (!cur.isLeaf && !cur.expanded) cur.toggle(true);
        else if (!cur.isLeaf) this.#focusItem(cur.childItems()[0]);
        break;
      case 'ArrowLeft':
        if (!cur.isLeaf && cur.expanded) cur.toggle(false);
        else this.#focusItem(parent);
        break;
      case ' ':
        if (this.#checkbox) { this.setChecked(cur, !cur.checked); break; }
        this.select(cur);
        break;
      case 'Enter':
        this.select(cur);
        break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
          this.#typed += e.key.toLowerCase();
          clearTimeout(this.#typedTimer);
          this.#typedTimer = setTimeout(() => (this.#typed = ''), 500);
          const order = [...vis.slice(i + 1), ...vis.slice(0, i + 1)];
          this.#focusItem(order.find((it) => it.labelText.toLowerCase().startsWith(this.#typed)));
          break;
        }
        return;
    }
    e.preventDefault();
  };
}

/** Whether keys pressed on this element are its own (a text field, a select, editable content). */
const editable = (t: EventTarget | undefined): boolean =>
  t instanceof HTMLElement && (t.isContentEditable || t.matches('input, textarea, select'));
/** Controls whose clicks are their own, not the item's. */
const CONTROL = 'button, a[href], input, select, textarea, label, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="menuitem"]';

export interface PmTreeItemEvents { 'pm-toggle': { expanded: boolean } }
/** What an item fires for its tree: `pm-load` is documented there, and only the tree hears `pm-tree-activate`. */
type ItemSignals = Pick<PmTreeEvents, 'pm-load'> & { 'pm-tree-activate': { item: PmTreeItem } };

/**
 * Tree node. Nest `pm-tree-item`s inside to make a branch.
 * @tag pm-tree-item
 * @slot - Child `pm-tree-item` elements.
 * @slot icon - Icon before the label.
 * @slot label - The label as markup (in place of `label`'s text): an inline rename's input, a label with a badge.
 * @slot end - Trailing content (count, badge, actions). An element marked `data-reveal` (an item's "more" button) shows
 * while the row is hovered or the item or the element has focus, and always where there is no hover (touch).
 * @fires pm-toggle - Branch expanded or collapsed.
 * @example <pm-tree-item label="Documents" expanded><pm-tree-item label="Report.pdf"></pm-tree-item></pm-tree-item>
 */
export class PmTreeItem extends PmElement<PmTreeItemEvents & ItemSignals> {
  static override componentName = 'tree-item';
  static override styles = [...PmElement.styles, treeCss, css`
    :host { display: block; outline: none; }
    :host(:focus-visible) > .pm-tree-row { outline: var(--pm-ring); outline-offset: var(--pm-ring-inset); }
    :host([disabled]) > .pm-tree-row { opacity: 0.5; cursor: not-allowed; }
    .pm-tree-row > slot[name="end"]::slotted([data-reveal]) { opacity: 0; transition: opacity var(--pm-duration-fast, 0.15s) ease; }
    @media (hover: hover) { .pm-tree-row:hover > slot[name="end"]::slotted([data-reveal]) { opacity: 1; } }
    :host(:focus-visible) > .pm-tree-row > slot[name="end"]::slotted([data-reveal]),
    .pm-tree-row > slot[name="end"]::slotted([data-reveal]:focus-visible),
    .pm-tree-row > slot[name="end"]::slotted([data-reveal][aria-expanded="true"]) { opacity: 1; }
    @media (hover: none) { .pm-tree-row > slot[name="end"]::slotted([data-reveal]) { opacity: 1; } }
  `];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    label: {}, value: {}, expanded: { type: Boolean, reflect: true }, selected: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    checked: { type: Boolean, reflect: true }, indeterminate: { type: Boolean, reflect: true }, lazy: { type: Boolean, reflect: true }, loading: { type: Boolean, reflect: true },
    _hasChildren: { state: true },
  };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  /** Checkbox state (tree `selection="checkbox"`). */
  declare checked: boolean;
  /** Some (not all) children are checked. Set by the tree. */
  declare indeterminate: boolean;
  /** Has children that load on first expand (`pm-load` on the tree). */
  declare lazy: boolean;
  /** Children are loading (cleared when they arrive). */
  declare loading: boolean;
  declare label?: string | undefined;
  declare value?: string | undefined;
  declare expanded: boolean;
  declare selected: boolean;
  declare disabled: boolean;
  declare _hasChildren: boolean;
  constructor() { super(); this.expanded = false; this.selected = false; this.disabled = false; this.checked = false; this.indeterminate = false; this.lazy = false; this.loading = false; this._hasChildren = false; }

  get itemValue(): string { return this.value ?? this.labelText; }
  get labelText(): string { return this.label ?? ''; }
  get isLeaf(): boolean { return this.childItems().length === 0 && !this.lazy; }
  childItems(): PmTreeItem[] { return [...this.children].filter((c): c is PmTreeItem => c instanceof PmTreeItem); }
  get depth(): number { let d = 0; let p = this.parentElement; while (p instanceof PmTreeItem) { d++; p = p.parentElement; } return d; }

  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'treeitem'); }

  /** Expand (true), collapse (false) or toggle. */
  toggle(force?: boolean) {
    if (this.isLeaf) return;
    const next = force ?? !this.expanded;
    if (next === this.expanded) return;
    this.expanded = next;
    this.emit('pm-toggle', { expanded: next });
    if (next && this.lazy && !this.childItems().length && !this.loading) {
      this.loading = true;
      this.emit('pm-load', { item: this, value: this.itemValue });
    }
  }

  protected override updated() {
    this.setAttribute('aria-level', String(this.depth + 1));
    const tree = this.closest('pm-tree') as PmTree | null;
    if (tree?.selection === 'checkbox') { this.setAttribute('aria-checked', this.indeterminate ? 'mixed' : String(this.checked)); this.removeAttribute('aria-selected'); }
    else { this.removeAttribute('aria-checked'); this.setAttribute('aria-selected', String(this.selected)); }
    if (this.loading) this.setAttribute('aria-busy', 'true'); else this.removeAttribute('aria-busy');
    if (this._hasChildren || this.lazy) this.setAttribute('aria-expanded', String(this.expanded));
    else this.removeAttribute('aria-expanded');
    if (this.disabled) this.setAttribute('aria-disabled', 'true'); else this.removeAttribute('aria-disabled');
    if (this.label) this.setAttribute('aria-label', this.label);
  }

  #label() {
    const tree = this.closest('pm-tree') as PmTree | null;
    const q = tree?.filter?.trim().toLowerCase();
    const text = this.label ?? '';
    const i = q ? text.toLowerCase().indexOf(q) : -1;
    return i < 0 ? text : html`${text.slice(0, i)}<mark class="pm-tree-mark">${text.slice(i, i + q!.length)}</mark>${text.slice(i + q!.length)}`;
  }

  override render() {
    const tree = this.closest('pm-tree') as PmTree | null;
    const box = tree?.selection === 'checkbox';
    return html`<div class="pm-tree-row" part="row" style="--_depth: ${this.depth}" ?data-selected=${this.selected && !box}
        @click=${this.#onRow}>
        <span class="pm-tree-toggle" part="toggle" ?data-open=${this.expanded} ?data-leaf=${!this._hasChildren && !this.lazy}
          @click=${this.#onToggle} aria-hidden="true">${this.loading
            ? html`<span class="pm-tree-spinner"></span>`
            : html`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>`}</span>
        ${box ? html`<span class="pm-tree-check" part="checkbox" aria-hidden="true" data-state=${this.indeterminate ? 'mixed' : this.checked ? 'checked' : 'unchecked'}>${this.indeterminate
          ? html`<svg viewBox="0 0 24 24" width="0.8em" height="0.8em" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 12h12"/></svg>`
          : this.checked ? html`<svg viewBox="0 0 24 24" width="0.8em" height="0.8em" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>` : nothing}</span>` : nothing}
        <slot name="icon">${namedIcon(this.icon)}</slot>
        <span part="label" style="flex: 1; min-inline-size: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap"><slot name="label">${this.#label()}</slot></span>
        <slot name="end"></slot>
      </div>
      <div class="pm-tree-group" role="group" part="group" ?hidden=${!this.expanded}><slot @slotchange=${this.#onChildren}></slot></div>`;
  }

  #onChildren = () => {
    this._hasChildren = this.childItems().length > 0;
    if (this._hasChildren && this.loading) this.loading = false;
  };

  #onToggle = (e: Event) => { e.stopPropagation(); this.toggle(); this.focus(); };

  #onRow = (e: Event) => {
    if (this.disabled) return;
    // A control in the row (a "more" button, a rename field) was clicked: the click is its own.
    for (const n of e.composedPath()) {
      if (n === e.currentTarget) break;
      if (n instanceof Element && n.matches(CONTROL)) return;
    }
    e.stopPropagation();
    this.focus();
    const box = (this.closest('pm-tree') as PmTree | null)?.selection === 'checkbox';
    if (!this.isLeaf && !box) this.toggle();
    this.emit('pm-tree-activate', { item: this }, { composed: false });
  };
}

defineElement('pm-tree', PmTree);
defineElement('pm-tree-item', PmTreeItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tree': PmTree;
    'pm-tree-item': PmTreeItem;
  }
}
