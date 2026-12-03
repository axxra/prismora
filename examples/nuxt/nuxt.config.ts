import { noFlashScript } from '@prismora/theme';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  // 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
  css: ['@prismora/css/foundation.css', '@prismora/fonts/pairing-inter.css', '~/assets/css/prismora.theme.css'],
  // 2. <pm-*> are custom elements, not Vue components.
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },
  app: {
    head: {
      title: 'Prismora × Nuxt',
      // mobile: native phone patterns (bottom sheets, swipe actions, tab bar); remove for a responsive web layout.
      htmlAttrs: { lang: 'en', mobile: '' },
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
      // 3. Applies the saved light/dark and layout choices before first paint.
      script: [{ innerHTML: noFlashScript, tagPosition: 'head' }],
    },
  },
});
