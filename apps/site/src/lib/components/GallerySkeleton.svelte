<script lang="ts">
  /**
   * What a gallery card shows while its live preview loads: Prismora's skeleton shaped like what is coming (a page
   * with its bar, sidebar, figures and rows for a template; a few fields for a component), at the card's own size so
   * it reads on every surface, then fading out once the preview has drawn.
   */
  let { kind, done = false }: { kind: 'page' | 'demo'; done?: boolean } = $props();
</script>

<div class="sk" data-kind={kind} data-done={done ? '' : undefined}>
  {#if kind === 'page'}
    <div class="pm-skeleton bar"></div>
    <div class="body">
      <div class="side">{#each [0, 1, 2, 3, 4] as i (i)}<div class="pm-skeleton" data-shape="text"></div>{/each}</div>
      <div class="main">
        <div class="pm-skeleton" data-shape="text" style:inline-size="40%"></div>
        <div class="tiles">{#each [0, 1, 2] as i (i)}<div class="pm-skeleton tile"></div>{/each}</div>
        <div class="pm-skeleton chart"></div>
      </div>
    </div>
  {:else}
    <div class="fields">
      <div class="pm-skeleton" data-shape="text" style:inline-size="35%"></div>
      <div class="pm-skeleton field"></div>
      <div class="pm-skeleton" data-shape="text" style:inline-size="55%"></div>
      <div class="pm-skeleton field" style:inline-size="70%"></div>
    </div>
  {/if}
</div>

<style>
  .sk {
    position: absolute; inset: 0; z-index: 1; display: grid; gap: var(--pm-space-2); padding: var(--pm-space-3);
    background: var(--pm-sf-page); opacity: 1;
    transition: opacity var(--pm-duration-normal) var(--pm-ease-standard), visibility 0s linear var(--pm-duration-normal);
  }
  [data-done] { opacity: 0; visibility: hidden; }
  [data-kind='page'] { grid-template-rows: auto 1fr; }
  .bar { block-size: var(--pm-space-4); }
  .body { display: grid; grid-template-columns: 22% 1fr; gap: var(--pm-space-3); min-block-size: 0; }
  .side, .main { display: grid; gap: var(--pm-space-2); align-content: start; min-inline-size: 0; }
  .tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--pm-space-2); }
  .tile { block-size: var(--pm-space-8); }
  .chart { block-size: var(--pm-space-12); }
  [data-kind='demo'] { place-items: center; }
  .fields { display: grid; gap: var(--pm-space-2); inline-size: 70%; }
  .field { block-size: var(--pm-control-height-sm); }
</style>
