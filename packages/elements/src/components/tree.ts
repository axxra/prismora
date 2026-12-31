import { closestTarget } from '../id-ref';
import { held } from '../composing';
import { say } from '../announce';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { controlOf } from '../control-of';
import { buildUrl, fetchJson, field, isAbort, pick } from '../remote';
import { nameHost } from '../named-host';
import treeCss from '../styles/tree';
import { arrowIcon, namedIcon } from '../named-icon';
import { AFTER, CHECK } from '../shapes';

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
 * ancestors, highlighted. `lazy` items load children on first expand (`pm-load`); one that is checked before stands in
 * `values` itself, and its children arrive checked.
 *
 * Children from an API: set `src` (`src="/api/folders/{value}/children"`, `{value}` is the expanded item's value)
 * or the `loader` property (`async (item, { signal }) => items`); the tree then builds the child items itself from
 * `label-key`, `value-key`, `lazy-key` (has children to load), `icon-key` and `children-key` (nested items), or from
 * `mapItem`. Failures collapse the item again and fire `pm-load-error`.
 *
 * The tree is one Tab stop: the selected item, or the one that had the focus last. Controls inside an item (a button
 * or an input in its `end` or `label` slot) keep their own clicks and keys: they neither select the item nor move
 * through the tree. Tab goes on to the controls of the active item.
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
  static override styles = [...PmElement.styles, treeCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { label: {}, value: { reflect: true }, values: { attribute: false, noAccessor: true, state: true }, selection: { reflect: true }, filter: {}, emptyText: { attribute: 'empty-text' }, _empty: { state: true },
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
  constructor() { super(); this._empty = false; }

  get #checkbox() { return this.selection === 'checkbox'; }
  /** Values of checked items without children: leaves, and `lazy` ones that were not opened yet (checkbox mode). */
  get values(): string[] { return [...this.querySelectorAll<PmTreeItem>('pm-tree-item')].filter((i) => i.checked && !i.childItems().length).map((i) => i.itemValue); }
  /** Check the items with these values, of those that have no children (checkbox mode). A `lazy` one whose children came since stands for all of them. */
  set values(v: string[]) {
    const want = new Set(v || []);
    const whole = (i: Element | null): boolean => i instanceof PmTreeItem && ((i.lazy && want.has(i.itemValue)) || whole(i.parentElement));
    for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) if (!i.childItems().length) i.checked = want.has(i.itemValue) || (!i.disabled && whole(i.parentElement));
    this.#derive();
  }

  /** Check or uncheck an item and everything under it; parents become checked, unchecked or mixed. */
  setChecked(item: PmTreeItem, checked: boolean) {
    if (item.disabled) return;
    this.#check(item, checked);
    this.#derive();
    this.emit('pm-check', { values: this.values, item, checked });
  }
  #check(item: PmTreeItem, checked: boolean) {
    for (const i of [item, ...item.querySelectorAll<PmTreeItem>('pm-tree-item')]) if (i === item || !i.disabled) { i.checked = checked; i.indeterminate = false; }
  }
  /** Recompute branch states from their children: of these items, the innermost first (all of them, if not said). */
  #derive(items = [...this.querySelectorAll<PmTreeItem>('pm-tree-item')].reverse()) {
    for (const it of items) {
      const kids = it.childItems();
      if (!kids.length) continue;
      const on = kids.filter((k) => k.checked).length;
      const mixed = kids.some((k) => k.indeterminate);
      it.checked = on === kids.length && !mixed;
      it.indeterminate = !it.checked && (on > 0 || mixed);
    }
  }
  /**
   * Children of an item came or went. Its `first` ones are checked with it: until now it was checked for all that is in it.
   * @ignore
   */
  childrenChanged(item: PmTreeItem, first: boolean) {
    if (this.#checkbox) {
      if (first && item.checked) this.#check(item, true);
      const around: PmTreeItem[] = [];
      for (let it: Element | null = item; it instanceof PmTreeItem; it = it.parentElement) around.push(it);
      this.#derive(around);
    }
    this.keepStop(item);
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
      const el = document.createElement('pm-tree-item');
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
      const data = this.loader ? await this.loader({ value, item }, { signal }) : await fetchJson(buildUrl(this.src ?? '', { value }), signal);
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
    nameHost(this, this.label);
    if (this.#checkbox) this.setAttribute('aria-multiselectable', 'true'); else this.removeAttribute('aria-multiselectable');
    return html`<div class="pm-tree" part="base"><slot @slotchange=${this.#sync}></slot>
      ${this._empty ? html`<p class="pm-tree-empty">${this.#none}</p>` : nothing}</div>`;
  }
  get #none() { return this.emptyText ?? translate(this, 'No results'); }

  protected override updated(changed: PropertyValues<this>) {
    this.#sync();
    // A live region has no place in a tree, whose children are its items.
    if (changed.has('_empty') && this._empty) say(this, this.#none);
    // An item draws its box and the text that was looked for from the tree.
    if (changed.has('selection') || changed.has('filter')) for (const it of this.querySelectorAll<PmTreeItem>('pm-tree-item')) it.requestUpdate();
  }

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
    const all = [...this.querySelectorAll('pm-tree-item')];
    if (this.value !== undefined && !this.#checkbox) for (const it of all) it.selected = it.itemValue === this.value;
    if (this.#checkbox) {
      if (!this.#seeded) { for (const it of all) if (it.checked) for (const d of it.querySelectorAll<PmTreeItem>('pm-tree-item')) d.checked = true; this.#seeded = true; }
      this.#derive();
    }
    this.#applyFilter(all);
    const visible = this.visibleItems();
    this.#stop(visible.find((i) => i.selected) ?? (this.#active && visible.includes(this.#active) ? this.#active : visible[0]));
  };

  /** The item Tab goes to. */
  #active?: PmTreeItem | undefined;
  /**
   * Makes one item the Tab stop. The folders around it get no `tabindex` at all: a negative one on an element with a
   * shadow root takes everything in it out of the Tab order, the items nested in it too (HTML's focus navigation scopes).
   */
  #stop(item: PmTreeItem | undefined) {
    this.#active = item;
    for (const i of this.querySelectorAll<PmTreeItem>('pm-tree-item')) {
      i._around = i !== item && i.contains(item ?? null);
      if (i._around) i.removeAttribute('tabindex'); else i.tabIndex = i === item ? 0 : -1;
    }
  }
  /**
   * An item closed, or its children changed: Tab still finds the active item, or `near` when that one went out of sight.
   * @ignore
   */
  keepStop(near: PmTreeItem) {
    const shown = (item?: Element | null): boolean => item instanceof PmTreeItem && !item.hidden
      && (item.parentElement === this || (item.parentElement instanceof PmTreeItem && item.parentElement.expanded && shown(item.parentElement)));
    const active = this.#active;
    if (!shown(active)) this.#stop(shown(near) ? near : this.visibleItems()[0]);
    else if (active?.parentElement?.closest('pm-tree-item[tabindex]')) this.#stop(active);
  }

  #onFocus = (e: FocusEvent) => {
    const it = closestTarget(e, 'pm-tree-item');
    if (it instanceof PmTreeItem && it !== this.#active) this.#stop(it);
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
    const cur = closestTarget(e, 'pm-tree-item');
    if (!(cur instanceof PmTreeItem) || controlOf(e, cur) || held(e)) return;
    const vis = this.visibleItems();
    const i = vis.indexOf(cur);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const key = !rtl ? e.key : e.key === 'ArrowLeft' ? 'ArrowRight' : e.key === 'ArrowRight' ? 'ArrowLeft' : e.key;
    const parent = cur.parentElement instanceof PmTreeItem ? cur.parentElement : undefined;
    switch (key) {
      case 'ArrowDown': vis[i + 1]?.focus(); break;
      case 'ArrowUp': vis[i - 1]?.focus(); break;
      case 'Home': vis[0]?.focus(); break;
      case 'End': vis.at(-1)?.focus(); break;
      case 'ArrowRight':
        if (!cur.isLeaf && !cur.expanded) cur.toggle(true);
        else if (!cur.isLeaf) cur.childItems()[0]?.focus();
        break;
      case 'ArrowLeft':
        if (!cur.isLeaf && cur.expanded) cur.toggle(false);
        else parent?.focus();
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
          order.find((it) => it.labelText.toLowerCase().startsWith(this.#typed))?.focus();
          break;
        }
        return;
    }
    e.preventDefault();
  };
}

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
 * @fires pm-toggle - Before a branch expands or collapses (cancelable). `detail.expanded` is the new state.
 * @csspart row - The row: the arrow, the checkbox and the label.
 * @csspart toggle - The arrow that opens the items under it.
 * @csspart checkbox - The checkbox (in a tree with several choices).
 * @csspart group - The box around the items under it.
 * @example <pm-tree-item label="Documents" expanded><pm-tree-item label="Report.pdf"></pm-tree-item></pm-tree-item>
 */
export class PmTreeItem extends PmElement<PmTreeItemEvents & ItemSignals> {
  static override componentName = 'tree-item';
  // --_reveal is said to the slotted action, for a page whose reset gives every button its opacity (reset.css reads it).
  static override styles = [...PmElement.styles, treeCss, css`
    :host { display: block; outline: none; }
    :host(:focus-visible) > .pm-tree-row { outline: var(--pm-ring); outline-offset: var(--pm-ring-inset); }
    .pm-tree-row > slot[name="end"] { --_reveal: 0; }
    .pm-tree-row > slot[name="end"]::slotted([data-reveal]) { opacity: var(--_reveal); transition: opacity var(--pm-duration-fast, 0.15s) ease; }
    .pm-tree-row > slot[name="end"]::slotted([data-reveal]:focus-visible),
    .pm-tree-row > slot[name="end"]::slotted([data-reveal][aria-expanded="true"]) { opacity: 1; }
    @media (hover: hover) { .pm-tree-row:hover > slot[name="end"] { --_reveal: 1; } }
    :host(:focus-visible) > .pm-tree-row > slot[name="end"] { --_reveal: 1; }
    @media (hover: none) { .pm-tree-row > slot[name="end"] { --_reveal: 1; } }
  `];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    label: {}, value: {}, expanded: { type: Boolean, reflect: true }, selected: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    checked: { type: Boolean, reflect: true }, indeterminate: { type: Boolean, reflect: true }, lazy: { type: Boolean, reflect: true }, loading: { type: Boolean, reflect: true },
    _hasChildren: { state: true }, _around: { state: true },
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
  /** The tree's active item is nested in this one: its own controls stay out of the Tab order. */
  declare _around: boolean;
  constructor() { super(); this.expanded = false; this.selected = false; this.disabled = false; this.checked = false; this.indeterminate = false; this.lazy = false; this.loading = false; this._hasChildren = false; this._around = false; }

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
    if (next === this.expanded || !this.emit('pm-toggle', { expanded: next }, { cancelable: true })) return;
    this.expanded = next;
    if (next && this.lazy && !this.childItems().length && !this.loading) {
      this.loading = true;
      this.emit('pm-load', { item: this, value: this.itemValue });
    }
  }

  /** A folder around the active item has no `tabindex` (see PmTree): to take the focus itself it needs one. */
  override focus(options?: FocusOptions) {
    if (!this.hasAttribute('tabindex')) this.tabIndex = -1;
    super.focus(options);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    this._hasChildren = this.childItems().length > 0;
  }
  protected override updated(changed: PropertyValues<this>) {
    this.setAttribute('aria-level', String(this.depth + 1));
    const tree = this.closest('pm-tree');
    if (changed.has('expanded') && !this.expanded) tree?.keepStop(this);
    if (tree?.selection === 'checkbox') { this.setAttribute('aria-checked', this.indeterminate ? 'mixed' : String(this.checked)); this.removeAttribute('aria-selected'); }
    else { this.removeAttribute('aria-checked'); this.setAttribute('aria-selected', String(this.selected)); }
    if (this.loading) this.setAttribute('aria-busy', 'true'); else this.removeAttribute('aria-busy');
    if (this._hasChildren || this.lazy) this.setAttribute('aria-expanded', String(this.expanded));
    else this.removeAttribute('aria-expanded');
    if (this.disabled) this.setAttribute('aria-disabled', 'true'); else this.removeAttribute('aria-disabled');
    nameHost(this, this.label);
  }

  #label() {
    const tree = this.closest('pm-tree');
    const q = tree?.filter?.trim().toLowerCase();
    const text = this.label ?? '';
    const i = q ? text.toLowerCase().indexOf(q) : -1;
    return !q || i < 0 ? text : html`${text.slice(0, i)}<mark class="pm-tree-mark">${text.slice(i, i + q.length)}</mark>${text.slice(i + q.length)}`;
  }

  override render() {
    const tree = this.closest('pm-tree');
    const box = tree?.selection === 'checkbox';
    const tab = this._around ? '-1' : nothing;
    return html`<div class="pm-tree-row" part="row" style="--_depth: ${this.depth}" ?data-selected=${this.selected && !box} ?data-disabled=${this.disabled}
        @click=${this.#onRow}>
        <span class="pm-tree-toggle" part="toggle" ?data-open=${this.expanded} ?data-leaf=${!this._hasChildren && !this.lazy}
          @click=${this.#onToggle} aria-hidden="true">${this.loading
            ? html`<span class="pm-tree-spinner"></span>`
            : arrowIcon(AFTER)}</span>
        ${box ? html`<span class="pm-tree-check" part="checkbox" aria-hidden="true" data-state=${this.indeterminate ? 'mixed' : this.checked ? 'checked' : 'unchecked'}>${this.indeterminate || this.checked
          ? html`<svg viewBox="0 0 24 24" width="0.8em" height="0.8em" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d=${this.indeterminate ? 'M6 12h12' : CHECK}></path></svg>` : nothing}</span>` : nothing}
        <slot name="icon">${namedIcon(this.icon)}</slot>
        <span part="label" style="flex: 1; min-inline-size: 0; overflow-x: clip; text-overflow: ellipsis; white-space: nowrap"><slot name="label" tabindex=${tab}>${this.#label()}</slot></span>
        <slot name="end" tabindex=${tab}></slot>
      </div>
      <div class="pm-tree-group" role="group" part="group" ?hidden=${!this.expanded}><slot @slotchange=${this.#onChildren}></slot></div>`;
  }

  #hadChildren = false;
  #onChildren = () => {
    const kids = this.childItems();
    const first = !this.#hadChildren;
    this.#hadChildren = this._hasChildren = kids.length > 0;
    if (this._hasChildren && this.loading) this.loading = false;
    for (const k of kids) if (!k._around && !k.hasAttribute('tabindex')) k.tabIndex = -1;
    this.closest('pm-tree')?.childrenChanged(this, first);
  };

  #onToggle = (e: Event) => { e.stopPropagation(); this.toggle(); this.focus(); };

  #onRow = (e: Event) => {
    if (this.disabled) return;
    // A control in the row (a "more" button, a rename field) was clicked: the click is its own.
    if (controlOf(e, e.currentTarget)) return;
    e.stopPropagation();
    this.focus();
    const box = this.closest('pm-tree')?.selection === 'checkbox';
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
