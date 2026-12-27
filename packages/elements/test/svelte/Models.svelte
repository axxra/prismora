<!-- The fields of tests/wrappers.test.ts with a model in Svelte, each with a second one inside. -->
<script lang="ts">
  import * as wrappers from '../../src/svelte';
  import { componentName } from '../../src/utils/names';
  import { idOf, MODELS, ready, take } from '../forms/models';

  const wrapper = (tag: string) => Reflect.get(wrappers, componentName(tag));
  /** What the app holds, as it came: `$state.raw`, for `$state` would hold a copy of a list. */
  let held = $state.raw<Record<string, unknown>>({});
  const hold = (id: string, value: unknown) => { held = { ...held, [id]: value }; take(id, value); };
  $effect(ready);
</script>

{#each MODELS as model (model.tag)}
  {@const Field = wrapper(model.tag)}
  {@const [outer, inner] = [idOf(model, 'outer'), idOf(model, 'inner')]}
  {#if model.prop === 'checked'}
    <Field id={outer} bind:checked={() => held[outer], (v) => hold(outer, v)}><Field id={inner} bind:checked={() => held[inner], (v) => hold(inner, v)} /></Field>
  {:else}
    <Field id={outer} bind:value={() => held[outer], (v) => hold(outer, v)}><Field id={inner} bind:value={() => held[inner], (v) => hold(inner, v)} /></Field>
  {/if}
{/each}
