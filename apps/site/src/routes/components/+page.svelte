<script lang="ts">
  import { CATEGORIES, TOP_LEVEL, component, inlineMd, pascalName } from '$lib/api';
  import Segmented from '$lib/components/Segmented.svelte';

  let q = $state('');
  let cat = $state<string>('All');
  const needle = $derived(q.trim().toLowerCase());
  const matches = (tag: string) => !needle || tag.includes(needle) || pascalName(tag).toLowerCase().includes(needle) || (component(tag)?.description.split('\n')[0] ?? '').toLowerCase().includes(needle);
  const shown = $derived(CATEGORIES.filter((c) => cat === 'All' || cat === c).map((c) => ({ c, items: TOP_LEVEL.filter((e) => e.category === c && matches(e.tag)) })).filter((g) => g.items.length));
  const total = $derived(shown.reduce((n, g) => n + g.items.length, 0));
  const typography = $derived((cat === 'All') && (!needle || 'typography text heading prose font layout utilities stack grid'.includes(needle)));
</script>



<!-- A card shows the component itself: a screenshot of its demo (tools/build-thumbs.ts), not a live copy of all of them. -->
{#snippet card(name: string, title: string, code: string, about: string)}
  <li>
    <a class="card" href="/components/{name}">
      <div class="shot">
        <img class="shot-light" src="/thumbs/components/{name}-light.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
        <img class="shot-dark" src="/thumbs/components/{name}-dark.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
      </div>
      <span class="name">{title}</span>
      <code class="pm-text-xs pm-muted">{code}</code>
      <span class="pm-text-sm pm-muted about">{@html inlineMd(about)}</span>
    </a>
  </li>
{/snippet}

<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Components</span>
    <h1>{TOP_LEVEL.length} components, one API</h1>
    <p class="pm-muted" style="max-inline-size: 44rem">Every component supports every surface, tone, radius, density and motion level. Each page has a live playground and code for HTML, React, Vue, Svelte and Solid, all generated from <code>components.json</code>.</p>
  </div>
  <div class="pm-cluster filters">
    <div class="pm-field find"><label class="pm-visually-hidden" for="comp-q">Filter components</label>
      <input id="comp-q" class="pm-input" type="search" placeholder="Filter components…" autocomplete="off" bind:value={q} /></div>
    <Segmented bind:value={cat} options={['All', ...CATEGORIES]} name="comp-cat" label="Category" />
    <span class="pm-text-sm pm-muted" aria-live="polite">{total + (typography ? 2 : 0)} shown</span>
  </div>
  {#if typography}
  <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <h2 class="pm-text-lg">Foundations</h2>
    <ul class="grid" role="list">
      {@render card('typography', 'Typography', '.pm-display .pm-heading .pm-prose', 'Headings, lead, eyebrow and caption text, the size scale, wrapping and number utilities, and long-form prose.')}
      {@render card('utilities', 'Layout and utilities', '.pm-stack .pm-grid .pm-split', 'Stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and page helpers.')}
    </ul>
  </section>
  {/if}
  {#each shown as g (g.c)}
    <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <h2 class="pm-text-lg">{g.c} <span class="pm-text-sm pm-muted">{g.items.length}</span></h2>
      <ul class="grid" role="list">
        {#each g.items as e (e.tag)}
          {@render card(e.tag.replace(/^pm-/, ''), pascalName(e.tag), `<${e.tag}>`, component(e.tag)?.description.split('\n')[0] ?? '')}
        {/each}
      </ul>
    </section>
  {/each}
  {#if !total && !typography}<p class="pm-muted">No components match “{q}”. Try the search in the header (Ctrl K) for docs and templates.</p>{/if}
</div>

<style>
  .filters { align-items: center; }
  .find { flex: 1 1 14rem; max-inline-size: 22rem; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: var(--pm-space-6) var(--pm-space-5); padding: 0; margin: 0; list-style: none; }
  .card { display: grid; gap: var(--pm-space-1); align-content: start; color: inherit; text-decoration: none; }
  .card .shot { margin-block-end: var(--pm-space-2); }
  .name { font-weight: var(--pm-font-weight-semibold); }
  .card code { justify-self: start; }
  .about { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .card:hover .shot, .card:focus-visible .shot { border-color: var(--pm-color-accent-border-strong); box-shadow: var(--pm-elevation-3); }
  .card:focus-visible { outline: none; }
  .card:focus-visible .shot { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
