<script lang="ts">
  let { data } = $props();
</script>

<h1>Changelog</h1>
<p class="lead">What changed in each release. All <code>@prismora/*</code> packages share one version and are released together.</p>
<p>
  A change that needs something from you is marked <strong>Migration</strong>; the <a href="/docs/upgrading">upgrade guide</a>
  collects those. How versions work is in the <a href="/docs/versioning">versioning policy</a>.
</p>
<nav class="pm-cluster jump" aria-label="Releases">
  {#each data.releases as release}<a class="pm-badge" data-variant="outline" data-size="md" href={`#${release.id}`}>{release.title}</a>{/each}
</nav>

{#each data.releases as release}
  <section class="release" aria-labelledby={release.id}>
    <h2 id={release.id}>{release.title}</h2>
    <!-- Built from CHANGELOG.md with every character escaped (src/lib/server/changelog.ts). -->
    {@html release.html}
  </section>
{/each}

<style>
  .jump { gap: var(--pm-space-2); }
  .jump a { text-decoration: none; }
  /* Area (CLI, Templates, …) above kind (Added, Changed, Fixed). */
  .release :global(h3) { margin-block: var(--pm-space-8) var(--pm-space-2); font-size: var(--pm-font-size-xl); }
  .release :global(h4) {
    margin-block: var(--pm-space-5) var(--pm-space-2); color: var(--pm-color-fg-muted);
    font-size: var(--pm-font-size-xs); font-weight: var(--pm-font-weight-semibold); letter-spacing: 0.08em; text-transform: uppercase;
  }
  .release :global(li) { margin-block: var(--pm-space-2); }
</style>
