import { createHash } from 'node:crypto'
import { staticAdapter } from 'fyrqo/adapters/static'
import { defineConfig } from 'fyrqo/config'
import { securityHeaders } from 'fyrqo/plugins'
import { INLINE_SCRIPTS } from '#lib/head-scripts.ts'

/** CSP hashes of the inline scripts src/hooks.ts writes (Fyrqo adds those of its own). */
const HOOK_SCRIPTS = INLINE_SCRIPTS.map((body) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`)

/**
 * www.prismora.design: a static site, rendered at build time into apps/site/build (scripts/finish.ts moves it there,
 * where the repository's browser tests serve it from). Head tags every page shares are here; the no-flash script
 * and the font links depend on the page and are written by src/hooks.ts.
 */
export default defineConfig({
  adapter: staticAdapter(),
  // Security headers for every response (written to _headers). The CSP allows scripts from the site and the inline
  // ones by their hashes. Only style attributes keep 'unsafe-inline'.
  plugins: [
    securityHeaders({
      // finish.ts hashes the framework's small inline layout sheet. Element dimensions and
      // positions still need style attributes, independently of which stylesheets can load.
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
  // The site shows every Prismora component, each loaded only by the pages that use it: the total is the library's,
  // not one page's. Prismora's stylesheet is linked as it ships and is not counted here.
  // clientJs counts every file the build emits. 2026-12-10: 640 → 920 for the icons on demand: 1,111 modules of a few
  // hundred bytes each, compressed one by one, of which a page loads only the icons it shows (before, every page with a
  // component loaded the whole set, ~240 KB). Per-page budgets in Fyrqo (RFC 0009) will measure what a page loads.
  // 920 → 933 (0.8.0, 2026-12-11): pm-scroll-area, pm-filter-bar, pm-bulk-bar, pm-wizard, pm-notification-center and
  // pm-zoom with their pages, the composer's mentions, the file upload's crop step and pm-chart's six new types
  // (combo, scatter, radar, funnel, heat map, gauge). Measured: 897.75 KB on 0.7.1 (CI), 930.4 KB with them (+32.7).
  // 933 → 991 (0.9.0, 2026-12-11): 25 more templates (58 now), whose markup, data and behaviour the template preview
  // page carries in one file (71.4 → 127.0 KB, +55.6), with the app shell's workspace switcher and command palette
  // started by every application template; the rest (+2.1) is the templates' own pages, the scheduler's month view
  // and the Brand page. Measured: 930.39 KB on 0.8.0, 988.17 KB with them (+57.8).
  // 991 → 992 (2026-12-12): the fixes of the 2026-12-11 audit in the components every page loads (forms and their
  // controls, theme, menu, id look-ups, server data) and the sign-in template's hand-over step. Measured: 990.60 KB
  // with the fixes (988.17 before), then 990.75, 991.00 and 990.79 KB in three builds with the template: two builds of
  // the same sources differ by about 0.2 KB, which is what went over 991.
  // 992 → 996 (2026-12-12): the docs navigation fixes of the same audit (D2 to D6) and the docs menu built once. The
  // changelog keeps the reader's place and waits for an overlay's history entry, the menus keep their rows (`<For>`,
  // which the site did not use before), and the release list moved from two islands' props into the page. Measured
  // on Fyrqo 0.9.0: 991.83 KB before (990.83 on Fyrqo 0.8.0: the router's own fixes are +1.0), 991.45 without the
  // `style` workaround 0.9.0 makes unnecessary, and 995.54 and 995.29 KB in two builds with the fixes (+4.1 at most).
  // 996 → 999 (2026-12-12): the fixes of the GPT audit's B findings in the elements the site bundles (form reset and
  // defaults, option and list reconciling, number steps, date validity, wall-clock scheduling, table selection and
  // export, shared theme controllers, a dialog shown while closing), the docs menu bringing its current row back after
  // a search (B1) and the generator's link written only after a change. Measured: 995.01 KB before, then 997.04 to
  // 997.91 KB in five builds with the fixes (+2.9 at most).
  // 999 → 1001 (2026-12-12): Dependabot's dev tools (lucide-static 1.90.0 redraws two icons) measured 999.09 and
  // 999.19 KB in CI's builds of #54, and builds of one tree differ by up to 0.9 KB (above), so 999 left no margin.
  // 1001 → 1005 (2026-12-13): 1004.12 KB measured (+5.0): rich pm-command items (icons, images, badges, meta, custom
  // rows) +1.3 KB, pm-tabs align +0.2 KB, the frameworks page's router table for the page progress bar +0.6 KB, and
  // pm-code-block variants, their switch and Shiki's two themes the rest, net of the code block's styles moving to a
  // sheet of their own (−0.7 KB).
  // 1005 → 1011 (2026-12-13): 1009.32 and 1009.57 KB measured (+5.5 at most over 1004.12): corners, space, type, icons and motion as
  // parameters (the style controls that describe them and the tokens derived from them), the tuning panel
  // in Display settings (sliders for every parameter, colours from any seed, export as CSS and theme config) and
  // the sliders of pm-theme-settings and of the preview toolbar that replace their lists of presets.
  // 1011 → 1015 (2026-12-13): 1013.27 KB measured (+3.7 over 1009.57): the motion vocabulary every element's styles
  // share (state, press, enter, indicator, expand), the sliding indicator of tabs and segmented controls, reorders
  // that glide (kanban, sortable), the copy button's drawn tick and the motion strip of the tuning panel.
  // 1015 → 1025 (2026-12-13): 1021.56 KB measured (+8.3 over 1013.27): transitions chosen per element (the lifecycle
  // every element that opens and closes shares: its four events, the close that waits for the exit, an open that
  // turns a close back), the transition properties in the styles of every overlay and region, the Transitions page
  // with every choice live on every element, and the choice in the tuning panel.
  // 1025 → 1028 (2026-12-13): 1024.74 KB measured (+3.2 over 1021.56): Display settings as one panel (the choices
  // that are a list, then every parameter as a slider with its value and its reset, the page scale and Follow the
  // device beside the sliders they belong to, one Reset and one Export), the transition sheet carried by each element
  // that opens and closes, and the transition follow-ups (page changes in a row, the region of an accordion item).
  // 1028 → 1038 (2026-12-14): 1036.08 KB measured (+11.3 over 1024.74): two elements, pm-toc (the section being read
  // marked as the page scrolls, its indicator, the disclosure on a narrow screen) and pm-nav-filter (a field that
  // narrows a navigation's links, its count, its keys and its marks), with their demos, and the combobox's link options.
  // 1038 → 1040 (2026-12-15): 1037.36 KB measured here, 1038.10 to 1038.31 on CI (its Bun, packageManager's): controls
  // inside pm-tree items and its label slot, one context menu for many items, the code block's bar, splitter collapse
  // and flush, combobox link groups and the demos of each.
  // 1040 → 1044 (2026-12-15): 1041.02 KB measured here (+3.7 over 1037.36): theme defaults reflected to data-<prop>
  // on every element (PmElement.themed), the input modality that keys the ring of a script's focus, followNavigation
  // (the page change and busy bar after a router's own events), and the touch, ring-room and current-mark styles
  // every element's sheet carries.
  // 1044 → 1046 (2026-12-16): 1043.07 KB measured here, 1044.14 on CI: the theming page's table of every setting (from
  // the typed list), pm-carousel following --pm-carousel-per-view, and parts reading an app's settings before their own.
  // 1046 → 1047 (2026-12-16): 1043.99 KB measured here (+0.92), about 1045.1 on CI: pm-scroll-area's arrows and
  // `when` (a row that swipes).
  budgets: { clientJs: 1047, css: 24 },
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
