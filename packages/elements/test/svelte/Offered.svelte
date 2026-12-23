<!-- The choices a control gets in its tag (`<option>`s, radios), for Forms.svelte. -->
<script lang="ts">
  import type { Control } from '../forms/controls';

  let { of }: { of: Control } = $props();
</script>

{#each of.choices?.values ?? [] as value (value)}<svelte:element this={of.choices?.tag} {...{ value }}>{value}</svelte:element>{/each}
