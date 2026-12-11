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
