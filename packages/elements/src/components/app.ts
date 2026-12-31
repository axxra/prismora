import { holds } from '../id-ref';
import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { type AppSize, appSize, onAppSize } from '../app/layout';
import { focusAsked, focusGoesBack, focused, holdsFocus } from '../focused';
import { holdPage } from '../hold-page';
import { isMobile, onMobileChange } from '../sheet';
import { escapeTaken } from '../top-layer';
import appCss from '../styles/app';
import appBarCss from '../styles/app-bar';
import type { NavPresentation, PmNav } from './nav';
import { attributeProperties, type AttributeProps, INHERITED } from '../attribute-properties';
import { TRANSITIONS } from '../transition';
import { persisted } from '../utils/storage';

/** How the shell shows its navigation now. */
export type AppNav = 'sidebar' | 'icons' | 'rail' | 'drawer' | 'bar' | 'top' | 'none';
export interface AppLayoutDetail { size: AppSize; native: boolean; nav: AppNav }
export interface PmAppEvents {
  'pm-layout-change': AppLayoutDetail;
  'pm-collapse': { collapsed: boolean };
  'pm-nav-toggle': { open: boolean };
  'pm-detail-toggle': { open: boolean };
}

const NAV_PRESENTATION: Record<AppNav, NavPresentation> = { sidebar: 'list', icons: 'icons', rail: 'rail', drawer: 'list', bar: 'bar', top: 'top', none: 'list' };

/**
 * App shell: navigation, top bar, page and an optional detail pane, laid out for the screen it is on.
 *
 * One markup gives a sidebar on desktops, an icon rail on tablets and a drawer on phones. With native mode on
 * (`mobile` here or on an ancestor, or `setMobile(true)`), touch devices get app patterns instead: a bottom tab bar
 * on phones and a labelled rail on tablets. Desktops look the same in both modes.
 *
 * Light DOM: the shell never moves or wraps your elements, so it is safe in every framework. Regions are plain
 * children, found by class: `aside.pm-app-side` (brand, `pm-nav`, `.pm-app-side-footer`), `.pm-app-main` (holding
 * `pm-app-bar` and `main.pm-app-content`) and an optional `aside.pm-app-detail`.
 * @tag pm-app
 * @attr {'sidebar' | 'rail' | 'top'} layout - Navigation on desktops: a sidebar (default), a labelled rail, or a row above the page.
 * @attr {boolean} collapsible - Let people fold the sidebar to icons (`toggleNav()`, or the bar's menu button).
 * @attr {boolean} collapsed - The sidebar is folded to icons.
 * @attr {string} persist - Remember `collapsed` under this name (local storage).
 * @attr {boolean} mobile - Native app patterns on touch devices (inherits from ancestors; `mobile="false"` opts out).
 * @attr {'bar' | 'drawer' | 'none'} mobile-nav - Navigation on native phones: tab bar (default), drawer, or none.
 * @attr {'rail' | 'sidebar' | 'drawer'} tablet-nav - Navigation on tablets: rail (default; icons only on the web, icon over label in native mode), the full sidebar, or a drawer.
 * @attr {number} max-tabs - Most tabs in the phone tab bar (default 5); further items go under "More".
 * @attr {boolean} detail-open - Show the detail pane (`showDetail()` / `hideDetail()`).
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How a page change moves when `viewTransition()` runs it (default the navigation's own: forward slides in, back slides back, tabs fade).
 * @fires pm-layout-change - The size class, mode or navigation changed.
 * @fires pm-collapse - The sidebar was folded or unfolded.
 * @fires pm-nav-toggle - The drawer opened or closed.
 * @fires pm-detail-toggle - The detail pane opened or closed.
 * @slot - `aside.pm-app-side`, `.pm-app-main` and optionally `aside.pm-app-detail`.
 * @example <pm-app mobile><aside class="pm-app-side" aria-label="Workspace"><pm-nav label="Main"><pm-nav-item href="/" label="Home" icon="home" current></pm-nav-item></pm-nav></aside><div class="pm-app-main"><pm-app-bar nav-toggle></pm-app-bar><main class="pm-app-content"><h1>Home</h1></main></div></pm-app>
 */
export class PmApp extends SafeHTMLElement<PmAppEvents> {
  static observedAttributes = ['layout', 'collapsible', 'collapsed', 'persist', 'mobile', 'mobile-nav', 'tablet-nav', 'max-tabs', 'detail-open'];
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmAppEvents;
  #size: AppSize = 'desktop';
  #native = false;
  #nav: AppNav = 'sidebar';
  /** The sidebar became a popover here (one the page wrote is not touched). */
  #madePopover = false;
  #off: (() => void)[] = [];
  #children?: MutationObserver | undefined;
  /** Lets go of the page behind the open drawer. */
  #release?: (() => void) | undefined;
  #returnFocus: Element | null = null;
  #detailWasOpen = false;

