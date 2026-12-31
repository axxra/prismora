import { closestTarget } from '../id-ref';
import type { On } from '../listener';
import { appUrl } from '../safe-url';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { onAddress } from '../address';
import { PmElement, defineElement, nextId } from '../base';
import { childrenState, slotState } from '../slot';
import { transitionSheet } from '../transition-sheet';
import navCss from '../styles/nav';
import sheetCss from '../styles/sheet';
import { endless, inheritedBoolean } from '../attribute-properties';
import { COMPACT_QUERY, enableSheetDrag, isMobile, onMobileChange } from '../sheet';
import { countLabel, formatCount } from '../count';
import { focusGoesBack } from '../focused';
import { beforePaint } from '../look';
import { arrowIcon, namedIcon, solidIcon } from '../named-icon';
import { revealInRow } from '../overflow-row';
import { AFTER } from '../shapes';
import { fallbackPosition } from '../position';

/** How a nav is drawn. `list`: sidebar. `icons`: icon-only sidebar. `rail`: icon over label in a narrow column. `top`: one row. `bar`: phone tab bar. */
export type NavPresentation = 'list' | 'icons' | 'rail' | 'top' | 'bar';
const COMPACT = ['bar', 'rail', 'top'] as const;
/** The page that is open is this item's, or that of one in it. */
const holdsCurrent = (item: PmNavItem): boolean => item.current || !!item.querySelector('pm-nav-item[current]');

/** The sheets of a tab bar are swiped down, or closed by a press beside them, as every other. Set up when one first opens. */
const sheets = new WeakSet<HTMLElement>();
const onSheet = ({ currentTarget: sheet }: Event) => {
  if (!(sheet instanceof HTMLElement) || sheets.has(sheet)) return;
  sheets.add(sheet);
  enableSheetDrag(sheet, () => sheet.hidePopover());
};

/**
 * App sidebar navigation: a `<nav>` landmark with labelled groups, icons, badges, collapsible sub-menus and a
 * `collapsed` icon rail.
 *
 * `auto-current` marks the item whose `href` matches the current URL (and opens its parents), also after your router
 * opened another page. With native mobile on (`mobile` here or on an ancestor, or `setMobile(true)`), the same markup
 * becomes a bottom tab bar on phones: top-level items, icons over labels, safe-area aware; parents open their
 * sub-items in a sheet.
 * `mobile-variant="sidebar"` keeps the sidebar and `mobile-variant="none"` hides it on phones.
 *
 * A tab bar shows at most `max-tabs` tabs (default 5): with more top-level items, the last tab is "More" and opens
 * the rest in a sheet. Inside `<pm-app>` the shell chooses the presentation (sidebar, icon rail, labelled rail,
 * top row or tab bar) for the screen; set `presentation` yourself to use one of them anywhere.
 * @attr {boolean} mobile - Native mobile patterns on phones (inherits from ancestors; `mobile="false"` opts out).
 * @tag pm-nav
 * @slot - `pm-nav-group` and/or `pm-nav-item` elements.
 * @csspart more - The "More" button of the bar on a phone.
 * @example <pm-nav label="Main"><pm-nav-item href="/" label="Home" current></pm-nav-item><pm-nav-item href="/inbox" label="Inbox"></pm-nav-item></pm-nav>
 */
