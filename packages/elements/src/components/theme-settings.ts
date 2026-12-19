import { msg as translate, type MessageKey } from '../messages';
import toneCss from '../styles/tone';
import utilityCss from '../styles/utilities';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { MODES, type ModePreference, SETTING_ATTRS, THEME_SETTINGS, THEME_TUNES, saveTheme, sameSettings, type ThemeSettingKey, type ThemeSettingsState } from '../theme-options';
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
/** A `ThemeController` from @prismora/elements/theme, or anything with the same three members. */
export interface ThemeSettingsController { state: State; set(patch: State): unknown; subscribe(fn: (s: State) => void): () => void }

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
 * It has a Reset button. Put it in a drawer or on a settings page.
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
    .pm-segment { position: relative; } .pm-segment input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .pm-segment:has(:focus-visible) { outline: var(--pm-ring); outline-offset: var(--pm-ring-offset); }
    .pm-segmented { inline-size: 100%; } .pm-segment { flex: 1; justify-content: center; }
    .pm-segment svg { inline-size: var(--pm-icon-sm); block-size: var(--pm-icon-sm); flex: none; }
    .tune-head { display: flex; justify-content: space-between; align-items: baseline; gap: var(--pm-space-2); }
    .tune-head output { font-size: var(--pm-font-size-sm); font-variant-numeric: tabular-nums; }
    .reset { justify-self: start; }
  `];
  static override properties: PropertyDeclarations = { themes: {},
    // Its own accessor below: a controller that holds what is already showing must not draw the settings again.
    controller: { attribute: false, noAccessor: true }, defaultLabels: { attribute: false }, _s: { state: true } };
  /** Theme names to offer (comma separated), besides the default one. Without it there is no theme choice. */
  declare themes?: string | undefined;
  #controller?: ThemeSettingsController | undefined;
  /** A `ThemeController` to drive instead of the attributes and storage. */
  get controller(): ThemeSettingsController | undefined { return this.#controller; }
  set controller(next: ThemeSettingsController | undefined) {
    if (next === this.#controller) return;
    this.#controller = next;
    this.#follow();
  }
  /** What the empty choice of a setting says, where "Theme default" does not say enough (`{ surface: 'Theme default (glass)', motion: 'Follow device' }`). */
  declare defaultLabels?: Partial<Record<Key, string>> | undefined;
  declare _s: State;
  #off?: (() => void) | undefined;

  constructor() { super(); this._s = {}; }

  // Without a controller the page is the record: whatever changes its attributes (a theme switch, the app's own
  // code) shows here too.
  #mo = new MutationObserver(() => { if (!this.#controller) this.#show(this.#read()); });
  override connectedCallback() {
    super.connectedCallback();
    this.#follow();
    this.#mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', ...Object.values(SETTING_ATTRS)] });
  }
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
  #show(next: State) { if (!sameSettings(this._s, next)) this._s = next; }

  /** The choices now on the page. */
  #read(): State {
    const root = document.documentElement;
    const s: State = { mode: root.dataset['mode'] === 'light' || root.dataset['mode'] === 'dark' ? root.dataset['mode'] : 'system' };
    for (const [k, attr] of Object.entries(SETTING_ATTRS)) s[k as Key] = root.getAttribute(attr);
    const tune: Record<string, string> = {};
    for (const { token } of THEME_TUNES) { const v = root.style.getPropertyValue(token).trim(); if (v) tune[token] = v; }
    s.tune = Object.keys(tune).length ? tune : null;
    return s;
  }

  /** Change one setting; null (or an empty string) goes back to the theme's own. */
  set(key: Key, value: string | null) {
    const v = value || null;
    this._s = { ...this._s, [key]: v };
    if (this.controller) void this.controller.set({ [key]: key === 'mode' ? (v ?? 'system') : v });
    else {
      const root = document.documentElement;
      if (key === 'mode') { if (v === 'light' || v === 'dark') root.dataset['mode'] = v; else delete root.dataset['mode']; }
      else if (v) root.setAttribute(SETTING_ATTRS[key], v); else root.removeAttribute(SETTING_ATTRS[key]);
      saveTheme((saved) => ({ ...saved, [key]: key === 'mode' ? (v ?? 'system') : v }));
    }
    this.emit('pm-change', { key, value: v });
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
      if (css === null) root.style.removeProperty(token); else root.style.setProperty(token, css);
      saveTheme((saved) => {
        const was = saved['tune'];
        const all: Record<string, unknown> = was && typeof was === 'object' ? { ...was } : {};
        if (css === null) delete all[token]; else all[token] = css;
        return { ...saved, tune: all };
      });
    }
    this.emit('pm-change', { key: token, value: css });
  }

  /** Every setting back to the theme's own, and the mode to the system's. */
  reset() {
    for (const k of ['mode', 'theme', 'radius', 'density', ...GROUPS.map((g) => g.key)] as Key[]) if (this._s[k] && !(k === 'mode' && this._s[k] === 'system')) this.set(k, null);
    for (const { token } of THEME_TUNES) if (this._s.tune?.[token]) this.tune(token, null);
  }

  override render() {
    const themes = (this.themes ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    const mode: Mode = MODES.find((m) => m === this._s.mode) ?? 'system';
    const word = (v: string) => WORDS[v] ? translate(this, WORDS[v]) : v;
    const select = (key: Key, label: MessageKey, options: readonly string[], none: MessageKey) => html`<div class="pm-field">
      <label class="pm-label" for=${`ts-${key}`}>${translate(this, label)}</label>
      <select id=${`ts-${key}`} class="pm-select" data-size="sm" part=${`select ${key}`} @change=${(e: Event) => this.set(key, (e.target as HTMLSelectElement).value)}>
        <option value="" ?selected=${!this._s[key]}>${this.defaultLabels?.[key] ?? translate(this, none)}</option>
        ${options.map((o) => html`<option value=${o} ?selected=${this._s[key] === o}>${key === 'theme' ? o[0]!.toUpperCase() + o.slice(1) : word(o)}</option>`)}
      </select>
    </div>`;
    return html`<div part="base">
      <div class="pm-field">
        <span class="pm-label" id="ts-mode">${translate(this, 'Colour mode')}</span>
        <div class="pm-segmented" data-size="sm" role="radiogroup" aria-labelledby="ts-mode">
          ${MODES.map((m) => html`<label class="pm-segment" ?data-checked=${mode === m}>
            <input type="radio" name="mode" value=${m} .checked=${mode === m} @change=${() => this.set('mode', m === 'system' ? null : m)} />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[m]}></path></svg>${word(m)}</label>`)}
        </div>
      </div>
      ${themes.length ? select('theme', 'Theme', themes, 'Default') : nothing}
      ${GROUPS.slice(0, 1).map((g) => select(g.key, g.label, THEME_SETTINGS[g.key], 'Theme default'))}
      ${THEME_TUNES.map((t) => {
        const id = `ts-${t.token.slice(5)}`;
        const raw = this._s.tune?.[t.token];
        const value = raw === undefined ? t.default : Number.parseFloat(raw);
        return html`<div class="pm-field">
          <div class="tune-head"><label class="pm-label" for=${id}>${translate(this, t.label)}</label><output class="pm-muted" for=${id}>${t.unit === 'px' ? `${value} px` : `${value}×`}</output></div>
          <input id=${id} class="pm-slider" type="range" part=${`slider ${t.token.slice(5)}`} min=${t.min} max=${t.max} step=${t.step} .value=${String(value)}
            style=${`--pm-value: ${((value - t.min) / (t.max - t.min)) * 100}%`} @input=${(e: Event) => this.tune(t.token, Number((e.target as HTMLInputElement).value))} />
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
