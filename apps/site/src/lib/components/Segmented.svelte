<script lang="ts" generics="T extends string">
  /**
   * The site's one segmented control: Prismora's `<pm-segmented>` (arrow keys, a radio group for screen readers, a
   * form value). Used for device, framework, mode and option switches. An option with an `icon` (SVG markup) shows the
   * icon only; its label names it for assistive technology and as a tooltip.
   */
  interface Option { value: T; label: string; title?: string; icon?: string }
  let { value = $bindable(), options, name, label, size = 'sm', full = false, onchange }:
    { value: T; options: readonly (Option | T)[]; name: string; label: string; size?: 'sm' | 'md'; full?: boolean; onchange?: (value: T) => void } = $props();
  const list = $derived(options.map((o) => (typeof o === 'string' ? { value: o, label: o } as Option : o)));
  const pick = (e: CustomEvent<{ value: string }>) => { value = e.detail.value as T; onchange?.(value); };
</script>

<pm-segmented {name} {label} {size} {value} full={full || undefined} onpm-change={pick}>
  {#each list as o (o.value)}
    <pm-segment value={o.value} label={o.icon ? o.label : undefined} title={o.title ?? (o.icon ? o.label : undefined)}>{#if o.icon}{@html o.icon}{:else}{o.label}{/if}</pm-segment>
  {/each}
</pm-segmented>
