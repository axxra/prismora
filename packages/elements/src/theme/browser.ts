/**
 * Browser build for pages without a bundler: `import { ThemeController } from '…/@prismora/elements/dist/theme/browser.js'`.
 * Only the runtime controller and the no-flash script (no colour engine).
 */
export { THEME_TRANSITIONS, ThemeController, noFlashScript, type ModePreference, type ThemeState, type ThemeTransition } from './runtime';
