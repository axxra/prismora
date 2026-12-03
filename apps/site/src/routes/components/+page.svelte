<script lang="ts">
  import { CATEGORIES, TOP_LEVEL, component, pascalName } from '$lib/api';
</script>

<svelte:head><title>Components — Prismora</title></svelte:head>

<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Components</span>
    <h1>{TOP_LEVEL.length} components, one API</h1>
    <p class="pm-muted" style="max-inline-size: 44rem">Every component supports every surface, tone, radius, density and motion level. Each page has a live playground and code for HTML, React, Vue, Svelte and Solid, all generated from <code>components.json</code>.</p>
  </div>
  {#each CATEGORIES as cat}
    <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <h2 class="pm-text-lg">{cat}</h2>
      <div class="pm-grid" style="--pm-grid-min: 15rem">
        {#each TOP_LEVEL.filter((e) => e.category === cat) as e}
          <a class="pm-card comp-link" data-size="sm" data-interactive href="/components/{e.tag.replace(/^pm-/, '')}">
            <span class="pm-card-title">{pascalName(e.tag)}</span>
            <code class="pm-text-xs pm-muted">&lt;{e.tag}&gt;</code>
            <span class="pm-text-sm pm-muted">{component(e.tag)?.description.split('\n')[0]}</span>
          </a>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .comp-link { text-decoration: none; color: inherit; }
</style>