  /** Size class of the screen: `phone`, `tablet` or `desktop`. */
  get size(): AppSize { return this.#size; }
  /** Native app patterns are in use (native mode on a phone or tablet). */
  get native(): boolean { return this.#native; }
  /** How the navigation is shown now. */
  get nav(): AppNav { return this.#nav; }
  /** What `toggleNav()` does here: open a `drawer`, `collapse` the sidebar, or nothing (`null`). */
  get navToggle(): 'drawer' | 'collapse' | null {
    if (this.#nav === 'drawer' || (this.#nav === 'icons' && this.#size === 'tablet')) return 'drawer';
    return this.#size === 'desktop' && this.hasAttribute('collapsible') && (this.#nav === 'sidebar' || this.#nav === 'icons') ? 'collapse' : null;
  }
  /** The drawer is open. */
  get navOpen(): boolean { try { return !!this.#side?.matches(':popover-open'); } catch { return false; } }

  get #side() { return this.querySelector<HTMLElement>(':scope > .pm-app-side'); }
  get #detail() { return this.querySelector<HTMLElement>(':scope > .pm-app-detail'); }
  get #navs() { return [...this.querySelectorAll<PmNav>(':scope > .pm-app-side pm-nav')].filter((n) => n.closest('pm-app') === this); }
  /** The folded sidebar kept under `persist`: 1 folded, 0 open. */
  get #folded() { const k = this.getAttribute('persist'); return k ? persisted(`pm-app:${k}`, 0, { sync: false }) : undefined; }

  connectedCallback() {
    // Restore the folded sidebar before the first layout, so the page does not jump.
    if (this.#folded?.get() === 1) this.setAttribute('collapsed', '');
    this.#off = [onAppSize(() => this.#sync()), onMobileChange(() => this.#sync())];
    this.addEventListener('beforetoggle', this.#onToggle, true);
    this.addEventListener('toggle', this.#onToggle, true);
    this.addEventListener('keydown', this.#onKey);
    // Regions and the nav may arrive after the shell (frameworks render children later). Only the shell's own
    // children and the sidebar are watched: changes inside the page must not cost anything here.
    this.#children = new MutationObserver(() => { this.#watch(); this.#sync(); });
    this.#watch();
    this.#sync();
  }
  disconnectedCallback() {
    for (const off of this.#off) off();
    this.#off = [];
    this.#release?.();
    this.#children?.disconnect();
    this.removeEventListener('beforetoggle', this.#onToggle, true);
    this.removeEventListener('toggle', this.#onToggle, true);
    this.removeEventListener('keydown', this.#onKey);
  }
  attributeChangedCallback(name: string, old: string | null, value: string | null) {
    if (!this.isConnected || old === value) return;
    if (name === 'collapsed') {
      this.#folded?.set(value === null ? 0 : 1);
      this.#emit('pm-collapse', { collapsed: value !== null });
    }
    if (name === 'detail-open') this.#detailChanged();
    this.#sync();
  }

  #watch() {
    this.#children?.disconnect();
    this.#children?.observe(this, { childList: true });
    const side = this.#side;
    if (side) this.#children?.observe(side, { childList: true, subtree: true });
  }

  /** Open or close the drawer, or fold and unfold the sidebar: whichever this screen has. */
  toggleNav() {
    const what = this.navToggle;
    if (what === 'collapse') this.collapsed = !this.collapsed;
    else if (what === 'drawer') { try { this.#side?.togglePopover(); } catch { /* popover unsupported */ } }
  }
  /** Show the detail pane (a third column on desktops, an end drawer on tablets, a full screen on phones). */
  showDetail() { this.detailOpen = true; }
  hideDetail() { this.detailOpen = false; }

  #resolve(): AppNav {
    const layout = this.getAttribute('layout') ?? 'sidebar';
    if (this.#size === 'phone') {
      const m = this.getAttribute('mobile-nav');
      if (m === 'none') return 'none';
      return this.#native && m !== 'drawer' ? 'bar' : 'drawer';
    }
    if (this.#size === 'tablet') {
      const t = this.getAttribute('tablet-nav') ?? 'rail';
      if (t === 'drawer') return 'drawer';
      if (layout === 'top') return 'top';
      if (t === 'sidebar') return 'sidebar';
      return this.#native ? 'rail' : 'icons';
    }
    if (layout === 'top' || layout === 'rail') return layout;
    return this.collapsed && this.hasAttribute('collapsible') ? 'icons' : 'sidebar';
  }

  #sync() {
    const size = appSize();
    const native = size !== 'desktop' && isMobile(this);
    this.#size = size;
    this.#native = native;
    const nav = this.#resolve();
    const changed = this.dataset['size'] !== size || this.hasAttribute('data-native') !== native || this.dataset['nav'] !== nav;
    this.#nav = nav;
    this.dataset['size'] = size;
    this.toggleAttribute('data-native', native);
    this.dataset['nav'] = nav;
    const side = this.#side;
    // The drawer is the sidebar itself, shown as a popover: Esc and a tap outside close it.
    const drawer = nav === 'drawer' || nav === 'icons';
    if (side && drawer && !side.hasAttribute('popover')) { side.setAttribute('popover', 'auto'); this.#madePopover = true; }
    else if (side && !drawer && this.#madePopover) { side.removeAttribute('popover'); this.#madePopover = false; }
    if (side && this.navOpen && nav !== 'drawer' && !(nav === 'icons' && size === 'tablet')) { try { side.hidePopover(); } catch { /* not open */ } }
    const presentation = this.navOpen ? 'list' : NAV_PRESENTATION[nav];
    const max = this.getAttribute('max-tabs');
    for (const n of this.#navs) {
      if (n.presentation !== presentation) n.presentation = presentation;
      if (max !== null && n.maxTabs !== Number(max)) n.maxTabs = Number(max);
    }
    this.#cover();
    if (changed) this.#emit('pm-layout-change', { size, native, nav } satisfies AppLayoutDetail);
  }

  #onToggle = (e: ToggleEvent) => {
    const side = this.#side;
    if (!side || e.target !== side) return;
    const { type, newState } = e;
    const open = newState === 'open';
    if (type === 'beforetoggle') {
      // The menu button can be reached again before it gets the focus back.
      if (!open) this.#cover(false);
      focusGoesBack({ currentTarget: side, newState });
      return;
    }
    // The drawer dims the page: a press there closes it and does nothing on the page.
    this.#release?.();
    this.#release = open ? holdPage(side, () => side.hidePopover()) : undefined;
    this.toggleAttribute('data-nav-open', open);
    this.#sync();
    if (open && !holdsFocus(side)) this.#enter(side);
    this.#emit('pm-nav-toggle', { open });
  };

  /** The keys go on in what has just opened. */
  #enter(region: HTMLElement) {
    if (focusAsked(region)) return;
    if (!region.hasAttribute('tabindex')) region.tabIndex = -1;
    region.focus({ preventScroll: true });
  }

  /** What is inert because of what lies over it, not because the page says so. */
  #covered = new WeakSet<HTMLElement>();
  /** Nobody gets to what the open drawer, or a detail pane that fills the screen, lies over. */
  #cover(drawer = this.navOpen) {
    const pane = !drawer && this.detailOpen && this.#size === 'phone' && !!this.#detail;
    const main = this.querySelector<HTMLElement>(':scope > .pm-app-main');
    for (const [el, on] of [[main, drawer || pane], [this.#side, pane], [this.#detail, drawer]] as const) {
      if (!el || (on ? el.inert : !this.#covered.delete(el))) continue;
      el.inert = on;
      if (on) this.#covered.add(el);
    }
  }

  /** The detail pane covers the page on phones and on tablets in web mode: there it takes and returns focus. */
  get #detailCovers() { return this.#size === 'phone' || (this.#size === 'tablet' && !this.#native); }
  #detailChanged() {
    const open = this.detailOpen;
    if (open === this.#detailWasOpen) return;
    this.#detailWasOpen = open;
    const pane = this.#detail;
    if (open && pane && this.#detailCovers) {
      this.#returnFocus = focused();
      queueMicrotask(() => this.#enter(pane));
    } else if (!open && this.#returnFocus) {
      this.#cover();
      if (this.#returnFocus instanceof HTMLElement && this.#returnFocus.isConnected) this.#returnFocus.focus({ preventScroll: true });
      this.#returnFocus = null;
    }
    this.#emit('pm-detail-toggle', { open });
  }
  #onKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !this.detailOpen || !this.#detailCovers) return;
    const pane = this.#detail;
    // A menu or a dialog open in the pane closes first.
    if (!pane || !holds(pane, e.target) || escapeTaken(e, pane)) return;
    e.preventDefault();
    this.hideDetail();
  };

  #emit<K extends keyof PmAppEvents>(name: K, detail: PmAppEvents[K]) { this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true })); }
}

const APP_ATTRS = { layout: ['sidebar', 'rail', 'top'], collapsible: Boolean, collapsed: Boolean, 'detail-open': Boolean, persist: String, mobile: INHERITED, 'mobile-nav': ['bar', 'drawer', 'none'], 'tablet-nav': ['rail', 'sidebar', 'drawer'], 'max-tabs': Number, transition: TRANSITIONS } as const;
export interface PmApp extends AttributeProps<typeof APP_ATTRS>, ContextProps {}
attributeProperties(PmApp, APP_ATTRS);
contextAttributes(PmApp);
ownClass(PmApp, 'pm-app');
defineElement('pm-app', PmApp, [], [appCss, appBarCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-app': PmApp;
  }
}
