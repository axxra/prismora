import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: { target: 'esnext' },
  // <pm-*> are custom elements, not Vue components: without this, Vue warns "Failed to resolve component".
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } })],
});
