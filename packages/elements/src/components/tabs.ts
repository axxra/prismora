import { css, html, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { overflowRowCss, revealInRow } from '../overflow-row';
import { PmElement, nextId, SafeHTMLElement, defineElement } from '../base';
import { countLabel, formatCount } from '../count';
import tabsCss from '../styles/tabs';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { placeIndicator } from '../indicator';

/** Where the tabs of `pm-tabs` stand in their row. */
export type TabsAlign = 'start' | 'center' | 'end' | 'stretch';

export interface PmTabsEvents {
  'pm-change': { index: number };
  'pm-close': { index: number; tab: HTMLElement };
}

/**
 * Tabs that switch between panels of related content, with keyboard support, overflow scrolling and closable tabs.
 *
 * Children: `<pm-tab>` (tabs) and `<pm-tab-panel>` (panels), matched by order. Arrow keys, Home/End; selection
 * follows focus (`activation="manual"`: Enter/Space selects). Horizontal or `orientation="vertical"` (a column
 * beside the panel; on screens narrower than 40rem it is a row again, with the arrow keys to match). Overflowing
 * tab lists scroll and show arrow buttons. `closable` tabs close with their ✕ or the Delete key; disabled tabs are
 * skipped. Panels use hidden="until-found" (find-in-page).
 * @tag pm-tabs
 * @fires pm-change - Another tab was selected.
 * @fires pm-close - A tab is about to close (its close button, the Delete key or `close()`). Cancelable; by default the tab and its panel are removed.
 * @example <pm-tabs label="Settings"><pm-tab>Profile</pm-tab><pm-tab>Billing</pm-tab><pm-tab-panel>…</pm-tab-panel><pm-tab-panel>…</pm-tab-panel></pm-tabs>
 */
export class PmTabs extends PmElement<PmTabsEvents> {
  static override componentName = 'tabs';
  static override themed = ['variant'];
  static override styles = [...PmElement.styles, tabsCss, overflowRowCss,
    // Pills hug their tabs (still scrolling when the row is too narrow); underline tabs span the row.
    // align: where the tabs stand in the row. "safe": a row too narrow for its tabs scrolls from its start, never
    // cutting the first ones off. Stretch shares the row out between the tabs (each tab's share is in tabs.css, which
    // the tabs themselves follow).
    // On touch the row is swiped (its edges fade where it goes on): arrows only where there is a mouse.
    css`
      :host { display: block; }
      ::slotted(pm-tab-panel) { display: block; }
      ::slotted(pm-tab-panel[hidden]:not([hidden='until-found'])) { display: none; }
      .pm-tabs[data-orientation='vertical'] { grid-template-columns: auto minmax(0, 1fr); align-items: start; }
      .pm-tablist-wrap { position: relative; display: flex; align-items: stretch; min-inline-size: 0; }
      .pm-tablist-wrap > .pm-tablist { flex: 1; min-inline-size: 0; scroll-behavior: smooth; }
      .pm-tablist-wrap > .pm-tablist[data-variant="pills"] { flex: 0 1 auto; }
      :host([align="center"]) .pm-tablist-wrap, :host([align="center"]) .pm-tablist { justify-content: safe center; }
      :host([align="end"]) .pm-tablist-wrap, :host([align="end"]) .pm-tablist { justify-content: safe flex-end; }
      :host([align="stretch"]) .pm-tablist-wrap > .pm-tablist { flex: 1 1 auto; }
      :host([orientation="vertical"]) .pm-tabs[data-orientation="vertical"] .pm-tablist { justify-content: flex-start; }
      [data-orientation='vertical'] .pm-tablist { flex-direction: column; overflow: visible; border-block-end: 0; border-inline-end: var(--pm-current-track-width, 1px) solid var(--pm-color-border); }
      .pm-tab-scroll { flex: none; display: grid; place-items: center; inline-size: 1.75rem; padding: 0; border: 0; border-block-end: var(--pm-current-track-width, 1px) solid var(--pm-color-border);
        background: none; color: var(--pm-color-fg-muted); cursor: pointer; }
      @media (hover: hover) { .pm-tab-scroll:hover { color: var(--pm-color-fg); } }
      .pm-tab-scroll[hidden] { display: none; }
      .pm-tab-scroll svg { inline-size: var(--pm-icon-sm); block-size: var(--pm-icon-sm); }
      @media not ((hover: hover) and (pointer: fine)) { .pm-tab-scroll { display: none; } }
      @media (prefers-reduced-motion: reduce) { .pm-tablist-wrap > .pm-tablist { scroll-behavior: auto; } }
      .pm-tablist[data-variant='pills'] ::slotted(pm-tab) { border-radius: var(--pm-radius-control); min-block-size: var(--pm-control-height-sm); outline: var(--pm-border-width, 1px) solid transparent; }
      .pm-tablist[data-variant='pills'] ::slotted(pm-tab[aria-selected='true']) {
        background: var(--_tab-pill, var(--pm-sf-raise-bg));
        color: var(--pm-color-fg);
        box-shadow: var(--_tab-pill, var(--pm-sf-raise));
        outline: var(--pm-border-width, 1px) solid var(--_tab-pill, var(--pm-sf-border));
      }
    `,
  ];
  static override properties: PropertyDeclarations = {
    selected: { type: Number, reflect: true }, label: {}, variant: { reflect: true }, orientation: { reflect: true }, activation: {}, align: { reflect: true },
    _over: { state: true },
  };
  declare selected: number;
  /** Tab list direction. */
  declare orientation?: 'horizontal' | 'vertical' | undefined;
  /** `auto` (default): arrow keys select. `manual`: arrow keys move focus, Enter/Space selects. */
  declare activation?: 'auto' | 'manual' | undefined;
  declare _over: { start: boolean; end: boolean };
  #ro?: ResizeObserver | undefined;
  /** Accessible name of the tab list. */
  declare label?: string | undefined;
  declare variant?: 'line' | 'pills' | undefined;
  /** Where the tabs stand in their row: start (default), center, end, or stretch (the row shared out between them). Also before the element is defined. */
  declare align?: TabsAlign | undefined;

  constructor() {
    super();
    this.selected = 0;
    this._over = { start: false, end: false };
  }

  /** Tab attributes that change what `#sync` renders (count badges, close buttons, disabled state). */
  #mo?: MutationObserver | undefined;
  override connectedCallback() {
    super.connectedCallback();
    this.#mo = new MutationObserver((records) => { if (records.some((r) => (r.target as Element).localName === 'pm-tab')) this.#sync(); });
    this.#mo.observe(this, { subtree: true, attributes: true, attributeFilter: ['count', 'max', 'show-zero', 'count-label', 'closable', 'disabled'] });
    this.#narrow = matchMedia('(width < 40rem)');
    this.#narrow.addEventListener('change', this.#onNarrow);
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect(); this.#ro = undefined; this.#mo?.disconnect(); this.#mo = undefined;
    this.#narrow?.removeEventListener('change', this.#onNarrow); this.#narrow = undefined;
  }

  /** A column of tabs beside the panel needs room: on a narrow screen vertical tabs are laid out as a row. */
  #narrow?: MediaQueryList | undefined;
  #onNarrow = () => this.requestUpdate();
  get #vertical() { return this.orientation === 'vertical' && !this.#narrow?.matches; }
  get #rtl() { return this.isConnected && getComputedStyle(this).direction === 'rtl'; }
  #list() { return this.renderRoot.querySelector<HTMLElement>('.pm-tablist'); }
  #measure = () => {
    const l = this.#list();
    if (!l || this.#vertical) { if (this._over.start || this._over.end) this._over = { start: false, end: false }; return; }
    const max = l.scrollWidth - l.clientWidth;
    const x = Math.abs(l.scrollLeft);
    const next = { start: x > 1, end: max - x > 1 };
    if (next.start !== this._over.start || next.end !== this._over.end) this._over = next;
  };
  #scrollBy(dir: -1 | 1) {
    const l = this.#list();
    if (!l) return;
    const rtl = getComputedStyle(this).direction === 'rtl' ? -1 : 1;
    l.scrollBy({ left: dir * rtl * l.clientWidth * 0.75 });
  }
  #enabled(i: number) { const t = this.tabs[i]; return !!t && !t.hasAttribute('disabled'); }
  #step(from: number, dir: number) {
    const n = this.tabs.length;
    for (let k = 1; k <= n; k++) { const i = (from + dir * k + n * k) % n; if (this.#enabled(i)) return i; }
    return from;
  }
  /** The enabled tab that takes the place of a closed one at `index`: the next one, else the one before; -1 when none is left. */
  #near(index: number) {
    const n = this.tabs.length;
    for (let i = index; i < n; i++) if (this.#enabled(i)) return i;
    for (let i = index - 1; i >= 0; i--) if (this.#enabled(i)) return i;
    return -1;
  }
  /**
   * Close a tab (fires cancelable pm-close; removes tab and panel unless prevented). When it was the selected one,
   * the next enabled tab is selected, or the one before it when none follows: a disabled tab is passed over, as the
   * arrow keys pass it. When every tab that is left is disabled, none is selected (`selected` is -1) and no panel
   * shows.
   */
  close(index: number) {
    const tab = this.tabs[index];
    if (!tab) return;
    if (!this.emit('pm-close', { index, tab }, { cancelable: true })) return;
    const wasSelected = index === this.selected;
    const hadFocus = tab.matches(':focus-within');
    this.panels[index]?.remove();
    tab.remove();
    const n = this.tabs.length;
    if (!n) return;
    if (wasSelected) this.selected = this.#near(index);
    else if (index < this.selected) this.selected -= 1;
    this.#sync();
    if (wasSelected) this.emit('pm-change', { index: this.selected });
    if (hadFocus) this.tabs[this.selected]?.focus();
  }

  get tabs(): HTMLElement[] { return [...this.querySelectorAll<HTMLElement>(':scope > pm-tab')]; }
  get panels(): HTMLElement[] { return [...this.querySelectorAll<HTMLElement>(':scope > pm-tab-panel')]; }

  override render() {
    const arrow = (d: -1 | 1) => html`<button type="button" class="pm-tab-scroll" part="scroll-button" tabindex="-1" aria-hidden="true" ?hidden=${d < 0 ? !this._over.start : !this._over.end}
      @click=${() => this.#scrollBy(d)}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style=${d > 0 ? 'scale:-1 1' : ''}><path d="M15 6l-6 6 6 6"/></svg></button>`;
    return html`<div class="pm-tabs" data-orientation=${this.#vertical ? 'vertical' : 'horizontal'}>
      <div class="pm-tablist-wrap">
        ${arrow(-1)}
        <div part="tablist" class="pm-tablist" role="tablist" aria-label=${ifDefined(this.label)} aria-orientation=${this.#vertical ? 'vertical' : 'horizontal'}
          data-variant=${ifDefined(this.themedValue('variant'))}
          ?data-over-left=${this.#rtl ? this._over.end : this._over.start} ?data-over-right=${this.#rtl ? this._over.start : this._over.end}
          @keydown=${this.#onKey} @click=${this.#onClick} @scroll=${this.#measure}>
          <slot name="tab" @slotchange=${this.#sync}></slot>
        </div>
        ${arrow(1)}
      </div>
      <div part="panels"><slot @slotchange=${this.#sync}></slot></div>
    </div>`;
  }

  override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (changed.has('selected')) this.#sync();
    const l = this.#list();
    if (l && !this.#ro && typeof ResizeObserver !== 'undefined') {
      this.#ro = new ResizeObserver(() => { this.#measure(); this.#place(); });
      this.#ro.observe(l);
      for (const t of this.tabs) this.#ro.observe(t);
    }
    this.#measure();
  }

  #sync = () => {
    const tabs = this.tabs;
    const panels = this.panels;
    if (tabs.length && !this.#enabled(this.selected)) this.selected = this.#near(Math.min(Math.max(0, this.selected), tabs.length - 1));
    const focus = this.activation === 'manual' ? tabs.find(tab => tab.matches(':focus') && !tab.hasAttribute('disabled')) : undefined;
    tabs.forEach((tab, i) => {
      tab.slot = 'tab';
      tab.classList.add('pm-tab');
      tab.setAttribute('role', 'tab');
      tab.id ||= nextId('tab');
      const on = i === this.selected;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = (focus ? focus === tab : on) ? 0 : -1;
      if (tab.hasAttribute('disabled')) tab.setAttribute('aria-disabled', 'true'); else tab.removeAttribute('aria-disabled');
      const count = tab.getAttribute('count');
      let badge = tab.querySelector<HTMLElement>(':scope > .pm-tab-count');
      const text = count === null ? '' : formatCount(Number(count), Number(tab.getAttribute('max') ?? 99));
      if (text && (text !== '0' || tab.hasAttribute('show-zero'))) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'pm-tab-count';
          tab.querySelector(':scope > .pm-tab-close')?.before(badge) ?? tab.append(badge);
        }
        badge.textContent = text;
        // Read as part of the tab name ("Inbox 3"); an optional label explains it ("Inbox, 3 unread").
        const label = tab.getAttribute('count-label');
        if (label) { badge.setAttribute('aria-hidden', 'true'); tab.setAttribute('aria-description', countLabel(label, Number(count))); }
        else { badge.removeAttribute('aria-hidden'); tab.removeAttribute('aria-description'); }
      } else if (badge) { badge.remove(); tab.removeAttribute('aria-description'); }
      const closable = tab.hasAttribute('closable');
      let x = tab.querySelector<HTMLElement>(':scope > .pm-tab-close');
      if (closable && !x) {
        x = document.createElement('span');
        x.className = 'pm-tab-close';
        x.setAttribute('aria-hidden', 'true');
        x.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M17 7L7 17M7 7l10 10"/></svg>';
        tab.append(x);
        tab.setAttribute('aria-keyshortcuts', 'Delete');
      } else if (!closable && x) { x.remove(); tab.removeAttribute('aria-keyshortcuts'); }
      const panel = panels[i];
      if (panel) {
        panel.id ||= nextId('panel');
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        panel.classList.add('pm-tabpanel');
        if (on) {
          panel.removeAttribute('hidden');
          if (!panel.querySelector('a, button, input, select, textarea, [tabindex]')) panel.tabIndex = 0;
        } else {
          // until-found keeps hidden panels searchable; plain `hidden` where unsupported.
          panel.setAttribute('hidden', 'onbeforematch' in HTMLElement.prototype ? 'until-found' : '');
          panel.removeAttribute('tabindex');
        }
        panel.onbeforematch = () => this.select(i);
      }
    });
    this.#slotted();
    requestAnimationFrame(this.#slotted);
    this.#place();
  };
  /** The underline (or the raised pill) slides to the chosen tab. */
  #place = () => { placeIndicator(this.#list(), this.tabs[this.selected]); };

  /**
   * Chrome 158 leaves a panel out of the page when it is the only one hidden at the start: it is a child, the slot
   * lists it, and yet it has no slot and is never drawn, also once it is shown. Naming a slot and taking the name
   * away again puts it back. A browser that slotted the panel is left alone.
   */
  #slotted = () => {
    if (!this.shadowRoot) return;
    for (const panel of this.panels) if (!panel.assignedSlot) { panel.slot = 'pm-none'; panel.removeAttribute('slot'); }
  };

  select(index: number, focus = false) {
    const max = this.tabs.length - 1;
    const next = Math.max(0, Math.min(index, max));
    if (!this.#enabled(next)) return;
    if (focus) this.tabs[next]?.focus();
    if (next === this.selected) return;
    this.selected = next;
    if (focus) this.updateComplete.then(() => this.tabs[next]?.focus());
    // The chosen tab to the middle of the row (only the row scrolls, never the page).
    revealInRow(this.#list(), this.tabs[next]);
    this.emit('pm-change', { index: next });
  }

  #onClick = (e: Event) => {
    const target = e.target as HTMLElement;
    const tab = target.closest('pm-tab');
    const i = tab ? this.tabs.indexOf(tab as HTMLElement) : -1;
    if (i < 0) return;
    if (target.closest('.pm-tab-close')) { e.stopPropagation(); this.close(i); return; }
    this.select(i);
  };

  #onKey = (e: KeyboardEvent) => {
    const rtl = getComputedStyle(this).direction === 'rtl';
    const tabs = this.tabs;
    const n = tabs.length;
    const current = tabs.indexOf((e.target as HTMLElement).closest('pm-tab') as HTMLElement);
    const from = current >= 0 ? current : this.selected;
    const map: Record<string, number> = this.#vertical ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
    let to = -1;
    if (e.key in map) to = this.#step(from, map[e.key]!);
    else if (e.key === 'Home') to = this.#step(n - 1, 1);
    else if (e.key === 'End') to = this.#step(0, -1);
    else if ((e.key === 'Enter' || e.key === ' ') && current >= 0) { e.preventDefault(); this.select(current); return; }
    else if (e.key === 'Delete' && current >= 0 && tabs[current]!.hasAttribute('closable')) { e.preventDefault(); this.close(current); return; }
    if (to < 0) return;
    e.preventDefault();
    if (this.activation === 'manual') {
      for (const t of tabs) t.tabIndex = -1;
      tabs[to]!.tabIndex = 0;
      tabs[to]!.focus();
      revealInRow(this.#list(), tabs[to]);
    } else this.select(to, true);
  };
}

