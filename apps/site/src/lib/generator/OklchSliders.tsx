import './OklchSliders.css'
import { computed } from 'fyrqo'
import { parseColor, toHex, gamutMap, inGamut } from '@prismora/elements/color'

export function OklchSliders(props: { value: string; onchange: (v: string) => void }) {
  'use island';
  const lch = computed(() => { try { return parseColor(props.value); } catch { return { l: 0.6, c: 0.2, h: 285 }; } });
    function set(k: 'l' | 'c' | 'h', v: number) {
      const next = { ...lch.value, [k]: v };
      props.onchange(toHex(gamutMap(next)));
    }
    const outOfGamut = computed(() => !inGamut(lch.value));
  return (
    <><div class="sliders s-oklch-sliders" style={`--h: ${lch.value.h ?? 0}; --l: ${lch.value.l}; --c: ${lch.value.c}`}><label>L{' '}<input class="pm-color-hue l" type="range" min="0.2" max="0.9" step="0.005" value={lch.value.l} onInput={(e) => set('l', +(e.currentTarget as HTMLInputElement).value)} /><output>{(lch.value.l * 100).toFixed(0)}%</output></label>{' '}
<label>C{' '}<input class="pm-color-hue c" type="range" min="0" max="0.37" step="0.002" value={lch.value.c} onInput={(e) => set('c', +(e.currentTarget as HTMLInputElement).value)} /><output>{lch.value.c.toFixed(3)}</output></label>{' '}
<label>H{' '}<input class="pm-color-hue h" type="range" min="0" max="360" step="1" value={lch.value.h ?? 0} onInput={(e) => set('h', +(e.currentTarget as HTMLInputElement).value)} /><output>{Math.round(lch.value.h ?? 0)}°</output></label>
{(outOfGamut.value) ? (<><span class="pm-text-xs pm-muted">Mapped into sRGB</span></>) : null}</div></>
  )
}
