<script lang="ts">
  /**
   * Site search: the header button and ⌘K / Ctrl+K open Prismora's own command palette over a prerendered index
   * (components, templates, docs pages and sections, icons), fetched the first time it is needed.
   */
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { icon, search } from '@prismora/icons';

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

<button type="button" class="search-btn" onclick={open} onpointerenter={load} onfocus={load} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}>
  {@html icon(search)}<span class="search-text">Search</span><kbd class="pm-kbd" data-size="sm" aria-hidden="true">{mac ? '⌘' : 'Ctrl'} K</kbd>
</button>
<pm-command bind:this={palette} id="site-search" label="Search Prismora" placeholder="Search components, templates, docs, icons…" empty-text="Nothing found. Try a component or topic name." {shortcut}
  onpm-open={load} onpm-select={onSelect}></pm-command>

<style>
  .search-btn {
    position: relative; display: inline-flex; align-items: center; gap: .5rem; min-block-size: 2.25rem; padding-inline: .7rem .45rem;
    border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-control, var(--pm-radius-md));
    background: color-mix(in oklab, var(--pm-color-bg-surface) 70%, transparent); color: var(--pm-color-fg-muted);
    font: inherit; font-size: var(--pm-font-size-sm); cursor: pointer;
    transition: border-color var(--pm-duration-fast), color var(--pm-duration-fast);
  }
  .search-btn:hover { border-color: var(--pm-color-border-strong); color: var(--pm-color-fg); }
  .search-btn :global(svg) { inline-size: 1.05em; block-size: 1.05em; }
  .search-text { min-inline-size: 5.5rem; text-align: start; }
  /* Narrow headers: icon only. */
  @media (width < 68rem) {
    .search-btn { padding-inline: .55rem; border-color: transparent; background: none; font-size: 1.15rem; min-inline-size: 2.25rem; justify-content: center; }
    .search-btn kbd { display: none; }
    /* Still the button's name for screen readers. */
    .search-text { position: absolute; inline-size: 1px; block-size: 1px; min-inline-size: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
</style>
