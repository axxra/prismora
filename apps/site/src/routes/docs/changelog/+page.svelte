<script lang="ts">
  import { changelogView } from '#lib/changelog-view.svelte.ts';
  let { data } = $props();

  // One release at a time. The address says which (#v0-2-0-…, or an area of it); without one, the newest.
  // The others stay in the page, hidden until found, so find-in-page and the browser's search still reach them.
  const owner = (hash: string) => data.releases.find((r) => hash === r.id || hash.startsWith(`${r.id}-`))?.id;
  const shown = $derived(data.releases.find((r) => r.id === changelogView.release) ?? data.releases[0]!);
  const index = $derived(data.releases.indexOf(shown));
  $effect(() => {
    const sync = () => {
      const hash = decodeURIComponent(location.hash.slice(1));
      changelogView.release = owner(hash) ?? data.releases[0]!.id;
      // A link to a release opens it at the top; a link to an area scrolls to it once it is shown.
      requestAnimationFrame(() => {
        const el = hash ? document.getElementById(hash) : null;
        if (el && hash !== changelogView.release) el.scrollIntoView();
        else if (el) document.querySelector('h1')?.scrollIntoView();
      });
    };
    sync();
    addEventListener('hashchange', sync);
    return () => { removeEventListener('hashchange', sync); changelogView.release = ''; };
  });
  const go = (id: string) => { location.hash = id; };
</script>

<h1>Changelog</h1>
<p class="lead">What changed in each release. All <code>@prismora/*</code> packages share one version and are released together.</p>
<p>
  A change that needs something from you is marked <strong>Migration</strong>; the <a href="/docs/upgrading">upgrade guide</a>
  collects those. How versions work is in the <a href="/docs/versioning">versioning policy</a>.
</p>

<div class="pm-field pick">
  <label class="pm-label" for="release-pick">Release</label>
  <select id="release-pick" class="pm-select" value={shown.id} onchange={(e) => go(e.currentTarget.value)}>
    {#each data.releases as r}<option value={r.id}>{r.title}</option>{/each}
  </select>
</div>

{#each data.releases as release (release.id)}
  <section class="release" aria-labelledby={release.id} hidden={release.id === shown.id ? undefined : 'until-found'}
    onbeforematch={() => (changelogView.release = release.id)}>
    <h2 id={release.id}>{release.title}</h2>
    <!-- Built from CHANGELOG.md with every character escaped (src/lib/server/changelog.ts). -->
    {@html release.html}
  </section>
{/each}

<nav class="release-pager" aria-label="Releases">
  {#if index > 0}{@const r = data.releases[index - 1]!}<a href="#{r.id}" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">← Newer: {r.version}</a>{:else}<span></span>{/if}
  {#if index < data.releases.length - 1}{@const r = data.releases[index + 1]!}<a href="#{r.id}" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Older: {r.version} →</a>{/if}
</nav>

<style>
  .pick { max-inline-size: 20rem; margin-block: var(--pm-space-6) 0; }
  /* Area (CLI, Templates, …) above kind (Added, Changed, Fixed). */
  .release :global(h3) { margin-block: var(--pm-space-8) var(--pm-space-2); font-size: var(--pm-font-size-xl); scroll-margin-block-start: 5.5rem; }
  .release :global(h4) {
    margin-block: var(--pm-space-5) var(--pm-space-2); color: var(--pm-color-fg-muted);
    font-size: var(--pm-font-size-xs); font-weight: var(--pm-font-weight-semibold); letter-spacing: 0.08em; text-transform: uppercase;
  }
  .release :global(li) { margin-block: var(--pm-space-2); }
  .release-pager { display: flex; justify-content: space-between; gap: var(--pm-space-3); flex-wrap: wrap; margin-block-start: var(--pm-space-10); }
</style>
