<script lang="ts">
  import { CATEGORIES, TOP_LEVEL, component, pascalName } from '$lib/api';
  import Segmented from '$lib/components/Segmented.svelte';

  let q = $state('');
  let cat = $state<string>('All');
  const needle = $derived(q.trim().toLowerCase());
  const matches = (tag: string) => !needle || tag.includes(needle) || pascalName(tag).toLowerCase().includes(needle) || (component(tag)?.description.split('\n')[0] ?? '').toLowerCase().includes(needle);
  const shown = $derived(CATEGORIES.filter((c) => cat === 'All' || cat === c).map((c) => ({ c, items: TOP_LEVEL.filter((e) => e.category === c && matches(e.tag)) })).filter((g) => g.items.length));
  const total = $derived(shown.reduce((n, g) => n + g.items.length, 0));
  const typography = $derived((cat === 'All') && (!needle || 'typography text heading prose font layout utilities stack grid'.includes(needle)));
</script>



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
    <div class="pm-grid" style="--pm-grid-min: 15rem">
      <a class="pm-card comp-link" data-size="sm" data-interactive href="/components/typography">
        <span class="pm-card-title">Typography</span>
        <code class="pm-text-xs pm-muted">.pm-display .pm-heading .pm-prose</code>
        <span class="pm-text-sm pm-muted">Headings, lead, eyebrow and caption text, the size scale, wrapping and number utilities, and long-form prose.</span>
      </a>
      <a class="pm-card comp-link" data-size="sm" data-interactive href="/components/utilities">
        <span class="pm-card-title">Layout and utilities</span>
        <code class="pm-text-xs pm-muted">.pm-stack .pm-grid .pm-split</code>
        <span class="pm-text-sm pm-muted">Stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and page helpers.</span>
      </a>
    </div>
  </section>
  {/if}
  {#each shown as g (g.c)}
    <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <h2 class="pm-text-lg">{g.c} <span class="pm-text-sm pm-muted">{g.items.length}</span></h2>
      <div class="pm-grid" style="--pm-grid-min: 15rem">
        {#each g.items as e (e.tag)}
          <a class="pm-card comp-link" data-size="sm" data-interactive href="/components/{e.tag.replace(/^pm-/, '')}">
            <span class="pm-card-title">{pascalName(e.tag)}</span>
            <code class="pm-text-xs pm-muted">&lt;{e.tag}&gt;</code>
            <span class="pm-text-sm pm-muted">{component(e.tag)?.description.split('\n')[0]}</span>
          </a>
        {/each}
      </div>
    </section>
  {/each}
  {#if !total && !typography}<p class="pm-muted">No components match “{q}”. Try the search in the header (Ctrl K) for docs and templates.</p>{/if}
</div>

<style>
  .filters { align-items: center; }
  .find { flex: 1 1 14rem; max-inline-size: 22rem; }
  .comp-link { text-decoration: none; color: inherit; }
</style>
