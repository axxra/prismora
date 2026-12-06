<script lang="ts" generics="T extends string">
  /**
   * The site's one segmented control: Prismora's `.pm-segmented` CSS on native radios (keyboard, forms and
   * screen readers come from the browser). Used for device, framework, mode and option switches. An option with an
   * `icon` (SVG markup) shows the icon only; its label names it for assistive technology and as a tooltip.
   */
  interface Option { value: T; label: string; title?: string; icon?: string }
  let { value = $bindable(), options, name, label, size = 'sm', full = false, onchange }:
    { value: T; options: readonly (Option | T)[]; name: string; label: string; size?: 'sm' | 'md'; full?: boolean; onchange?: (value: T) => void } = $props();
  const list = $derived(options.map((o) => (typeof o === 'string' ? { value: o, label: o } as Option : o)));
</script>

<div class="pm-segmented seg" data-size={size} data-full={full ? '' : undefined} role="radiogroup" aria-label={label}>
  {#each list as o (o.value)}
    <label class="pm-segment" data-checked={value === o.value ? '' : undefined} data-icon={o.icon ? '' : undefined} title={o.title ?? (o.icon ? o.label : undefined)}>
      <input type="radio" {name} value={o.value} checked={value === o.value} onchange={() => { value = o.value; onchange?.(o.value); }} />
      {#if o.icon}{@html o.icon}<span class="pm-visually-hidden">{o.label}</span>{:else}{o.label}{/if}
    </label>
  {/each}
</div>

<style>
  .seg { max-inline-size: 100%; flex-wrap: wrap; }
  .pm-segment { position: relative; }
  .pm-segment[data-icon] { padding-inline: 0.55em; }
  .pm-segment[data-icon] :global(svg) { inline-size: 1.05em; block-size: 1.05em; }
  input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
  .pm-segment:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
</style>
