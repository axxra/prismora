<!--
  A horizontally scrollable region (wide tables, code). While its content is wider than it, it takes keyboard focus so
  keyboard users can scroll it (WCAG 2.1.1; axe "scrollable-region-focusable"); it is a labelled region so screen
  readers announce what it is.
-->
<script lang="ts">
  import type { Snippet } from 'svelte';
  import { scrollable } from '#lib/scrollable.ts';
  let { label, class: cls = 'pm-table-scroll', children }: { label: string; class?: string; children: Snippet } = $props();
</script>

<div class={cls} role="region" aria-label={label} {@attach scrollable}>{@render children()}</div>
