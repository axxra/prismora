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
  <div class="device" data-device={device} style:inline-size="{size.width + BEZEL * 2}px" style:block-size="{size.height + BEZEL * 2}px" style:scale={scale}>
    <div class="screen" data-mode={mode} data-theme={theme}>
      <div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="sys"><i></i><i></i><i></i></span></div>
      <div class="view" style:block-size="{size.height - STATUS}px">{@render children()}</div>
      <span class="home" aria-hidden="true"></span>
    </div>
  </div>
</div>

<style>
  .fit { position: relative; flex: none; }
  .device {
    position: absolute; inset: 0 auto auto 0; transform-origin: 0 0; box-sizing: border-box; padding: 12px;
    border-radius: 3.4rem; background: #101014; box-shadow: 0 0 0 1px #2a2a33, 0 0 0 3px #050507, var(--pm-elevation-5, 0 30px 60px rgb(0 0 0 / .35)); /* surface: fixed, the shadow of a phone, not of a surface */
  }
  .device[data-device='tablet'] { border-radius: 2rem; }
  .screen { position: relative; block-size: 100%; overflow: hidden; border-radius: 2.7rem; background: var(--pm-sf-page); color: var(--pm-color-fg); }
  .device[data-device='tablet'] .screen { border-radius: 1.3rem; }
  .status { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; block-size: 30px; padding-inline: 1.9rem; font-size: 13px; font-weight: 600; }
  .island { inline-size: 5.4rem; block-size: 1.15rem; border-radius: 1rem; background: #050507; }
  .device[data-device='tablet'] .island { inline-size: .45rem; block-size: .45rem; }
  .sys { display: flex; justify-content: end; align-items: end; gap: 2px; }
  .sys i { inline-size: 3px; border-radius: 1px; background: currentColor; }
  .sys i:nth-child(1) { block-size: 5px; } .sys i:nth-child(2) { block-size: 8px; } .sys i:nth-child(3) { block-size: 11px; }
  .home { position: absolute; inset: auto 0 6px 0; margin-inline: auto; inline-size: 34%; block-size: 4px; border-radius: 4px; background: color-mix(in oklab, var(--pm-color-fg) 45%, transparent); pointer-events: none; }
  .device[data-device='tablet'] .home { inline-size: 18%; }
</style>
