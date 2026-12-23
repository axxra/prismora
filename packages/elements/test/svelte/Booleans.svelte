<!-- Every element once for each boolean prop it has: rendered to HTML by tests/wrappers.test.ts, and in its form page. -->
<script lang="ts">
  import * as wrappers from '../../src/svelte';
  import { componentName } from '../../src/utils/names';
  import { BOOLEANS } from '../forms/booleans';

  let { on }: { on: boolean } = $props();
</script>

{#each BOOLEANS as b (b.id)}
  {@const Any = Reflect.get(wrappers, componentName(b.tag))}
  <Any id={b.id} {...{ [b.prop]: on }} />
{/each}
