// 1. Styles, once, before any component: tokens + base (foundation), the fonts of the pairing, then your theme.
import '@prismora/elements/css/foundation.css';
import '@prismora/fonts/pairing-inter.css';
import './prismora.theme.css';

// Icons used by name (iconStart="moon") are registered once; import only the ones you use.
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './app.css';

registerIcons([moon, sun]);
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
