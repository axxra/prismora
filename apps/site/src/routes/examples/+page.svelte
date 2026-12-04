<script lang="ts">
  import { PATTERNS, PATTERN_CATEGORIES } from '@prismora/elements/patterns';

  // Search and category filter. The server-rendered page shows everything; filtering starts when the script runs.
  let query = $state('');
  let category = $state('All');
  const words = $derived(query.trim().toLowerCase().split(/\s+/).filter(Boolean));
  const text = (p: (typeof PATTERNS)[number]) => `${p.title} ${p.description} ${p.category} ${(p.tags ?? []).join(' ')}`.toLowerCase();
  const found = $derived(PATTERNS.filter((p) => words.every((w) => text(p).includes(w))));
  const shown = $derived(found.filter((p) => category === 'All' || p.category === category));
  const count = (cat: string) => (cat === 'All' ? found : found.filter((p) => p.category === cat)).length;
  const reset = () => { query = ''; category = 'All'; };
</script>

<div class="pm-container pm-stack page" style="--pm-gap: var(--pm-space-8)">
  <header class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <span class="eyebrow">Templates</span>
    <h1>Templates for real screens</h1>
    <p class="lead">{PATTERNS.length} complete pages, from dashboards and inboxes to sign-in, checkout and landing pages. Every control works: each template comes with typed sample data and one behaviour file that runs in React, Vue, Svelte, Solid, Angular and plain HTML. Preview it on desktop, tablet or phone, switch theme and surface, then copy it or add it with the CLI.</p>
  </header>

  <search class="pm-cluster filters">
    <label class="find">
      <span class="pm-visually-hidden">Search templates</span>
      <input class="pm-input" type="search" placeholder="Search: table, wizard, chat, pricing…" bind:value={query} autocomplete="off" spellcheck="false" />
    </label>
    <div class="pm-cluster cats" role="group" aria-label="Category">
      {#each ['All', ...PATTERN_CATEGORIES] as cat}
        <button type="button" class="pm-button" data-size="sm" data-tone={category === cat ? 'accent' : 'neutral'} data-variant={category === cat ? 'soft' : 'ghost'}
          aria-pressed={category === cat} disabled={count(cat) === 0 && category !== cat} onclick={() => (category = cat)}>{cat} <span class="n">{count(cat)}</span></button>
      {/each}
    </div>
  </search>
  <p class="pm-visually-hidden" role="status">{shown.length} {shown.length === 1 ? 'template' : 'templates'} shown</p>

  {#each PATTERN_CATEGORIES as cat}
    {@const list = shown.filter((p) => p.category === cat)}
    {#if list.length}
    <section class="pm-stack" aria-labelledby="cat-{cat}" style="--pm-gap: var(--pm-space-4)">
      <h2 id="cat-{cat}">{cat}</h2>
      <ul class="grid" role="list">
        {#each list as p (p.id)}
          <li>
            <a class="card" href="/examples/{p.id}">
              <div class="shot">
                <!-- Static screenshots (tools/build-thumbs.ts), not live previews: the gallery stays light. -->
                <img class="shot-light" src="/thumbs/{p.id}-light.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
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
    <div class="pm-stack none" style="--pm-gap: var(--pm-space-3)">
      <p><strong>No template matches “{query}”{category === 'All' ? '' : ` in ${category}`}.</strong></p>
      <p class="pm-muted">Try one word, such as “table”, “form” or “chat”. Missing something? <a href="https://github.com/axxra/prismora/discussions/categories/ideas">Suggest a template</a>.</p>
      <div><button type="button" class="pm-button" data-variant="outline" data-tone="neutral" onclick={reset}>Show all templates</button></div>
    </div>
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
  .shot { position: relative; aspect-ratio: 16 / 10; overflow: hidden; border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-lg); background: var(--pm-color-bg-canvas); transition: border-color .2s, box-shadow .2s; }
  .shot img { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; object-position: top; }
  .shot-dark { display: none !important; }
  :global(:root[data-mode='dark']) .shot-dark { display: block !important; }
  :global(:root[data-mode='dark']) .shot-light { display: none; }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-mode])) .shot-dark { display: block !important; }
    :global(:root:not([data-mode])) .shot-light { display: none; }
  }
  .card:hover .shot, .card:focus-visible .shot { border-color: var(--pm-color-accent-border-strong); box-shadow: var(--pm-elevation-3); }
  .card:focus-visible { outline: none; }
  .card:focus-visible .shot { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .name { display: flex; flex-wrap: wrap; align-items: center; gap: var(--pm-space-2); font-weight: var(--pm-font-weight-semibold); }
  .help ol { padding-inline-start: 1.25rem; }
  .filters { justify-content: space-between; gap: var(--pm-space-4); }
  .find { flex: 1 1 16rem; max-inline-size: 26rem; }
  .find input { inline-size: 100%; }
  .cats { gap: var(--pm-space-1); }
  .n { color: var(--pm-color-fg-muted); font-variant-numeric: tabular-nums; font-weight: var(--pm-font-weight-regular); }
  .none { padding: var(--pm-space-10) var(--pm-space-6); border: 1px dashed var(--pm-color-border-strong); border-radius: var(--pm-radius-lg); text-align: center; justify-items: center; }
  .none p { margin: 0; }
</style>
