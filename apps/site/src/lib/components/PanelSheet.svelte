<script lang="ts">
  /**
   * A panel of the page that is a bottom sheet on a phone: beside the content (or wherever it is placed) on a wide
   * screen; narrower, Prismora's sheet ([popover][data-sheet], swipe down to close) opened by a button with
   * `popovertarget={id}`. `peek` keeps the page visible and undimmed above it, for controls whose effect you watch
   * (a playground's props): opening it brings the page's `[data-peek-target]` (the preview) up under the header,
   * and the sheet stops short of it.
   */
  import type { Snippet } from 'svelte';
  import { icon } from '@prismora/icons';
  import { x } from '#lib/site-icons.ts';

  let { id, title, sheet, peek = false, actions, children }: {
    id: string; title: string; sheet: boolean; peek?: boolean; actions?: Snippet; children: Snippet;
  } = $props();
  let el = $state<HTMLElement>();

  $effect(() => {
    if (!sheet || !el) return;
    const node = el;
    let undo: (() => void) | undefined;
    let alive = true;
    void import('@prismora/elements/sheet').then(({ enableSheetDrag }) => {
      if (alive) undo = enableSheetDrag(node, () => node.hidePopover());
    });
    return () => { alive = false; undo?.(); };
  });
</script>

{#if sheet}
  <div {id} bind:this={el} class="panel-sheet" popover="auto" data-sheet data-peek={peek ? '' : undefined} role="dialog" aria-labelledby="{id}-title"
    ontoggle={(e) => {
      if (!peek || e.newState !== 'open') return;
      const target = document.querySelector<HTMLElement>('[data-peek-target]');
      if (!target) return;
      const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
      const top = target.getBoundingClientRect().top - header - 8;
      if (Math.abs(top) > 4) scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }}>
    <div class="panel-head">
      <h2 class="panel-title" id="{id}-title">{title}</h2>
      {@render actions?.()}
      <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon popovertarget={id} popovertargetaction="hide" aria-label="Close {title}">{@html icon(x)}</button>
    </div>
    <div class="panel-body">{@render children()}</div>
  </div>
{:else}
  {@render children()}
{/if}

<style>
  .panel-sheet {
    box-sizing: border-box;
    max-block-size: min(70dvh, 100dvh - 6rem);
    padding-inline: var(--pm-space-4);
    border: var(--pm-border-width, 1px) solid var(--pm-sf-border);
    background: var(--pm-sf-image), var(--pm-sf-float-bg);
    -webkit-backdrop-filter: var(--pm-sf-float-backdrop);
    backdrop-filter: var(--pm-sf-float-backdrop);
    box-shadow: var(--pm-sf-modal-shadow, var(--pm-sf-float-shadow));
    color: var(--pm-color-fg);
    /* Layout lives on the element itself, not on :popover-open: a closing sheet keeps it while it slides away. */
    display: none;
    flex-direction: column;
    gap: var(--pm-space-3);
    &:popover-open { display: flex; }
  }
  /* Above the tab bar in native mode. */
  :global(:root[mobile='native']) .panel-sheet { padding-block-end: max(var(--pm-space-4), var(--pm-bottom-inset, 0px)); }
  /* Below the header and the preview (about 20rem of the screen). */
  .panel-sheet[data-peek] { max-block-size: max(14rem, 100dvh - 22rem); }
  .panel-sheet[data-peek]::backdrop { background: transparent; }
  .panel-head { display: flex; align-items: center; gap: var(--pm-space-2); }
  .panel-sheet .panel-title { flex: 1; margin: 0; font-size: var(--pm-font-size-md); font-weight: var(--pm-font-weight-semibold); }
  .panel-body { display: grid; gap: var(--pm-space-3); }
</style>
