<script lang="ts">
  /**
   * Sliders (and colour fields) for the style controls of a surface: light direction, shadow depth, softness and
   * strength, border width, and what the surface itself is made of. The list, the ranges and the defaults come from
   * @prismora/theme (STYLE_CONTROLS), so this, the theme builder and the docs cannot disagree.
   * The owner decides where a value goes: a theme config (generator), saved preferences (site settings) or a
   * `style` attribute (docs playground).
   */
  import { STYLE_COLORS, STYLE_CONTROLS, type StyleColor, type StyleControl, type StyleGroup, controlDefault, controlsFor } from '@prismora/theme';

  let { surface, get, set, getColor, setColor, id = 'sc', groups }: {
    /** The surface the controls are shown for. */
    surface: string;
    /** The value a control is set to, or undefined when it is left to the theme. */
    get: (control: StyleControl) => number | undefined;
    /** Called with a number, or null to leave the control to the theme again. */
    set: (control: StyleControl, value: number | null) => void;
    /** Colour controls are shown when both are given. */
    getColor?: (color: StyleColor) => string | undefined;
    setColor?: (color: StyleColor, value: string | null) => void;
    /** Prefix of the field ids: unique per place it is used on a page. */
    id?: string;
    /** Only these groups (all that apply to the surface when left out). */
    groups?: StyleGroup[];
  } = $props();

  const TITLES: Record<string, string> = { light: 'Light and shadows', border: 'Borders', glass: 'Glass', gradient: 'Gradient', neumorphic: 'Neumorphic' };
  const section = (group: StyleGroup) => (group === 'shadow' ? 'light' : group);
  const UNIT: Record<string, string> = { deg: '°', px: ' px', '%': '%', '': '×' };

  const sections = $derived.by(() => {
    const out: { key: string; title: string; controls: StyleControl[]; colors: StyleColor[] }[] = [];
    const add = (group: StyleGroup) => {
      const key = section(group);
      let s = out.find((x) => x.key === key);
      if (!s) out.push((s = { key, title: TITLES[key]!, controls: [], colors: [] }));
      return s;
    };
    for (const c of controlsFor(STYLE_CONTROLS, surface)) if (!groups || groups.includes(c.group)) add(c.group).controls.push(c);
    if (getColor && setColor) for (const c of controlsFor(STYLE_COLORS, surface)) if (!groups || groups.includes(c.group)) add(c.group).colors.push(c);
    return out;
  });
  const shown = (c: StyleControl) => get(c) ?? controlDefault(c, surface);
  const text = (c: StyleControl) => (c.unit === '' ? `${shown(c)}×` : `${shown(c)}${UNIT[c.unit]}`);
</script>

{#each sections as s (s.key)}
  <fieldset class="style-controls">
    <legend>{s.title}</legend>
    {#each s.controls as c (c.id)}
      {@const isSet = get(c) !== undefined}
      <div class="pm-field">
        <label for="{id}-{c.group}-{c.key}" title={c.about}>{c.label} <output class="pm-muted" for="{id}-{c.group}-{c.key}">{text(c)}</output></label>
        <div class="row">
          <input id="{id}-{c.group}-{c.key}" type="range" class="pm-slider" min={c.min} max={c.max} step={c.step} value={shown(c)} data-control={c.id} style="--pm-value: {((shown(c) - c.min) / (c.max - c.min)) * 100}%"
            oninput={(e) => set(c, +e.currentTarget.value)} />
          <button type="button" class="back" disabled={!isSet} aria-label="{c.label}: back to the theme's value" title="Back to the theme's value" onclick={() => set(c, null)}>↺</button>
        </div>
      </div>
    {/each}
    {#each s.colors as c (c.id)}
      {@const value = getColor!(c)}
      <div class="pm-field">
        <label for="{id}-{c.group}-{c.key}" title={c.about}>{c.label}</label>
        <div class="row">
          <input id="{id}-{c.group}-{c.key}" type="color" class="swatch" class:unset={value === undefined} value={value ?? '#808080'} data-control={c.id} oninput={(e) => setColor!(c, e.currentTarget.value)} />
          <output class="pm-muted note" for="{id}-{c.group}-{c.key}">{value ?? `From the theme: ${c.default}`}</output>
          <button type="button" class="back" disabled={value === undefined} aria-label="{c.label}: back to the theme's value" title="Back to the theme's value" onclick={() => setColor!(c, null)}>↺</button>
        </div>
      </div>
    {/each}
  </fieldset>
{/each}

<style>
  .style-controls { display: grid; gap: var(--pm-space-3); margin: 0; padding: 0; border: 0; min-inline-size: 0; }
  .style-controls legend { padding: 0; margin-block-end: var(--pm-space-2); font-size: var(--pm-font-size-xs); font-weight: var(--pm-font-weight-semibold); letter-spacing: var(--pm-tracking-wide, .04em); text-transform: uppercase; color: var(--pm-color-fg-muted); }
  .style-controls label { display: flex; justify-content: space-between; gap: var(--pm-space-2); }
  .row { display: flex; align-items: center; gap: var(--pm-space-2); }
  .row .pm-slider { flex: 1; min-inline-size: 0; }
  .swatch { flex: none; inline-size: 2.25rem; block-size: 2rem; padding: 2px; border: var(--pm-border-width, 1px) solid var(--pm-sf-control-border); border-radius: var(--pm-radius-sm); background: none; cursor: pointer; }
  /* Not chosen yet: the field shows a placeholder grey, faded so it does not read as the colour in use. */
  .swatch.unset { opacity: .45; }
  .note { flex: 1; min-inline-size: 0; font-size: var(--pm-font-size-xs); line-height: 1.35; }
  .style-controls + :global(.style-controls) { margin-block-start: var(--pm-space-2); }
  .back { flex: none; inline-size: 1.75rem; block-size: 1.75rem; display: grid; place-items: center; border: 0; border-radius: var(--pm-radius-sm); background: none; color: var(--pm-color-fg-muted); font: inherit; line-height: 1; cursor: pointer; }
  .back:hover:not(:disabled) { background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); color: var(--pm-color-fg); }
  .back:active:not(:disabled) { background: var(--pm-sf-active); }
  .back:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 1px; }
  .back:disabled { opacity: .35; cursor: default; }
</style>
