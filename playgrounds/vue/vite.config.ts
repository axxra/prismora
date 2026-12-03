import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'esnext' },
  plugins: [vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } })],
});
