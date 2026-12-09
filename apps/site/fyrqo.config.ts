import { staticAdapter } from '@fyrqo/adapter-static'
import { defineConfig } from 'fyrqo/config'

/**
 * prismora.design: a static site, rendered at build time into apps/site/build (scripts/finish.ts moves it there,
 * where the repository's browser tests serve it from). Head tags every page shares are here; the no-flash script
 * and the font links depend on the page and are written by src/hooks.ts.
 */
export default defineConfig({
  // No noTransform: Cloudflare does not compress a no-transform response. Turn the analytics beacon off in the dashboard.
  adapter: staticAdapter(),
  publicDir: 'static',
  portable: false,
  // Prismora's code is strict TypeScript without exactOptionalPropertyTypes (the packages the site imports too).
  typescript: { require: ['strict'] },
  navigation: { mode: 'client', prefetch: 'hover' },
  // The site shows every Prismora component, each loaded only by the pages that use it: the total is the library's,
  // not one page's. Prismora's stylesheet is linked as it ships and is not counted here.
  budgets: { clientJs: 640, css: 24 },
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
