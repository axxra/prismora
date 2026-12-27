import type { On } from '../listener';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, type Size, defineElement } from '../base';
import buttonCss from '../styles/button';
import segmentedCss from '../styles/segmented';
import { MODE_ICONS } from '../theme/switch';
import { MODES, type ModePreference, choose, fixedMode } from '../theme-options';

type Mode = ModePreference;
export interface Controller {
  state: { mode: Mode };
  set(patch: { mode: Mode }, origin?: { x: number; y: number }): unknown;
  subscribe(fn: (s: { mode: Mode }) => void): () => void;
  /** The one scheme the theme in use has, as `ThemeController` tells it. Without it the switch asks the page. */
  readonly fixedMode?: 'light' | 'dark' | null | undefined;
}

export interface PmThemeSwitchEvents { 'pm-change': { mode: Mode } }

/**
 * Light / dark / system switch.
 *
 * On its own it sets `data-mode` on `<html>` and saves the choice where the no-flash script and `ThemeController`
 * read it, and it shows the page's mode whoever set it: two switches on a page agree. Give it a `controller` (a `ThemeController`) to stay in sync with the rest of your app and across tabs.
 *
 * With a theme made for one scheme (`scheme: 'dark'`) there is nothing to switch: it is off, shows that scheme and says
 * why. It is back with a theme that has both.
 *
 * `variant="toggle"` is one button that flips between light and dark; the default shows all three choices, or the
 * ones in `modes` (`modes="light dark"` leaves out System: the device's mode applies until one is picked).
 * @tag pm-theme-switch
 * @fires pm-change - The mode changed.
 * @example <pm-theme-switch></pm-theme-switch>
 */
