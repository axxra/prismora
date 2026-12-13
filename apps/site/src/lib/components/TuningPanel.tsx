import './TuningPanel.css'
import { computed } from 'fyrqo'
import { state, watch } from '#lib/reactive.ts'
import type { StyleControl, StyleGroup } from '@prismora/elements/theme'
import { TRANSITIONS, type TransitionName } from '@prismora/elements/motion'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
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
  /** The transition the motion demos open and close with (see /docs/transitions). */
  const transition = state<TransitionName>('scale')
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
      <fieldset class="tuning-motion"><legend>Motion, live</legend>
        <p class="pm-caption">Press, choose, open and close: each part moves by the motion parameters above (and not at all where motion is reduced).</p>
        <label class="pm-field">Transition of the popover and the region
          <select class="pm-select" data-size="sm" onChange={(e: Event) => { const v = TRANSITIONS.find((t) => t === (e.target as HTMLSelectElement).value); if (v) transition.value = v }}>
            {TRANSITIONS.map((t) => <option value={t} selected={t === transition.value}>{t}</option>)}
          </select>
        </label>
        <div class="tuning-demo">
          <button class="pm-button" type="button" data-variant="solid" data-size="sm" popovertarget="tune-demo-pop">Open a popover</button>
          <div class="pm-popover" id="tune-demo-pop" popover="auto" data-transition={transition.value}><p class="pm-caption">It enters and leaves as chosen above.</p></div>
          <Segmented name="tune-demo-seg" label="A segmented control" value="week" options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
          <input class="pm-switch" type="checkbox" aria-label="A switch" checked />
          <input class="pm-checkbox" type="checkbox" aria-label="A check box" checked />
        </div>
        <details class="pm-details" data-transition={transition.value}><summary>Open and close it</summary><p class="pm-caption">A region opens to the height of what it holds.</p></details>
        <div class="pm-skeleton tuning-skeleton" aria-hidden="true"></div>
      </fieldset>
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
