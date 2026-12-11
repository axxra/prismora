<script lang="ts">
  // 1. Styles, once for the whole app: tokens + base (foundation), the fonts of the pairing, then your theme.
  import '@prismora/elements/css/foundation.css';
  import '@prismora/fonts/pairing-inter.css';
  import '../prismora.theme.css';
  // 2. Icons used by name (iconStart="moon") are registered once; import only the ones you use.
  import { registerIcons } from '@prismora/elements/icon';
  import { moon, sun } from '@prismora/icons';

  let { children } = $props();
  registerIcons([moon, sun]);
</script>

{@render children()}
