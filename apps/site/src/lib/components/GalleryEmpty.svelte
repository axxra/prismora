<script lang="ts">
  import type { Snippet } from 'svelte';
  /** What a gallery shows when the search and the category leave nothing: the same on every gallery. */
  let { query, category, noun, all = 'All', reset, children }: {
    query: string; category: string; noun: readonly [one: string, many: string]; all?: string;
    /** Clears the search and the category. */
    reset: () => void;
    /** A hint under the message. */
    children?: Snippet;
  } = $props();
</script>

<div class="pm-stack none" style="--pm-gap: var(--pm-space-3)">
  <p><strong>No {noun[0]} matches{query.trim() ? ` “${query.trim()}”` : ''}{category === all ? '' : ` in ${category}`}.</strong></p>
  {#if children}<p class="pm-muted">{@render children()}</p>{/if}
  <div><button type="button" class="pm-button" data-variant="outline" data-tone="neutral" onclick={reset}>Show all {noun[1]}</button></div>
</div>

<style>
  .none { padding: var(--pm-space-10) var(--pm-space-6); border: var(--pm-border-width, 1px) dashed var(--pm-sf-border); border-radius: var(--pm-radius-lg); text-align: center; justify-items: center; }
  .none p { margin: 0; }
</style>
