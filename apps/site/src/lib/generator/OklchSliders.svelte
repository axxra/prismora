<script lang="ts">
  import { parseColor, toHex, gamutMap, inGamut } from '@prismora/color';
  let { value, onchange }: { value: string; onchange: (v: string) => void } = $props();
  const lch = $derived.by(() => { try { return parseColor(value); } catch { return { l: 0.6, c: 0.2, h: 285 }; } });
  function set(k: 'l' | 'c' | 'h', v: number) {
    const next = { ...lch, [k]: v };
    onchange(toHex(gamutMap(next)));
  }
  const outOfGamut = $derived(!inGamut(lch));
</script>

<div class="sliders" style="--h: {lch.h ?? 0}; --l: {lch.l}; --c: {lch.c}">
  <label>L <input type="range" min="0.2" max="0.9" step="0.005" value={lch.l} oninput={(e) => set('l', +e.currentTarget.value)} class="track l" /><output>{(lch.l * 100).toFixed(0)}%</output></label>
  <label>C <input type="range" min="0" max="0.37" step="0.002" value={lch.c} oninput={(e) => set('c', +e.currentTarget.value)} class="track c" /><output>{lch.c.toFixed(3)}</output></label>
  <label>H <input type="range" min="0" max="360" step="1" value={lch.h ?? 0} oninput={(e) => set('h', +e.currentTarget.value)} class="track h" /><output>{Math.round(lch.h ?? 0)}°</output></label>
  {#if outOfGamut}<span class="pm-text-xs pm-muted">Mapped into sRGB</span>{/if}
</div>

<style>
  .sliders { display: grid; gap: .35rem; }
  label { display: grid; grid-template-columns: 1rem 1fr 3.2rem; align-items: center; gap: .5rem; font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); font-weight: 600; }
  output { font-family: var(--pm-font-mono); text-align: end; }
  .track { appearance: none; inline-size: 100%; block-size: 1.5rem; margin: 0; border-radius: 99px; outline-offset: 2px; background-size: 100% .6rem !important; background-position: center !important; background-repeat: no-repeat !important; cursor: pointer; }
  .track::-webkit-slider-thumb { appearance: none; inline-size: 1rem; block-size: 1rem; border-radius: 50%; background: white; border: 2px solid var(--pm-color-fg); box-shadow: 0 1px 3px rgb(0 0 0 / .3); }
  .track::-moz-range-thumb { inline-size: .9rem; block-size: .9rem; border-radius: 50%; background: white; border: 2px solid var(--pm-color-fg); }
  .l { background: linear-gradient(to right in oklch, oklch(0.2 var(--c) calc(var(--h) * 1deg)), oklch(0.9 var(--c) calc(var(--h) * 1deg))); }
  .c { background: linear-gradient(to right in oklch, oklch(var(--l) 0 calc(var(--h) * 1deg)), oklch(var(--l) 0.37 calc(var(--h) * 1deg))); }
  .h { background: linear-gradient(to right in oklch longer hue, oklch(var(--l) var(--c) 0deg), oklch(var(--l) var(--c) 359deg)); }
</style>
