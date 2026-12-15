import './SiteSearch.css'
import { computed } from 'fyrqo'
import { state, watch, refTo } from '#lib/reactive.ts'
import { goto, page } from '#lib/app-state.ts'
import { icon } from '@prismora/icons'
import { search } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'

type Palette = HTMLElement & { items?: unknown[]; show(): void; hide(): void };

export function SiteSearch() {
  'use island';
  /**
     * Site search: the header button and ⌘K / Ctrl+K open Prismora's own command palette over a prerendered index
     * (components, templates, docs pages and sections, icons), fetched the first time it is needed.
     */
    
    
    
    

    
    const palette = state<Palette | undefined>();
    let loading: Promise<void> | undefined;

    function load() {
      loading ??= fetch('/search.json').then((r) => r.json()).then((items) => { if (palette.value) palette.value.items = items; }).catch(() => { loading = undefined; });
      return loading;
    }
    function open() { void load(); palette.value?.show(); }
    /** The command palette's own docs page keeps ⌘K for its demo. */
    const shortcut = computed(() => page.url.pathname === '/components/command' ? '' : 'mod+k');
    const mac = state(false);
    // The no-flash script has marked an Apple keyboard on <html> (#lib/head-scripts.ts): one rule for the page.
    watch(() => { mac.value = 'apple' in document.documentElement.dataset; });

    function onSelect(e: Event) {
      const item = (e as CustomEvent<{ item?: { href?: string } }>).detail.item;
      if (!item?.href) return;
      // Client-side navigation instead of a full page load.
      e.preventDefault();
      palette.value?.hide();
      void goto(item.href);
    }
  return (
    <><button class="pm-button search-btn s-site-search" type="button" data-variant="soft" data-tone="neutral" onClick={open} onPointerEnter={load} onFocus={load} aria-keyshortcuts={mac.value ? 'Meta+K' : 'Control+K'}><Raw html={icon(search)} /><span class="pm-visually-hidden">Search</span><span class="search-text" aria-hidden="true">Search</span>{/* Both keys are in the page and SiteSearch.css shows one, from `data-apple` on <html> (written before the first paint): the server does not know the keyboard. */}<kbd class="pm-kbd" data-size="sm" aria-hidden="true"><span class="pm-key-apple">⌘</span><span class="pm-key-other">Ctrl</span>{' '}K</kbd></button>{' '}
<pm-command class="s-site-search" id="site-search" label="Search Prismora" placeholder="Search components, templates, docs, icons…" empty-text="Nothing found. Try a component or topic name." shortcut={shortcut.value} onPm-open={load} onPm-select={onSelect} ref={refTo(palette)}></pm-command></>
  )
}
