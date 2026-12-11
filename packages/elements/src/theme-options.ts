/**
 * The choices of `pm-theme-settings`, kept here so the elements need no theme package. A unit test checks they are
 * the ones @prismora/elements/theme and @prismora/elements/tokens define (surfaces, corners, density, motion, transitions).
 */
export const THEME_SETTINGS = {
  surface: ['flat', 'outline', 'gradient', 'glass', 'neumorphic'],
  radius: ['none', 'sharp', 'rounded', 'soft', 'pill'],
  density: ['compact', 'comfortable', 'spacious'],
  textSize: ['sm', 'md', 'lg', 'xl'],
  motion: ['full', 'reduced', 'none'],
  transition: ['fade', 'circle', 'wipe', 'prism', 'blur', 'none'],
} as const;

export type ThemeSettingKey = keyof typeof THEME_SETTINGS;

/** The root attribute of each setting, read before first paint by the no-flash script (`noFlashScript`). */
export const SETTING_ATTRS: Record<ThemeSettingKey | 'theme', string> = {
  theme: 'data-theme', surface: 'data-surface', radius: 'data-radius', density: 'data-density',
  textSize: 'data-text-size', motion: 'data-motion', transition: 'data-theme-transition',
};

/** Where the choices are kept: the same entry the no-flash script and `ThemeController` read. */
export const THEME_STORAGE_KEY = 'pm-theme';

/** What `pm-theme-settings` shows: the mode, the theme and one choice per setting (null or absent: the default). */
export type ThemeSettingsState = Partial<Record<ThemeSettingKey | 'theme' | 'mode', string | null>>;

/**
 * Whether two states draw the same settings: no mode is the system's, and an absent, null or empty choice is the
 * default. Anything else a state carries (a controller also holds the font, the phone layout, the style controls) is
 * not shown, so it does not count.
 */
export function sameSettings(a: ThemeSettingsState, b: ThemeSettingsState): boolean {
  if ((a.mode || 'system') !== (b.mode || 'system')) return false;
  const keys: (ThemeSettingKey | 'theme')[] = ['theme', 'surface', 'radius', 'density', 'textSize', 'motion', 'transition'];
  return keys.every((k) => (a[k] || null) === (b[k] || null));
}
