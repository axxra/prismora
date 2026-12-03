// 2. Register the elements this app uses (one import each); `import '@prismora/elements/define'` registers all.
import '@prismora/elements/badge';
import '@prismora/elements/button';
import '@prismora/elements/card';
import '@prismora/elements/input';
import '@prismora/elements/switch';
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';
import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';

// Icons used by name (icon-start="moon") are registered once; import only the ones you use.
registerIcons([moon, sun]);

bootstrapApplication(App).catch((err: unknown) => console.error(err));
