<script lang="ts">
  /**
   * Site search: the header button and ⌘K / Ctrl+K open Prismora's own command palette over a prerendered index
   * (components, templates, docs pages and sections, icons), fetched the first time it is needed.
   */
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { icon } from '@prismora/icons';
  import { search } from '#lib/site-icons.ts';

  type Palette = HTMLElement & { items?: unknown[]; show(): void; hide(): void };
  let palette: Palette | undefined = $state();
  let loading: Promise<void> | undefined;

  function load() {
    loading ??= fetch('/search.json').then((r) => r.json()).then((items) => { if (palette) palette.items = items; }).catch(() => { loading = undefined; });
    return loading;
  }
  function open() { void load(); palette?.show(); }
  /** The command palette's own docs page keeps ⌘K for its demo. */
  const shortcut = $derived(page.url.pathname === '/components/command' ? '' : 'mod+k');
  let mac = $state(false);
  $effect(() => { mac = /Mac|iPhone|iPad/.test(navigator.platform); });

  function onSelect(e: Event) {
    const item = (e as CustomEvent<{ item?: { href?: string } }>).detail.item;
    if (!item?.href) return;
    // Client-side navigation instead of a full page load.
    e.preventDefault();
    palette?.hide();
    void goto(item.href);
  }
</script>

<button type="button" class="pm-button search-btn" data-variant="soft" data-tone="neutral" onclick={open} onpointerenter={load} onfocus={load} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}>
  {@html icon(search)}<span class="pm-visually-hidden">Search</span><span class="search-text" aria-hidden="true">Search</span><kbd class="pm-kbd" data-size="sm" aria-hidden="true">{mac ? '⌘' : 'Ctrl'} K</kbd>
</button>
<pm-command bind:this={palette} id="site-search" label="Search Prismora" placeholder="Search components, templates, docs, icons…" empty-text="Nothing found. Try a component or topic name." {shortcut}
  onpm-open={load} onpm-select={onSelect}></pm-command>

<style>
  /* A Prismora button (soft, neutral) like the others in the bar: the word and the shortcut where there is room. */
  .search-text { min-inline-size: var(--pm-space-20); text-align: start; }
  /* Narrow headers: the icon alone, a square button (its name is the hidden word). */
  @media (width < 68rem) {
    .search-btn { padding-inline: 0; min-inline-size: var(--pm-control-height-md); font-size: var(--pm-font-size-lg); }
    .search-btn kbd, .search-text { display: none; }
  }
</style>
