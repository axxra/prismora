import { type JSX, computed } from 'fyrqo'
import './DeviceFrame.css'
import { state, watch, refTo } from '#lib/reactive.ts'
import { DEVICES, type Device } from '#lib/preview.ts'

export function DeviceFrame(props: { device: Exclude<Device, 'desktop'>; mode: string; theme: string; children: JSX.Element }) {
  'use island';
  /**
     * A tablet or phone at its real size, scaled down to fit the stage it is in (its parent), never clipped.
     * The content is usually a `PreviewFrame`.
     */

    const size = computed(() => { const { width = 0, height = 0 } = DEVICES.find((d) => d.value === props.device) ?? {}; return { width, height }; });
    const BEZEL = 12;

    const fit = state<HTMLElement | undefined>();
    const room = state({ w: 1200, h: 760 });
    watch(() => {
      const stage = fit.value?.parentElement;
      if (!stage) return;
      const ro = new ResizeObserver(([e]) => { if (e) room.value = { w: e.contentRect.width, h: e.contentRect.height }; });
      ro.observe(stage);
      return () => ro.disconnect();
    });
    const width = computed(() => size.value.width + BEZEL * 2);
    const height = computed(() => size.value.height + BEZEL * 2);
    const scale = computed(() => Math.max(0, Math.min(1, (room.value.h - 8) / height.value, (room.value.w - 8) / width.value)));
  return (
    <><div class="fit s-device-frame" style={{ "--bezel": `${BEZEL}px`, "--device-width": `${width.value}px`, "--device-height": `${height.value}px`, "--device-scale": scale.value }} ref={refTo(fit)}><div class="device" data-device={props.device}><div class="screen" data-mode={props.mode} data-theme={props.theme}><div class="status" aria-hidden="true"><span>9:41</span><span class="island"></span><span class="sys"><i></i><i></i><i></i></span></div>
<div class="view">{props.children}</div>
<span class="home" aria-hidden="true"></span></div></div></div></>
  )
}
