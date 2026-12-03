/**
 * Browser build for pages without a bundler: `import { ThemeController } from '…/@prismora/theme/dist/browser.js'`.
 * Only the runtime controller and the no-flash script (no colour engine).
 */
export { ThemeController, noFlashScript, type ModePreference, type ThemeState } from './runtime';
