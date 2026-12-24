<!-- The form page of tests/wrappers.test.ts in Svelte: rendered to HTML by the test, and hydrated. -->
<script lang="ts">
  import * as wrappers from '../../src/svelte';
  import { componentName } from '../../src/utils/names';
  import { type Control, CONTROLS, HYDRATED, saved, type Values } from '../forms/controls';
  import { offer } from '../forms/page';
  import Booleans from './Booleans.svelte';
  import Offered from './Offered.svelte';

  let on = $state<boolean>();
  let visit = $state(0);
  let locked = $state(false);
  // What a page is given by SvelteKit's `load`, a new object each time, and the variables of an app.
  let data = $state.raw({ record: saved() });
  const own = $state<Values>({ ...saved(), native: 'Ada' });
  const wrapper = (tag: string) => Reflect.get(wrappers, componentName(tag));
  const take = (c: Control) => (e: Event) => { if (e.target instanceof Element) own[c.name] = Reflect.get(e.target, c.prop); };
  const controls = $derived(visit ? CONTROLS : HYDRATED);
  $effect(() => offer({
    booleans: (v) => { on = v; }, give: (record) => { data = { record }; }, lock: (v) => { locked = v; }, state: () => $state.snapshot(own), change: (values) => { Object.assign(own, values); },
  }));
</script>

<button id="again" onclick={() => { visit++; }}>Open again</button>
{#key visit}
  <form id="record">
    {#each controls as c (c.name)}
      {@const Field = wrapper(c.tag)}
      {#if c.prop === 'value'}
        <Field name={c.name} label={c.name} {...c.props} readonly={locked} value={data.record[c.name]}><Offered of={c} /></Field>
      {:else if c.prop === 'checked'}
        <Field name={c.name} readonly={locked} checked={data.record[c.name]} />
      {:else}
        <Field name={c.name} label={c.name} {...c.props} readonly={locked} {...{ [c.prop]: data.record[c.name] }}><Offered of={c} /></Field>
      {/if}
    {/each}
    <button type="reset">Undo</button>
  </form>
  <form id="state">
    {#each controls as c (c.name)}
      {@const Field = wrapper(c.tag)}
      {#if c.prop === 'value'}
        <Field name={c.name} label={c.name} {...c.props} bind:value={own[c.name]}><Offered of={c} /></Field>
      {:else if c.prop === 'checked'}
        <Field name={c.name} bind:checked={own[c.name]} />
      {:else}
        <Field name={c.name} label={c.name} {...c.props} {...{ [c.prop]: own[c.name] }} onPmChange={take(c)}><Offered of={c} /></Field>
      {/if}
    {/each}
    <input name="native" aria-label="native" bind:value={own.native}>
    <button type="reset">Undo</button>
  </form>
  <form id="free">
    {#each controls as c (c.name)}{@const Field = wrapper(c.tag)}<Field name={c.name} label={c.name} {...c.props} readonly={locked}><Offered of={c} /></Field>{/each}
  </form>
{/key}
{#if on !== undefined}<Booleans {on} />{/if}
