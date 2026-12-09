import type { JSX } from 'fyrqo'
import './DeviceFrame.css'
import { computed } from 'fyrqo'
import { state, watch } from '#lib/reactive.ts'
import type { Snippet } from '#lib/snippet.ts'
import { DEVICES, type Device } from '#lib/preview.ts'

export function DeviceFrame(props: { device: Exclude<Device, 'desktop'>; mode: string; theme: string; children: JSX.Element }) {
  'use island';
  /**
     * A tablet or phone at its real size, scaled down to fit the stage it is in (its parent), never clipped.
     * The content is usually a `PreviewFrame`.
     */
    
    

    
    const size = computed(() => DEVICES.find((d) => d.value === props.device)!);
    const BEZEL = 12;
    const STATUS = 30;

    const fit = state<HTMLElement | undefined>();
    const room = state({ w: 1200, h: 760 });
    watch(() => {
      const stage = fit.value?.parentElement;
      if (!stage) return;
      const ro = new ResizeObserver(([e]) => { room.value = { w: e!.contentRect.width, h: e!.contentRect.height }; });
      ro.observe(stage);
      return () => ro.disconnect();
    });
    const scale = computed(() => Math.min(1, (room.value.h - 8) / (size.value.height + BEZEL * 2), (room.value.w - 8) / (size.value.width + BEZEL * 2)));
  return (
    <><div class="fit s-device-frame" style={{ "inline-size": `${(size.value.width + BEZEL * 2) * scale.value}px`, "block-size": `${(size.value.height + BEZEL * 2) * scale.value}px` }} ref={(node$: Element) => { fit.value = node$ as never }}><div class="device" data-device={props.device} style={{ "--bezel": `${BEZEL}px`, "--status": `${STATUS}px`, "inline-size": `${size.value.width + BEZEL * 2}px`, "block-size": `${size.value.height + BEZEL * 2}px`, "scale": scale.value }}><div class="screen" data-mode={props.mode} data-theme={props.theme}><div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="sys"><i></i><i></i><i></i></span></div>
<div class="view" style={{ "block-size": `${size.value.height - STATUS}px` }}>{props.children}</div>
<span class="home" aria-hidden="true"></span></div></div></div></>
  )
}
