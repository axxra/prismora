import { isSearchItem } from '#lib/names.ts'
import type { PmCommandEvents } from '@prismora/elements/command'
import './SiteSearch.css'
import { computed } from 'fyrqo'
import { hotkey } from '@prismora/elements/utils/dom'
import { activate } from '#lib/elements.ts'
import { state, watch, refTo } from '#lib/reactive.ts'
import { goto, page } from '#lib/app-state.ts'
import { icon } from '@prismora/icons'
import { search } from '#lib/site-icons.ts'
import { Raw } from '#lib/components/Raw.tsx'


/** What an empty list says: it may be on its way, or not have come. */
const EMPTY = {
  loading: 'Loading…',
  failed: "The search didn't load. Check your connection and type again.",
  ready: 'Nothing found. Try a component or topic name.',
};

export function SiteSearch() {
  'use island';
  /**
     * Site search: the header button and ⌘K / Ctrl+K open Prismora's own command palette over a prerendered index
     * (components, templates, docs pages and sections, icons), fetched the first time it is needed and again after a
     * failure, when the palette is opened or typed in.
     */
    const palette = state<HTMLElementTagNameMap['pm-command']>();
    const index = state<keyof typeof EMPTY>();

    async function load() {
      if (index.value === 'loading' || index.value === 'ready') return;
      index.value = 'loading';
      try {
        const answer = await fetch('/search.json');
        if (!answer.ok) throw new Error(answer.statusText);
        const items: unknown = await answer.json();
        if (palette.value && Array.isArray(items)) palette.value.items = items.filter(isSearchItem);
        index.value = 'ready';
      } catch { index.value = 'failed'; }
    }
    function open() {
      void load();
      void activate(palette.value, (el) => el.show());
    }
    // The shortcut must work before the command element has loaded. Its docs page keeps the key for its demo.
    const shortcut = computed(() => page.url.pathname.replace(/\/$/, '') !== '/components/command');
    watch(() => {
      if (!shortcut.value) return;
      return hotkey('mod+k', (e) => {
        if (e.defaultPrevented || e.repeat) return;
        e.preventDefault();
        if (palette.value?.hasAttribute('open')) palette.value.hide();
        else open();
      }, { preventDefault: false });
    });
    const mac = state(false);
    // The no-flash script has marked an Apple keyboard on <html> (#lib/head-scripts.ts): one rule for the page.
    watch(() => { mac.value = 'apple' in document.documentElement.dataset; });

    function onSelect(e: CustomEvent<PmCommandEvents['pm-select']>) {
      const item = e.detail.item;
      if (!item.href) return;
      // Client-side navigation instead of a full page load.
      e.preventDefault();
      palette.value?.hide();
      void goto(item.href);
    }
  return (
    <><button class="pm-button search-btn s-site-search" type="button" data-variant="soft" data-tone="neutral" onClick={open} aria-keyshortcuts={shortcut.value ? mac.value ? 'Meta+K' : 'Control+K' : undefined}><Raw html={icon(search)} /><span class="pm-visually-hidden">Search</span><span class="search-text" aria-hidden="true">Search</span>{/* Both keys are in the page and SiteSearch.css shows one, from `data-apple` on <html> (written before the first paint): the server does not know the keyboard. */}<kbd class="pm-kbd" data-size="sm" aria-hidden="true"><span class="pm-key-apple">⌘</span><span class="pm-key-other">Ctrl</span>{' '}K</kbd></button>{' '}
<pm-command data-defer-elements class="s-site-search" id="site-search" group-display="inline" label="Search Prismora" placeholder="Search components, templates, docs, icons…" empty-text={EMPTY[index.value ?? 'loading']} shortcut="" onInput={load} onPm-select={onSelect} ref={refTo(palette, 'pm-command')}></pm-command></>
  )
}
