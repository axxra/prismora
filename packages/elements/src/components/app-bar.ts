import { appUrl } from '../safe-url';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { type AppSize, appSize, onAppSize } from '../app/layout';
import { inheritedBoolean } from '../attribute-properties';
import { isMobile, onMobileChange } from '../sheet';
import { showFilled, slotHidden } from '../slot';
import appBarCss from '../styles/app-bar';
import type { PmApp } from './app';
import { lineIcon } from '../named-icon';
import { BEFORE } from '../shapes';

export interface PmAppBarEvents {
  'pm-back': void;
  'pm-nav-toggle': { open: boolean };
}

/**
 * App bar: the sticky bar above a page, with the menu button, a back button, the page title, search and actions.
 *
 * In native mode on phones and tablets it behaves like an app's navigation bar: the page's own `<h1>` is the large
 * title, and its text fades into the bar once the heading has scrolled away; `back` shows a back button; the search
 * field moves to its own row. On the web and on desktops it is a plain toolbar row.
 *
 * Works inside `<pm-app>` (its menu button then opens the drawer or folds the sidebar) and on its own.
 * @tag pm-app-bar
 * @slot start - After the menu and back buttons (a workspace switcher, a logo).
 * @slot - Next to the title (tabs, a status).
 * @slot search - A search field.
 * @slot end - Actions at the end (notifications, account menu).
 * @csspart base - The bar.
 * @csspart title - The title in the bar.
 * @csspart nav-toggle - The menu button.
 * @csspart back - The back button.
 * @fires pm-back - The back button was used. Cancel it to handle navigation yourself.
 * @fires pm-nav-toggle - The menu button was used outside a `pm-app` (inside one, the shell fires it).
 * @example <pm-app-bar heading="Orders" back="/dashboard" nav-toggle><pm-button slot="end" variant="ghost" icon icon-start="bell" label="Notifications"></pm-button></pm-app-bar>
 */
export class PmAppBar extends PmElement<PmAppBarEvents> {
  static override componentName = 'app-bar';
  static override styles = [...PmElement.styles, appBarCss, css`:host { display: block; box-sizing: border-box; position: sticky; inset-block-start: 0; z-index: var(--pm-z-sticky, 100); }
    :host([data-static]) { position: static; }
    .pm-app-bar { position: static; }
    ::slotted([slot="search"]) { flex: 1; min-inline-size: 0; }
    [hidden] { display: none !important; }`];
  static override properties: PropertyDeclarations = {
    heading: {}, back: { reflect: true }, showBack: { attribute: 'show-back' }, navToggle: { type: Boolean, attribute: 'nav-toggle', reflect: true },
    titleMode: { attribute: 'title-mode' }, menuLabel: { attribute: 'menu-label' }, backLabel: { attribute: 'back-label' }, mobile: { reflect: true, converter: inheritedBoolean },
    _size: { state: true }, _native: { state: true }, _scrolled: { state: true },
  };
  /** Title text. Default: the text of the page's `<h1>`. */
  declare heading?: string | undefined;
  /** Show a back button. With a URL it is a link; empty, it goes back in history. */
  declare back?: string | undefined;
  /** When the back button shows: on touch layouts in native mode (`native`, default) or `always`. */
  declare showBack?: 'native' | 'always' | undefined;
  /** Show the menu button where the shell has something to open or fold. */
  declare navToggle: boolean;
  /**
   * `auto` (default): in native mode on touch layouts the title appears when the page heading scrolls away;
   * elsewhere the bar has no title unless `heading` is set. `inline`: always shown. `large`: always the collapsing
   * behaviour. `none`: never.
   */
  declare titleMode?: 'auto' | 'inline' | 'large' | 'none' | undefined;
  /** Accessible name of the menu button (default "Menu"). */
  declare menuLabel?: string | undefined;
  /** Accessible name of the back button (default "Back"). */
  declare backLabel?: string | undefined;
  /** Native app patterns on touch devices (inherits from ancestors; `mobile="false"` opts out). */
  declare mobile?: boolean | undefined;
  declare _size: AppSize;
  declare _native: boolean;
  declare _scrolled: boolean;
  #off: (() => void)[] = [];
  #io?: IntersectionObserver | undefined;
  #watched?: Element | undefined;
  #app: PmApp | null = null;

  constructor() { super(); this.navToggle = false; this._size = 'desktop'; this._native = false; this._scrolled = false; }