/**
 * A tab in `pm-tabs`; matched to the `pm-tab-panel` at the same index.
 * @tag pm-tab
 * @attr {boolean} closable - Show a close button (also closes with Delete).
 * @attr {boolean} disabled - Skipped by keyboard and not selectable.
 * @attr {number} count - Count badge after the label (unread, results); hidden at 0 unless `show-zero`.
 * @attr {number} max - Highest count shown before "+" (default 99).
 * @attr {boolean} show-zero - Keep the count badge at 0.
 * @attr {string} count-label - What the count means for screen readers; `{count}` is filled in ("{count} unread").
 * @slot - Tab label (add an icon or a pm-badge for counts).
 */
export class PmTab extends SafeHTMLElement {}
/**
 * Panel for the `pm-tab` at the same index. Hidden with `hidden=until-found` when supported.
 * @tag pm-tab-panel
 * @slot - Panel content.
 */
export class PmTabPanel extends SafeHTMLElement {}

defineElement('pm-tabs', PmTabs);
const TAB_ATTRS = { closable: Boolean, disabled: Boolean, count: Number, max: Number, 'show-zero': Boolean, 'count-label': String } as const;
export interface PmTab extends AttributeProps<typeof TAB_ATTRS> {}
attributeProperties(PmTab, TAB_ATTRS);
defineElement('pm-tab', PmTab, [tabsCss]);
defineElement('pm-tab-panel', PmTabPanel);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tabs': PmTabs;
    'pm-tab': PmTab;
    'pm-tab-panel': PmTabPanel;
  }
}
