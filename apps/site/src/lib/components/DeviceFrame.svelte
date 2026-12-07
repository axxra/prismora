<script lang="ts">
  /**
   * A tablet or phone at its real size, scaled down to fit the stage it is in (its parent), never clipped.
   * The content is usually a `PreviewFrame`.
   */
  import type { Snippet } from 'svelte';
  import { DEVICES, type Device } from '#lib/preview.ts';

  let { device, mode, theme, children }: { device: Exclude<Device, 'desktop'>; mode: string; theme: string; children: Snippet } = $props();
  const size = $derived(DEVICES.find((d) => d.value === device)!);
  const BEZEL = 12;
  const STATUS = 30;

  let fit: HTMLElement | undefined = $state();
  let room = $state({ w: 1200, h: 760 });
  $effect(() => {
    const stage = fit?.parentElement;
    if (!stage) return;
    const ro = new ResizeObserver(([e]) => { room = { w: e!.contentRect.width, h: e!.contentRect.height }; });
    ro.observe(stage);
    return () => ro.disconnect();
  });
  const scale = $derived(Math.min(1, (room.h - 8) / (size.height + BEZEL * 2), (room.w - 8) / (size.width + BEZEL * 2)));
</script>

<div class="fit" bind:this={fit} style:inline-size="{(size.width + BEZEL * 2) * scale}px" style:block-size="{(size.height + BEZEL * 2) * scale}px">
  <div class="device" data-device={device} style:--bezel="{BEZEL}px" style:--status="{STATUS}px" style:inline-size="{size.width + BEZEL * 2}px" style:block-size="{size.height + BEZEL * 2}px" style:scale={scale}>
    <div class="screen" data-mode={mode} data-theme={theme}>
      <div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="sys"><i></i><i></i><i></i></span></div>
      <div class="view" style:block-size="{size.height - STATUS}px">{@render children()}</div>
      <span class="home" aria-hidden="true"></span>
    </div>
  </div>
</div>

<style>
  .fit { position: relative; flex: none; }
  /* A drawing of the hardware, at the device's real size in CSS pixels (scaled as a whole to fit): its body, rim and
     glass are the colours of a phone, the same in every theme, mode and surface. Bezel and status bar come from the
     script, which sizes the screen with them. */
  .device {
    --_body: oklch(17% 0.01 285); --_rim: oklch(28% 0.015 285); --_glass: oklch(10% 0.005 285);
    --_radius: calc(var(--bezel) * 4.5); --_screen-radius: calc(var(--_radius) - var(--bezel));
    position: absolute; inset: 0 auto auto 0; transform-origin: 0 0; box-sizing: border-box; padding: var(--bezel);
    border-radius: var(--_radius); background: var(--_body);
    box-shadow: 0 0 0 var(--pm-border-width, 1px) var(--_rim), 0 0 0 calc(var(--pm-border-width, 1px) * 3) var(--_glass), var(--pm-elevation-5); /* surface: fixed, the shadow of a phone, not of a surface */
  }
  .device[data-device='tablet'] { --_radius: calc(var(--bezel) * 2.7); }
  .screen { position: relative; block-size: 100%; overflow: hidden; border-radius: var(--_screen-radius); background: var(--pm-sf-page); color: var(--pm-color-fg); }
  .status { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; block-size: var(--status); padding-inline: calc(var(--bezel) * 2.5); font-size: var(--pm-font-size-sm); font-weight: var(--pm-font-weight-semibold); }
  .island { inline-size: calc(var(--status) * 2.9); block-size: calc(var(--status) * 0.6); border-radius: var(--pm-radius-full); background: var(--_glass); }
  .device[data-device='tablet'] .island { inline-size: calc(var(--status) / 4); block-size: calc(var(--status) / 4); }
  /* Signal bars, as on the phone. */
  .sys { display: flex; justify-content: end; align-items: end; gap: var(--pm-space-0-5); }
  .sys i { inline-size: calc(var(--status) / 10); border-radius: var(--pm-radius-xs); background: currentColor; }
  .sys i:nth-child(1) { block-size: calc(var(--status) / 6); } .sys i:nth-child(2) { block-size: calc(var(--status) / 3.75); } .sys i:nth-child(3) { block-size: calc(var(--status) / 2.7); }
  .home { position: absolute; inset: auto 0 calc(var(--bezel) / 2) 0; margin-inline: auto; inline-size: 34%; block-size: calc(var(--bezel) / 3); border-radius: var(--pm-radius-full); background: color-mix(in oklab, var(--pm-color-fg) 45%, transparent); pointer-events: none; }
  .device[data-device='tablet'] .home { inline-size: 18%; }
</style>
