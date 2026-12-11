import { noFlashScript } from '@prismora/elements/theme';

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  // 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
  css: ['@prismora/elements/css/foundation.css', '@prismora/fonts/pairing-inter.css', '~/assets/css/prismora.theme.css'],
  // 2. <pm-*> are custom elements, not Vue components.
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },
  hooks: {
    // Nuxt 4.7 still writes Vite's old `css.devSourcemap`, which Vite 8 warns about: carry it to `dev.sourcemap.css`.
    'vite:extendConfig': (config) => {
      const css = config.css as { devSourcemap?: boolean } | undefined;
      if (css?.devSourcemap === undefined) return;
      Object.assign(config, { dev: { ...(config as { dev?: object }).dev, sourcemap: { css: css.devSourcemap } } });
      delete css.devSourcemap;
    },
  },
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