export class PmNav extends PmElement {
  static override componentName = 'nav';
  static override styles = [...PmElement.styles, transitionSheet, navCss, sheetCss, css`:host { display: block; }
    .pm-nav-list { display: contents; }
    @media (width < 40rem) { :host([mobile-variant='none'][data-native]) { display: none; } }
    :host([data-bar]) { position: fixed; z-index: var(--pm-z-sticky, 100); inset: auto 0 0 0; inline-size: auto !important; }
    .pm-nav-more-item { display: none; flex: 1 1 0; min-inline-size: 0; }
    .pm-nav[data-bar] .pm-nav-more-item { display: grid; }
    .pm-nav-more[data-sheet] { padding-inline: var(--pm-space-2); background: var(--pm-sf-image), var(--pm-sf-float-bg); color: var(--pm-color-fg); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
    .pm-nav-more[data-sheet]:not(:popover-open) { display: none; }
    .pm-nav-more[data-sheet]:popover-open { display: grid; gap: var(--pm-space-0-5); }
    .pm-nav-more .pm-nav-link { min-block-size: var(--pm-control-height-lg); font-size: var(--pm-font-size-md); }`];
  static override properties: PropertyDeclarations = {
    label: {}, collapsed: { type: Boolean, reflect: true }, autoCurrent: { type: Boolean, attribute: 'auto-current' },
    mobile: { reflect: true, converter: inheritedBoolean }, mobileVariant: { attribute: 'mobile-variant', reflect: true }, _bar: { state: true },
    presentation: { reflect: true }, maxTabs: { type: Number, converter: endless, attribute: 'max-tabs' }, moreLabel: { attribute: 'more-label' }, _items: { state: true },
  };
  /** Draw the nav this way whatever the screen (`list`, `icons`, `rail`, `top`, `bar`). Unset: sidebar, or the tab bar on native phones. */
  declare presentation?: NavPresentation | undefined;
  /** Most tabs in the tab bar (default 5). With more top-level items the last tab is "More". */
  declare maxTabs?: number | undefined;
  /** Label of the overflow tab (default "More"). */
  declare moreLabel?: string | undefined;
  /** The presentation in use now. */
  get mode(): NavPresentation { return this.presentation ?? (this._bar ? 'bar' : this.collapsed ? 'icons' : 'list'); }
  declare mobile?: boolean | undefined;
  /** Phone layout when native mobile is on: bottom tab `bar` (default), `sidebar`, or `none`. */
  declare mobileVariant?: 'bar' | 'sidebar' | 'none' | undefined;
  declare _bar: boolean;
  #mq?: MediaQueryList | undefined;
  #onMq = () => { this._bar = (this.mobileVariant ?? 'bar') === 'bar' && !!this.#mq?.matches && isMobile(this); };
  /** Accessible name of the navigation landmark. */
  declare label?: string | undefined;
  /** Show icons only (labels become tooltips and accessible names). */
  declare collapsed: boolean;
  /** Mark the item matching `location.pathname` as current, and follow the address when it changes. */
  declare autoCurrent: boolean;
  constructor() { super(); this.collapsed = false; this.autoCurrent = false; this._bar = false; }
  override connectedCallback() {
    super.connectedCallback();
    if (this.autoCurrent) queueMicrotask(this.#followAddress);
    if (typeof matchMedia === 'function') { this.#mq ??= matchMedia(COMPACT_QUERY); this.#mq.addEventListener('change', this.#onMq); this.#onMq(); }
    // A `mobile` switch on any ancestor (or setMobile) must move between sidebar and tab bar at once.
    this.#offMobile = onMobileChange(() => { this.#onMq(); this.requestUpdate(); });
    // An item or a group that comes, goes or is hidden later. Only a tab bar counts the hidden ones.
    this.#mo ??= new MutationObserver((changes) => {
      const ours = (n: Node) => n instanceof PmNavItem || n instanceof PmNavGroup;
      if (changes.some((c) => (c.type === 'attributes' ? this.mode === 'bar' && ours(c.target) : [...c.addedNodes, ...c.removedNodes].some(ours)))) this._items = {};
    });
    this.#mo.observe(this, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });
  }
  #mo?: MutationObserver | undefined;
  /** Another object each time something of the items changed that is drawn, or decided, here. */
  declare _items: object;
  #offMobile?: (() => void) | undefined;
  #offAddress?: (() => void) | undefined;
  /** Marks the page that is open, now and after each change of the address: a navigation outlives the pages of a router. */
  #followAddress = () => {
    this.#offAddress?.();
    this.#offAddress = undefined;
    if (!this.autoCurrent || !this.isConnected) return;
    this.syncCurrent();
    this.#offAddress = onAddress(() => {
      if (this.autoCurrent) this.syncCurrent();
    });
  };
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#offAddress?.();
    this.#mq?.removeEventListener('change', this.#onMq);
    this.#offMobile?.();
    this.#mo?.disconnect();
    if (this.#ownsInset) document.documentElement.style.removeProperty('--pm-bottom-inset');
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('mobile') || changed.has('mobileVariant')) this.#onMq();
    // Switched on after the nav is on the page (a framework sets the property then): mark the page now.
    if (changed.has('autoCurrent') && this.hasUpdated) this.#followAddress();
    else if (changed.has('_items') && this.autoCurrent) this.syncCurrent();
  }
  /** Set `current` on the item whose href best matches `path` (defaults to the page URL). */
  syncCurrent(path = location.pathname) {
    // By property, not `[href]`: a framework may have set `href` without writing the attribute.
    const items = [...this.querySelectorAll<PmNavItem>('pm-nav-item')].filter((it) => it.href);
    let best: PmNavItem | undefined; let len = -1;
    for (const it of items) {
      let url: URL;
      try { url = new URL(it.href ?? '', location.href); } catch { continue; }
      if (url.origin !== location.origin) continue;
      const h = url.pathname;
      if ((path === h || h !== '/' && path.startsWith(h.endsWith('/') ? h : `${h}/`)) && h.length > len) { best = it; len = h.length; }
    }
    for (const it of items) it.current = it === best;
  }
  /** Top-level items in document order (items directly in the nav or in its groups), without those the app hides. */
  get #top(): PmNavItem[] { return [...this.querySelectorAll<PmNavItem>('pm-nav-item:not([hidden], pm-nav-item *, pm-nav-group[hidden] *)')]; }
  /** Items that do not fit the tab bar: everything after the first `max-tabs - 1` when there are more than `max-tabs`. */
  get #overflow(): PmNavItem[] {
    const max = Math.max(2, this.maxTabs ?? 5);
    const top = this.#top;
    return this.mode === 'bar' && top.length > max ? top.slice(max - 1) : [];
  }
  protected override updated() {
    const mode = this.mode;
    const bar = mode === 'bar';
    const overflow = new Set<Element>(this.#overflow);
    for (const el of this.querySelectorAll<PmNavItem | PmNavGroup>('pm-nav-item, pm-nav-group')) {
      // Only top-level items become tabs; nested items stay normal links inside their parent's sheet or flyout.
      const top = !el.parentElement?.closest('pm-nav-item');
      for (const m of COMPACT) el.toggleAttribute(`data-${m}`, mode === m && top);
      el.toggleAttribute('data-overflow', overflow.has(el));
      el.requestUpdate();
    }
    for (const m of COMPACT) this.toggleAttribute(`data-${m}`, mode === m);
    this.toggleAttribute('data-native', !!this.#mq?.matches && isMobile(this));
    // Let toasts, FABs and page padding clear the tab bar: --pm-bottom-inset on the root.
    const root = document.documentElement.style;
    if (bar) requestAnimationFrame(() => root.setProperty('--pm-bottom-inset', `${this.getBoundingClientRect().height}px`));
    else if (this.#ownsInset) root.removeProperty('--pm-bottom-inset');
    this.#ownsInset = bar;
    // A row that is too long scrolls: the page that is open is seen in it.
    const here = mode === 'top' ? this.#top.find(holdsCurrent) : undefined;
    if (here && here !== this.#here) beforePaint(this, () => revealInRow(this.renderRoot.querySelector<HTMLElement>('.pm-nav'), here, false));
    this.#here = here;
  }
  #here?: PmNavItem | undefined;
  #ownsInset = false;
  /** A link in the "More" sheet follows the item it stands for, so the app's own click handlers and router see it. */
  #follow(e: On<HTMLElement, MouseEvent>, item: PmNavItem) {
    e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    item.activate();
  }
  #moreLink(item: PmNavItem, depth = 0): unknown {
    const icon = item.querySelector(':scope > [slot="icon"]')?.cloneNode(true) ?? namedIcon(item.icon);
    const kids = [...item.children].filter((c): c is PmNavItem => c instanceof PmNavItem && !c.hidden);
    const follow = (e: On<HTMLElement, MouseEvent>) => this.#follow(e, item);
    const row = html`<span class="pm-nav-icon" ?hidden=${!icon}>${icon}</span><span class="pm-nav-label">${item.label}</span>
      ${item.count && !item.dot ? html`<span class="pm-nav-end"><span class="pm-nav-count" aria-hidden="true">${formatCount(item.count, item.max ?? 99)}</span></span>` : nothing}`;
    return html`<div role="listitem">${kids.length
      ? html`<div class="pm-nav-link" style="--_depth: ${depth}" ?data-has-current=${!!item.querySelector('pm-nav-item[current]')}>${row}</div>`
      : item.href
        ? html`<a class="pm-nav-link" style="--_depth: ${depth}" href=${appUrl(item.href) ?? nothing} aria-current=${item.current ? 'page' : nothing} aria-disabled=${item.disabled ? 'true' : nothing} @click=${follow}>${row}</a>`
        : html`<button type="button" class="pm-nav-link" style="--_depth: ${depth}" ?disabled=${item.disabled} @click=${follow}>${row}</button>`}
      ${kids.length ? html`<div role="list" class="pm-nav-children">${kids.map((k) => this.#moreLink(k, depth + 1))}</div>` : nothing}</div>`;
  }
  override render() {
    const mode = this.mode;
    // Items placed directly in the nav (no pm-nav-group) are role="listitem": give them their list.
    const items = childrenState(this);
    const flat = items.value.length > 0 && items.value.every((c) => c.localName === 'pm-nav-item');
    const slot = html`<slot @slotchange=${items.changed}></slot>`;
    const overflow = this.#overflow;
    const cur = overflow.some(holdsCurrent);
    const more = overflow.length ? html`<div class="pm-nav-more-item" role="listitem">
        <button type="button" class="pm-nav-link" part="more" data-bar popovertarget="more" aria-haspopup="true" aria-current=${cur ? 'true' : nothing}>
          <span class="pm-nav-icon">${solidIcon('M6.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM20.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0z')}</span>
          <span class="pm-nav-label">${this.moreLabel ?? translate(this, 'More')}</span>
        </button>
        <div id="more" class="pm-nav-more" role="list" popover="auto" data-sheet aria-label=${this.moreLabel ?? translate(this, 'More')} @beforetoggle=${focusGoesBack} @toggle=${onSheet}>${overflow.map((i) => this.#moreLink(i))}</div>
      </div>` : nothing;
    return html`<nav class="pm-nav" part="base" aria-label=${this.label ?? nothing} ?data-collapsed=${mode === 'icons'} ?data-bar=${mode === 'bar'} ?data-rail=${mode === 'rail'} ?data-top=${mode === 'top'}>${flat ? html`<div role="list" class="pm-nav-list">${slot}${more}</div>` : html`${slot}${more === nothing ? nothing : html`<div role="list" class="pm-nav-list">${more}</div>`}`}</nav>`;
  }
}

/**
 * A labelled section of a `pm-nav`.
 * @tag pm-nav-group
 * @slot - `pm-nav-item` elements.
 * @example <pm-nav-group label="Workspace"><pm-nav-item href="/projects" label="Projects"></pm-nav-item></pm-nav-group>
 */
export class PmNavGroup extends PmElement {
  static override componentName = 'nav-group';
  static override styles = [...PmElement.styles, navCss, css`:host { display: block; } :host(:is([data-bar], [data-top])) { display: contents; }
    :host(:is([data-bar], [data-top])) .pm-nav-group { display: contents; } :host(:is([data-bar], [data-top])) .pm-nav-heading { display: none; } :host(:is([data-bar], [data-top])) [role="list"] { display: contents; }
    :host([data-rail]) [role="list"] { display: grid; gap: var(--pm-space-1); justify-items: center; }`];
  static override properties: PropertyDeclarations = { label: { reflect: true } };
  declare label?: string | undefined;
  #id = nextId('nav-g');
  override render() {
    const mode = this.closest('pm-nav')?.mode;
    const collapsed = mode === 'icons' || mode === 'rail';
    return html`<div class="pm-nav-group" part="base" ?data-labelled=${!!this.label && !collapsed}>
      ${this.label ? html`<div class="pm-nav-heading" part="heading" id=${this.#id} ?data-collapsed=${collapsed}>${this.label}</div>` : nothing}
      <div role="list" aria-labelledby=${this.label ? this.#id : nothing}><slot></slot></div>
    </div>`;
  }
}

export interface PmNavItemEvents { 'pm-toggle': { expanded: boolean } }

/**
 * Navigation link, or a collapsible parent when it contains `pm-nav-item` children.
 * @tag pm-nav-item
 * @slot icon - Leading icon.
 * Set `count` for unread or pending items (a pill at the end; on the icon in the phone tab bar; a dot on the
 * collapsed rail), with `count-label` saying what it means to screen readers ("{count} unread").
 * @slot end - Trailing badge or content (the `count` pill comes first).
 * @slot - Child `pm-nav-item` elements (makes this a collapsible parent).
 * @fires pm-toggle - Before a parent opens or closes (cancelable). `detail.expanded` is the new state.
 * @csspart link - The link, or the button that opens the items under it.
 * @csspart count - The count beside the label.
 * @example <pm-nav-item href="/inbox" label="Inbox"><pm-icon slot="icon" name="inbox"></pm-icon><pm-badge slot="end">4</pm-badge></pm-nav-item>
 */
export class PmNavItem extends PmElement<PmNavItemEvents> {
  static override componentName = 'nav-item';
  static override styles = [...PmElement.styles, transitionSheet, navCss, sheetCss, css`:host { display: block; }
    :host([data-bar]) { flex: 1 1 0; min-inline-size: 0; }
    :host([data-overflow]) { display: none; }
    :host([data-top]) { flex: none; }
    .pm-nav-flyout .pm-nav-link { min-block-size: calc((var(--pm-control-height-sm) + var(--pm-control-height-md)) / 2); }
    :host([data-bar]) .pm-nav-children[data-sheet] { padding-inline: var(--pm-space-2); background: var(--pm-sf-image), var(--pm-sf-float-bg); color: var(--pm-color-fg); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
    :host([data-bar]) .pm-nav-children[data-sheet]:not(:popover-open) { display: none; }
    :host([data-bar]) .pm-nav-children[data-sheet]:popover-open { display: grid; }
    :host([data-bar]) .pm-nav-children[data-sheet] .pm-nav-link { min-block-size: var(--pm-control-height-lg); font-size: var(--pm-font-size-md); }`];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    // A pm-nav-filter around the nav reads them, also where a framework set the properties.
    href: { reflect: true }, label: { reflect: true }, current: { type: Boolean, reflect: true }, expanded: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    count: { type: Number, reflect: true }, max: { type: Number, converter: endless }, countLabel: { attribute: 'count-label' }, dot: { type: Boolean, reflect: true },
  };
  /** Count shown on the item (unread, pending); hidden at 0. */
  declare count?: number | undefined;
  /** Highest count shown before "+" (default 99). */
  declare max?: number | undefined;
  /** What the count means for screen readers; `{count}` is filled in (default: just the number). */
  declare countLabel?: string | undefined;
  /** Show a dot ("something new") instead of a number. */
  declare dot: boolean;
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  /** Where the item leads. Any address but one that runs script (`javascript:`). Without one the item is a button ("Log out"): listen for its `click`. */
  declare href?: string | undefined;
  declare label?: string | undefined;
  /** This item is the current page (aria-current="page"). */
  declare current: boolean;
  /** Parent items: show children. Opens automatically when a child is current. */
  declare expanded: boolean;
  declare disabled: boolean;
  constructor() { super(); this.current = false; this.expanded = false; this.disabled = false; this.dot = false; }
  /** Count pill plus its screen reader text ("Inbox, 3 unread"). */
  #count() {
    const text = formatCount(this.count, this.max ?? 99);
    const show = this.dot || (!!text && text !== '0');
    if (!show) return { badge: nothing, spoken: '' };
    const spoken = this.dot && !text ? (this.countLabel ? countLabel(this.countLabel, undefined) : translate(this, 'new')) : countLabel(this.countLabel ?? '{count}', this.count, this.max ?? 99);
    return { badge: html`<span class="pm-nav-count" part="count" aria-hidden="true" ?data-dot=${this.dot}>${this.dot ? '' : text}</span>`, spoken };
  }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'listitem'); }
  /** The link (or button) has the focus, not the item around it. */
  override focus(options?: FocusOptions) { this.renderRoot.querySelector<HTMLElement>('.pm-nav-link')?.focus(options); }
  /** A nav shown in a drawer (a `popover` ancestor, as in the app shell on phones) closes it when a link is followed. */
  #closeDrawer = () => {
    const drawer = this.closest<HTMLElement>('[popover]');
    try { if (drawer?.matches(':popover-open')) drawer.hidePopover(); } catch { /* not a popover in this browser */ }
  };
  get #children() { return [...this.children].filter((c): c is PmNavItem => c instanceof PmNavItem); }
  get #depth() { let d = 0; let p = this.parentElement?.closest('pm-nav-item'); while (p) { d++; p = p.parentElement?.closest('pm-nav-item'); } return d; }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!this.hasUpdated && this.#children.length && this.querySelector('pm-nav-item[current]')) this.expanded = true;
    if (changed.has('current') && this.current) {
      for (let p = this.parentElement?.closest('pm-nav-item'); p; p = p.parentElement?.closest('pm-nav-item')) p.expanded = true;
    }
    // What the items around it say of the one that is open, and what "More" shows. As it starts they have read it already.
    if (!this.hasUpdated || !changed.size) return;
    for (let up = this.parentElement; up; up = up.parentElement) {
      if (up instanceof PmNavItem || (up instanceof PmNav && (up.mode === 'bar' || up.mode === 'top'))) up.requestUpdate();
      if (up instanceof PmNav) break;
    }
  }
  /** Follow this item as if its link was clicked (used by the tab bar's "More" sheet). */
  activate() { this.shadowRoot?.querySelector<HTMLElement>('a.pm-nav-link, button.pm-nav-link')?.click(); }

  /**
   * Compact cell: a tab (bar), a rail cell (icon over label), a top-row link or an icon-only link. Parents open
   * their children in a bottom sheet (bar) or a flyout next to the cell.
   */
  #compactRender(inner: unknown, children: { value: boolean; changed: VoidFunction }, mode: 'bar' | 'rail' | 'top' | 'icons', name?: string) {
    const parent = children.value;
    const sheetId = 'children';
    const cur = parent ? holdsCurrent(this) && 'true' : this.current && 'page';
    const bar = mode === 'bar';
    const place = mode === 'top' ? 'bottom' : 'end';
    const link = parent || !this.href
      ? html`<button type="button" class="pm-nav-link" part="link" ?data-bar=${bar} ?data-rail=${mode === 'rail'} ?data-top=${mode === 'top'} popovertarget=${parent ? sheetId : nothing} aria-haspopup=${parent || nothing} ?data-has-current=${parent && cur}
          aria-current=${cur || nothing} title=${name ?? nothing} aria-label=${name ?? nothing} ?disabled=${this.disabled}>${inner}</button>`
      : html`<a class="pm-nav-link" part="link" ?data-bar=${bar} ?data-rail=${mode === 'rail'} ?data-top=${mode === 'top'} href=${this.disabled ? nothing : (appUrl(this.href) ?? nothing)} aria-current=${cur || nothing}
          aria-disabled=${this.disabled ? 'true' : nothing} title=${name ?? nothing} aria-label=${name ?? nothing}>${inner}</a>`;
    // One that only opens its own children stays: they are in here.
    const closeOnPick = (e: On<HTMLElement>) => { if (closestTarget(e, 'pm-nav-item:not(:has(pm-nav-item))')) e.currentTarget.hidePopover(); };
    return html`<div class="pm-nav-item" part="base" ?data-collapsed=${mode === 'icons'}>${link}
      ${parent ? bar
        ? html`<div id=${sheetId} class="pm-nav-children" role="list" popover="auto" data-sheet aria-label=${this.label ?? nothing} @click=${closeOnPick} @beforetoggle=${focusGoesBack} @toggle=${onSheet}><slot @slotchange=${children.changed}></slot></div>`
        : html`<div id=${sheetId} class="pm-nav-children pm-nav-flyout" role="list" popover="auto" data-placement=${place} aria-label=${this.label ?? nothing} @click=${closeOnPick} @beforetoggle=${focusGoesBack}
            @toggle=${(e: On<HTMLElement, ToggleEvent>) => { const cell = this.shadowRoot?.querySelector('.pm-nav-link'); if (cell && e.newState === 'open') fallbackPosition(e.currentTarget, cell, place); }}><slot @slotchange=${children.changed}></slot></div>`
        : html`<slot hidden @slotchange=${children.changed}></slot>`}
    </div>`;
  }

  #toggle() {
    if (this.disabled) return;
    const expanded = !this.expanded;
    if (this.emit('pm-toggle', { expanded }, { cancelable: true })) this.expanded = expanded;
  }
  override render() {
    const compact = COMPACT.find((m) => this.hasAttribute(`data-${m}`));
    const collapsed = !compact && this.closest('pm-nav')?.mode === 'icons' && !this.parentElement?.closest('pm-nav-item');
    const children = slotState(this, () => this.#children.length > 0);
    const parent = children.value;
    const icon = slotState(this, () => !!this.icon || !!this.querySelector(':scope > [slot="icon"]'));
    const { badge, spoken } = this.#count();
    const inner = html`<span class="pm-nav-icon" part="icon" ?hidden=${!icon.value}><slot name="icon" @slotchange=${icon.changed}>${namedIcon(this.icon)}</slot>${collapsed ? badge : nothing}</span>
      <span class="pm-nav-label" part="label">${this.label}</span>${spoken ? html`<span class="pm-visually-hidden">, ${spoken}</span>` : nothing}
      <span class="pm-nav-end" part="end">${collapsed ? nothing : badge}<slot name="end"></slot></span>
      ${parent ? arrowIcon(AFTER, 'pm-nav-chevron') : nothing}`;
    // Children shown in a sheet or flyout start at the edge again.
    const up = this.parentElement?.closest('pm-nav-item');
    const lifted = !!up && (COMPACT.some((m) => up.hasAttribute(`data-${m}`)) || up.closest('pm-nav')?.mode === 'icons');
    const style = `--_depth: ${lifted ? Math.max(0, this.#depth - 1) : this.#depth}`;
    const name = collapsed ? (spoken ? `${this.label}, ${spoken}` : this.label) : undefined;
    if (compact) return this.#compactRender(inner, children, compact);
    if (collapsed && parent) return this.#compactRender(inner, children, 'icons', name);
    const link = parent || !this.href
      ? html`<button type="button" class="pm-nav-link" part="link" style=${style} aria-expanded=${parent ? this.expanded : nothing} ?disabled=${this.disabled} aria-current=${!parent && this.current ? 'page' : nothing}
          title=${name ?? nothing} aria-label=${name ?? nothing} ?data-has-current=${parent && !!this.querySelector('pm-nav-item[current]')} @click=${parent ? this.#toggle : this.#closeDrawer}>${inner}</button>`
      : this.disabled
        ? html`<a class="pm-nav-link" part="link" style=${style} aria-disabled="true" role="link" title=${name ?? nothing} aria-label=${name ?? nothing}>${inner}</a>`
        : html`<a class="pm-nav-link" part="link" style=${style} href=${appUrl(this.href) ?? nothing} aria-current=${this.current ? 'page' : nothing}
            title=${name ?? nothing} aria-label=${name ?? nothing} @click=${this.#closeDrawer}>${inner}</a>`;
    return html`<div class="pm-nav-item" part="base" ?data-collapsed=${collapsed}>${link}
      ${parent ? html`<div role="list" class="pm-nav-children" ?hidden=${!this.expanded || collapsed}><slot @slotchange=${children.changed}></slot></div>` : html`<slot hidden @slotchange=${children.changed}></slot>`}
    </div>`;
  }
}

defineElement('pm-nav', PmNav);
defineElement('pm-nav-group', PmNavGroup);
defineElement('pm-nav-item', PmNavItem);

declare global {
  interface HTMLElementTagNameMap {
    'pm-nav': PmNav;
    'pm-nav-group': PmNavGroup;
    'pm-nav-item': PmNavItem;
  }
}
