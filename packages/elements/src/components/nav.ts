import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import navCss from '../styles/nav';
import sheetCss from '../styles/sheet';
import { COMPACT_QUERY, isMobile, onMobileChange } from '../sheet';
import { countLabel, formatCount } from '../count';
import { namedIcon } from '../named-icon';

/**
 * App sidebar navigation: a `<nav>` landmark with labelled groups, icons, badges, collapsible sub-menus and a
 * `collapsed` icon rail.
 *
 * `auto-current` marks the item whose `href` matches the current URL (and opens its parents). With native mobile on
 * (`mobile` here or on an ancestor, or `setMobile(true)`), the same markup becomes a bottom tab bar on phones:
 * top-level items, icons over labels, safe-area aware; parents open their sub-items in a sheet.
 * `mobile-variant="sidebar"` keeps the sidebar and `mobile-variant="none"` hides it on phones.
 * @attr {boolean} mobile - Native mobile patterns on phones (inherits from ancestors; `mobile="false"` opts out).
 * @tag pm-nav
 * @slot - `pm-nav-group` and/or `pm-nav-item` elements.
 * @example <pm-nav label="Main"><pm-nav-item href="/" label="Home" current></pm-nav-item><pm-nav-item href="/inbox" label="Inbox"></pm-nav-item></pm-nav>
 */
