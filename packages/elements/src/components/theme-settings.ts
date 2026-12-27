import type { On } from '../listener';
import { msg as translate, type MessageKey } from '../messages';
import toneCss from '../styles/tone';
import utilityCss from '../styles/utilities';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { LISTED, MODES, type ModePreference, THEME_ATTRS, THEME_SETTINGS, THEME_TUNES, authored, choose, fixedMode, pageTune, saveTheme, savedTheme, sameSettings, writeTune, type ThemeSettingKey, type ThemeSettingsState } from '../theme-options';
import { afterTask, type Look } from '../look';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import segmentedCss from '../styles/segmented';
import selectCss from '../styles/select';
import sliderCss from '../styles/slider';

type Mode = ModePreference;
type Key = ThemeSettingKey | 'theme' | 'mode';
type State = ThemeSettingsState;
/** A `ThemeController` from @prismora/elements/theme, or anything with the same first three members. */
export interface ThemeSettingsController {
  state: State;
  set(patch: State): unknown;
  subscribe(fn: (s: State) => void): () => void;
  /** The one scheme the theme in use has. Without it the settings ask the page. */
  readonly fixedMode?: 'light' | 'dark' | null | undefined;
}

export interface PmThemeSettingsEvents { 'pm-change': { key: Key | string; value: string | null } }

const WORDS: Record<string, MessageKey> = {
  sm: 'Small', md: 'Default', lg: 'Large', xl: 'Extra large',
  light: 'Light', dark: 'Dark', system: 'System', flat: 'Flat', outline: 'Outline',
  gradient: 'Gradient', glass: 'Glass', neumorphic: 'Neumorphic', full: 'Full', reduced: 'Reduced',
  none: 'None', fade: 'Fade', circle: 'Circle', wipe: 'Wipe', prism: 'Prism',
  blur: 'Blur',
};
const GROUPS: { key: ThemeSettingKey; label: MessageKey }[] = [
  { key: 'surface', label: 'Surface' },
  { key: 'textSize', label: 'Text size' },
  { key: 'motion', label: 'Motion' },
  { key: 'transition', label: 'Theme transition' },
];
const ICONS: Record<Mode, string> = {
  light: 'M12 3v2M12 19v2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M3 12h2M19 12h2M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  dark: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  system: 'M4 5h16v11H4zM9 20h6M12 16v4',
};

/**
 * Display settings for the people using your app: colour mode, theme, surface, corners and density (sliders, any
 * value), text size, motion and theme transition.
 *
 * It has a Reset button. Put it in a drawer or on a settings page. A slider starts at what your theme says, and the
 * colour mode is off while a theme is chosen that has only one.
 *
 * On its own it sets the attributes on `<html>` and saves the choices where the no-flash script and
 * `ThemeController` read them, so they apply before the first paint on the next visit. Give it a `controller`
 * (a `ThemeController`) to drive that instead, with its view transitions, in sync with the rest of your app.
 * @tag pm-theme-settings
 * @fires pm-change - A setting changed (`key`, and `value`, or null for the default; a slider's key is its custom property).
 * @example <pm-theme-settings themes="ocean, forest"></pm-theme-settings>
 */
