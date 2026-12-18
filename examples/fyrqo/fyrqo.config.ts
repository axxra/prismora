import { staticAdapter } from 'fyrqo/adapters/static'
import { noFlashScript } from '@prismora/elements/theme'
import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  adapter: staticAdapter(),
  // Across both pages, including client navigation and the deferred dialog.
  budgets: { clientJs: 41 },
  css: { split: true, shared: 1 },
  app: {
    lang: 'en',
    navigation: 'client',
    // Applies the saved light/dark and layout choices before first paint.
    head: `<script id="pm-no-flash" data-prismora>${noFlashScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
  },
})
