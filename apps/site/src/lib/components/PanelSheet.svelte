<script lang="ts" module>
  type Drawer = HTMLElement & { show(): void; hide(): Promise<void> | void };
  /** Opens the sheet `id` (a `<pm-drawer>`), once its element is registered. */
  export function openSheet(id: string): void {
    void customElements.whenDefined('pm-drawer').then(() => (document.getElementById(id) as Drawer | null)?.show());
  }
  /** Closes the sheet `id`. */
  export function closeSheet(id: string): void {
    void (document.getElementById(id) as Partial<Drawer> | null)?.hide?.();
  }
</script>

<script lang="ts">
  /**
   * A panel of the page that is a bottom sheet on a phone: beside the content (or wherever it is placed) on a wide
   * screen; narrower, Prismora's own bottom drawer (`<pm-drawer side="bottom">`: grab handle, swipe down to close,
   * a header with the title and the close button, a body that scrolls and a footer), as tall as its content.
   * Open it with `openSheet(id)`. `actions` go in the drawer's footer. `peek` keeps the page visible and undimmed
   * above it, for controls whose effect you watch (a playground's props): opening it brings the page's
   * `[data-peek-target]` (the preview) up under the header, and the sheet stops short of it.
   */
  import type { Snippet } from 'svelte';

  let { id, title, sheet, peek = false, actions, children }: {
    id: string; title: string; sheet: boolean; peek?: boolean; actions?: Snippet; children: Snippet;
  } = $props();

  function onOpen() {
    if (!peek) return;
    const target = document.querySelector<HTMLElement>('[data-peek-target]');
    if (!target) return;
    const header = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    const top = target.getBoundingClientRect().top - header - 8;
    if (Math.abs(top) > 4) scrollBy({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
</script>

{#if sheet}
  <pm-drawer {id} side="bottom" heading={title} class="panel-sheet" data-peek={peek ? '' : undefined} onpm-open={onOpen}>
    <div class="panel-body">{@render children()}</div>
    {#if actions}<div slot="footer" class="pm-cluster">{@render actions()}</div>{/if}
  </pm-drawer>
{:else}
  {@render children()}
{/if}

<style>
  .panel-body { display: grid; gap: var(--pm-space-3); }
  /* Peek: the page above stays clear and usable to watch, and the sheet stops below the header and the preview. */
  .panel-sheet[data-peek] {
    --pm-dialog-backdrop: transparent;
    --pm-dialog-backdrop-filter: none;
    --pm-drawer-max-size: max(14rem, 100dvh - var(--site-peek, 22rem));
  }
</style>
