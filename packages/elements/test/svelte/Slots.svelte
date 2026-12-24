<!-- Every named slot of every element with something in it: see slots.ts. -->
<script lang="ts">
  import * as wrappers from '../../src/svelte';
  import { componentName } from '../../src/utils/names';

  let { slots }: { slots: { tag: string; slot: string; prop: string }[] } = $props();
  const drawing = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="300" height="400"/%3E';
</script>

{#snippet picture()}<img src={drawing} alt="" width="300" height="400" />{/snippet}
{#snippet field()}<pm-input aria-label="Find"></pm-input>{/snippet}
{#snippet action()}<button type="button" data-reveal>Go</button>{/snippet}
{#each slots as { tag, slot, prop } (`${tag} ${slot}`)}
  {@const Any = Reflect.get(wrappers, componentName(tag))}
  {#each Object.entries({ picture, field, action }) as [name, content] (name)}
    <div data-slot="{tag} {slot}, {name}"><Any {...{ [prop]: content }} /></div>
  {/each}
{/each}
