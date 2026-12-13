import './TuningPanel.css'
import { computed } from 'fyrqo'
import { deep, state, watch } from '#lib/reactive.ts'
import { icon } from '@prismora/icons'
import { rotateCcw } from '#lib/site-icons.ts'
import type { StyleControl, StyleGroup } from '@prismora/elements/theme'
import { TRANSITIONS, type TransitionName } from '@prismora/elements/motion'
import { StyleControls } from '#lib/components/StyleControls.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { type Colour, applyColour, loadColour, saveColour } from '#lib/tuning.ts'

/** The parameters of shape, space, type, icons and motion first; then light, borders and the surface's own. */
const SYSTEM: StyleGroup[] = ['radius', 'space', 'typography', 'icon', 'motion']
const SURFACE: StyleGroup[] = ['shadow', 'border', 'glass', 'gradient', 'neumorphic']

/** The user's text size: the steps of `data-text-size` (base.css), shown as the share of the root size they give. */
export const TEXT_STEPS = [
  { value: 'sm', scale: 0.9375 },
  { value: 'md', scale: 1 },
  { value: 'lg', scale: 1.125 },
  { value: 'xl', scale: 1.25 },
] as const

/** The colours from any seed: one value for the whole site (the panel's sliders, the drawer's Reset and Export). */
export const colour = deep<{ value: Colour }>({ value: {} })

/** Change the colours: an empty or undefined value goes back to the theme's own. Saved in this browser. */
export function setColour(patch: Colour): void {
  const next: Colour = { ...colour.value, ...patch }
  if (next.tokens) next.tokens = Object.fromEntries(Object.entries(next.tokens).filter(([, v]) => v))
  if (next.tokens && !Object.keys(next.tokens).length) delete next.tokens
  for (const k of Object.keys(next) as (keyof Colour)[]) if (next[k] === undefined || next[k] === '') delete next[k]
  colour.value = next
  saveColour(next)
}

const reset = (label: string, hidden: boolean, onClick: () => void) => (
  <button class="pm-button back" type="button" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon hidden={hidden} aria-label={`${label}: back to the default`} title="Back to the default" onClick={onClick} innerHTML={icon(rotateCcw)} />
)

