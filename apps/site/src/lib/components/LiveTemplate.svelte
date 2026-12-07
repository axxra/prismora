<script lang="ts">
  /**
   * A template drawn live in a gallery card: its own preview page in a frame at a desktop size, scaled down to the
   * card, in the site's mode, theme, surface, corners and density (a change in Display settings reaches it at once).
   * The frame is made when the card first comes near the window and then kept: scrolling away and back, or a change
   * of Display settings, never draws it again; a skeleton shaped like a page shows until it has drawn once. Only to look at: the card's
   * link opens the template.
   */
  import GallerySkeleton from '#lib/components/GallerySkeleton.svelte';
  import PreviewFrame from '#lib/components/PreviewFrame.svelte';
  import { inView } from '#lib/in-view.ts';
  import { useSiteMode } from '#lib/site-mode.svelte.ts';
  import type { PreviewOptions } from '#lib/preview.ts';

  let { id, title }: { id: string; title: string } = $props();
  /** The desktop the template is drawn on before it is scaled to the card (16:10, as the card). */
  const VIEW = { width: 1280, height: 800 };

  let box = $state<HTMLElement>();
  let width = $state(0);
  let near = $state(false);
  let loaded = $state(false);
  const mode = useSiteMode();
  let look = $state({ theme: '', surface: '', radius: '', density: '' });

  $effect(() => { if (box) return inView(box, (v) => { if (v) near = true; }, '50%'); });
  // The site's own Display settings, as <html> carries them.
  $effect(() => {
    const root = document.documentElement;
    const read = () => { look = { theme: root.dataset.theme ?? '', surface: root.dataset.surface ?? '', radius: root.dataset.radius ?? '', density: root.dataset.density ?? '' }; };
    read();
    const seen = new MutationObserver(read);
    seen.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-surface', 'data-radius', 'data-density'] });
    return () => seen.disconnect();
  });
  const options = $derived<PreviewOptions>({ mode: mode.current, theme: look.theme || 'default', surface: look.surface, radius: look.radius, density: look.density, mobile: 'web' });
</script>

<div class="live" bind:this={box} bind:clientWidth={width} aria-hidden="true">
  {#if near && (width || loaded)}
    <div class="view" inert style:inline-size="{VIEW.width}px" style:block-size="{VIEW.height}px" style:scale={width / VIEW.width}>
      <PreviewFrame src="/examples/{id}/preview" title="{title} preview" {options} placeholder={false} bind:loaded />
    </div>
  {/if}
  <GallerySkeleton kind="page" done={near && loaded} />
</div>

<style>
  .live { position: relative; aspect-ratio: 16 / 10; overflow: hidden; background: var(--pm-sf-page); }
  .view { position: absolute; inset-block-start: 0; inset-inline-start: 0; transform-origin: 0 0; pointer-events: none; }
  :dir(rtl) .view { transform-origin: 100% 0; }
</style>
