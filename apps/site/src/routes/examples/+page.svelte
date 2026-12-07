<script lang="ts">
  import PrismField from '#lib/hero/PrismField.svelte';
  import GalleryEmpty from '#lib/components/GalleryEmpty.svelte';
  import LiveTemplate from '#lib/components/LiveTemplate.svelte';
  import GalleryFilter, { hasWords, wordsOf } from '#lib/components/GalleryFilter.svelte';
  import PreviewDialog, { plainPress } from '#lib/components/PreviewDialog.svelte';
  import { icon } from '@prismora/icons';
  import { maximize2 } from '#lib/site-icons.ts';
  import type { PageData } from './$types';

  // The list comes from the server load: the page shows a title and a line of each template, not the templates.
  let { data }: { data: PageData } = $props();
  type Item = PageData['patterns'][number];

  // Search and category filter. The server-rendered page shows everything; filtering starts when the script runs.
  let query = $state('');
  let category = $state('All');
  const words = $derived(wordsOf(query));
  const text = (p: Item) => `${p.title} ${p.description} ${p.category} ${p.tags.join(' ')}`;
  const found = $derived(data.patterns.filter((p) => hasWords(text(p), words)));
  const shown = $derived(found.filter((p) => category === 'All' || p.category === category));
  const count = (cat: string) => (cat === 'All' ? found : found.filter((p) => p.category === cat)).length;
  const reset = () => { query = ''; category = 'All'; };
  let viewer = $state<PreviewDialog>();
  /** A card's full-screen preview opens over the gallery; Ctrl/Cmd or the middle button give a new tab. */
  function preview(e: MouseEvent, src: string, title: string) {
    if (!plainPress(e)) return;
    e.preventDefault();
    viewer?.open({ src, title });
  }
</script>

<PrismField band intensity={0.8} />
<div class="pm-container pm-stack page" style="--pm-gap: var(--pm-space-8)">
  <header class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <span class="pm-eyebrow">Templates</span>
    <h1>Templates for real screens</h1>
    <p class="pm-lead">{data.patterns.length} complete pages, from dashboards and inboxes to sign-in, checkout and landing pages. Every control works: each template comes with typed sample data and one behaviour file that runs in React, Vue, Svelte, Solid, Angular and plain HTML. Preview it on desktop, tablet or phone, switch theme and surface, then copy it or add it with the CLI.</p>
  </header>

  <GalleryFilter bind:query bind:category categories={data.categories} {count} shown={shown.length} noun={['template', 'templates']} placeholder="Search: table, wizard, chat, pricing…" />

  {#each data.categories as cat}
    {@const list = shown.filter((p) => p.category === cat)}
    {#if list.length}
    <section class="pm-stack" aria-labelledby="cat-{cat}" style="--pm-gap: var(--pm-space-4)">
      <h2 id="cat-{cat}" class="pm-text-lg">{cat} <span class="pm-text-sm pm-muted">{list.length}</span></h2>
      <ul class="grid" role="list">
        {#each list as p (p.id)}
          <li>
            <!-- The template itself, drawn live when the card comes into view (LiveTemplate); the title's link covers the card. -->
            <article class="pm-card card" data-interactive>
              <div class="pm-card-media"><LiveTemplate id={p.id} title={p.title} /><a class="pm-button full" data-variant="soft" data-tone="neutral" data-size="sm" data-icon href="/examples/{p.id}/preview" onclick={(e) => preview(e, `/examples/${p.id}/preview`, p.title)} aria-haspopup="dialog" aria-label="Full screen preview of {p.title}" title="Full screen preview">{@html icon(maximize2)}</a></div>
              <span class="name"><a class="pm-card-title" href="/examples/{p.id}">{p.title}</a>{#if p.app}<span class="pm-badge" data-tone="accent" data-size="md">App + tab bar</span>{/if}</span>
              <span class="pm-text-sm pm-muted">{p.description}</span>
            </article>
          </li>
        {/each}
      </ul>
    </section>
    {/if}
  {/each}
  {#if shown.length === 0}
    <GalleryEmpty {query} {category} noun={['template', 'templates']} {reset}>Try one word, such as “table”, “form” or “chat”. Missing something? <a href="https://github.com/axxra/prismora/discussions/categories/ideas">Suggest a template</a>.</GalleryEmpty>
  {/if}

  <section class="pm-stack help" aria-labelledby="use-title">
    <h2 id="use-title">Using a template</h2>
    <ol class="pm-stack" style="--pm-gap: var(--pm-space-2)">
      <li>Set up Prismora once: <code>npx @prismora/cli init</code> (or follow <a href="/docs/frameworks">framework setup</a>).</li>
      <li>Add a template: <code>npx @prismora/cli add orders --write</code> writes the page, its <code>data.ts</code> and its <code>behavior.ts</code> into your project (or copy the three from the template's page).</li>
      <li>Replace the sample data in <code>data.ts</code> with rows from your API. The page and the behaviour read nothing else, and every component follows your theme.</li>
    </ol>
  </section>
</div>

<PreviewDialog bind:this={viewer} />

<style>
  .page { padding-block: var(--pm-space-10) var(--pm-space-12); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: var(--pm-space-6); padding: 0; margin: 0; list-style: none; }
  /* Prismora's interactive card: the screenshot on top (its media), the name and the summary under it. */
  .card { position: relative; display: grid; gap: var(--pm-space-2); align-content: start; }
  /* Full screen sits over the preview's corner, above the card's stretched link. */
  .card .pm-card-media { position: relative; }
  .full { position: absolute; inset-block-start: var(--pm-space-2); inset-inline-end: var(--pm-space-2); z-index: 1; }
  .card .pm-card-media { margin-block-end: var(--pm-space-1); }
  /* The title's link covers the card, so the whole card opens the template. */
  .pm-card-title { color: inherit; text-decoration: none; }
  .pm-card-title::after { content: ""; position: absolute; inset: 0; border-radius: inherit; }
  .pm-card-title:focus-visible { outline: none; }
  .card:has(.pm-card-title:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--pm-space-2); }
  .help ol { padding-inline-start: 1.25rem; }
</style>
