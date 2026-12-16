import type { Tune } from './theme/params';

/**
 * The choices of `pm-theme-settings`, kept here so the elements need no theme package. A unit test checks they are
 * the ones @prismora/elements/theme and @prismora/elements/tokens define (surfaces, corners, density, motion, transitions).
 */
export const THEME_SETTINGS = {
  surface: ['flat', 'outline', 'gradient', 'glass', 'neumorphic'],
  /** @deprecated Since 0.10, removed in 1.0: corners are a number (`THEME_TUNES`); these names are read as numbers. */
  radius: ['none', 'sharp', 'rounded', 'soft', 'pill'],
  /** @deprecated Since 0.10, removed in 1.0: density is a number (`THEME_TUNES`). */
  density: ['compact', 'comfortable', 'spacious'],
  textSize: ['sm', 'md', 'lg', 'xl'],
  motion: ['full', 'reduced', 'none'],
  transition: ['fade', 'circle', 'wipe', 'prism', 'blur', 'none'],
} as const;

export type ThemeSettingKey = keyof typeof THEME_SETTINGS;

/**
 * The parameters `pm-theme-settings` offers as sliders: any value in the range, saved as the visitor's tuning (`tune`
 * of `ThemeController`). A unit test checks each is the style control of the same custom property (range, step, default).
 */
export const THEME_TUNES = [
  { token: '--pm-radius', label: 'Corners', min: 0, max: 40, step: 1, unit: 'px', default: 8 },
  { token: '--pm-density', label: 'Density', min: 0.6, max: 1.6, step: 0.01, unit: '', default: 1 },
] as const;

/** The root attribute of each setting, read before first paint by the no-flash script (`noFlashScript`). */
export const SETTING_ATTRS: Record<ThemeSettingKey | 'theme', string> = {
  theme: 'data-theme', surface: 'data-surface', radius: 'data-radius', density: 'data-density',
  textSize: 'data-text-size', motion: 'data-motion', transition: 'data-theme-transition',
};

/** Where the choices are kept: the same entry the no-flash script and `ThemeController` read. */
export const THEME_STORAGE_KEY = 'pm-theme';

/** The colour modes a visitor can choose, in the order the switches show them; `system` follows the device. */
export const MODES = ['light', 'dark', 'system'] as const;
export type ModePreference = (typeof MODES)[number];

/** The saved choices as an object: empty when nothing (or something that is not an object) is saved. Throws where storage is blocked. */
export function savedTheme(): Record<string, unknown> {
  const raw: unknown = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? '{}');
  return typeof raw === 'object' && raw ? { ...raw } : {};
}

/** Change the saved choices: `change` gets what is saved and returns what to save. Where storage is blocked it only applies for this visit. */
export function saveTheme(change: (saved: Record<string, unknown>) => Record<string, unknown>): void {
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(change(savedTheme()))); } catch { /* storage blocked or full */ }
}

/** What `pm-theme-settings` shows: the mode, the theme and one choice per setting (null or absent: the default). */
export type ThemeSettingsState = Partial<Record<ThemeSettingKey | 'theme' | 'mode', string | null>> & { tune?: Tune | null | undefined };

/**
 * Whether two states draw the same settings: no mode is the system's, and an absent, null or empty choice is the
 * default. Anything else a state carries (a controller also holds the font, the phone layout, the other style
 * controls) is not shown, so it does not count.
 */
export function sameSettings(a: ThemeSettingsState, b: ThemeSettingsState): boolean {
  if ((a.mode || 'system') !== (b.mode || 'system')) return false;
  const keys: (ThemeSettingKey | 'theme')[] = ['theme', 'surface', 'radius', 'density', 'textSize', 'motion', 'transition'];
  return keys.every((k) => (a[k] || null) === (b[k] || null)) && THEME_TUNES.every(({ token }) => (a.tune?.[token] || null) === (b.tune?.[token] || null));
}
