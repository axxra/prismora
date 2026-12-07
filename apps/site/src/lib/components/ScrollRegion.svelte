<!--
  A horizontally scrollable region (wide tables, code). It takes keyboard focus so keyboard users can scroll it
  (WCAG 2.1.1; axe "scrollable-region-focusable"), and is a labelled region so screen readers announce what it is.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  let { label, class: cls = 'pm-table-scroll', children }: { label: string; class?: string; children: Snippet } = $props();
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex (scrollable region must be keyboard-reachable) -->
<div class={cls} role="region" tabindex="0" aria-label={label}>{@render children()}</div>