  override connectedCallback() {
    super.connectedCallback();
    this.#app = this.closest('pm-app') as PmApp | null;
    const sync = () => { this._size = appSize(); this._native = this._size !== 'desktop' && isMobile(this); this.requestUpdate(); };
    this.#off = [onAppSize(sync), onMobileChange(sync)];
    // The shell's state decides whether the menu button has something to do.
    const app = this.#app;
    if (app) {
      for (const name of ['pm-layout-change', 'pm-nav-toggle', 'pm-collapse']) {
        app.addEventListener(name, sync);
        this.#off.push(() => app.removeEventListener(name, sync));
      }
      // What the page scrolls to stops below the bar: --pm-app-bar-height on the root.
      const size = new ResizeObserver(() => document.documentElement.style.setProperty('--pm-app-bar-height', `${this.offsetHeight}px`));
      size.observe(this);
      this.#off.push(() => size.disconnect());
    }
    sync();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    for (const off of this.#off) off();
    this.#off = [];
    this.#io?.disconnect();
    this.#io = undefined;
    this.#watched = undefined;
    this.#mo?.disconnect();
  }

  /** The collapsing title is in use: the bar shows the title only after the page heading has left the screen. */
  get #collapsing() {
    const mode = this.titleMode ?? 'auto';
    return mode === 'large' || (mode === 'auto' && this._native);
  }
  /** The page's heading: the first `<h1>` of the shell's page, or of the document. */
  get #pageHeading() {
    const page = this.#app ?? document;
    return page.querySelector<HTMLElement>('main h1, .pm-app-content h1') ?? page.querySelector<HTMLElement>('h1');
  }
  #mo?: MutationObserver | undefined;
  /** The heading as it was last read. */
  #read: { h1?: HTMLElement | null; text?: string | null | undefined } = {};

  protected override updated() {
    const collapsing = this.#collapsing;
    this.#read = {};
    if (collapsing || (this.titleMode === 'inline' && !this.heading)) {
      const h1 = this.#pageHeading;
      this.#read = { h1, text: h1?.textContent };
      // A router draws the next page: another heading, or the same one with other words.
      this.#mo ??= new MutationObserver(() => { const now = this.#pageHeading; if (now !== this.#read.h1 || now?.textContent !== this.#read.text) this.requestUpdate(); });
      this.#mo.observe(this.#app ?? document, { subtree: true, childList: true, characterData: true });
    } else this.#mo?.disconnect();
    // Watch the page heading while the title collapses into the bar.
    const h1 = (collapsing && this.#read.h1) || undefined;
    if (h1 === this.#watched) return;
    this.#io?.disconnect();
    this.#watched = h1;
    if (h1 && typeof IntersectionObserver === 'function') beforePaint(this, this.#watch); else this._scrolled = false;
  }
  #watch = () => {
    const under = Math.ceil(this.getBoundingClientRect().height) || 56;
    return () => {
      this.#io?.disconnect();
      this.#io = new IntersectionObserver(([entry]) => {
        // Gone above the bar (not below the fold): the bar takes over the title.
        this._scrolled = !!entry && !entry.isIntersecting && entry.boundingClientRect.bottom <= under + 1;
      }, { rootMargin: `-${under}px 0px 0px 0px` });
      if (this.#watched) this.#io.observe(this.#watched);
    };
  };

  #onMenu = () => {
    if (this.#app) this.#app.toggleNav();
    else this.emit('pm-nav-toggle', { open: true });
  };
  #onBack = (e: Event) => {
    const ok = this.dispatchEvent(new CustomEvent<PmAppBarEvents['pm-back']>('pm-back', { bubbles: true, composed: true, cancelable: true }));
    if (!ok) { e.preventDefault(); return; }
    if (!this.back) { e.preventDefault(); history.back(); }
  };

  override render() {
    const touch = this._native;
    const mode = this.titleMode ?? 'auto';
    const collapsing = this.#collapsing;
    const title = mode !== 'none' && (collapsing || mode === 'inline' || this.heading) ? this.heading ?? (this.blind ? '' : this.#pageHeading?.textContent?.trim()) : '';
    const toggle = this.navToggle ? (this.#app ? this.#app.navToggle : 'drawer') : null;
    const expanded = this.#app ? (toggle === 'collapse' ? !this.#app.collapsed : this.#app.navOpen) : undefined;
    const showBack = this.back !== undefined && this.back !== null && (this.showBack === 'always' || touch);
    return html`<header class="pm-app-bar" part="base" ?data-touch=${touch} ?data-stack=${touch && this._size === 'phone'}>
      ${toggle ? html`<button type="button" class="pm-app-bar-btn" part="nav-toggle" aria-label=${this.menuLabel ?? translate(this, 'Menu')} aria-expanded=${expanded === undefined ? nothing : String(expanded)} @click=${this.#onMenu}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button>` : nothing}
      ${showBack ? (this.back
        ? html`<a class="pm-app-bar-btn" part="back" href=${appUrl(this.back) ?? nothing} aria-label=${this.backLabel ?? translate(this, 'Back')} @click=${this.#onBack}>${lineIcon(BEFORE)}</a>`
        : html`<button type="button" class="pm-app-bar-btn" part="back" aria-label=${this.backLabel ?? translate(this, 'Back')} @click=${this.#onBack}>${lineIcon(BEFORE)}</button>`) : nothing}
      <slot name="start"></slot>
      ${title ? html`<div class="pm-app-bar-title" part="title" aria-hidden=${collapsing ? 'true' : nothing} ?data-collapsing=${collapsing} ?data-shown=${collapsing && this._scrolled}>${title}</div>` : nothing}
      <slot></slot>
      <div class="pm-app-bar-search" .hidden=${slotHidden(this, 'search')}><slot name="search" @slotchange=${showFilled}></slot></div>
      <span class="pm-app-bar-space"></span>
      <slot name="end"></slot>
    </header>`;
  }
}

defineElement('pm-app-bar', PmAppBar);

declare global {
  interface HTMLElementTagNameMap {
    'pm-app-bar': PmAppBar;
  }
}
