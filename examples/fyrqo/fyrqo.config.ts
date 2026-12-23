import { staticAdapter } from 'fyrqo/adapters/static'
import { noFlashScript } from '@prismora/elements/theme'
import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  adapter: staticAdapter(),
  // Across both pages, including client navigation and the deferred dialog. 41 → 42: fields keep what was typed before
  // their script arrived, and follow a form's reset, `disabled` and `readonly` (measured: 41.5). 42 → 44: with 0.23.0 of
  // the framework the elements of a layout stay in place from page to page (measured: 43.3). 44 → 46: every state of an
  // element is drawn in one way, also in forced colours and with more contrast (measured: 45.5).
  budgets: { clientJs: 46 },
  css: { split: true, shared: 1 },
  app: {
    lang: 'en',
    navigation: 'client',
    // Applies the saved light/dark and layout choices before first paint.
    head: `<script id="pm-no-flash" data-prismora>${noFlashScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
  },
})
