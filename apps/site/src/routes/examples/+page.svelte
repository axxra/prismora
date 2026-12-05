<script lang="ts">
  import PrismField from '#lib/hero/PrismField.svelte';
  import GalleryEmpty from '#lib/components/GalleryEmpty.svelte';
  import GalleryFilter, { hasWords, wordsOf } from '#lib/components/GalleryFilter.svelte';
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
  /** Templates of the first category whose pictures load at once: one row on a wide screen. */
  const TOP_ROW = 4;
</script>

<PrismField band intensity={0.8} />
<div class="pm-container pm-stack page" style="--pm-gap: var(--pm-space-8)">
  <header class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <span class="eyebrow">Templates</span>
    <h1>Templates for real screens</h1>
    <p class="lead">{data.patterns.length} complete pages, from dashboards and inboxes to sign-in, checkout and landing pages. Every control works: each template comes with typed sample data and one behaviour file that runs in React, Vue, Svelte, Solid, Angular and plain HTML. Preview it on desktop, tablet or phone, switch theme and surface, then copy it or add it with the CLI.</p>
  </header>

  <GalleryFilter bind:query bind:category categories={data.categories} {count} shown={shown.length} noun={['template', 'templates']} placeholder="Search: table, wizard, chat, pricing…" />

  {#each data.categories as cat, ci}
    {@const list = shown.filter((p) => p.category === cat)}
    {#if list.length}
    <section class="pm-stack" aria-labelledby="cat-{cat}" style="--pm-gap: var(--pm-space-4)">
      <h2 id="cat-{cat}" class="pm-text-lg">{cat} <span class="pm-text-sm pm-muted">{list.length}</span></h2>
      <ul class="grid" role="list">
        {#each list as p, i (p.id)}
          <li>
            <a class="card" href="/examples/{p.id}">
              <div class="shot">
                <!-- Static screenshots (tools/build-thumbs.ts), not live previews: the gallery stays light. -->
                <!-- The first row is on screen when the page opens: asked for at once, the first picture ahead of the rest. -->
                <img class="shot-light" src="/thumbs/{p.id}-light.webp" alt="" width="640" height="400" loading={ci === 0 && i < TOP_ROW ? 'eager' : 'lazy'} fetchpriority={ci === 0 && i === 0 ? 'high' : undefined} decoding="async" />
                <img class="shot-dark" src="/thumbs/{p.id}-dark.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
              </div>
              <span class="name">{p.title}{#if p.app}<span class="pm-badge" data-tone="accent" data-size="md">App + tab bar</span>{/if}</span>
              <span class="pm-text-sm pm-muted">{p.description}</span>
            </a>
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

<style>
  .page { padding-block: var(--pm-space-10) var(--pm-space-12); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 19rem), 1fr)); gap: var(--pm-space-6); padding: 0; margin: 0; list-style: none; }
  .card { display: grid; gap: var(--pm-space-2); color: inherit; text-decoration: none; }
  .card:hover .shot, .card:focus-visible .shot { border-color: var(--pm-color-accent-border-strong); box-shadow: var(--pm-sf-lift-3); }
  .card:focus-visible { outline: none; }
  .card:focus-visible .shot { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--pm-space-2); font-weight: var(--pm-font-weight-semibold); }
  .help ol { padding-inline-start: 1.25rem; }
</style>