export function TuningPanel(props: {
    /** The surface the page is drawn on: its own controls are offered. */
    surface: string;
    get: (control: StyleControl) => number | undefined;
    set: (control: StyleControl, value: number | null) => void;
    /** The user's text size (`sm`, `lg`, `xl`; null or `md`: the default) and where it goes. */
    textSize: string | null | undefined;
    setTextSize: (value: string | null) => void;
    /** The motion setting: null follows the device's reduced-motion setting, `full` always moves. */
    motion: string | null | undefined;
    setMotion: (value: string | null) => void;
  }) {
  'use island';
  /**
   * Every parameter of the system as a slider or a colour field, grouped (colour, corners, space, type, icons,
   * motion, light and the surface's own), each with its value, its unit and a way back to its default. Every change
   * shows on the whole page at once and is saved in this browser. Made of Prismora's own parts: sliders (.pm-slider),
   * switches, pm-color-picker.
   */
  watch(() => { colour.value = loadColour() })
  watch(() => { applyColour(colour.value) })
  /** The transition the motion demos open and close with (see /docs/transitions). */
  const transition = state<TransitionName>('scale')
  const chroma = computed(() => colour.value.neutralChroma ?? 0.012)
  const step = computed(() => Math.max(0, TEXT_STEPS.findIndex((s) => s.value === (props.textSize ?? 'md'))))
  const textShown = computed(() => `${+(TEXT_STEPS[step.value]!.scale * 100).toFixed(2)}%`)
  const follows = computed(() => props.motion !== 'full')
  const lead = {
    typography: () => (
      <div class="pm-field tune"><div class="tune-head"><label for="ts-textSize" title="Everything sized in rem: text, space and controls, as a browser zoom does">Page scale</label>{' '}
        <output class="pm-muted pm-tabular" for="ts-textSize">{textShown.value}</output>{' '}
        {reset('Page scale', !props.textSize || props.textSize === 'md', () => props.setTextSize(null))}</div>
        <input class="pm-slider" id="ts-textSize" type="range" min="0" max={TEXT_STEPS.length - 1} step="1" value={step.value} aria-valuetext={textShown.value}
          style={`--pm-value: ${(step.value / (TEXT_STEPS.length - 1)) * 100}%`}
          onInput={(e) => { const s = TEXT_STEPS[+(e.currentTarget as HTMLInputElement).value]; props.setTextSize(!s || s.value === 'md' ? null : s.value) }} /></div>
    ),
    motion: () => (
      <label class="tune-toggle"><input class="pm-switch" id="ts-motion-follow" type="checkbox" checked={follows.value}
        onChange={(e) => props.setMotion((e.currentTarget as HTMLInputElement).checked ? null : 'full')} />{' '}
        <span>Follow the device<small class="pm-muted">Still where the system asks for reduced motion</small></span></label>
    ),
  }
  return (
    <div class="s-tuning-panel tuning">
      <fieldset class="tuning-colour"><legend>Colour</legend>
        <div class="row color-row">
          <pm-color-picker class="tuning-seed" id="tune-seed" label="Seed colour" placeholder="From the theme" value={colour.value.seed ?? ''}
            onPm-input={(e: CustomEvent<{ value: string }>) => e.detail.value && setColour({ seed: e.detail.value })}
            onPm-change={(e: CustomEvent<{ value: string }>) => setColour({ seed: e.detail.value || undefined })}></pm-color-picker>{' '}
          {reset('Seed colour', !colour.value.seed, () => setColour({ seed: undefined }))}</div>
        <div class="pm-field tune"><div class="tune-head"><label for="tune-chroma">Grey tint</label>{' '}<output class="pm-muted pm-tabular" for="tune-chroma">{chroma.value.toFixed(3)}</output>{' '}
          {reset('Grey tint', colour.value.neutralChroma === undefined, () => setColour({ neutralChroma: undefined }))}</div>
          <input class="pm-slider" id="tune-chroma" type="range" min="0" max="0.05" step="0.001" value={chroma.value} style={`--pm-value: ${(chroma.value / 0.05) * 100}%`}
            onInput={(e) => setColour({ neutralChroma: +(e.currentTarget as HTMLInputElement).value })} /></div>
        <label class="tune-toggle"><input class="pm-switch" id="tune-contrast" type="checkbox" checked={colour.value.contrast === 'more'}
          onChange={(e) => setColour({ contrast: (e.currentTarget as HTMLInputElement).checked ? 'more' : undefined })} />{' '}<span>More contrast</span></label>
      </fieldset>
      <StyleControls id="tune-system" surface={props.surface} groups={SYSTEM} get={props.get} set={props.set} lead={lead} />
      <StyleControls id="tune" surface={props.surface} groups={SURFACE} get={props.get} set={props.set}
        getColor={(c) => colour.value.tokens?.[c.token]} setColor={(c, v) => setColour({ tokens: { ...colour.value.tokens, [c.token]: v ?? '' } })} />
      <fieldset class="tuning-motion"><legend>Motion, live</legend>
        <p class="pm-caption">Press, choose, open and close: each part moves by the motion parameters above (and not at all where motion is reduced).</p>
        <div class="pm-field"><label class="pm-label" for="tune-demo-transition">Transition of the popover and the region</label>
          <select class="pm-select" id="tune-demo-transition" data-size="sm" onChange={(e: Event) => { const v = TRANSITIONS.find((t) => t === (e.target as HTMLSelectElement).value); if (v) transition.value = v }}>
            {TRANSITIONS.map((t) => <option value={t} selected={t === transition.value}>{t}</option>)}
          </select></div>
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
    </div>
  )
}