export class PmThemeSettings extends PmElement<PmThemeSettingsEvents> {
  static override componentName = 'theme-settings';
  static override styles = [...PmElement.styles, toneCss, utilityCss, transitionSheet, buttonCss, fieldCss, inputCss, segmentedCss, selectCss, sliderCss, css`
    :host { display: block; }
    [part='base'] { display: grid; gap: var(--pm-space-4); }
    .pm-segment { position: relative; } .pm-segment input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: inherit; }
    .pm-segmented { inline-size: 100%; } .pm-segment { flex: 1; min-inline-size: auto; justify-content: center; }
    .pm-segment svg { inline-size: var(--pm-icon-sm); block-size: var(--pm-icon-sm); flex: none; }
    .tune-head { display: flex; justify-content: space-between; align-items: baseline; gap: var(--pm-space-2); }
    .tune-head output { font-size: var(--pm-font-size-sm); font-variant-numeric: tabular-nums; }
    .reset { justify-self: start; }
  `];
  static override properties: PropertyDeclarations = { themes: {},
    // Its own accessor below: a controller that holds what is already showing must not draw the settings again.
    controller: { attribute: false, noAccessor: true }, defaultLabels: { attribute: false }, _s: { state: true }, _fixed: { state: true }, _page: { state: true, hasChanged: (a, b) => String(a) !== String(b) } };
  /** Theme names to offer (comma separated), besides the default one. Without it there is no theme choice. */
  declare themes?: string | undefined;
  #controller?: ThemeSettingsController | undefined;
  /** A `ThemeController` to drive instead of the attributes and storage. */
  get controller(): ThemeSettingsController | undefined { return this.#controller; }
  set controller(given: ThemeSettingsController | undefined) {
    const next = given || undefined;
    if (next === this.#controller) return;
    this.#controller = next;
    this.#follow();
  }
  /** What the empty choice of a setting says, where "Theme default" does not say enough (`{ surface: 'Theme default (glass)', motion: 'Follow device' }`). */
  declare defaultLabels?: Partial<Record<Key, string>> | undefined;
  declare _s: State;
  /** The one scheme of the theme in use, or null: it has both. */
  declare _fixed: 'light' | 'dark' | null;
  /** What the app's own theme says of each slider, where the visitor has not moved it. */
  declare _page: (number | undefined)[];
  #off?: (() => void) | undefined;

  constructor() { super(); this._s = {}; this._fixed = null; this._page = []; }

  // Without a controller the page is the record: whatever changes its attributes (a theme switch, the app's own
  // code) shows here too. With one, its theme and presets still say where the sliders stand.
  #mo = new MutationObserver(() => { if (!this.#controller) this.#show(this.#read()); this.#readTheme(); });
  override connectedCallback() {
    super.connectedCallback();
    this.#follow();
    afterTask(this.#theme);
    this.#mo.observe(document.documentElement, { attributes: true, attributeFilter: Object.values(THEME_ATTRS) });
  }
  #theme: Look = () => {
    const controller = this.#controller;
    const fixed = (controller && 'fixedMode' in controller ? controller.fixedMode : fixedMode(document.documentElement)) ?? null;
    const page = THEME_TUNES.map(({ token }) => (this._s.tune?.[token] ? undefined : pageTune(token)));
    return () => { this._fixed = fixed; this._page = page; };
  };
  #readTheme() { this.#theme()?.(); }
  override disconnectedCallback() { super.disconnectedCallback(); this.#off?.(); this.#off = undefined; this.#mo.disconnect(); }
  /**
   * Shows the controller's choices while the element is in the page, else the page's own. Being handed a controller
   * is not a change of its own: the settings are drawn again only when a choice they show is different.
   */
  #follow() {
    this.#off?.();
    this.#off = undefined;
    if (!this.isConnected) return;
    const controller = this.#controller;
    if (!controller) { this.#show(this.#read()); return; }
    this.#off = controller.subscribe((s) => this.#show({ ...s }));
    this.#show({ ...controller.state });
  }
  /** A controller also reports choices that are not shown here (an app's own, the style controls): no redraw for those. */
  #show(next: State) {
    if (sameSettings(this._s, next)) return;
    this._s = next;
    // Before the first draw it is read with what else was put in.
    if (this.hasUpdated) this.#readTheme();
  }

  /** The choices now on the page. */
  #read(): State {
    const root = document.documentElement;
    const { prefs, tune: over } = authored(root);
    const saved = savedTheme();
    const s: State = { mode: MODES.find((m) => m === root.getAttribute('data-mode')) ?? 'system' };
    // What the page was written with is the app's own: the default here.
    for (const key of LISTED) {
      const value = root.getAttribute(THEME_ATTRS[key]);
      s[key] = value !== prefs[THEME_ATTRS[key]] || value === saved[key] ? value : null;
    }
    const tune = THEME_TUNES.flatMap(({ token }) => (token in over ? [[token, root.style.getPropertyValue(token).trim()] as const] : []));
    s.tune = tune.length ? Object.fromEntries(tune) : null;
    return s;
  }

  /**
   * Change one setting; null (or an empty string) goes back to the app's own. For the mode, `'system'` follows the
   * device also where the app has a mode of its own.
   */
  set(key: Key, value: string | null) {
    const v = value || null;
    this.#put(key, v);
    this.emit('pm-change', { key, value: v === 'system' ? null : v });
  }
  #put(key: Key, value: string | null) {
    if (this.controller) {
      // Without a choice the mode is the app's own, which the controller tells.
      if (value || key !== 'mode') this._s = { ...this._s, [key]: value };
      void this.controller.set({ [key]: value });
    } else {
      choose(key, value);
      this.#show(this.#read());
    }
  }

  /**
   * Set a parameter of the sliders (`--pm-radius`, `--pm-density`) to a number in its unit, or null for the theme's
   * own. Saved with the visitor's other tuning.
   */
  tune(token: string, value: number | null) {
    const t = THEME_TUNES.find((x) => x.token === token);
    if (!t) return;
    const css = value === null ? null : `${Math.min(t.max, Math.max(t.min, value))}${t.unit}`;
    const tune = { ...this._s.tune };
    if (css === null) delete tune[t.token]; else tune[t.token] = css;
    const next = Object.keys(tune).length ? tune : null;
    this._s = { ...this._s, tune: next };
    if (this.controller) void this.controller.set({ tune: next });
    else {
      const root = document.documentElement;
      writeTune(root, authored(root).tune, token, css ?? undefined);
      saveTheme((saved) => {
        const was = saved['tune'];
        const all: Record<string, unknown> = was && typeof was === 'object' ? { ...was } : {};
        if (css === null) delete all[token]; else all[token] = css;
        return { ...saved, tune: Object.keys(all).length ? all : null };
      });
    }
    if (css === null) this.#readTheme();
    this.emit('pm-change', { key: token, value: css });
  }

