import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import segmentedCss from '../styles/segmented';
import { MODES, type ModePreference, saveTheme } from '../theme-options';

type Mode = ModePreference;
export interface Controller { state: { mode: Mode }; set(patch: { mode: Mode }, origin?: { x: number; y: number }): unknown; subscribe(fn: (s: { mode: Mode }) => void): () => void }

const ICONS: Record<Mode, string> = {
  light: 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  system: 'M4 5h16v11H4zM9 20h6M12 16v4',
};

export interface PmThemeSwitchEvents { 'pm-change': { mode: Mode } }

/**
 * Light / dark / system switch.
 *
 * On its own it sets `data-mode` on `<html>` and saves the choice where the no-flash script and `ThemeController`
 * read it, and it shows the page's mode whoever set it: two switches on a page agree. Give it a `controller` (a `ThemeController`) to stay in sync with the rest of your app and across tabs.
 *
 * `variant="toggle"` is one button that flips between light and dark; the default shows all three choices, or the
 * ones in `modes` (`modes="light dark"` leaves out System: the device's mode applies until one is picked).
 * @tag pm-theme-switch
 * @fires pm-change - The mode changed.
 * @example <pm-theme-switch></pm-theme-switch>
 */
export class PmThemeSwitch extends PmElement<PmThemeSwitchEvents> {
  static override componentName = 'theme-switch';
  static override styles = [...PmElement.styles, toneCss, buttonCss, segmentedCss, css`:host { display: inline-block; vertical-align: middle; }
    .pm-segment { position: relative; } input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .pm-segment:has(:focus-visible) { outline: var(--pm-ring); outline-offset: var(--pm-ring-offset); }`];
  static override properties: PropertyDeclarations = { variant: { reflect: true }, size: { reflect: true }, label: {}, showLabels: { type: Boolean, attribute: 'show-labels' }, modes: {},
    // Its own accessor below: a controller that says what is already showing must not draw the switch again.
    controller: { attribute: false, noAccessor: true }, _mode: { state: true } };
  /** segmented (default: light, dark, system) or toggle (one button, light ↔ dark). */
  declare variant?: 'segmented' | 'toggle' | undefined;
  /** sm, md (default) or lg: the height of every other control of the same size (a button, an input, a search trigger), in both variants. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Accessible name (default "Colour mode"). */
  declare label?: string | undefined;
  /** Show the words next to the icons. */
  declare showLabels?: boolean | undefined;
  /** The choices shown, space-separated: any of light, dark and system (default all three). */
  declare modes?: string | undefined;
  declare _mode: Mode;
  #controller?: Controller | undefined;
  #off?: (() => void) | undefined;
  #mq?: MediaQueryList | undefined;
  /** Without a controller: the page's `data-mode`, which every switch on the page writes and all of them follow. */
  #page?: MutationObserver | undefined;
  /** A `ThemeController` to drive instead of the built-in storage. */
  get controller(): Controller | undefined { return this.#controller; }
  set controller(next: Controller | undefined) {
    if (next === this.#controller) return;
    this.#controller = next;
    this.#follow();
  }

  constructor() { super(); this._mode = 'system'; }

  /** The current choice: light, dark or system. */
  get mode() { return this._mode; }
  /** What is showing now: light or dark. */
  get resolved(): 'light' | 'dark' { return this._mode === 'system' ? (this.#mq?.matches ? 'dark' : 'light') : this._mode; }

  #onMq = () => this.requestUpdate();
  override connectedCallback() {
    super.connectedCallback();
    this.#mq = matchMedia('(prefers-color-scheme: dark)');
    this.#mq.addEventListener('change', this.#onMq);
    this.#readPage();
    this.#follow();
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#mq?.removeEventListener('change', this.#onMq); this.#off?.(); this.#off = undefined; this.#page?.disconnect(); }
  #readPage = () => {
    const attr = document.documentElement.dataset['mode'];
    this._mode = attr === 'light' || attr === 'dark' ? attr : 'system';
  };
  /**
   * Follows the controller while the switch is in the page. Being handed one is not a change of its own: the switch
   * is drawn again only when the controller's mode is not the one showing (the page was drawn from `data-mode`, which
   * the no-flash script wrote from the same saved choice, so on a page load the two agree and nothing is redrawn).
   */
  #follow() {
    this.#off?.();
    this.#off = undefined;
    this.#page?.disconnect();
    const controller = this.#controller;
    if (!this.isConnected) return;
    if (!controller) {
      // On its own it follows the page: another switch (a header and a settings panel), or the app's own code,
      // changing `data-mode` on <html> is shown here too.
      this.#page ??= new MutationObserver(this.#readPage);
      this.#page.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode'] });
      return;
    }
    this.#off = controller.subscribe((s) => { this._mode = s.mode; });
    this._mode = controller.state.mode;
  }

  /** Where the last choice was tapped or clicked: a controller's colour change grows from there. */
  #point?: { x: number; y: number } | undefined;
  #onPointer = (e: PointerEvent) => { this.#point = { x: e.clientX, y: e.clientY }; };
  #set(mode: Mode, from?: Element) {
    if (mode === this._mode) return;
    this._mode = mode;
    // From the keyboard there is no pointer: the change grows from the control chosen.
    const box = from?.getBoundingClientRect();
    const origin = this.#point ?? (box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : undefined);
    this.#point = undefined;
    if (this.controller) void this.controller.set({ mode }, origin);
    else {
      if (mode === 'system') delete document.documentElement.dataset['mode']; else document.documentElement.dataset['mode'] = mode;
      saveTheme((saved) => ({ ...saved, mode }));
    }
    this.emit('pm-change', { mode });
  }

  override render() {
    const icon = (m: Mode) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[m]}></path></svg>`;
    const NAMES: Record<Mode, string> = { light: translate(this, 'Light'), dark: translate(this, 'Dark'), system: translate(this, 'System') };
    if (this.variant === 'toggle') {
      const next = this.resolved === 'dark' ? 'light' : 'dark';
      return html`<button type="button" part="base" class="pm-button" data-variant="ghost" data-tone="neutral" data-size=${this.size ?? 'md'} ?data-icon=${!this.showLabels}
        aria-label=${translate(this, next === 'light' ? 'Switch to light mode' : 'Switch to dark mode')} @pointerdown=${this.#onPointer} @click=${(e: Event) => this.#set(next, e.currentTarget as Element)}>${icon(this.resolved)}${this.showLabels ? NAMES[this.resolved] : ''}</button>`;
    }
    const offered = MODES.filter((m) => !this.modes || this.modes.split(/\s+/).includes(m));
    // Without System, the mode showing now is the one checked while the device's applies.
    const checked = offered.includes(this._mode) ? this._mode : this.resolved;
    return html`<div part="base" class="pm-segmented" data-animated data-size=${this.size ?? 'md'} role="radiogroup" aria-label=${this.label ?? translate(this, 'Colour mode')}>
      ${offered.map((m) => html`<label class="pm-segment" ?data-checked=${checked === m} title=${NAMES[m]}>
        <input type="radio" name="mode" value=${m} .checked=${checked === m} aria-label=${NAMES[m]} @pointerdown=${this.#onPointer} @change=${(e: Event) => this.#set(m, (e.currentTarget as Element).parentElement!)} />${icon(m)}${this.showLabels ? NAMES[m] : ''}</label>`)}
    </div>`;
  }
}

defineElement('pm-theme-switch', PmThemeSwitch);

declare global {
  interface HTMLElementTagNameMap {
    'pm-theme-switch': PmThemeSwitch;
  }
}
