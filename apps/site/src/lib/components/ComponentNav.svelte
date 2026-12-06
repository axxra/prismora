<script lang="ts">
  import { shownPath, sidebarPanel } from '#lib/chrome.svelte.ts';
  const panel = $derived(sidebarPanel());
  /** Components sidebar: grouped by category with a filter; a slide-in panel on narrow screens. Shared by every /components page. */
  import { CATEGORIES, TOP_LEVEL, pascalName } from '#lib/api.ts';
  import { tick } from 'svelte';

  /** The current page: a tag (`pm-button`) or a foundations page id (`typography`, `utilities`). */
  let { current }: { current: string } = $props();
  const slug = (tag: string) => tag.replace(/^pm-/, '');
  /** Marked as soon as a link is chosen, not when its page has loaded. */
  const path = $derived(shownPath());
  let filter = $state('');
  const groups = $derived(CATEGORIES.map((cat) => ({
    cat,
    items: TOP_LEVEL.filter((e) => e.category === cat && (!filter || pascalName(e.tag).toLowerCase().includes(filter.trim().toLowerCase()) || e.tag.includes(filter.trim().toLowerCase()))),
  })).filter((g) => g.items.length));
  const FOUNDATIONS = [{ id: 'typography', label: 'Typography' }, { id: 'utilities', label: 'Layout & utilities' }];
  const foundations = $derived(FOUNDATIONS.filter((f) => !filter || f.label.toLowerCase().includes(filter.trim().toLowerCase())));
  /** Groups opened or closed by hand; the others are open while they hold the current page. */
  const toggled = $state<Record<string, boolean>>({});
  let navEl = $state<HTMLElement>();
  // Keep the current item visible in the scrollable sidebar after navigation.
  $effect(() => {
    void current;
    tick().then(() => navEl?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  });
</script>

  <!-- Narrow screens: the menu opens from Prismora's floating action button (above the tab bar in native mode). -->
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (the click comes from the button inside the FAB, which keys activate too) -->
  <pm-fab class="doc-menu-btn" label="Components" extended onclick={() => document.getElementById('doc-menu')?.showPopover()}><span slot="icon"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></span></pm-fab>
  <!-- Prismora's nav: beside the page on wide screens; narrower, the app sidebar as a drawer (web) or a bottom
       sheet with its grab handle (native). -->
  <nav id="doc-menu" class="pm-nav doc-nav comp-nav" class:pm-app-side={panel.side} data-sheet={panel.sheet ? '' : undefined} popover="auto" aria-label="Components" bind:this={navEl}>
    <div class="sheet-head">
    <div class="panel-head doc-close"><strong>Components</strong>
      <button type="button" class="pm-button icon-btn" data-variant="ghost" data-tone="neutral" data-icon popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <a href="/components" class="pm-nav-link all"><span class="pm-nav-label">All components</span><span class="pm-nav-end"><span class="pm-nav-count">{TOP_LEVEL.length}</span></span></a>
    <label class="pm-visually-hidden" for="comp-filter">Filter components</label>
    <input id="comp-filter" class="pm-input" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" bind:value={filter} />
    </div>
    <div class="sheet-body">
    {#snippet group(id: string, label: string, links: { href: string; label: string; current: boolean }[])}
      {@const has = links.some((l) => l.current)}
      {@const shown = !!filter || (toggled[id] ?? has)}
      <div class="pm-nav-item" role="listitem">
        <button type="button" class="pm-nav-link" aria-expanded={shown ? 'true' : 'false'} data-has-current={has ? '' : undefined} onclick={() => (toggled[id] = !shown)}>
          <span class="pm-nav-label">{label}</span>
          <span class="pm-nav-end"><span class="pm-nav-count">{links.length}</span></span>
          <svg class="pm-nav-chevron" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
        </button>
        <div class="pm-nav-children" data-guide role="list" hidden={!shown}>
          {#each links as l (l.href)}
            <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={l.href} aria-current={l.current ? 'page' : undefined}><span class="pm-nav-label">{l.label}</span></a></div>
          {/each}
        </div>
      </div>
    {/snippet}
    <div class="pm-nav-list" role="list">
      {#if foundations.length}
        {@render group('foundations', 'Foundations', foundations.map((f) => ({ href: `/components/${f.id}`, label: f.label, current: path === `/components/${f.id}` })))}
      {/if}
      {#each groups as g (g.cat)}
        {@render group(g.cat, g.cat, g.items.map((e) => ({ href: `/components/${slug(e.tag)}`, label: pascalName(e.tag), current: path === `/components/${slug(e.tag)}` })))}
      {/each}
    </div>
    {#if !groups.length && !foundations.length}<p class="pm-text-sm pm-muted empty">No matches.</p>{/if}
    </div>
    <div class="sheet-foot doc-close">
      <a href="/examples" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Templates</a>
      <a href="/generator" class="pm-button" data-variant="soft" data-size="sm">Theme generator <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
  </nav>

<style>
  /* Beside the page it scrolls on its own, like the docs menu; as a drawer or sheet only its list scrolls (site.css). */
  @media (width >= 52rem) { .comp-nav { gap: var(--pm-space-1); } }
  .comp-nav .all { display: flex; align-items: center; justify-content: space-between; font-weight: 600; color: var(--pm-color-fg); }
  .comp-nav input { margin-block: var(--pm-space-1) var(--pm-space-2); }
  .empty { padding: .4rem .6rem; }
</style>
