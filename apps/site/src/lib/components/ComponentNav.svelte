<script lang="ts">
  import { shownPath } from '#lib/chrome.svelte.ts';
  import SideMenu from '#lib/components/SideMenu.svelte';
  import { icon } from '@prismora/icons';
  import { arrowRight, chevronRight } from '#lib/site-icons.ts';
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

    {#snippet group(id: string, label: string, links: { href: string; label: string; current: boolean }[])}
      {@const has = links.some((l) => l.current)}
      {@const shown = !!filter || (toggled[id] ?? has)}
      <div class="pm-nav-item" role="listitem">
        <button type="button" class="pm-nav-link" aria-expanded={shown ? 'true' : 'false'} data-has-current={has ? '' : undefined} onclick={() => (toggled[id] = !shown)}>
          <span class="pm-nav-label">{label}</span>
          <span class="pm-nav-end"><span class="pm-nav-count">{links.length}</span></span>
          {@html icon(chevronRight, { class: 'pm-nav-chevron' })}
        </button>
        <div class="pm-nav-children" data-guide role="list" hidden={!shown}>
          {#each links as l (l.href)}
            <div class="pm-nav-item" role="listitem"><a class="pm-nav-link" href={l.href} aria-current={l.current ? 'page' : undefined}><span class="pm-nav-label">{l.label}</span></a></div>
          {/each}
        </div>
      </div>
    {/snippet}

<SideMenu id="doc-menu" label="Components" heading="Components" button="Components" bind:navEl>
  {#snippet head()}
    <a href="/components" class="pm-nav-link"><span class="pm-nav-label">All components</span><span class="pm-nav-end"><span class="pm-nav-count">{TOP_LEVEL.length}</span></span></a>
    <label class="pm-visually-hidden" for="comp-filter">Filter components</label>
    <input id="comp-filter" class="pm-input doc-search" data-size="sm" type="search" placeholder="Filter…" autocomplete="off" bind:value={filter} />
  {/snippet}
    <div class="pm-nav-list" role="list">
      {#if foundations.length}
        {@render group('foundations', 'Foundations', foundations.map((f) => ({ href: `/components/${f.id}`, label: f.label, current: path === `/components/${f.id}` })))}
      {/if}
      {#each groups as g (g.cat)}
        {@render group(g.cat, g.cat, g.items.map((e) => ({ href: `/components/${slug(e.tag)}`, label: pascalName(e.tag), current: path === `/components/${slug(e.tag)}` })))}
      {/each}
    </div>
    {#if !groups.length && !foundations.length}<p class="pm-text-sm pm-muted doc-none">No matches.</p>{/if}
  {#snippet foot()}
      <a href="/examples" class="pm-button" data-variant="soft" data-tone="neutral" data-size="sm">Templates</a>
      <a href="/generator" class="pm-button" data-variant="soft" data-size="sm">Theme generator {@html icon(arrowRight)}</a>
  {/snippet}
</SideMenu>
