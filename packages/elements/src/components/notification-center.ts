import { appUrl } from '../safe-url';
import toneCss from '../styles/tone';
import { msg as translate } from '../messages';
import { css, html, nothing, svg, type PropertyDeclarations, type PropertyValues, type SVGTemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { say } from '../announce';
import { PmElement, defineElement } from '../base';
import { countLabel, formatCount } from '../count';
import { elementLocale } from '../locale';
import { namedIcon } from '../named-icon';
import { fallbackPosition } from '../position';
import { enableSheetDrag, isCompact } from '../sheet';
import { showFilled, slotHidden } from '../slot';
import {
  NOTIFICATION_STRINGS, groupByDay, timeLabel, timeOf, unreadCount,
  type NotificationItem, type NotificationStrings,
} from '../notification-center/logic';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import emptyStateCss from '../styles/empty-state';
import indicatorCss from '../styles/indicator';
import notifyCss from '../styles/notification-center';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';
import sheetCss from '../styles/sheet';
import { PanelPresence, type TransitionEvents, type TransitionName } from '../transition';
import { holdsFocus } from '../focused';

export { NOTIFICATION_STRINGS, type NotificationItem, type NotificationStrings };

export interface PmNotificationCenterEvents extends TransitionEvents {
  'pm-select': { id: string; item: NotificationItem };
  'pm-read': { ids: string[] };
  'pm-open': void;
  'pm-close': void;
}

// The paths are `svg` templates: in an `html` one they would be HTML elements, which draw nothing.
const icon = (body: SVGTemplateResult) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const BELL = icon(svg`<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"></path><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"></path>`);
const CHECKS = icon(svg`<path d="M18 6 7 17l-5-5"></path><path d="m22 10-7.5 7.5L13 16"></path>`);

/**
 * Notification center: a bell with the unread count that opens a panel of notifications grouped by day.
 *
 * Give it `notifications` (a list of `{ id, title, body, time, read, href, icon, tone }`). The bell's badge shows
 * how many are unread and its name says so ("Notifications, 3 unread"). The panel lists them newest first under
 * Today, Yesterday and earlier days, with unread ones marked; choosing one marks it read and fires `pm-select` (and
 * follows its `href`); "Mark all as read" marks the rest. Each change is a `pm-read` event with the ids, so the app
 * can save it. With none there is an empty state. Up and Down move between notifications, Escape or a click outside
 * closes it, and focus goes back to the bell. In native mode on a phone it opens as a bottom sheet.
 * @tag pm-notification-center
 * @slot footer - Under the list: a "View all" link, settings.
 * @csspart trigger - The bell button.
 * @csspart badge - The unread count on the bell.
 * @csspart panel - The panel.
 * @csspart item - One notification.
 * @fires pm-select - A notification was chosen (it is now read).
 * @fires pm-read - Notifications were marked read: `ids`.
 * @fires pm-open - The panel opened.
 * @fires pm-close - The panel closed.
 * @fires pm-open-start - The panel is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - The panel has opened and its enter transition has finished.
 * @fires pm-close-start - The panel is closing: still on screen while its exit runs.
 * @fires pm-close-end - The panel has closed, after its exit transition.
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How the panel opens and closes (default scale, from the bell).
 * @example <pm-notification-center notifications='[{"id":"1","title":"Ada commented on Roadmap","time":"2026-12-09T09:41:00"}]'></pm-notification-center>
 */
export class PmNotificationCenter extends PmElement<PmNotificationCenterEvents> {
  static override componentName = 'notification-center';
  static override styles = [...PmElement.styles, toneCss, transitionSheet, buttonCss, indicatorCss, overlayCss, popoverCss, sheetCss, emptyStateCss, notifyCss, css`:host { display: inline-flex; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = {
    notifications: { type: Array }, open: { type: Boolean, reflect: true }, strings: { attribute: false }, transition: { reflect: true },
  };
  /** How the panel opens and closes (see the Transitions docs); unset, it scales from the bell. */
  declare transition?: TransitionName | undefined;
  #presence = new PanelPresence(this, () => 'scale');
  /** The notifications, in any order (they are shown newest first). */
  declare notifications: NotificationItem[];
  /** The panel is open. */
  declare open: boolean;
  /** UI text (title, "Mark all as read", day names, the empty state); see `NOTIFICATION_STRINGS`. */
  declare strings: Partial<NotificationStrings>;
  #id = 'notify';
  #undrag?: (() => void) | undefined;

  constructor() { super(); this.notifications = []; this.open = false; this.strings = {}; }

  #t(key: keyof NotificationStrings) { return this.strings?.[key] ?? translate(this, NOTIFICATION_STRINGS[key]); }
  get #items(): NotificationItem[] { return this.notifications.filter((n) => n && typeof n === 'object' && n.id != null); }
  get #panel() { return this.renderRoot.querySelector<HTMLElement>('.pm-notify'); }
  get #trigger() { return this.renderRoot.querySelector<HTMLElement>('[part="trigger"]'); }

  /** Open the panel. */
  show() { this.open = true; }
  /** Close the panel. */
  hide() { this.open = false; }
  /** Open or close the panel. */
  toggle() { this.open = !this.open; }

  /** Mark notifications read (fires `pm-read` with those that were unread). */
  markRead(ids: string[]) {
    const unread = new Set(this.#items.filter((n) => !n.read && ids.includes(n.id)).map((n) => n.id));
    if (!unread.size) return;
    this.notifications = this.#items.map((n) => (unread.has(n.id) ? { ...n, read: true } : n));
    this.emit('pm-read', { ids: [...unread] });
  }
  /** Mark every notification read. */
  markAllRead() { this.markRead(this.#items.map((n) => n.id)); }

  override connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.#wire();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#undrag?.(); this.#undrag = undefined;
    this.#presence.disconnect();
  }
  protected override firstUpdated() { this.#wire(); }

  #wire() {
    const panel = this.#panel;
    if (panel && !this.#undrag) this.#undrag = enableSheetDrag(panel, () => this.hide());
  }

  /** One message that comes in is read out. A list that loads is not: the bell says how many are unread. */
  #tell(before: NotificationItem[]) {
    const had = new Set(before.map((n) => n?.id));
    const [one, ...more] = this.#items.filter((n) => !n.read && !had.has(n.id));
    if (one && !more.length) say(this, [one.title, one.body].filter(Boolean).join('. '));
  }

  protected override updated(changed: PropertyValues<this>) {
    this.#presence.sync(this.#panel);
    const before = changed.get('notifications');
    if (before) this.#tell(before);
    if (!changed.has('open')) return;
    const panel = this.#panel;
    if (!panel) return;
    const shown = panel.matches(':popover-open');
    if (this.open && !shown) {
      try { (panel.showPopover as (o?: { source?: HTMLElement | undefined }) => void)({ source: this.#trigger ?? undefined }); } catch { try { panel.showPopover(); } catch { /* no popover support */ } }
    } else if (!this.open && shown && changed.get('open')) {
      // One that starts closed closes nothing: the bell opens its panel without a script too.
      try { panel.hidePopover(); } catch { /* already closed */ }
    }
  }

  /** Sheet or panel, decided before the first frame so it never jumps. */
  #onBefore = (e: ToggleEvent) => {
    const panel = e.currentTarget as HTMLElement;
    if (e.newState !== 'open') return;
    if (isCompact(this)) {
      panel.setAttribute('data-sheet', '');
      for (const k of ['top', 'left', 'position', 'inset', 'margin'] as const) panel.style[k] = '';
    } else panel.removeAttribute('data-sheet');
  };

  #onToggle = (e: ToggleEvent) => {
    const open = e.newState === 'open';
    const panel = e.currentTarget as HTMLElement;
    if (open && !panel.hasAttribute('data-sheet') && this.#trigger) fallbackPosition(panel, this.#trigger, 'bottom');
    if (open !== this.open) this.open = open;
    // Closed with focus inside (Escape, a choice): it goes back to the bell, not to the page.
    if (!open && panel.contains((this.renderRoot as ShadowRoot).activeElement)) this.#trigger?.focus();
    // Opened before the script came, on a page from a server (`visitor.ts` tells of it): they may be in a field by now.
    const elsewhere = !e.isTrusted && document.activeElement !== document.body && !holdsFocus(this);
    if (open && !elsewhere && !panel.contains((this.renderRoot as ShadowRoot).activeElement)) {
      // Focus goes to the first notification (or the panel's first button), as it does into a menu.
      const first = panel.querySelector<HTMLElement>('.pm-notify-hit') ?? panel.querySelector<HTMLElement>('button:not([disabled])');
      first?.focus();
    }
    this.emit(open ? 'pm-open' : 'pm-close');
  };

  #choose(item: NotificationItem) {
    this.emit('pm-select', { id: item.id, item });
    this.markRead([item.id]);
  }

  #onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return;
    const hits = [...(this.#panel?.querySelectorAll<HTMLElement>('.pm-notify-hit') ?? [])];
    if (!hits.length) return;
    const at = hits.indexOf((this.renderRoot as ShadowRoot).activeElement as HTMLElement);
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? hits.length - 1 : e.key === 'ArrowDown' ? Math.min(hits.length - 1, at + 1) : Math.max(0, at < 0 ? 0 : at - 1);
    e.preventDefault();
    hits[to]?.focus();
  };

  #item(n: NotificationItem, locale: string | undefined) {
    const at = timeOf(n);
    const inner = html`<span class="pm-notify-icon" data-tone=${n.tone ?? nothing} aria-hidden="true">${n.icon ? namedIcon(n.icon) : BELL}</span>
      <span class="pm-notify-text">
        <span class="pm-notify-item-title">${n.title}</span>
        ${n.body ? html`<span class="pm-notify-body">${n.body}</span>` : nothing}
        ${at ? html`<time class="pm-notify-time" datetime=${at.toISOString()}>${timeLabel(n, locale)}</time>` : nothing}
      </span>
      ${n.read ? nothing : html`<span class="pm-notify-dot" aria-hidden="true"></span><span class="pm-visually-hidden">, ${this.#t('unreadItem')}</span>`}`;
    return html`<li class="pm-notify-item" part="item" ?data-unread=${!n.read}>
      ${appUrl(n.href)
        ? html`<a class="pm-notify-hit" href=${appUrl(n.href) ?? nothing} @click=${() => this.#choose(n)}>${inner}</a>`
        : html`<button type="button" class="pm-notify-hit" @click=${() => this.#choose(n)}>${inner}</button>`}
    </li>`;
  }

  override render() {
    const items = this.#items;
    const unread = unreadCount(items);
    const locale = elementLocale(this);
    const name = unread ? `${this.#t('label')}, ${countLabel(this.#t('unread'), unread)}` : this.#t('label');
    const groups = groupByDay(items, { locale, strings: { today: this.#t('today'), yesterday: this.#t('yesterday'), earlier: this.#t('earlier') } });
    return html`<span class="pm-indicator" data-overlap="icon">
        <button type="button" class="pm-button" part="trigger" data-icon data-variant="ghost" data-tone="neutral" popovertarget=${this.#id}
          aria-label=${name} title=${this.#t('label')} aria-haspopup="dialog" aria-expanded=${String(this.open)}>${BELL}</button>
        ${unread ? html`<span class="pm-indicator-badge" part="badge" aria-hidden="true">${formatCount(unread)}</span>` : nothing}
      </span>
      <div class="pm-popover pm-notify" id=${this.#id} part="panel" popover="auto" role="dialog" aria-labelledby=${`${this.#id}-t`}
        @beforetoggle=${this.#onBefore} @toggle=${this.#onToggle} @keydown=${this.#onKey}>
        <header>
          <h2 class="pm-notify-title" id=${`${this.#id}-t`}>${this.#t('label')}</h2>
          <button type="button" class="pm-button" data-variant="ghost" data-size="sm" ?disabled=${!unread} @click=${() => {
            // The button turns off once everything is read: focus moves to the list rather than to the page.
            this.markAllRead();
            void this.updateComplete.then(() => this.#panel?.querySelector<HTMLElement>('.pm-notify-hit')?.focus());
          }}>${CHECKS}${this.#t('markAllRead')}</button>
        </header>
        <div class="pm-popover-body">
          ${items.length
            // By their keys: one that comes in while the list is open does not take the row that has the focus.
            ? repeat(groups, (g) => g.key, (g) => html`<section aria-labelledby=${`${this.#id}-${g.key}`}>
                <h3 class="pm-notify-day" id=${`${this.#id}-${g.key}`}>${g.label}</h3>
                <ul class="pm-notify-list" role="list">${repeat(g.items, (n) => n.id, (n) => this.#item(n, locale))}</ul>
              </section>`)
            : html`<div class="pm-empty-state">
                <span class="pm-empty-state-icon" aria-hidden="true">${BELL}</span>
                <p class="pm-empty-state-title">${this.#t('empty')}</p>
                <p class="pm-empty-state-description">${this.#t('emptyHint')}</p>
              </div>`}
        </div>
        <footer .hidden=${slotHidden(this, 'footer')}><slot name="footer" @slotchange=${showFilled}></slot></footer>
      </div>`;
  }
}

defineElement('pm-notification-center', PmNotificationCenter);

declare global {
  interface HTMLElementTagNameMap {
    'pm-notification-center': PmNotificationCenter;
  }
}
