<script lang="ts" module>
  /** The words of a search, and whether a text has all of them. One rule for every gallery. */
  export const wordsOf = (query: string): string[] => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  export const hasWords = (text: string, words: readonly string[]): boolean => { const t = text.toLowerCase(); return words.every((w) => t.includes(w)); };
</script>

<script lang="ts">
  import PanelSheet, { openSheet, closeSheet } from './PanelSheet.svelte';
  import { chrome } from '#lib/chrome.svelte.ts';
  import { icon } from '@prismora/icons';
  import { check, listFilter, x } from '#lib/site-icons.ts';
  /**
   * The search and category filter of a gallery: the components page and the templates page use this one, so the
   * two cannot look or behave differently. The page keeps the list; this shows the field, the categories with how
   * many items of each match the search, and tells screen readers how many are shown. On a phone the categories
   * are behind a filter button beside the search (a sheet), and the one chosen shows as a tag that clears it.
   */
  let { query = $bindable(), category = $bindable(), categories, count, shown, noun, placeholder, all = 'All' }: {
    query: string;
    /** The chosen category, or `all`. */
    category: string;
    categories: readonly string[];
    /** How many items of a category (or of all of them) match the search. */
    count: (category: string) => number;
    /** How many items the page shows now. */
    shown: number;
    /** What an item is: `['component', 'components']`. */
    noun: readonly [one: string, many: string];
    placeholder: string;
    all?: string;
  } = $props();
</script>

{#snippet field()}
  <label class="find">
    <span class="pm-visually-hidden">Search {noun[1]}</span>
    <input class="pm-input" type="search" {placeholder} bind:value={query} autocomplete="off" spellcheck="false" />
  </label>
{/snippet}

{#if chrome.sidebar}
  <search class="pm-cluster gallery-filter">
    {@render field()}
    <!-- Prismora's toggle group: one category at a time. -->
    <div class="pm-toggle-group cats" role="group" aria-label="Category">
      {#each [all, ...categories] as cat (cat)}
        {@const n = count(cat)}
        <button type="button" class="pm-toggle" aria-pressed={category === cat} disabled={n === 0 && category !== cat} onclick={() => (category = cat)}>{cat} <span class="n pm-tabular">{n}</span></button>
      {/each}
    </div>
  </search>
{:else}
  <search class="gallery-filter narrow">
    <div class="row">
      {@render field()}
      <button type="button" class="pm-button filter-btn" data-variant={category === all ? 'soft' : 'solid'} data-tone={category === all ? 'neutral' : 'accent'} data-icon
        onclick={() => openSheet('gallery-cats')} aria-haspopup="dialog" aria-label="Category: {category}">{@html icon(listFilter)}</button>
    </div>
    {#if category !== all}
      <span class="pm-tag chosen" data-size="sm">{category} <span class="n pm-tabular">{count(category)}</span>
        <button type="button" class="pm-tag-remove" aria-label="Show all {noun[1]}" onclick={() => (category = all)}>{@html icon(x)}</button></span>
    {/if}
  </search>
  <PanelSheet id="gallery-cats" title="Category" sheet>
    <div class="pm-nav cat-list" role="group" aria-label="Category">
      {#each [all, ...categories] as cat (cat)}
        {@const n = count(cat)}
        <button type="button" class="pm-nav-link" aria-pressed={category === cat} aria-current={category === cat ? 'true' : undefined} disabled={n === 0 && category !== cat}
          onclick={(e) => { category = cat; closeSheet('gallery-cats'); }}>
          <span class="pm-nav-label">{cat}</span><span class="pm-nav-end"><span class="pm-nav-count">{n}</span>{#if category === cat}{@html icon(check, { class: 'tick' })}{/if}</span>
        </button>
      {/each}
    </div>
  </PanelSheet>
{/if}
<p class="pm-visually-hidden" role="status">{shown} {shown === 1 ? noun[0] : noun[1]} shown</p>

<style>
  .gallery-filter { justify-content: space-between; align-items: center; gap: var(--pm-space-4); }
  .find { flex: 1 1 16rem; max-inline-size: 26rem; }
  .find input { inline-size: 100%; }
  .narrow { display: grid; gap: var(--pm-space-2); }
  .narrow .row { display: flex; gap: var(--pm-space-2); align-items: center; }
  .narrow .find { flex: 1; max-inline-size: none; }
  .chosen { justify-self: start; }
  .cat-list { display: grid; gap: var(--pm-space-0-5); }
  .cat-list :global(.tick) { color: var(--pm-color-accent-text); }
  .n { color: var(--pm-color-fg-muted); font-weight: var(--pm-font-weight-regular); }
</style>
