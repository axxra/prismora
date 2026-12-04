<script lang="ts" module>
  /** The words of a search, and whether a text has all of them. One rule for every gallery. */
  export const wordsOf = (query: string): string[] => query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  export const hasWords = (text: string, words: readonly string[]): boolean => { const t = text.toLowerCase(); return words.every((w) => t.includes(w)); };
</script>

<script lang="ts">
  /**
   * The search and category filter of a gallery: the components page and the templates page use this one, so the
   * two cannot look or behave differently. The page keeps the list; this shows the field, the categories with how
   * many items of each match the search, and tells screen readers how many are shown.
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

<search class="pm-cluster gallery-filter">
  <label class="find">
    <span class="pm-visually-hidden">Search {noun[1]}</span>
    <input class="pm-input" type="search" {placeholder} bind:value={query} autocomplete="off" spellcheck="false" />
  </label>
  <div class="pm-cluster cats" role="group" aria-label="Category">
    {#each [all, ...categories] as cat (cat)}
      {@const n = count(cat)}
      <button type="button" class="pm-button" data-size="sm" data-tone={category === cat ? 'accent' : 'neutral'} data-variant={category === cat ? 'soft' : 'ghost'}
        aria-pressed={category === cat} disabled={n === 0 && category !== cat} onclick={() => (category = cat)}>{cat} <span class="n">{n}</span></button>
    {/each}
  </div>
</search>
<p class="pm-visually-hidden" role="status">{shown} {shown === 1 ? noun[0] : noun[1]} shown</p>

<style>
  .gallery-filter { justify-content: space-between; align-items: center; gap: var(--pm-space-4); }
  .find { flex: 1 1 16rem; max-inline-size: 26rem; }
  .find input { inline-size: 100%; }
  .cats { gap: var(--pm-space-1); }
  .n { color: var(--pm-color-fg-muted); font-variant-numeric: tabular-nums; font-weight: var(--pm-font-weight-regular); }
</style>
