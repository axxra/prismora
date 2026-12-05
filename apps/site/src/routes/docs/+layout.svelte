<script lang="ts">
  import { page } from '$app/state';
  import { DOC_NAV } from '#lib/docs.ts';
  import PrismField from '#lib/hero/PrismField.svelte';
  let { data, children } = $props();

  // On this page: highlight the section being read.
  let active = $state('');
  $effect(() => {
    const ids = data.headings.map((h) => h.id);
    active = ids[0] ?? '';
    if (!ids.length) return;
    const els = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    const pick = () => {
      // The last heading above the reading line (a third down the viewport); the first one before any is reached.
      const line = innerHeight / 3;
      let current = els[0]?.id ?? '';
      for (const el of els) { if (el.getBoundingClientRect().top <= line) current = el.id; else break; }
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) current = els.at(-1)?.id ?? current;
      active = current;
    };
    pick();
    addEventListener('scroll', pick, { passive: true });
    addEventListener('resize', pick);
    return () => { removeEventListener('scroll', pick); removeEventListener('resize', pick); };
  });
</script>

<PrismField band intensity={0.5} pulses={false} />
<div class="pm-container doc-shell">
  <button type="button" class="pm-button doc-menu-btn" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget="doc-menu">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    Docs menu
  </button>
  <nav id="doc-menu" class="doc-nav" popover="auto" aria-label="Documentation">
    <div class="sheet-head">
    <span class="grab" aria-hidden="true"></span>
    <div class="panel-head doc-close"><strong>Documentation</strong>
      <button type="button" class="pm-button icon-btn" data-variant="ghost" data-tone="neutral" data-icon popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    </div>
    <div class="sheet-body">
    {#each DOC_NAV as g, i}
      <div class="pm-nav-group" data-labelled>
        <h2 class="pm-nav-heading" id="doc-group-{i}">{g.group}</h2>
        <div role="list" aria-labelledby="doc-group-{i}">
          {#each g.items as it}
            <a role="listitem" class="pm-nav-link" href={it.href} aria-current={page.url.pathname === it.href ? 'page' : undefined}><span class="pm-nav-label">{it.label}</span></a>
          {/each}
        </div>
      </div>
    {/each}
    </div>
    <div class="sheet-foot doc-close">
      <a href="/components" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Components</a>
      <a href="/docs" class="pm-button" data-variant="soft" data-size="sm">Get started <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
  </nav>
  <div class="doc-main">
    <article class="prose">{@render children()}</article>
    {#if data.prev || data.next}
      <nav class="doc-pager" aria-label="Docs pages">
        {#if data.prev}<a href={data.prev.href} rel="prev"><span class="pm-text-xs pm-muted">Previous</span>{data.prev.label}</a>{:else}<span></span>{/if}
        {#if data.next}<a href={data.next.href} rel="next" class="next"><span class="pm-text-xs pm-muted">Next</span>{data.next.label}</a>{/if}
      </nav>
    {/if}
  </div>
  {#if data.headings.length > 1}
    <nav class="doc-toc" aria-label="On this page">
      <strong class="pm-text-xs">On this page</strong>
      {#each data.headings as h}
        <a href="#{h.id}" data-level={h.level} aria-current={active === h.id ? 'location' : undefined}>{h.text}</a>
      {/each}
    </nav>
  {/if}
</div>
