<script lang="ts">
  import { inlineMd, type ApiComponent } from '#lib/api.ts';
  import ScrollRegion from './ScrollRegion.svelte';
  let { api, level = 2 }: { api: ApiComponent; level?: 2 | 3 } = $props();
  const own = $derived(api.attributes.filter((a) => !a.context));
  const ctx = $derived(api.attributes.filter((a) => a.context));
  const fmt = (a: ApiComponent['attributes'][number]) =>
    a.type === 'enum' ? (a.values ?? []).map((v) => `'${v}'`).join(' | ') : a.type === 'json' ? (a.tsType ?? 'object') : a.type;
</script>

{#if own.length}
  <svelte:element this={`h${level}`} id={level === 2 ? 'attributes' : undefined}>Attributes</svelte:element>
  <ScrollRegion label="{api.tag} attributes"><table class="pm-table">
    <thead><tr><th>Attribute</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
    <tbody>
      {#each own as a}
        <tr>
          <td><code>{a.name}</code>{#if a.property !== a.name}<br /><span class="pm-text-xs pm-muted">prop: {a.property}</span>{/if}</td>
          <td><code class="pm-text-xs">{fmt(a)}</code></td>
          <td>{#if a.default}<code>{a.default}</code>{:else}<span class="pm-muted">—</span>{/if}</td>
          <td>{@html inlineMd(a.description)}</td>
        </tr>
      {/each}
    </tbody>
  </table></ScrollRegion>
{/if}
{#if ctx.length}
  <p class="pm-text-sm pm-muted">Also accepts the contextual attributes {#each ctx as a, i}<code>{a.name}</code>{i < ctx.length - 1 ? ', ' : ''}{/each}. They are inherited from ancestors' <code>data-*</code> attributes.</p>
{/if}
{#if api.events.length}
  <svelte:element this={`h${level}`} id={level === 2 ? 'events' : undefined}>Events</svelte:element>
  <ScrollRegion label="{api.tag} events"><table class="pm-table">
    <thead><tr><th>Event</th><th>React / Svelte prop</th><th>Description</th></tr></thead>
    <tbody>{#each api.events as e}<tr><td><code>{e.name}</code></td><td><code>on{e.name.split('-').map((p) => p[0]!.toUpperCase() + p.slice(1)).join('')}</code></td><td>{@html inlineMd(e.description)}</td></tr>{/each}</tbody>
  </table></ScrollRegion>
{/if}
{#if api.slots.length}
  <svelte:element this={`h${level}`} id={level === 2 ? 'slots' : undefined}>Slots</svelte:element>
  <ScrollRegion label="{api.tag} slots"><table class="pm-table">
    <thead><tr><th>Slot</th><th>Description</th></tr></thead>
    <tbody>{#each api.slots as s}<tr><td><code>{s.name || '(default)'}</code></td><td>{@html inlineMd(s.description)}</td></tr>{/each}</tbody>
  </table></ScrollRegion>
{/if}
{#if api.parts.length}
  <svelte:element this={`h${level}`} id={level === 2 ? 'css-parts' : undefined}>CSS parts</svelte:element>
  <ScrollRegion label="{api.tag} CSS parts"><table class="pm-table">
    <thead><tr><th>Part</th><th>Description</th></tr></thead>
    <tbody>{#each api.parts as p}<tr><td><code>::part({p.name})</code></td><td>{@html inlineMd(p.description)}</td></tr>{/each}</tbody>
  </table></ScrollRegion>
{/if}
{#if api.methods.length}
  <svelte:element this={`h${level}`} id={level === 2 ? 'methods' : undefined}>Methods</svelte:element>
  <p>{#each api.methods as m, i}<code>{m}()</code>{i < api.methods.length - 1 ? ', ' : ''}{/each}</p>
{/if}
