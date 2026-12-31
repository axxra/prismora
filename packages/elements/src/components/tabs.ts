import { closestTarget } from '../id-ref';
import { adoptStyles, css, html, nothing, render, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { overflowRowCss, revealInRow } from '../overflow-row';
import { PmElement, nextId, SafeHTMLElement, defineElement } from '../base';
import { ownClass } from '../own-class';
import { countLabel, formatCount } from '../count';
import tabsCss from '../styles/tabs';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { placeIndicator } from '../indicator';
import { beforePaint } from '../look';
import { lineIcon } from '../named-icon';
import { onlyAsked } from '../quiet-check';
import { AFTER, BEFORE, CLOSE } from '../shapes';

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
 * @fires pm-change - Another tab was selected, also because the open one is gone, or the open one has another number because one before it was closed.
 * @fires pm-close - A tab is about to close (its close button, the Delete key or `close()`). Cancelable; by default the tab and its panel are removed.
 * @csspart tablist - The row of tabs.
 * @csspart panels - The box around the open panel.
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
      [data-orientation='vertical'] .pm-tablist { overflow: visible; }
      @media (prefers-reduced-motion: reduce) { .pm-tablist-wrap > .pm-tablist { scroll-behavior: auto; } }
    `,
  ];
  static override properties: PropertyDeclarations = {
    selected: { type: Number, reflect: true }, label: {}, variant: { reflect: true }, orientation: { reflect: true }, activation: {}, align: { reflect: true },
    _over: { state: true },
  };
  /** Index (0-based) of the tab on show. It follows that tab when others come or go; a number no tab has yet is kept until one has it. */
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
    for (const type of ['invalid', 'beforematch', 'focusin']) this.addEventListener(type, this.#onHidden, true);
  }

  /** Tab attributes that change a tab's width (its count, its close button) or whether it can be chosen. */
  #mo?: MutationObserver | undefined;
  override connectedCallback() {
    super.connectedCallback();
    this.#mo = new MutationObserver((records) => { if (records.some((r) => r.target instanceof Element && r.target.localName === 'pm-tab')) this.#sync(); });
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
  /** Which ends of the row have more tabs past them. */
  #more() {
    const l = this.#list();
    if (!l || this.#vertical) return { start: false, end: false };
    const x = Math.abs(l.scrollLeft);
    return { start: x > 1, end: l.scrollWidth - l.clientWidth - x > 1 };
  }
  #setOver = (over = this.#more()) => { if (over.start !== this._over.start || over.end !== this._over.end) this._over = over; };
  /** The tab that was chosen is still to come to the middle of the row (only the row scrolls, never the page). */
  #reveal = false;
  /** What follows from the sizes of the row and its tabs; the underline (or the raised pill) slides to the chosen one. */
  #look = () => {
    const list = this.#list();
    const chosen = this.tabs[this.selected];
    const over = this.#more();
    const place = placeIndicator(list, chosen);
    const reveal = this.#reveal ? revealInRow(list, chosen) : undefined;
    return () => { this.#setOver(over); place?.(); reveal?.(); this.#reveal = false; };
  };
  /** Follows the sizes of the row and its tabs. */
  #watch = () => {
    const list = this.#list();
    if (!list || !this.isConnected || typeof ResizeObserver === 'undefined') return;
    this.#ro ??= new ResizeObserver(() => {
      const before = this._over;
      this.#look()();
      // An arrow that comes or goes changes the row's own width. To report that in the frame that reported this one is a
      // "ResizeObserver loop" error, which error monitors record.
      if (this._over !== before) { this.#ro?.disconnect(); requestAnimationFrame(this.#watch); }
    });
    for (const el of [list, ...this.tabs]) this.#ro.observe(el);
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
    const panel = this.panels[index];
    if (!tab) return;
    // What follows is done when the tab is gone (#follow): an app that keeps the list takes it away itself.
    this.#closing = { tab, focus: tab.matches(':focus-within') };
    if (!this.emit('pm-close', { index, tab }, { cancelable: true })) return;
    panel?.remove();
    tab.remove();
    this.#sync();
  }

  /** The tab on show, and its number as this element left it: another one in `selected` is the app's. */
  #tab?: HTMLElement | undefined;
  #at?: number | undefined;
  /** The number the app set while no tab had it, or a disabled one: chosen as soon as it can be. */
  #asked?: number | undefined;
  /** The tab somebody closed. */
  #closing?: { tab: HTMLElement; focus: boolean } | undefined;
  #take(index: number) { this.#tab = this.tabs[index]; this.selected = this.#at = index; }
  /**
   * Which tab is on show after tabs came, went or changed places, or after a number was set. The one that was there
   * stays, whatever its number is now. When it is gone its neighbour takes its place. Gives back what the app and the
   * focus are still to hear of it.
   */
  #follow(tabs: HTMLElement[]): VoidFunction | undefined {
    if (!tabs.length) { this.#tab = this.#at = this.#closing = undefined; return; }
    const before = this.selected;
    const set = before !== this.#at;
    const here = this.#tab ? tabs.indexOf(this.#tab) : -1;
    const gone = !!this.#tab && here < 0;
    const closed = this.#closing && !tabs.includes(this.#closing.tab) ? this.#closing : undefined;
    if (closed) this.#closing = undefined;
    if (set) this.#asked = before;
    const asked = this.#asked;
    let at = asked !== undefined && this.#enabled(asked) ? asked : here < 0 ? before : here;
    if (!this.#enabled(at)) at = this.#near(Math.min(Math.max(0, at), tabs.length - 1));
    if (at === asked || !asked) this.#asked = undefined;
    this.#take(at);
    const moved = !set && ((gone && !!closed) || ((gone || !!closed) && at !== before));
    this.#reveal ||= moved;
    return () => {
      if (moved) this.emit('pm-change', { index: at });
      if (closed?.focus && (document.activeElement ?? document.body) === document.body) tabs[at]?.focus({ preventScroll: true });
    };
  }

  /**
   * The tab of a closed panel opens when the browser finds a word in it, or gives the focus to something there. It does
   * so with a field that a form misses, if it can: the panel of the first one is there until the next frame. A script
   * that only asks (`checkValidity()`, at each key it may be) gives no focus, and the tab stays.
   */
  #onHidden = (e: Event) => {
    const at = e.target;
    const i = this.panels.findIndex((p) => at instanceof Node && p.contains(at));
    if (i < 0 || (e.type === 'invalid' && onlyAsked())) return;
    if (e.type !== 'invalid') {
      if (i !== this.selected) { this.select(i); this.#sync(); }
    } else if (!this.#reported) {
      this.#reported = true;
      this.panels[i]?.removeAttribute('hidden');
      // Safari takes what was `until-found` for hidden until its place is read.
      this.panels[i]?.getBoundingClientRect();
      requestAnimationFrame(() => { this.#reported = false; this.#sync(); });
    }
  };
  #reported = false;

  get tabs(): HTMLElement[] { return [...this.querySelectorAll<HTMLElement>(':scope > pm-tab')]; }
  get panels(): HTMLElement[] { return [...this.querySelectorAll<HTMLElement>(':scope > pm-tab-panel')]; }

  override render() {
    const { start, end } = this._over;
    // The same on both sides reads the same in either direction.
    const turned = start !== end && this.#rtl;
    const arrow = (d: -1 | 1) => html`<button type="button" class="pm-tab-scroll" part="scroll-button" tabindex="-1" aria-hidden="true" ?hidden=${d < 0 ? !start : !end}
      @click=${() => this.#scrollBy(d)}>${lineIcon(d < 0 ? BEFORE : AFTER)}</button>`;
    return html`<div class="pm-tabs" data-orientation=${this.#vertical ? 'vertical' : 'horizontal'}>
      <div class="pm-tablist-wrap">
        ${arrow(-1)}
        <div part="tablist" class="pm-tablist" role="tablist" aria-label=${ifDefined(this.label)} aria-orientation=${this.#vertical ? 'vertical' : 'horizontal'}
          data-variant=${ifDefined(this.themedValue('variant'))}
          ?data-over-left=${turned ? end : start} ?data-over-right=${turned ? start : end}
          @keydown=${this.#onKey} @click=${this.#onClick} @scroll=${() => this.#setOver()}>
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
    if (!this.#ro) this.#watch();
    beforePaint(this, this.#look);
  }

  #sync = () => {
    const tabs = this.tabs;
    const panels = this.panels;
    const settle = this.#follow(tabs);
    const focus = this.activation === 'manual' ? tabs.find(tab => tab.matches(':focus') && !tab.hasAttribute('disabled')) : undefined;
    tabs.forEach((tab, i) => {
      tab.slot = 'tab';
      // One that came later changes its width too.
      this.#ro?.observe(tab);
      tab.setAttribute('role', 'tab');
      tab.id ||= nextId('tab');
      const on = i === this.selected;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = (focus ? focus === tab : on) ? 0 : -1;
      if (tab.hasAttribute('disabled')) tab.setAttribute('aria-disabled', 'true'); else tab.removeAttribute('aria-disabled');
      const panel = panels[i];
      if (panel) {
        panel.id ||= nextId('panel');
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
        if (on) {
          panel.removeAttribute('hidden');
          if (!panel.querySelector('a, button, input, select, textarea, [tabindex]')) panel.tabIndex = 0;
        } else {
          // until-found keeps hidden panels searchable; plain `hidden` where unsupported.
          panel.setAttribute('hidden', 'onbeforematch' in HTMLElement.prototype ? 'until-found' : '');
          panel.removeAttribute('tabindex');
        }
      }
    });
    this.#slotted();
    requestAnimationFrame(this.#slotted);
    beforePaint(this, this.#look);
    settle?.();
  };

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
    this.#asked = undefined;
    if (next === this.selected) return;
    this.#take(next);
    this.#reveal = true;
    if (focus) this.updateComplete.then(() => this.tabs[next]?.focus());
    this.emit('pm-change', { index: next });
  }

  #onClick = (e: Event) => {
    const tab = closestTarget(e, 'pm-tab');
    const i = this.tabs.findIndex((t) => t === tab);
    if (i < 0) return;
    if (e.composedPath().some((el) => el instanceof HTMLElement && el.classList.contains('pm-tab-close'))) { e.stopPropagation(); this.close(i); return; }
    this.select(i);
  };

  #onKey = (e: KeyboardEvent) => {
    const rtl = getComputedStyle(this).direction === 'rtl';
    const tabs = this.tabs;
    const n = tabs.length;
    const tab = closestTarget(e, 'pm-tab');
    const current = tabs.findIndex((t) => t === tab);
    const from = current >= 0 ? current : this.selected;
    const map: Record<string, number> = this.#vertical ? { ArrowDown: 1, ArrowUp: -1 } : { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
    const dir = map[e.key];
    let to = -1;
    if (dir) to = this.#step(from, dir);
    else if (e.key === 'Home') to = this.#step(n - 1, 1);
    else if (e.key === 'End') to = this.#step(0, -1);
    else if ((e.key === 'Enter' || e.key === ' ') && current >= 0) { e.preventDefault(); this.select(current); return; }
    else if (e.key === 'Delete' && current >= 0 && tab?.hasAttribute('closable')) { e.preventDefault(); this.close(current); return; }
    if (to < 0) return;
    e.preventDefault();
    if (this.activation === 'manual') {
      for (const t of tabs) t.tabIndex = -1;
      const next = tabs[to];
      if (!next) return;
      next.tabIndex = 0;
      next.focus();
      revealInRow(this.#list(), next)?.();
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
 * @csspart count - The count badge.
 * @csspart close - The close button.
 */
export class PmTab extends SafeHTMLElement {
  static get observedAttributes() { return ['count', 'max', 'show-zero', 'count-label', 'closable']; }
  attributeChangedCallback() { this.#draw(); }

  /**
   * The count and the close button stand after the label in the tab's own shadow root. The children are the
   * application's alone: its framework finds them as the server wrote them. A tab with neither has no shadow root.
   */
  #draw() {
    const count = Number(this.getAttribute('count') ?? NaN);
    const text = formatCount(count, Number(this.getAttribute('max') ?? 99));
    const badge = text !== '' && (text !== '0' || this.hasAttribute('show-zero'));
    const closable = this.hasAttribute('closable');
    let root = this.shadowRoot;
    if (!root) {
      if (!badge && !closable) return;
      root = this.attachShadow({ mode: 'open' });
      adoptStyles(root, [...PmElement.styles, tabsCss]);
    }
    // Read as part of the tab's name ("Inbox 3"); a label explains it instead ("Inbox, 3 unread").
    const label = badge ? this.getAttribute('count-label') : null;
    this.#own('aria-description', label ? countLabel(label, count) : null);
    this.#own('aria-keyshortcuts', closable ? 'Delete' : null);
    render(html`<slot></slot>
      ${badge ? html`<span class="pm-tab-count" part="count" aria-hidden=${label ? 'true' : nothing}>${text}</span>` : nothing}
      ${closable ? html`<span class="pm-tab-close" part="close" aria-hidden="true">${lineIcon(CLOSE)}</span>` : nothing}`, root);
  }
  #given = new Set<string>();
  /** Sets one of its attributes, and takes away only what it set itself. */
  #own(name: string, value: string | null) {
    if (value !== null) { this.setAttribute(name, value); this.#given.add(name); } else if (this.#given.delete(name)) this.removeAttribute(name);
  }
}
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
ownClass(PmTab, 'pm-tab');
defineElement('pm-tab', PmTab, [], [tabsCss]);
ownClass(PmTabPanel, 'pm-tabpanel');
defineElement('pm-tab-panel', PmTabPanel);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tabs': PmTabs;
    'pm-tab': PmTab;
    'pm-tab-panel': PmTabPanel;
  }
}
