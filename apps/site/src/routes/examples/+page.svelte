<script lang="ts">
  import { PATTERNS, PATTERN_CATEGORIES } from '@prismora/elements/patterns';
</script>

<div class="pm-container pm-stack page" style="--pm-gap: var(--pm-space-10)">
  <header class="pm-stack" style="--pm-gap: var(--pm-space-3)">
    <span class="eyebrow">Templates</span>
    <h1>Templates for real screens</h1>
    <p class="lead">{PATTERNS.length} complete pages, from dashboards and inboxes to sign-in, checkout and landing pages. Each one is plain markup: preview it on desktop, tablet or phone (native or web), switch theme and surface, then copy it as HTML, React, Vue, Svelte or Solid.</p>
  </header>

  {#each PATTERN_CATEGORIES as cat}
    {@const list = PATTERNS.filter((p) => p.category === cat)}
    <section class="pm-stack" aria-labelledby="cat-{cat}" style="--pm-gap: var(--pm-space-4)">
      <h2 id="cat-{cat}">{cat}</h2>
      <ul class="grid" role="list">
        {#each list as p}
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
  {/each}

  <section class="pm-stack help" aria-labelledby="use-title">
    <h2 id="use-title">Using a template</h2>
    <ol class="pm-stack" style="--pm-gap: var(--pm-space-2)">
      <li>Set up Prismora once: <code>npx @prismora/cli init</code> (or follow <a href="/docs/frameworks">framework setup</a>).</li>
      <li>Add a template: <code>npx @prismora/cli add dashboard --framework react -o src/Dashboard.tsx</code>, or copy the code from its page.</li>
      <li>Replace the sample data and links with your own; every component reads your theme, so nothing else changes.</li>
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
</style>
