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

<button type="button" class="search-btn" onclick={open} onpointerenter={load} onfocus={load} aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}>
  {@html icon(search)}<span class="search-text">Search</span><kbd class="pm-kbd" data-size="sm" aria-hidden="true">{mac ? '⌘' : 'Ctrl'} K</kbd>
</button>
<pm-command bind:this={palette} id="site-search" label="Search Prismora" placeholder="Search components, templates, docs, icons…" empty-text="Nothing found. Try a component or topic name." {shortcut}
  onpm-open={load} onpm-select={onSelect}></pm-command>

<style>
  /* A field you press: drawn as a text field of the surface in use (pressed in on neumorphic). */
  .search-btn {
    position: relative; display: inline-flex; align-items: center; gap: .5rem; min-block-size: var(--pm-control-height-md); padding-inline: .7rem .45rem;
    border: var(--pm-border-width, 1px) solid var(--pm-sf-control-border); border-radius: var(--pm-radius-control, var(--pm-radius-md));
    background: var(--pm-sf-control-bg); box-shadow: var(--pm-sf-control-shadow); color: var(--pm-color-fg-muted);
    font: inherit; font-size: var(--pm-font-size-sm); cursor: pointer;
    transition: border-color var(--pm-duration-fast), color var(--pm-duration-fast);
  }
  .search-btn:hover { border-color: var(--pm-color-accent-border-strong); color: var(--pm-color-fg); }
  .search-btn:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 1px; }
  .search-btn :global(svg) { inline-size: 1.05em; block-size: 1.05em; }
  .search-text { min-inline-size: 5.5rem; text-align: start; }
  /* Narrow headers: icon only, a raised button like the ones beside it. */
  @media (width < 68rem) {
    .search-btn { padding-inline: .55rem; border-color: transparent; background: var(--pm-sf-neutral); box-shadow: var(--pm-sf-raise); font-size: 1.15rem; min-inline-size: var(--pm-control-height-md); justify-content: center; }
    .search-btn:hover { border-color: transparent; background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); }
    .search-btn:active { background: var(--pm-sf-active); box-shadow: var(--pm-sf-press); }
    .search-btn kbd { display: none; }
    /* Still the button's name for screen readers. */
    .search-text { position: absolute; inline-size: 1px; block-size: 1px; min-inline-size: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  }
</style>