export class PmThemeSwitch extends PmElement<PmThemeSwitchEvents> {
  static override componentName = 'theme-switch';
  static override styles = [...PmElement.styles, toneCss, buttonCss, segmentedCss, css`:host { display: inline-flex; vertical-align: middle; }
    .pm-segment { position: relative; } input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: inherit; }`];
  static override properties: PropertyDeclarations = { variant: { reflect: true }, size: { reflect: true }, label: {}, showLabels: { type: Boolean, attribute: 'show-labels' }, modes: {},
    // Its own accessor below: a controller that says what is already showing must not draw the switch again.
    controller: { attribute: false, noAccessor: true }, _mode: { state: true }, _fixed: { state: true } };
  /** segmented (default: light, dark, system) or toggle (one button, light ↔ dark). */
  declare variant?: 'segmented' | 'toggle' | undefined;
  /** xs, sm, md (default), lg or xl: the height of every other control of the same size (a button, an input, a search trigger), in both variants. */
  declare size?: Size | undefined;
  /** Accessible name (default "Colour mode"). */
  declare label?: string | undefined;
  /** Show the words next to the icons. */
  declare showLabels?: boolean | undefined;
  /** The choices shown, space-separated: any of light, dark and system (default all three). */
  declare modes?: string | undefined;
  declare _mode: Mode;
  /** The one scheme of the theme in use, or null: it has both. */
  declare _fixed: 'light' | 'dark' | null;
  #controller?: Controller | undefined;
  #off?: (() => void) | undefined;
  #mq?: MediaQueryList | undefined;
  /** The page's `data-mode`, which every switch without a controller writes and all of them follow, and its theme. */
  #page?: MutationObserver | undefined;
  /** A `ThemeController` to drive instead of the built-in storage. */
  get controller(): Controller | undefined { return this.#controller; }
  set controller(given: Controller | undefined) {
    const next = given || undefined;
    if (next === this.#controller) return;
    this.#controller = next;
    this.#follow();
  }

  constructor() { super(); this._mode = 'system'; this._fixed = null; }

  /** The current choice: light, dark or system. */
  get mode() { return this._mode; }
  /** What is showing now: light or dark. */
  get resolved(): 'light' | 'dark' { return this._fixed ?? (this._mode === 'system' ? (this.#mq?.matches ? 'dark' : 'light') : this._mode); }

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
  /** A theme can have one scheme only: asked again when the mode or the theme changes, whoever changes them. */
  #readTheme() {
    const controller = this.#controller;
    this._fixed = (controller && 'fixedMode' in controller ? controller.fixedMode : fixedMode(document.documentElement)) ?? null;
  }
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
    // On its own it follows the page: another switch (a header and a settings panel), or the app's own code,
    // changing `data-mode` on <html> is shown here too.
    this.#page ??= new MutationObserver(() => {
      if (!this.#controller) this.#readPage();
      this.#readTheme();
    });
    this.#page.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });
    this.#readTheme();
    if (!controller) return;
    this.#off = controller.subscribe((s) => { this._mode = s.mode; this.#readTheme(); });
    this._mode = controller.state.mode;
  }

  /** Where the last choice was tapped or clicked: a controller's colour change grows from there. */
  #point?: { x: number; y: number } | undefined;
  #onPointer = (e: PointerEvent) => { this.#point = { x: e.clientX, y: e.clientY }; };
  #set(mode: Mode, from?: Element) {
    if (mode === this._mode || this._fixed) return;
    this._mode = mode;
    // From the keyboard there is no pointer: the change grows from the control chosen.
    const box = from?.getBoundingClientRect();
    const origin = this.#point ?? (box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : undefined);
    this.#point = undefined;
    if (this.controller) void this.controller.set({ mode }, origin); else choose('mode', mode);
    this.emit('pm-change', { mode });
  }

  override render() {
    const icon = (m: Mode) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${MODE_ICONS[m]}></path></svg>`;
    const NAMES: Record<Mode, string> = { light: translate(this, 'Light'), dark: translate(this, 'Dark'), system: translate(this, 'System') };
    const why = this._fixed && translate(this, this._fixed === 'dark' ? 'This theme is always dark' : 'This theme is always light');
    if (this.variant === 'toggle') {
      const next = this.resolved === 'dark' ? 'light' : 'dark';
      return html`<button type="button" part="base" class="pm-button" data-variant="ghost" data-tone="neutral" data-size=${this.size ?? 'md'} ?data-icon=${!this.showLabels}
        ?disabled=${!!why} title=${why || nothing} aria-label=${why || translate(this, next === 'light' ? 'Switch to light mode' : 'Switch to dark mode')} @pointerdown=${this.#onPointer} @click=${(e: On<Element>) => this.#set(next, e.currentTarget)}>${icon(this.resolved)}${this.showLabels ? NAMES[this.resolved] : ''}</button>`;
    }
    const offered = MODES.filter((m) => !this.modes || this.modes.split(/\s+/).includes(m));
    // Without System, the mode showing now is the one checked while the device's applies.
    const checked = !this._fixed && offered.includes(this._mode) ? this._mode : this.resolved;
    return html`<div part="base" class="pm-segmented" data-animated data-size=${this.size ?? 'md'} role="radiogroup" aria-label=${this.label ?? translate(this, 'Colour mode')} aria-description=${why || nothing}>
      ${offered.map((m) => html`<label class="pm-segment" ?data-checked=${checked === m} ?data-disabled=${!!why} title=${why || NAMES[m]}>
        <input type="radio" name="mode" value=${m} ?disabled=${!!why} .checked=${checked === m} aria-label=${NAMES[m]} @pointerdown=${this.#onPointer} @change=${(e: On<Element>) => this.#set(m, e.currentTarget.parentElement ?? e.currentTarget)} />${icon(m)}${this.showLabels ? NAMES[m] : ''}</label>`)}
    </div>`;
  }
}

defineElement('pm-theme-switch', PmThemeSwitch);

declare global {
  interface HTMLElementTagNameMap {
    'pm-theme-switch': PmThemeSwitch;
  }
}