export class PmNav extends PmElement {
  static override componentName = 'nav';
  static override styles = [...PmElement.styles, navCss, css`:host { display: block; }
    .pm-nav-list { display: contents; }
    @media (width < 40rem) { :host([mobile-variant='none'][data-native]) { display: none; } }
    :host([data-bar]) { position: fixed; z-index: var(--pm-z-sticky, 100); inset: auto 0 0 0; inline-size: auto !important; }`];
  static override properties: PropertyDeclarations = {
    label: {}, collapsed: { type: Boolean, reflect: true }, autoCurrent: { type: Boolean, attribute: 'auto-current' },
    mobile: {}, mobileVariant: { attribute: 'mobile-variant', reflect: true }, _bar: { state: true },
  };
  declare mobile?: string;
  /** Phone layout when native mobile is on: bottom tab `bar` (default), `sidebar`, or `none`. */
  declare mobileVariant?: 'bar' | 'sidebar' | 'none';
  declare _bar: boolean;
  #mq?: MediaQueryList;
  #onMq = () => { this._bar = (this.mobileVariant ?? 'bar') === 'bar' && !!this.#mq?.matches && isMobile(this); };
  /** Accessible name of the navigation landmark. */
  declare label?: string;
  /** Show icons only (labels become tooltips and accessible names). */
  declare collapsed: boolean;
  /** Mark the item matching `location.pathname` as current. */
  declare autoCurrent: boolean;
  constructor() { super(); this.collapsed = false; this.autoCurrent = false; this._bar = false; }
  override connectedCallback() {
    super.connectedCallback();
    if (this.autoCurrent) queueMicrotask(() => this.syncCurrent());
    if (typeof matchMedia === 'function') { this.#mq ??= matchMedia(COMPACT_QUERY); this.#mq.addEventListener('change', this.#onMq); this.#onMq(); }
    // A `mobile` switch on any ancestor (or setMobile) must move between sidebar and tab bar at once.
    this.#offMobile = onMobileChange(() => { this.#onMq(); this.requestUpdate(); });
  }
  #offMobile?: () => void;
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#mq?.removeEventListener('change', this.#onMq);
    this.#offMobile?.();
    if (this.#ownsInset) document.documentElement.style.removeProperty('--pm-bottom-inset');
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('mobile') || changed.has('mobileVariant')) this.#onMq();
  }
  /** Set `current` on the item whose href best matches `path` (defaults to the page URL). */
  syncCurrent(path = location.pathname) {
    const items = [...this.querySelectorAll<PmNavItem>('pm-nav-item[href]')];
    let best: PmNavItem | undefined; let len = -1;
    for (const it of items) {
      const h = new URL(it.href!, location.href).pathname;
      if ((path === h || path.startsWith(h.endsWith('/') ? h : `${h}/`)) && h.length > len) { best = it; len = h.length; }
    }
    for (const it of items) it.current = it === best;
  }
  protected override updated() {
    for (const el of this.querySelectorAll<PmNavItem | PmNavGroup>('pm-nav-item, pm-nav-group')) {
      // Only top-level items become tabs; nested items stay normal links inside their parent's sheet.
      el.toggleAttribute('data-bar', this._bar && !el.parentElement?.closest('pm-nav-item'));
      el.requestUpdate();
    }
    this.toggleAttribute('data-bar', this._bar);
    this.toggleAttribute('data-native', !!this.#mq?.matches && isMobile(this));
    // Let toasts, FABs and page padding clear the tab bar: --pm-bottom-inset on the root.
    const root = document.documentElement.style;
    if (this._bar) requestAnimationFrame(() => root.setProperty('--pm-bottom-inset', `${this.offsetHeight}px`));
    else if (this.#ownsInset) root.removeProperty('--pm-bottom-inset');
    this.#ownsInset = this._bar;
  }
  #ownsInset = false;
  override render() {
    // Items placed directly in the nav (no pm-nav-group) are role="listitem": give them their list.
    const flat = this.children.length > 0 && [...this.children].every((c) => c.localName === 'pm-nav-item');
    const slot = html`<slot @slotchange=${() => this.requestUpdate()}></slot>`;
    return html`<nav class="pm-nav" part="base" aria-label=${this.label ?? nothing} ?data-collapsed=${this.collapsed && !this._bar} ?data-bar=${this._bar}>${flat ? html`<div role="list" class="pm-nav-list">${slot}</div>` : slot}</nav>`;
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
  static override styles = [...PmElement.styles, navCss, css`:host { display: block; } :host([data-bar]) { display: contents; }
    :host([data-bar]) .pm-nav-group { display: contents; } :host([data-bar]) .pm-nav-heading { display: none; } :host([data-bar]) [role="list"] { display: contents; }`];
  static override properties: PropertyDeclarations = { label: {} };
  declare label?: string;
  #id = `nav-g-${Math.random().toString(36).slice(2, 8)}`;
  override render() {
    const collapsed = !!this.closest('pm-nav')?.hasAttribute('collapsed');
    return html`<div class="pm-nav-group" part="base">
      ${this.label ? html`<div class="pm-nav-heading" part="heading" id=${this.#id} ?data-collapsed=${collapsed}>${this.label}</div>` : nothing}
      <div role="list" aria-labelledby=${this.label ? this.#id : nothing}><slot></slot></div>
    </div>`;
  }
}

/**
 * Navigation link, or a collapsible parent when it contains `pm-nav-item` children.
 * @tag pm-nav-item
 * @slot icon - Leading icon.
 * Set `count` for unread or pending items (a pill at the end; on the icon in the phone tab bar; a dot on the
 * collapsed rail), with `count-label` saying what it means to screen readers ("{count} unread").
 * @slot end - Trailing badge or content (the `count` pill comes first).
 * @slot - Child `pm-nav-item` elements (makes this a collapsible parent).
 * @fires pm-toggle - A parent opened or closed. detail: { expanded }
 * @example <pm-nav-item href="/inbox" label="Inbox"><pm-icon slot="icon" name="inbox"></pm-icon><pm-badge slot="end">4</pm-badge></pm-nav-item>
 */
export class PmNavItem extends PmElement {
  static override componentName = 'nav-item';
  static override styles = [...PmElement.styles, navCss, sheetCss, css`:host { display: block; }
    :host([data-bar]) { flex: 1 1 0; min-inline-size: 0; }
    :host([data-bar]) .pm-nav-children[data-sheet] { padding-inline: var(--pm-space-2); background: var(--pm-color-bg-surface); color: var(--pm-color-fg); border: 1px solid var(--pm-color-border); }
    :host([data-bar]) .pm-nav-children[data-sheet]:not(:popover-open) { display: none; }
    :host([data-bar]) .pm-nav-children[data-sheet]:popover-open { display: grid; }
    :host([data-bar]) .pm-nav-children[data-sheet] .pm-nav-link { min-block-size: 3rem; font-size: var(--pm-font-size-md); }`];
  static override properties: PropertyDeclarations = { icon: { reflect: true },
    href: {}, label: {}, current: { type: Boolean, reflect: true }, expanded: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    count: { type: Number, reflect: true }, max: { type: Number }, countLabel: { attribute: 'count-label' }, dot: { type: Boolean, reflect: true },
  };
  /** Count shown on the item (unread, pending); hidden at 0. */
  declare count?: number;
  /** Highest count shown before "+" (default 99). */
  declare max?: number;
  /** What the count means for screen readers; `{count}` is filled in (default: just the number). */
  declare countLabel?: string;
  /** Show a dot ("something new") instead of a number. */
  declare dot: boolean;
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string;
  declare href?: string;
  declare label?: string;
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
    const spoken = this.dot && !text ? (this.countLabel ? countLabel(this.countLabel, undefined) : 'new') : countLabel(this.countLabel ?? '{count}', this.count, this.max ?? 99);
    return { badge: html`<span class="pm-nav-count" part="count" aria-hidden="true" ?data-dot=${this.dot}>${this.dot ? '' : text}</span>`, spoken };
  }
  override connectedCallback() { super.connectedCallback(); this.setAttribute('role', 'listitem'); }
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
      let p = this.parentElement?.closest('pm-nav-item') as PmNavItem | null;
      while (p) { p.expanded = true; p = p.parentElement?.closest('pm-nav-item') as PmNavItem | null; }
    }
  }
  /** Bottom tab bar cell; parents open their children in a sheet above the bar. */
  #barRender(inner: unknown, parent: boolean) {
    const sheetId = 'children';
    const cur = this.current || !!this.querySelector('pm-nav-item[current]');
    const link = parent
      ? html`<button type="button" class="pm-nav-link" part="link" data-bar popovertarget=${sheetId} aria-haspopup="true" ?data-has-current=${cur}
          aria-current=${cur ? 'true' : nothing}>${inner}</button>`
      : html`<a class="pm-nav-link" part="link" data-bar href=${this.href ?? nothing} aria-current=${this.current ? 'page' : nothing}>${inner}</a>`;
    return html`<div class="pm-nav-item" part="base">${link}
      ${parent ? html`<div id=${sheetId} class="pm-nav-children" role="list" popover="auto" data-sheet aria-label=${this.label ?? nothing}
        @click=${(e: Event) => { if ((e.target as Element).closest?.('pm-nav-item')) (e.currentTarget as HTMLElement).hidePopover(); }}><slot></slot></div>` : nothing}
    </div>`;
  }

  #toggle() {
    if (this.disabled) return;
    this.expanded = !this.expanded;
    this.emit('pm-toggle', { expanded: this.expanded });
  }
  override render() {
    const bar = this.hasAttribute('data-bar');
    const collapsed = !bar && !!this.closest('pm-nav')?.hasAttribute('collapsed');
    const parent = this.#children.length > 0;
    const hasIcon = !!this.icon || !!this.querySelector(':scope > [slot="icon"]');
    const { badge, spoken } = this.#count();
    const inner = html`<span class="pm-nav-icon" part="icon" ?hidden=${!hasIcon}><slot name="icon" @slotchange=${() => this.requestUpdate()}>${namedIcon(this.icon)}</slot>${collapsed ? badge : nothing}</span>
      <span class="pm-nav-label" part="label">${this.label}</span>${spoken ? html`<span class="pm-visually-hidden">, ${spoken}</span>` : nothing}
      <span class="pm-nav-end" part="end">${collapsed ? nothing : badge}<slot name="end"></slot></span>
      ${parent ? html`<svg class="pm-nav-chevron" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>` : nothing}`;
    const style = `--_depth: ${this.parentElement?.closest('pm-nav-item')?.hasAttribute('data-bar') ? 0 : this.#depth}`;
    const name = collapsed ? (spoken ? `${this.label}, ${spoken}` : this.label) : undefined;
    if (bar) return this.#barRender(inner, parent);
    const link = parent
      ? html`<button type="button" class="pm-nav-link" part="link" style=${style} aria-expanded=${this.expanded ? 'true' : 'false'} ?disabled=${this.disabled}
          title=${name ?? nothing} aria-label=${name ?? nothing} ?data-has-current=${!!this.querySelector('pm-nav-item[current]')} @click=${this.#toggle}>${inner}</button>`
      : this.disabled
        ? html`<a class="pm-nav-link" part="link" style=${style} aria-disabled="true" role="link" title=${name ?? nothing} aria-label=${name ?? nothing}>${inner}</a>`
        : html`<a class="pm-nav-link" part="link" style=${style} href=${this.href ?? nothing} aria-current=${this.current ? 'page' : nothing}
            title=${name ?? nothing} aria-label=${name ?? nothing} @click=${this.#closeDrawer}>${inner}</a>`;
    return html`<div class="pm-nav-item" part="base" ?data-collapsed=${collapsed}>${link}
      ${parent ? html`<div role="list" class="pm-nav-children" ?hidden=${!this.expanded || collapsed}><slot @slotchange=${() => this.requestUpdate()}></slot></div>` : html`<slot hidden></slot>`}
    </div>`;
  }
}

defineElement('pm-nav', PmNav);
defineElement('pm-nav-group', PmNavGroup);
defineElement('pm-nav-item', PmNavItem);
