// 1. Styles, once: tokens + base (foundation), the fonts of the pairing, then your generated theme.
import '@prismora/elements/css/foundation.css';
import '@prismora/fonts/pairing-inter.css';
import './prismora.theme.css';

// 2. Icons used by name (icon-start="moon") are registered once; import only the ones you use.
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';
import { createApp } from 'vue';
import App from './App.vue';

registerIcons([moon, sun]);
createApp(App).mount('#app');
