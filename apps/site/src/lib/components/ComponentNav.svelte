<script lang="ts">
  /** Components sidebar: grouped by category with a filter; a slide-in panel on narrow screens. Shared by every /components page. */
  import { CATEGORIES, TOP_LEVEL, pascalName } from '$lib/api';
  import { tick } from 'svelte';

  /** The current page: a tag (`pm-button`) or a foundations page id (`typography`, `utilities`). */
  let { current }: { current: string } = $props();
  const slug = (tag: string) => tag.replace(/^pm-/, '');
  let filter = $state('');
  const groups = $derived(CATEGORIES.map((cat) => ({
    cat,
    items: TOP_LEVEL.filter((e) => e.category === cat && (!filter || pascalName(e.tag).toLowerCase().includes(filter.trim().toLowerCase()) || e.tag.includes(filter.trim().toLowerCase()))),
  })).filter((g) => g.items.length));
  const FOUNDATIONS = [{ id: 'typography', label: 'Typography' }, { id: 'utilities', label: 'Layout & utilities' }];
  const foundations = $derived(FOUNDATIONS.filter((f) => !filter || f.label.toLowerCase().includes(filter.trim().toLowerCase())));
  let navEl = $state<HTMLElement>();
  // Keep the current item visible in the scrollable sidebar after navigation.
  $effect(() => {
    void current;
    tick().then(() => navEl?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' }));
  });
</script>

  <button type="button" class="pm-button doc-menu-btn" data-variant="soft" data-tone="neutral" data-size="sm" popovertarget="doc-menu">
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
    Components
  </button>
  <nav id="doc-menu" class="doc-nav comp-nav" popover="auto" aria-label="Components" bind:this={navEl}>
    <div class="sheet-head">
    <span class="grab" aria-hidden="true"></span>
    <div class="panel-head doc-close"><strong>Components</strong>
      <button type="button" class="pm-button icon-btn" data-variant="ghost" data-tone="neutral" data-icon popovertarget="doc-menu" popovertargetaction="hide" aria-label="Close menu"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    </div>
    <a href="/components" class="all">All components <span class="count">{TOP_LEVEL.length}</span></a>
    <label class="pm-visually-hidden" for="comp-filter">Filter components</label>
    <input id="comp-filter" class="pm-input" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" bind:value={filter} />
    </div>
    <div class="sheet-body">
    {#if foundations.length}
      <details open={filter ? true : foundations.some((f) => f.id === current) || undefined} class="group">
        <summary>
          <svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
          Foundations<span class="count">{foundations.length}</span>
        </summary>
        <ul role="list">{#each foundations as f (f.id)}<li><a href="/components/{f.id}" aria-current={current === f.id ? 'page' : undefined}>{f.label}</a></li>{/each}</ul>
      </details>
    {/if}
    {#each groups as g (g.cat)}
      <details open={filter ? true : g.items.some((e) => e.tag === current) || undefined} class="group">
        <summary>
          <svg class="chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
          {g.cat}<span class="count">{g.items.length}</span>
        </summary>
        <ul role="list">
          {#each g.items as e (e.tag)}
            <li><a href="/components/{slug(e.tag)}" aria-current={e.tag === current ? 'page' : undefined}>{pascalName(e.tag)}</a></li>
          {/each}
        </ul>
      </details>
    {:else}
      {#if !foundations.length}<p class="pm-text-sm pm-muted empty">No matches.</p>{/if}
    {/each}
    </div>
    <div class="sheet-foot doc-close">
      <a href="/examples" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Templates</a>
      <a href="/generator" class="pm-button" data-variant="soft" data-size="sm">Theme generator <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
    </div>
  </nav>

<style>
  .comp-nav { gap: var(--pm-space-1); max-block-size: calc(100dvh - 6rem); overflow-y: auto; overscroll-behavior: contain; padding-inline-end: var(--pm-space-2); scrollbar-width: thin; }
  /* Phones: the sheet itself does not scroll; its list does (site.css). */
  @media (width < 52rem) { .comp-nav { gap: 0; padding-inline-end: 0; overflow: hidden; } }
  .comp-nav .all { display: flex; align-items: center; justify-content: space-between; font-weight: 600; color: var(--pm-color-fg); }
  .comp-nav input { margin-block: var(--pm-space-1) var(--pm-space-2); }
  .count { color: var(--pm-color-fg-muted); font-size: var(--pm-font-size-xs); font-weight: 500; font-variant-numeric: tabular-nums; margin-inline-start: auto; }
  .group summary { display: flex; align-items: center; gap: .4rem; padding: .4rem .5rem; border-radius: var(--pm-radius-sm); list-style: none; cursor: pointer;
    font-size: var(--pm-font-size-xs); font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--pm-color-fg-muted); }
  .group summary::-webkit-details-marker { display: none; }
  .group summary:hover { color: var(--pm-color-fg); background: var(--pm-sf-hover); }
  .group summary:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 1px; }
  .chev { flex: none; transition: rotate var(--pm-duration-fast) var(--pm-ease-standard); }
  .group[open] .chev { rotate: 90deg; }
  @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
  .group ul { list-style: none; margin: 2px 0 var(--pm-space-2); padding: 0; display: grid; gap: 1px; border-inline-start: var(--pm-border-width, 1px) solid var(--pm-sf-border); margin-inline-start: 1rem; }
  .group li a { display: block; position: relative; padding: .3rem .6rem; margin-inline-start: -1px; border-inline-start: 2px solid transparent; border-radius: 0 var(--pm-radius-sm) var(--pm-radius-sm) 0; }
  .group li a[aria-current='page'] { border-inline-start-color: var(--pm-color-accent-solid); }
  .empty { padding: .4rem .6rem; }
  @media (width < 52rem) { .comp-nav { max-block-size: none; } }
</style>
