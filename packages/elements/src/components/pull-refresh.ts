import { defaultMessage } from '../messages';
import { css, html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { afterTask } from '../look';
import { FALL } from '../shapes';
import pullRefreshCss from '../styles/pull-refresh';

/** `pm-refresh` detail: call `waitUntil(promise)` to keep the spinner until your data has loaded. */
export interface PullRefreshDetail { waitUntil(work: Promise<unknown>): void }

export interface PmPullRefreshEvents { 'pm-refresh': PullRefreshDetail }

/**
 * Pull down from the top of a list or page to reload it on touch screens, with a spinner while it refreshes.
 *
 * Wrap the scrolling content: the element scrolls itself when it has a height (`style="block-size: 30rem"`),
 * otherwise it follows the page scroll. Pulling past `threshold` and letting go fires `pm-refresh`; pass your
 * reload to `event.detail.waitUntil(fetch(...))` and the spinner stays until it settles (or set `refreshing` yourself
 * and clear it). It stops the browser's own pull-to-reload inside it. Pulling needs touch, so also offer another way
 * to refresh for mouse and keyboard users: `<pm-button commandfor="feed" command="--refresh">` or `refresh()`.
 * @tag pm-pull-refresh
 * @slot - The scrolling content.
 * @csspart indicator - The circle with the arrow or spinner.
 * @fires pm-refresh - The user pulled to refresh. Pass your work to `detail.waitUntil(promise)`: the spinner stays until it settles.
 * @example <pm-pull-refresh style="block-size: 20rem"><pm-list divided>…</pm-list></pm-pull-refresh>
 */
export class PmPullRefresh extends PmElement<PmPullRefreshEvents> {
  static override componentName = 'pull-refresh';
  static override styles = [...PmElement.styles, pullRefreshCss, css`:host { display: block; position: relative; } :host([style*="block-size"]), :host([style*="height"]) { overflow-y: auto; }`];
  static override properties: PropertyDeclarations = {
    refreshing: { type: Boolean, reflect: true }, threshold: { type: Number }, disabled: { type: Boolean, reflect: true }, label: {}, _pull: { state: true },
  };
  /** A refresh is running (spinner shown). */
  declare refreshing: boolean;
  /** Pixels to pull before letting go refreshes. */
  declare threshold: number;
  /** Turn pulling off. */
  declare disabled: boolean;
  /** Announced while refreshing. */
  declare label: string;
  declare _pull: number;
  #from?: { y: number; x: number; pulling: boolean } | undefined;

  constructor() { super(); this.refreshing = false; this.threshold = 72; this.disabled = false; this.label = 'Refreshing…'; this._pull = 0; }

  override connectedCallback() {
    super.connectedCallback();
    this.addEventListener('touchstart', this.#onStart, { passive: true });
    this.addEventListener('touchmove', this.#onMove, { passive: false });
    this.addEventListener('touchend', this.#onEnd);
    this.addEventListener('touchcancel', this.#onEnd);
    // Invoker buttons: <pm-button commandfor="id" command="--refresh">.
    this.addEventListener('command', (e) => { if ((e as Event & { command?: string }).command === '--refresh') this.refresh(); });
    if (!this.hasUpdated) afterTask(this.#reachable);
  }
  /** A region that scrolls itself must be reachable by keyboard to scroll it (WCAG 2.1.1). */
  #reachable = () => (!this.hasAttribute('tabindex') && /auto|scroll/.test(getComputedStyle(this).overflowY) ? () => { this.tabIndex = 0; } : undefined);

  /** Scrolled to the very top (its own scroll, or the page's when it does not scroll itself). */
  get #atTop() { return this.scrollHeight > this.clientHeight && getComputedStyle(this).overflowY !== 'visible' ? this.scrollTop <= 0 : (document.scrollingElement?.scrollTop ?? 0) <= 0; }

  #onStart = (e: TouchEvent) => {
    if (this.disabled || e.touches.length !== 1 || !this.#atTop) { this.#from = undefined; return; }
    this.#from = { y: e.touches[0]!.clientY, x: e.touches[0]!.clientX, pulling: false };
  };
  #onMove = (e: TouchEvent) => {
    const f = this.#from;
    if (!f) return;
    const dy = e.touches[0]!.clientY - f.y, dx = e.touches[0]!.clientX - f.x;
    if (!f.pulling) {
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || !this.#atTop) { if (Math.abs(dy) > 6 || Math.abs(dx) > 6) this.#from = undefined; return; }
      if (dy < 6) return;
      f.pulling = true;
    }
    e.preventDefault();
    // While it refreshes, another pull does nothing (nor does it reach the browser's own pull to refresh).
    // Resistance: the indicator moves less the further you pull.
    if (!this.refreshing) this._pull = Math.max(0, Math.min(this.threshold * 1.6, dy * 0.5));
  };
  #onEnd = () => {
    const pulled = this.#from?.pulling && this._pull >= this.threshold;
    this.#from = undefined;
    this._pull = 0;
    if (pulled) this.refresh();
  };

  /** Refresh as if pulled: fires `pm-refresh` and shows the spinner until the work passed to `waitUntil` settles. */
  refresh() {
    if (this.refreshing) return;
    const work: Promise<unknown>[] = [];
    this.emit('pm-refresh', { waitUntil: (p: Promise<unknown>) => void work.push(p) } satisfies PullRefreshDetail);
    // A listener may own the spinner instead of supplying a promise.
    if (this.refreshing) return;
    this.refreshing = true;
    void Promise.allSettled(work.length ? work : [new Promise((r) => setTimeout(r, 600))]).then(() => { this.refreshing = false; });
  }

  override render() {
    const progress = Math.min(1, this._pull / this.threshold);
    const shown = this.refreshing ? this.threshold * 0.75 : this._pull;
    return html`<div class="pm-pull" part="base" ?data-pulling=${this._pull > 0} ?data-ready=${progress >= 1} ?data-refreshing=${this.refreshing}
        style="--_pull: ${shown}px; --_progress: ${progress}">
      <div class="pm-pull-indicator" part="indicator" aria-hidden="true">
        ${this.refreshing
          ? html`<svg class="pm-pull-spin" viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.56"/></svg>`
          : html`<svg class="pm-pull-arrow" viewBox="0 0 24 24" width="1.25em" height="1.25em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d=${FALL}></path></svg>`}
      </div>
      <div class="pm-pull-content"><slot></slot></div>
    </div>
    <span class="pm-visually-hidden" role="status">${this.refreshing ? defaultMessage(this, 'label', this.label, 'Refreshing…') : ''}</span>`;
  }
}

defineElement('pm-pull-refresh', PmPullRefresh);

declare global {
  interface HTMLElementTagNameMap {
    'pm-pull-refresh': PmPullRefresh;
  }
}
