// Icons used by name (icon-start="moon") are registered once, in the browser; import only the ones you use.
import { registerIcons } from '@prismora/elements/icon';
import { moon, sun } from '@prismora/icons';

export default defineNuxtPlugin(() => {
  registerIcons([moon, sun]);
});
