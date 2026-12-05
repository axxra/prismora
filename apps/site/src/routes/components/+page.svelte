<script lang="ts">
  import PrismField from '#lib/hero/PrismField.svelte';
  import { inlineMd } from '#lib/md.ts';
  import GalleryEmpty from '#lib/components/GalleryEmpty.svelte';
  import GalleryFilter, { hasWords, wordsOf } from '#lib/components/GalleryFilter.svelte';
  import type { PageData } from './$types';

  // The list comes from the server load: the page shows one line of each component, not its whole API.
  let { data }: { data: PageData } = $props();
  type Item = PageData['components'][number];
  // Search and category filter, the same as on the templates page. The server-rendered page shows everything.
  let query = $state('');
  let category = $state('All');
  const words = $derived(wordsOf(query));
  const found = $derived(data.components.filter((e) => hasWords(`${e.tag} ${e.title} ${e.about} ${e.category}`, words)));
  const count = (cat: string) => (cat === 'All' ? found : found.filter((e) => e.category === cat)).length;
  const shown = $derived(data.categories.filter((c) => category === 'All' || category === c).map((c) => ({ c, items: found.filter((e) => e.category === c) })).filter((g) => g.items.length));
  const total = $derived(shown.reduce((n, g) => n + g.items.length, 0));
  const reset = () => { query = ''; category = 'All'; };
  /** Cards of the first group whose pictures load at once: one row on a wide screen. */
  const TOP_ROW = 4;
  /**
   * The two pages of CSS classes. They are not components (the number in the heading and the numbers of the
   * filter count components), so they are a group of their own, shown when no category is chosen.
   */
  const FOUNDATIONS = [
    { name: 'typography', title: 'Typography', code: '.pm-display .pm-heading .pm-prose', about: 'Headings, lead, eyebrow and caption text, the size scale, wrapping and number utilities, and long-form prose.', find: 'typography text heading prose font' },
    { name: 'utilities', title: 'Layout and utilities', code: '.pm-stack .pm-grid .pm-split', about: 'Stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and page helpers.', find: 'layout utilities stack grid' },
  ];
  const foundations = $derived(category === 'All' ? FOUNDATIONS.filter((f) => hasWords(`${f.title} ${f.code} ${f.about} ${f.find}`, words)) : []);
</script>



<!-- A card shows the component itself: a screenshot of its demo (tools/build-thumbs.ts), not a live copy of all of them. -->
<!-- `top`: in the first rows, so its picture is asked for at once (the first of all ahead of the rest) and not when it scrolls near. -->
{#snippet card(name: string, title: string, code: string, about: string, top = false, first = false)}
  <li>
    <a class="card" href="/components/{name}">
      <div class="shot">
        <img class="shot-light" src="/thumbs/components/{name}-light.webp" alt="" width="640" height="400" loading={top ? 'eager' : 'lazy'} fetchpriority={first ? 'high' : undefined} decoding="async" />
        <img class="shot-dark" src="/thumbs/components/{name}-dark.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
      </div>
      <span class="name">{title}</span>
      <code class="pm-text-xs pm-muted">{code}</code>
      <span class="pm-text-sm pm-muted about">{@html inlineMd(about)}</span>
    </a>
  </li>
{/snippet}

<PrismField band intensity={0.8} />
<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Components</span>
    <h1>{data.components.length} components, one API</h1>
    <p class="pm-muted" style="max-inline-size: 44rem">Every component supports every surface, tone, radius, density and motion level. Each page has a live playground and code for HTML, React, Vue, Svelte and Solid, all generated from <code>components.json</code>.</p>
  </div>
  <GalleryFilter bind:query bind:category categories={data.categories} {count} shown={total} noun={['component', 'components']} placeholder="Search: button, date, table, upload…" />

  {#if foundations.length}
  <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <h2 class="pm-text-lg">Foundations <span class="pm-text-sm pm-muted">CSS classes</span></h2>
    <ul class="grid" role="list">
      {#each foundations as f, fi (f.name)}
        {@render card(f.name, f.title, f.code, f.about, true, fi === 0)}
      {/each}
    </ul>
  </section>
  {/if}
  {#each shown as g, gi (g.c)}
    <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <h2 class="pm-text-lg">{g.c} <span class="pm-text-sm pm-muted">{g.items.length}</span></h2>
      <ul class="grid" role="list">
        {#each g.items as e, i (e.tag)}
          {@render card(e.tag.replace(/^pm-/, ''), e.title, `<${e.tag}>`, e.about, gi === 0 && i < TOP_ROW, gi === 0 && i === 0 && !foundations.length)}
        {/each}
      </ul>
    </section>
  {/each}
  {#if !total && !foundations.length}
    <GalleryEmpty {query} {category} noun={['component', 'components']} {reset}>Try one word, such as “date”, “table” or “menu”. The search in the header (Ctrl K) also finds docs and templates.</GalleryEmpty>
  {/if}
</div>

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: var(--pm-space-6) var(--pm-space-5); padding: 0; margin: 0; list-style: none; }
  .card { display: grid; gap: var(--pm-space-1); align-content: start; color: inherit; text-decoration: none; }
  .card .shot { margin-block-end: var(--pm-space-2); }
  .name { font-weight: var(--pm-font-weight-semibold); }
  .card code { justify-self: start; }
  .about { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; line-clamp: 3; overflow: hidden; }
  .card:hover .shot, .card:focus-visible .shot { border-color: var(--pm-color-accent-border-strong); box-shadow: var(--pm-sf-lift-3); }
  .card:focus-visible { outline: none; }
  .card:focus-visible .shot { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
