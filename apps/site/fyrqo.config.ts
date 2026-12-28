import { createHash } from 'node:crypto'
import { staticAdapter } from 'fyrqo/adapters/static'
import { defineConfig } from 'fyrqo/config'
import { securityHeaders } from 'fyrqo/plugins'
import { INLINE_SCRIPTS } from '#lib/head-scripts.ts'

/** CSP hashes of the inline scripts src/hooks.ts writes (Fyrqo adds those of its own). */
const HOOK_SCRIPTS = INLINE_SCRIPTS.map((body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`)

/**
 * The static adapter writes dist/static. Cloudflare Pages and the browser suites use the same files through
 * apps/site/build. Page-specific font links and the no-flash script come from src/hooks.ts.
 */
export default defineConfig({
  adapter: staticAdapter(),
  // Security headers for every response (written to _headers). The CSP allows scripts from the site and the inline
  // ones by their hashes. Only style attributes keep 'unsafe-inline'.
  plugins: [
    securityHeaders({
      // Fyrqo hashes the layout sheet. Dimensions and positions still need style attributes.
      csp: {
        'script-src': ["'self'", ...HOOK_SCRIPTS],
        'style-src': ["'self'"],
        'style-src-attr': ["'unsafe-inline'"],
      },
      hsts: true,
      frameOptions: true,
      crossOriginOpenerPolicy: true,
      permissionsPolicy: true,
    }),
  ],
  // Offline: a service worker keeps the home page and the files it loads at install, then each page and file once
  // used. The manifest and app icons come from @prismora/brand (static/manifest.webmanifest and scripts/assets.ts),
  // which replace the ones Fyrqo would write.
  pwa: { name: 'Prismora' },
  publicDir: 'static',
  portable: false,
  navigation: { mode: 'client', prefetch: 'hover' },
  // Preload the default text face. Other fonts can wait until a page actually uses them.
  fontPreloads: 1,
  // Each page links its own sheet under the same strict style-src policy as the shared sheet.
  css: { split: true },
  inlineCssLimit: 0,
  // 0.17.0 measures ~841 KB Brotli across the complete JS graph, including all examples, on-demand icon
  // groups and controls. Of the 44 KB over 0.16.1 the block editor and what the templates' own controls do take 17,
  // which only their pages load, and the states that every element's own sheet has now take most of the others.
  // Unreleased, 840.8 to 869 KB (1.5 of it with 0.24.0 of the framework): a dialog asks before each close and closes with its page, what a navigation gets later is
  // followed, a screen reader hears what came of a press; fields do for their form what native ones do; the table; charts
  // that measure their labels, an assistant's answer that grows in place, and both editors. Most of it loads with the page
  // that has the element.
  // 0.19.0, 869 to 877 KB: room for shadows in what scrolls, long words that break in every element, and pasted text
  // that keeps its look in both editors.
  // Unreleased, 880 to 882 KB: states that were missing, rings and presses among them (tests/states.test.ts).
  // CSS covers the largest shared + page pair. The linked library and theme stylesheets
  // count separately in browser transfer measurements.
  budgets: { clientJs: 882, css: 11 },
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
