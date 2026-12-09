import { staticAdapter } from '@fyrqo/adapter-static'
import { noFlashScript } from '@prismora/theme'
import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  adapter: staticAdapter(),
  app: {
    lang: 'en',
    // Applies the saved light/dark and layout choices before first paint.
    head: `<script id="pm-no-flash" data-prismora>${noFlashScript}</script><link rel="icon" type="image/svg+xml" href="/favicon.svg">`,
  },
})
