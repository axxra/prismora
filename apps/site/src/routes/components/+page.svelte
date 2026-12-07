<script lang="ts">
  import PrismField from '#lib/hero/PrismField.svelte';
  import { inlineMd } from '#lib/md.ts';
  import GalleryEmpty from '#lib/components/GalleryEmpty.svelte';
  import LiveDemo from '#lib/components/LiveDemo.svelte';
  import { COLUMN_VIEW, COLUMN } from '#lib/gallery.ts';
  import GalleryFilter, { hasWords, wordsOf } from '#lib/components/GalleryFilter.svelte';
  import PreviewDialog, { plainPress } from '#lib/components/PreviewDialog.svelte';
  import { icon } from '@prismora/icons';
  import { maximize2 } from '#lib/site-icons.ts';
  import type { PageData } from './$types';

  // The list comes from the server load: the page shows one line of each component, not its whole API.
  let { data }: { data: PageData } = $props();
  type Item = PageData['components'][number];
  type Stage = Item['stage'];
  /** The foundations' stand-in demos sit on the default stage. */
  const FOUNDATION_STAGE: Stage = { ...COLUMN_VIEW, column: COLUMN, firstOnly: false };
  // Search and category filter, the same as on the templates page. The server-rendered page shows everything.
  let query = $state('');
  let category = $state('All');
  const words = $derived(wordsOf(query));
  const found = $derived(data.components.filter((e) => hasWords(`${e.tag} ${e.title} ${e.about} ${e.category}`, words)));
  const count = (cat: string) => (cat === 'All' ? found : found.filter((e) => e.category === cat)).length;
  const shown = $derived(data.categories.filter((c) => category === 'All' || category === c).map((c) => ({ c, items: found.filter((e) => e.category === c) })).filter((g) => g.items.length));
  const total = $derived(shown.reduce((n, g) => n + g.items.length, 0));
  const reset = () => { query = ''; category = 'All'; };
  /**
   * The two pages of CSS classes. They are not components (the number in the heading and the numbers of the
   * filter count components), so they are a group of their own, shown when no category is chosen.
   */
  const FOUNDATIONS = [
    { name: 'typography', title: 'Typography', code: '.pm-display .pm-heading .pm-prose', about: 'Headings, lead, eyebrow and caption text, the size scale, wrapping and number utilities, and long-form prose.', find: 'typography text heading prose font' },
    { name: 'utilities', title: 'Layout and utilities', code: '.pm-stack .pm-grid .pm-split', about: 'Stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and page helpers.', find: 'layout utilities stack grid' },
  ];
  const foundations = $derived(category === 'All' ? FOUNDATIONS.filter((f) => hasWords(`${f.title} ${f.code} ${f.about} ${f.find}`, words)) : []);
  let viewer = $state<PreviewDialog>();
  /** A card's full-screen preview opens over the gallery; Ctrl/Cmd or the middle button give a new tab. */
  function preview(e: MouseEvent, src: string, title: string) {
    if (!plainPress(e)) return;
    e.preventDefault();
    viewer?.open({ src, title });
  }
</script>



<!-- A card shows the component itself, drawn live when it comes into view (LiveDemo). The card is one link: its
     title's, stretched over the card. -->
{#snippet card(name: string, title: string, code: string, about: string, demo: string, stage: Stage, element = true)}
  <li>
    <article class="pm-card card" data-interactive>
      <div class="pm-card-media"><LiveDemo html={demo} {stage} />{#if element}<a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href="/components/{name}/preview?full=1" onclick={(e) => preview(e, `/components/${name}/preview?full=1`, title)} aria-haspopup="dialog" aria-label="Full screen preview of {title}" title="Full screen preview">{@html icon(maximize2)}</a>{/if}</div>
      <a class="pm-card-title name" href="/components/{name}">{title}</a>
      <code class="pm-text-xs pm-muted">{code}</code>
      <span class="pm-text-sm pm-muted pm-line-clamp about">{@html inlineMd(about)}</span>
    </article>
  </li>
{/snippet}

<PrismField band intensity={0.8} />
<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">Components</span>
    <h1>{data.components.length} components, one API</h1>
    <p class="pm-muted pm-measure">Every component supports every surface, tone, radius, density and motion level. Each page has a live playground and code for HTML, React, Vue, Svelte and Solid, all generated from <code>components.json</code>.</p>
  </div>
  <GalleryFilter bind:query bind:category categories={data.categories} {count} shown={total} noun={['component', 'components']} placeholder="Search: button, date, table, upload…" />

  {#if foundations.length}
  <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <h2 class="pm-text-lg">Foundations <span class="pm-text-sm pm-muted">CSS classes</span></h2>
    <ul class="grid" role="list">
      {#each foundations as f (f.name)}
        {@render card(f.name, f.title, f.code, f.about, data.foundations[f.name] ?? '', FOUNDATION_STAGE, false)}
      {/each}
    </ul>
  </section>
  {/if}
  {#each shown as g (g.c)}
    <section class="pm-stack" style="--pm-gap: var(--pm-space-3)">
      <h2 class="pm-text-lg">{g.c} <span class="pm-text-sm pm-muted">{g.items.length}</span></h2>
      <ul class="grid" role="list">
        {#each g.items as e (e.tag)}
          {@render card(e.tag.replace(/^pm-/, ''), e.title, `<${e.tag}>`, e.about, e.demo, e.stage)}
        {/each}
      </ul>
    </section>
  {/each}
  {#if !total && !foundations.length}
    <GalleryEmpty {query} {category} noun={['component', 'components']} {reset}>Try one word, such as “date”, “table” or “menu”. The search in the header (Ctrl K) also finds docs and templates.</GalleryEmpty>
  {/if}
</div>

<PreviewDialog bind:this={viewer} />

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 15rem), 1fr)); gap: var(--pm-space-6) var(--pm-space-5); padding: 0; margin: 0; list-style: none; }
  /* Prismora's interactive card: the live demo on top (its media), the name and the summary under it. */
  .card { position: relative; display: grid; gap: var(--pm-space-1); align-content: start; }
  /* Full screen sits over the preview's corner, above the card's stretched link. */
  .card .pm-card-media { position: relative; }
  .full { position: absolute; inset-block-start: var(--pm-space-2); inset-inline-end: var(--pm-space-2); z-index: 1; }
  .card .pm-card-media { margin-block-end: var(--pm-space-2); }
  .card code { justify-self: start; }
  .about { --pm-lines: 3; }
  /* The title's link covers the card, so the whole card opens the component. */
  .name { color: inherit; text-decoration: none; }
  .name::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
  .name:focus-visible { outline: none; }
  .card:has(.name:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
