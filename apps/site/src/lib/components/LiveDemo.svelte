<script lang="ts">
  /**
   * A component's demo drawn live in a gallery card: the real elements on the site's own theme, mode and surface, so
   * a change in Display settings shows in every card at once. It is drawn when the card comes near the window (a
   * skeleton until then and while its elements load), on a stage the size of a page column, then zoomed so the demo
   * fills the card. Only to look at: nothing in it takes focus or clicks (the card's link does).
   */
  import { tick } from 'svelte';
  import GallerySkeleton from '#lib/components/GallerySkeleton.svelte';
  import { inView } from '#lib/in-view.ts';

  let { html, stage }: { html: string; stage: { width: number; height: number; column?: string; firstOnly: boolean } } = $props();

  let box = $state<HTMLElement>();
  let width = $state(0);
  let near = $state(false);
  let ready = $state(false);
  let content = $state<HTMLElement>();
  let stageEl = $state<HTMLElement>();
  let height = $state(0);
  /** The part of the stage the demo covers (stage pixels), measured once it has drawn and whenever it resizes. */
  let area = $state<{ x: number; y: number; w: number; h: number }>();
  /** Room kept around the demo in the card, in card pixels. */
  const PAD = 12;

  function measure() {
    if (!stageEl || !content) return;
    const s = stageEl.getBoundingClientRect();
    const k = s.width / stage.width || 1;
    const boxes = [...content.children].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0 && b.height > 0);
    if (!boxes.length) return;
    const x = Math.min(...boxes.map((b) => b.left)), y = Math.min(...boxes.map((b) => b.top));
    const r = Math.max(...boxes.map((b) => b.right)), btm = Math.max(...boxes.map((b) => b.bottom));
    area = { x: (x - s.left) / k, y: (y - s.top) / k, w: (r - x) / k, h: (btm - y) / k };
  }
  /** The demo fills the card (never larger than life, never past the stage's own scale). */
  const transform = $derived.by(() => {
    if (!width || !height) return 'scale(0)';
    const base = width / stage.width;
    if (!area) return `scale(${base})`;
    const k = Math.max(base, Math.min((width - 2 * PAD) / area.w, (height - 2 * PAD) / area.h, 1));
    const tx = width / 2 - (area.x + area.w / 2) * k, ty = height / 2 - (area.y + area.h / 2) * k;
    return `translate(${tx}px, ${ty}px) scale(${k})`;
  });
  $effect(() => {
    if (!ready || !content) return;
    measure();
    const seen = new ResizeObserver(() => measure());
    for (const el of content.children) seen.observe(el);
    return () => seen.disconnect();
  });

  $effect(() => { if (box) return inView(box, (v) => { if (v) near = true; }); });
  // Shown once its elements are registered and have drawn (at most a few seconds: a slow one shows as it is).
  $effect(() => {
    if (!near || !content) return;
    let gone = false;
    void tick().then(async () => {
      const tags = [...new Set([...content!.querySelectorAll(':not(:defined)')].map((e) => e.localName))];
      await Promise.race([Promise.all(tags.map((t) => customElements.whenDefined(t))), new Promise((r) => setTimeout(r, 4000))]);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      if (!gone) ready = true;
    });
    return () => { gone = true; };
  });
</script>

<div class="live" bind:this={box} bind:clientWidth={width} bind:clientHeight={height} data-ready={ready ? '' : undefined} aria-hidden="true">
  <GallerySkeleton kind="demo" done={ready} />
  {#if near}
    <div class="stage" inert bind:this={stageEl} style:inline-size="{stage.width}px" style:block-size="{stage.height}px" style:transform={transform}>
      <div class="pm-cluster demo-content" class:first-only={stage.firstOnly} style:max-inline-size={stage.column} bind:this={content}>{@html html}</div>
    </div>
  {/if}
</div>

<style>
  .live { position: relative; aspect-ratio: 16 / 10; overflow: hidden; background-color: var(--pm-sf-page); background-image: var(--pm-sf-page-image); color: var(--pm-color-fg); }
  /* The stage is a page column at its real size, moved and scaled so its demo fills the card. */
  .stage {
    /* Physical left and top: the transform that fits it is worked out in screen coordinates (both directions). */
    position: absolute; top: 0; left: 0; transform-origin: 0 0;
    display: grid; place-items: center; padding: var(--pm-space-6); box-sizing: border-box; overflow: hidden;
    opacity: 0; transition: opacity var(--pm-duration-normal) var(--pm-ease-standard);
  }
  [data-ready] > .stage { opacity: 1; }
  .first-only > :global(:not(:first-child)) { display: none; }
</style>
