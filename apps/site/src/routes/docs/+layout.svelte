<script lang="ts">
  import { page } from '$app/state';
  import { DOC_NAV } from '$lib/docs';
  let { children } = $props();
</script>

<div class="pm-container doc-shell">
  <button type="button" class="pm-button doc-menu-btn" data-variant="outline" data-size="sm" popovertarget="doc-menu">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    Docs menu
  </button>
  <nav id="doc-menu" class="doc-nav" popover="auto" aria-label="Documentation">
    <span class="grab" aria-hidden="true"></span>
    <div class="panel-head doc-close"><strong>Documentation</strong>
      <button type="button" class="icon-btn" popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    {#each DOC_NAV as g}
      <h2>{g.group}</h2>
      {#each g.items as it}
        <a href={it.href} aria-current={page.url.pathname === it.href ? 'page' : undefined}>{it.label}</a>
      {/each}
    {/each}
  </nav>
  <article class="prose">{@render children()}</article>
</div>
