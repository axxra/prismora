import './TuningPanel.css'
import { computed } from 'fyrqo'
import { state, watch } from '#lib/reactive.ts'
import type { StyleControl, StyleGroup } from '@prismora/elements/theme'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { type Colour, applyColour, exportConfig, exportCss, loadColour, saveColour } from '#lib/tuning.ts'

/** The parameters of shape, space, type, icons and motion first; then light, borders and the surface's own. */
const SYSTEM: StyleGroup[] = ['radius', 'space', 'typography', 'icon', 'motion']
const SURFACE: StyleGroup[] = ['shadow', 'border', 'glass', 'gradient', 'neumorphic']

export function TuningPanel(props: {
    /** The surface the page is drawn on: its own controls are offered. */
    surface: string;
    /** What the visitor tuned (custom property → CSS value), as the site's ThemeController holds it. */
    tune: Record<string, string> | null | undefined;
    get: (control: StyleControl) => number | undefined;
    set: (control: StyleControl, value: number | null) => void;
  }) {
  'use island';
  /**
   * The live tuning panel: every parameter of the system as a slider (corners and their roles, density, spacing,
   * control height, type size and scale, heading weight, line heights, letter spacing, icons, motion, light,
   * borders, the surface's own) and the colours from any seed. Every change shows on the whole page at once and is
   * saved in this browser; the result is there to copy as CSS and as a theme config. Made of Prismora's own parts:
   * sliders (.pm-slider), pm-color-picker, a select, pm-copy-button.
   */
  const colour = state<Colour>({})
  watch(() => { colour.value = loadColour() })
  watch(() => { applyColour(colour.value) })
  const setColour = (patch: Colour) => {
    const next: Colour = { ...colour.value, ...patch }
    for (const k of Object.keys(next) as (keyof Colour)[]) if (next[k] === undefined || next[k] === '') delete next[k]
    colour.value = next
    saveColour(next)
  }
  const chroma = computed(() => colour.value.neutralChroma ?? 0.012)
  const css = computed(() => exportCss(props.tune))
  const config = computed(() => exportConfig(props.tune, colour.value))
  return (
    <div class="s-tuning-panel tuning">
      <fieldset class="tuning-colour"><legend>Colour</legend>
        <pm-color-picker class="tuning-seed" id="tune-seed" label="Seed colour" placeholder="From the theme" value={colour.value.seed ?? ''}
          onPm-input={(e: CustomEvent<{ value: string }>) => e.detail.value && setColour({ seed: e.detail.value })}
          onPm-change={(e: CustomEvent<{ value: string }>) => setColour({ seed: e.detail.value || undefined })}></pm-color-picker>
        <div class="pm-field tune"><div class="tune-head"><label for="tune-chroma">Grey tint</label><output class="pm-muted pm-tabular" for="tune-chroma">{chroma.value.toFixed(3)}</output></div>
          <input class="pm-slider" id="tune-chroma" type="range" min="0" max="0.05" step="0.001" value={chroma.value} style={`--pm-value: ${(chroma.value / 0.05) * 100}%`}
            onInput={(e) => setColour({ neutralChroma: +(e.currentTarget as HTMLInputElement).value })} /></div>
        <div class="pm-field"><label class="pm-label" for="tune-contrast">Contrast</label>
          <select class="pm-select" id="tune-contrast" data-size="sm" value={colour.value.contrast ?? ''} onChange={(e) => setColour({ contrast: ((e.currentTarget as HTMLSelectElement).value || undefined) as Colour['contrast'] })}>
            <option value="">Normal</option><option value="more">More</option></select></div>
      </fieldset>
      <StyleControls id="tune-system" surface={props.surface} groups={SYSTEM} get={props.get} set={props.set} />
      <StyleControls id="tune" surface={props.surface} groups={SURFACE} get={props.get} set={props.set} />
      <fieldset class="tuning-export"><legend>Take it with you</legend>
        <p class="pm-caption">The values above as CSS for your stylesheet, or as a theme config with the colours.</p>
        <div class="tuning-copy">
          <pm-copy-button value={css.value} label="Copy CSS" variant="soft" size="sm" show-label></pm-copy-button>
          <pm-copy-button value={config.value} label="Copy theme config" variant="soft" size="sm" show-label></pm-copy-button>
        </div>
        <pre class="tuning-out" tabindex="0" aria-label="The tuning as CSS"><code>{css.value}</code></pre>
      </fieldset>
    </div>
  )
}
