import './StyleControls.css'
import { computed } from 'fyrqo'
import { each } from '#lib/reactive.ts'
import { icon } from '@prismora/icons'
import { rotateCcw } from '#lib/site-icons.ts'
import type { Snippet } from '#lib/snippet.ts'
import { STYLE_COLORS, STYLE_CONTROLS, type StyleColor, type StyleControl, type StyleGroup, controlDefault, controlsFor } from '@prismora/elements/theme'

/** The key of a group's fieldset: the shadows are drawn by the light. */
const section = (group: StyleGroup) => (group === 'shadow' ? 'light' : group);
const TITLES = {
  light: 'Light and shadows', border: 'Borders', glass: 'Glass', gradient: 'Gradient', neumorphic: 'Neumorphic',
  radius: 'Corners', space: 'Space and density', typography: 'Type', icon: 'Icons', motion: 'Motion', focus: 'Focus ring',
} satisfies Record<ReturnType<typeof section>, string>;
const UNIT: Record<string, string> = { deg: '°', px: ' px', '%': '%', '': '×', rem: ' rem', em: ' em' };

/** Where colour controls read and write: both or neither (no colour controls then). */
interface ColorAccess {
  getColor: (color: StyleColor) => string | undefined;
  setColor: (color: StyleColor, value: string | null) => void;
}

export function StyleControls(props: {
    /** The surface the controls are shown for. */
    surface: string;
    /** The value a control is set to, or undefined when it is left to the theme. */
    get: (control: StyleControl) => number | undefined;
    /** Called with a number, or null to leave the control to the theme again. */
    set: (control: StyleControl, value: number | null) => void;
    /** Prefix of the field ids: unique per place it is used on a page. */
    id?: string;
    /** Only these groups (all that apply to the surface when left out). */
    groups?: StyleGroup[];
    /** Rows of the owner's own drawn first in a group's fieldset (by its key: `radius`, `typography`, `motion`, `light`…). */
    lead?: Partial<Record<string, Snippet>>;
  } & (ColorAccess | { getColor?: never; setColor?: never })) {
  'use island';
  /**
     * Sliders (and colour fields) for the style controls of a surface: light direction, shadow depth, softness and
     * strength, border width, and what the surface itself is made of. The list, the ranges and the defaults come from
     * @prismora/elements/theme (STYLE_CONTROLS), so this, the theme builder and the docs cannot disagree.
     * The owner decides where a value goes: a theme config (generator), saved preferences (site settings) or a
     * `style` attribute (docs playground).
     */
    
    
    

    

    
    

    const sections = computed(() => {
      const out: { key: ReturnType<typeof section>; title: string; controls: StyleControl[]; colors: { color: StyleColor; access: ColorAccess }[] }[] = [];
      const add = (group: StyleGroup) => {
        const key = section(group);
        let s = out.find((x) => x.key === key);
        if (!s) out.push((s = { key, title: TITLES[key], controls: [], colors: [] }));
        return s;
      };
      for (const c of controlsFor(STYLE_CONTROLS, props.surface)) if (!props.groups || props.groups.includes(c.group)) add(c.group).controls.push(c);
      const access: ColorAccess | undefined = props.getColor && props.setColor ? { getColor: props.getColor, setColor: props.setColor } : undefined;
      if (access) for (const c of controlsFor(STYLE_COLORS, props.surface)) if (!props.groups || props.groups.includes(c.group)) add(c.group).colors.push({ color: c, access });
      return out;
    });
    const shown = (c: StyleControl) => props.get(c) ?? controlDefault(c, props.surface);
    // A number without a unit is a factor (1.2×), unless it counts in whole steps (a font weight: 600).
    const text = (c: StyleControl) => (c.unit === '' ? `${+shown(c).toFixed(3)}${c.step >= 1 ? '' : '×'}` : `${+shown(c).toFixed(4)}${UNIT[c.unit]}`);
  return (
    <>{each(sections.value, (s) => (<><fieldset class="style-controls s-style-controls"><legend>{s.title}</legend>{props.lead?.[s.key]?.()}
{each(s.controls, (c) => (<>
{/* Label, value and reset on one line, the slider under them at full width. The reset shows once the value is
           changed. */}
<div class="pm-field tune"><div class="tune-head"><label for={`${(props.id ?? 'sc')}-${c.group}-${c.key}`} title={c.about}>{c.label}</label>{' '}
<output class="pm-muted pm-tabular" for={`${(props.id ?? 'sc')}-${c.group}-${c.key}`}>{text(c)}</output>{' '}
<button class="pm-button back" type="button" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon hidden={props.get(c) === undefined} aria-label={`${c.label}: back to the theme's value`} title="Back to the theme's value" onClick={() => props.set(c, null)} innerHTML={icon(rotateCcw)} /></div>
<input class="pm-slider" id={`${(props.id ?? 'sc')}-${c.group}-${c.key}`} type="range" min={c.min} max={c.max} step={c.step} value={shown(c)} data-control={c.id} onInput={(e) => props.set(c, +e.currentTarget.value)} style={`--pm-value: ${((shown(c) - c.min) / (c.max - c.min)) * 100}%`} /></div></>))}
{each(s.colors, ({ color: c, access }) => (<>
<div class="pm-field"><div class="row color-row">{/* Prismora's colour picker; empty until chosen (the theme's own colour applies). */}
<pm-color-picker class="color-field" id={`${(props.id ?? 'sc')}-${c.group}-${c.key}`} label={c.label} title={c.about} placeholder={`From the theme: ${c.default}`} value={access.getColor(c) ?? ''} data-control={c.id} onPm-input={(e: CustomEvent<{ value: string }>) => e.detail.value && access.setColor(c, e.detail.value)} onPm-change={(e: CustomEvent<{ value: string }>) => access.setColor(c, e.detail.value || null)}></pm-color-picker>{' '}
<button class="pm-button back" type="button" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon hidden={access.getColor(c) === undefined} aria-label={`${c.label}: back to the theme's value`} title="Back to the theme's value" onClick={() => access.setColor(c, null)} innerHTML={icon(rotateCcw)} /></div></div></>))}</fieldset></>))}</>
  )
}
