<script lang="ts">
  /**
   * Previous and next page: two of Prismora's interactive cards (class="pm-card" data-interactive) side by side in
   * its grid, one under the other where the column is narrow. Docs pages, templates and changelog releases.
   */
  interface Link { href: string; label: string }
  let { prev, next, label, prevText = 'Previous', nextText = 'Next' }: { prev?: Link; next?: Link; label: string; prevText?: string; nextText?: string } = $props();
</script>

{#if prev || next}
  <nav class="pm-grid pager" data-fit data-min="sm" aria-label={label}>
    {#if prev}<a class="pm-card pager-link" data-interactive href={prev.href} rel="prev"><span class="pm-caption">{prevText}</span><span class="pm-card-title">{prev.label}</span></a>{:else}<span></span>{/if}
    {#if next}<a class="pm-card pager-link next" data-interactive href={next.href} rel="next"><span class="pm-caption">{nextText}</span><span class="pm-card-title">{next.label}</span></a>{/if}
  </nav>
{/if}

<style>
  .pager { margin-block-start: var(--pm-space-10); }
  .pager-link { display: grid; gap: var(--pm-space-1); padding: var(--pm-space-4); color: inherit; text-decoration: none; }
  .next { text-align: end; }
</style>