  /** Every setting back to the app's own, and the mode to the app's or the device's. */
  reset() {
    // "System" shows without a choice too: that one goes without a word, unless another mode takes its place.
    const was = this._s.mode;
    this.#put('mode', null);
    if (was !== 'system' || this._s.mode !== was) this.emit('pm-change', { key: 'mode', value: null });
    for (const k of LISTED) if (this._s[k]) this.set(k, null);
    for (const { token } of THEME_TUNES) if (this._s.tune?.[token]) this.tune(token, null);
  }

  override render() {
    const themes = (this.themes ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    const mode: Mode = this._fixed ?? MODES.find((m) => m === this._s.mode) ?? 'system';
    const why = this._fixed && translate(this, this._fixed === 'dark' ? 'This theme is always dark' : 'This theme is always light');
    const word = (v: string) => WORDS[v] ? translate(this, WORDS[v]) : v;
    const select = (key: Key, label: MessageKey, options: readonly string[], none: MessageKey) => html`<div class="pm-field">
      <label class="pm-label" for=${`ts-${key}`}>${translate(this, label)}</label>
      <select id=${`ts-${key}`} class="pm-select" data-size="sm" part=${`select ${key}`} @change=${(e: On<HTMLSelectElement>) => this.set(key, e.currentTarget.value)}>
        <option value="" .selected=${!this._s[key]}>${this.defaultLabels?.[key] ?? translate(this, none)}</option>
        ${options.map((o) => html`<option value=${o} .selected=${this._s[key] === o}>${key === 'theme' ? o.charAt(0).toUpperCase() + o.slice(1) : word(o)}</option>`)}
      </select>
    </div>`;
    return html`<div part="base">
      <div class="pm-field">
        <span class="pm-label" id="ts-mode">${translate(this, 'Colour mode')}</span>
        <div class="pm-segmented" data-size="sm" role="radiogroup" aria-labelledby="ts-mode" aria-description=${why || nothing} title=${why || nothing}>
          ${MODES.map((m) => html`<label class="pm-segment" ?data-checked=${mode === m} ?data-disabled=${!!why}>
            <input type="radio" name="mode" value=${m} ?disabled=${!!why} .checked=${mode === m} @change=${() => this.set('mode', m)} />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[m]}></path></svg>${word(m)}</label>`)}
        </div>
      </div>
      ${themes.length ? select('theme', 'Theme', themes, 'Default') : nothing}
      ${GROUPS.slice(0, 1).map((g) => select(g.key, g.label, THEME_SETTINGS[g.key], 'Theme default'))}
      ${THEME_TUNES.map((t, i) => {
        const id = `ts-${t.token.slice(5)}`;
        // A page that has rewritten its style has no value of its own.
        const own = Number.parseFloat(this._s.tune?.[t.token] ?? '');
        const value = Number.isNaN(own) ? this._page[i] ?? t.default : own;
        return html`<div class="pm-field">
          <div class="tune-head"><label class="pm-label" for=${id}>${translate(this, t.label)}</label><output class="pm-muted" for=${id}>${t.unit === 'px' ? `${value} px` : `${value}×`}</output></div>
          <input id=${id} class="pm-slider" type="range" part=${`slider ${t.token.slice(5)}`} min=${t.min} max=${t.max} step=${t.step} .value=${String(value)}
            style=${`--pm-value: ${(Math.min(1, Math.max(0, (value - t.min) / (t.max - t.min)))) * 100}%`} @input=${(e: On<HTMLInputElement>) => this.tune(t.token, Number(e.currentTarget.value))} />
        </div>`;
      })}
      ${GROUPS.slice(1).map((g) => (g.key === 'textSize'
        ? select(g.key, g.label, THEME_SETTINGS.textSize.filter((t) => t !== 'md'), 'Default')
        : select(g.key, g.label, THEME_SETTINGS[g.key], 'Theme default')))}
      <button type="button" class="pm-button reset" data-variant="ghost" data-tone="neutral" data-size="sm" part="reset" @click=${() => this.reset()}>${translate(this, 'Reset to defaults')}</button>
    </div>`;
  }
}

defineElement('pm-theme-settings', PmThemeSettings);

declare global {
  interface HTMLElementTagNameMap {
    'pm-theme-settings': PmThemeSettings;
  }
}
