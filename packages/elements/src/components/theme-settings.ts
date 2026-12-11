import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { SETTING_ATTRS, THEME_SETTINGS, THEME_STORAGE_KEY, type ThemeSettingKey } from '../theme-options';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import segmentedCss from '../styles/segmented';
import selectCss from '../styles/select';

type Mode = 'light' | 'dark' | 'system';
type Key = ThemeSettingKey | 'theme' | 'mode';
type State = Partial<Record<Key, string | null>>;
/** A `ThemeController` from @prismora/elements/theme, or anything with the same three members. */
export interface ThemeSettingsController { state: State; set(patch: State): unknown; subscribe(fn: (s: State) => void): () => void }

export interface PmThemeSettingsEvents { 'pm-change': { key: Key; value: string | null } }

const WORDS: Record<string, string> = { sm: 'Small', md: 'Default', lg: 'Large', xl: 'Extra large' };
const word = (v: string) => WORDS[v] ?? v[0]!.toUpperCase() + v.slice(1);
const GROUPS: { key: ThemeSettingKey; label: string }[] = [
  { key: 'surface', label: 'Surface' },
  { key: 'radius', label: 'Corners' },
  { key: 'density', label: 'Density' },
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
 * Display settings for the people using your app: colour mode, theme, surface, corners, density, text size, motion
 * and theme transition.
 *
 * It has a Reset button. Put it in a drawer or on a settings page.
 *
 * On its own it sets the attributes on `<html>` and saves the choices where the no-flash script and
 * `ThemeController` read them, so they apply before the first paint on the next visit. Give it a `controller`
 * (a `ThemeController`) to drive that instead, with its view transitions, in sync with the rest of your app.
 * @tag pm-theme-settings
 * @fires pm-change - A setting changed (`key`, and `value`, or null for the default).
 * @example <pm-theme-settings themes="ocean, forest"></pm-theme-settings>
 */
export class PmThemeSettings extends PmElement<PmThemeSettingsEvents> {
  static override componentName = 'theme-settings';
  static override styles = [...PmElement.styles, buttonCss, fieldCss, inputCss, segmentedCss, selectCss, css`
    :host { display: block; } :host([hidden]) { display: none; }
    [part='base'] { display: grid; gap: var(--pm-space-4); }
    .pm-segment { position: relative; } .pm-segment input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    .pm-segment:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
    .pm-segmented { inline-size: 100%; } .pm-segment { flex: 1; justify-content: center; }
    .pm-segment svg { inline-size: 1.1em; block-size: 1.1em; flex: none; }
    .reset { justify-self: start; }
  `];
  static override properties: PropertyDeclarations = { themes: {}, controller: { attribute: false }, defaultLabels: { attribute: false }, _s: { state: true } };
  /** Theme names to offer (comma separated), besides the default one. Without it there is no theme choice. */
  declare themes?: string;
  /** A `ThemeController` to drive instead of the attributes and storage. */
  declare controller?: ThemeSettingsController;
  /** What the empty choice of a setting says, where "Theme default" does not say enough (`{ surface: 'Theme default (glass)', motion: 'Follow device' }`). */
  declare defaultLabels?: Partial<Record<Key, string>>;
  declare _s: State;
  #off?: () => void;

  constructor() { super(); this._s = {}; }

  // Without a controller the page is the record: whatever changes its attributes (a theme switch, the app's own
  // code) shows here too.
  #mo = new MutationObserver(() => { if (!this.controller) this._s = this.#read(); });
  override connectedCallback() {
    super.connectedCallback();
    if (!this.controller) this._s = this.#read();
    this.#mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', ...Object.values(SETTING_ATTRS)] });
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#off?.(); this.#off = undefined; this.#mo.disconnect(); }
  protected override willUpdate(changed: Map<PropertyKey, unknown>) {
    super.willUpdate(changed as never);
    if (changed.has('controller')) {
      this.#off?.();
      this.#off = this.controller?.subscribe((s) => { this._s = { ...s }; });
      this._s = this.controller ? { ...this.controller.state } : this.#read();
    }
  }

  /** The choices now on the page. */
  #read(): State {
    const root = document.documentElement;
    const s: State = { mode: root.dataset.mode === 'light' || root.dataset.mode === 'dark' ? root.dataset.mode : 'system' };
    for (const [k, attr] of Object.entries(SETTING_ATTRS)) s[k as Key] = root.getAttribute(attr);
    return s;
  }

  /** Change one setting; null (or an empty string) goes back to the theme's own. */
  set(key: Key, value: string | null) {
    const v = value || null;
    this._s = { ...this._s, [key]: v };
    if (this.controller) void this.controller.set({ [key]: key === 'mode' ? (v ?? 'system') : v });
    else {
      const root = document.documentElement;
      if (key === 'mode') { if (v === 'light' || v === 'dark') root.dataset.mode = v; else delete root.dataset.mode; }
      else if (v) root.setAttribute(SETTING_ATTRS[key], v); else root.removeAttribute(SETTING_ATTRS[key]);
      try {
        const saved = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? '{}') as Record<string, unknown>;
        localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify({ ...saved, [key]: key === 'mode' ? (v ?? 'system') : v }));
      } catch { /* storage blocked: applies for this visit */ }
    }
    this.emit('pm-change', { key, value: v });
  }

  /** Every setting back to the theme's own, and the mode to the system's. */
  reset() {
    for (const k of ['mode', 'theme', ...GROUPS.map((g) => g.key)] as Key[]) if (this._s[k] && !(k === 'mode' && this._s[k] === 'system')) this.set(k, null);
  }

  override render() {
    const themes = (this.themes ?? '').split(',').map((t) => t.trim()).filter(Boolean);
    const mode = (this._s.mode ?? 'system') as Mode;
    const select = (key: Key, label: string, options: readonly string[], none: string) => html`<div class="pm-field">
      <label class="pm-label" for=${`ts-${key}`}>${label}</label>
      <select id=${`ts-${key}`} class="pm-select" data-size="sm" part=${`select ${key}`} @change=${(e: Event) => this.set(key, (e.target as HTMLSelectElement).value)}>
        <option value="" ?selected=${!this._s[key]}>${this.defaultLabels?.[key] ?? none}</option>
        ${options.map((o) => html`<option value=${o} ?selected=${this._s[key] === o}>${word(o)}</option>`)}
      </select>
    </div>`;
    return html`<div part="base">
      <div class="pm-field">
        <span class="pm-label" id="ts-mode">Colour mode</span>
        <div class="pm-segmented" data-size="sm" role="radiogroup" aria-labelledby="ts-mode">
          ${(['light', 'dark', 'system'] as Mode[]).map((m) => html`<label class="pm-segment" ?data-checked=${mode === m}>
            <input type="radio" name="mode" value=${m} .checked=${mode === m} @change=${() => this.set('mode', m === 'system' ? null : m)} />
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${ICONS[m]}></path></svg>${word(m)}</label>`)}
        </div>
      </div>
      ${themes.length ? select('theme', 'Theme', themes, 'Default') : nothing}
      ${GROUPS.map((g) => (g.key === 'textSize'
        ? select(g.key, g.label, THEME_SETTINGS.textSize.filter((t) => t !== 'md'), 'Default')
        : select(g.key, g.label, THEME_SETTINGS[g.key], 'Theme default')))}
      <button type="button" class="pm-button reset" data-variant="ghost" data-tone="neutral" data-size="sm" part="reset" @click=${() => this.reset()}>Reset to defaults</button>
    </div>`;
  }
}

defineElement('pm-theme-settings', PmThemeSettings);

declare global {
  interface HTMLElementTagNameMap {
    'pm-theme-settings': PmThemeSettings;
  }
}
