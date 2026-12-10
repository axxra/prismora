import { createHash } from 'node:crypto'
import { staticAdapter } from '@fyrqo/adapter-static'
import { defineConfig } from 'fyrqo/config'
import { INLINE_SCRIPTS } from '#lib/head-scripts.ts'

/** CSP hashes of the inline scripts src/hooks.ts writes (Fyrqo adds those of its own). */
const HOOK_SCRIPTS = INLINE_SCRIPTS.map((body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`)

/**
 * prismora.design: a static site, rendered at build time into apps/site/build (scripts/finish.ts moves it there,
 * where the repository's browser tests serve it from). Head tags every page shares are here; the no-flash script
 * and the font links depend on the page and are written by src/hooks.ts.
 */
export default defineConfig({
  adapter: staticAdapter(),
  // Security headers for every response (written to _headers). The CSP allows scripts from the site and the inline
  // ones by their hashes; styles keep 'unsafe-inline' (Prismora and the showcase set style attributes).
  security: {
    csp: { 'script-src': ["'self'", ...HOOK_SCRIPTS] },
    hsts: true,
    frameOptions: true,
    crossOriginOpenerPolicy: true,
    permissionsPolicy: true,
  },
  // Offline: a service worker keeps the build files and the pages visited. The manifest and app icons come from
  // @prismora/brand (static/manifest.webmanifest and scripts/assets.ts), which replace the ones Fyrqo would write.
  pwa: { name: 'Prismora' },
  publicDir: 'static',
  portable: false,
  // Prismora's code is strict TypeScript without exactOptionalPropertyTypes (the packages the site imports too).
  typescript: { require: ['strict'] },
  navigation: { mode: 'client', prefetch: 'hover' },
  // The site shows every Prismora component, each loaded only by the pages that use it: the total is the library's,
  // not one page's. Prismora's stylesheet is linked as it ships and is not counted here.
  // +21 (0.7.0, 2026-12-09): pm-scroll-area, pm-filter-bar, pm-bulk-bar, pm-wizard, pm-notification-center, composer
  // mentions and the file upload's crop step.
  // +7 (0.7.0, 2026-12-09): pm-chart's six new types (combo, scatter, radar, funnel, heat map, gauge).
  // +3 (0.8.0, 2026-12-10): the app shell's workspace switcher and command palette, and the native phone layouts of
  // the checkout, onboarding and pricing templates.
  // +32 (0.8.0, 2026-12-10): fourteen templates (store, content, phone-first, usage), whose markup and behaviour the
  // template preview page carries (measured 699.8 KB).
  // +23 (0.8.0, 2026-12-10): the eleven application templates of 0.8 (their markup, data and behaviour modules) and
  // the scheduler's month view; 690.0 KB with them.
  // +2 (0.8.0, 2026-12-10): seven more pages in the app shell's navigation and three in its palette (in the markup of
  // every application template), and the shell's behaviour started by the 0.8 templates; 725.2 KB with them.
  // +3 (0.9.0, 2026-12-10): pm-zoom, which pm-image's large view and the component page load; 728.1 KB with it.
  budgets: { clientJs: 730, css: 24 },
  app: {
    lang: 'en',
    head: [
      '<meta name="color-scheme" content="light dark">',
      '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
      '<link rel="manifest" href="/manifest.webmanifest">',
      '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
      // The page colour of the site's default surface (SITE_SURFACE in lib/themes.ts); the chrome keeps it in step after that.
      '<meta name="theme-color" content="#e7e7ef" media="(prefers-color-scheme: light)">',
      '<meta name="theme-color" content="#202027" media="(prefers-color-scheme: dark)">',
    ].join(''),
  },
})
