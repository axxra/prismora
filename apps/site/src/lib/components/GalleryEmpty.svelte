<script lang="ts">
  import type { Snippet } from 'svelte';
  import { icon } from '@prismora/icons';
  import { search } from '#lib/site-icons.ts';
  /** What a gallery shows when the search and the category leave nothing: the same on every gallery (Prismora's empty state). */
  let { query, category, noun, all = 'All', reset, children }: {
    query: string; category: string; noun: readonly [one: string, many: string]; all?: string;
    /** Clears the search and the category. */
    reset: () => void;
    /** A hint under the message. */
    children?: Snippet;
  } = $props();
</script>

<div class="pm-empty-state gallery-empty" data-bordered>
  <span class="pm-empty-state-icon" aria-hidden="true">{@html icon(search)}</span>
  <p class="pm-empty-state-title">No {noun[0]} matches{query.trim() ? ` “${query.trim()}”` : ''}{category === all ? '' : ` in ${category}`}.</p>
  {#if children}<p class="pm-empty-state-description">{@render children()}</p>{/if}
  <div class="pm-empty-state-actions"><button type="button" class="pm-button" data-variant="outline" data-tone="neutral" onclick={reset}>Show all {noun[1]}</button></div>
</div>
