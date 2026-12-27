import { computed } from 'fyrqo'
import { bindable, each } from '#lib/reactive.ts'
import { Raw } from '#lib/components/Raw.tsx'

interface Option<T extends string = string> { value: T; label: string; title?: string; icon?: string | undefined }

export function Segmented<T extends string>(props: { value: T; options: readonly (Option<T> | T)[]; name: string; label: string; size?: 'sm' | 'md'; full?: boolean; onchange?: (value: T) => void }) {
  /**
     * The site's one segmented control: Prismora's `<pm-segmented>` (arrow keys, a radio group for screen readers, a
     * form value). Used for device, framework, mode and option switches. An option with an `icon` (SVG markup) shows the
     * icon only; its label names it for assistive technology and as a tooltip.
     */
    
    const value = bindable(() => props.value);
    const list = computed(() => props.options.map((o): Option<T> => (typeof o === 'string' ? { value: o, label: o } : o)));
    const pick = (e: CustomEvent<{ value: string }>) => {
      const chosen = list.value.find((o) => o.value === e.detail.value);
      if (chosen) { value.value = chosen.value; props.onchange?.(chosen.value); }
    };
  return (
    <><pm-segmented name={props.name} label={props.label} size={(props.size ?? 'sm')} value={value.value} full={(props.full ?? false) || undefined} onPm-change={pick}>{each(list.value, (o) => (<><pm-segment value={o.value} label={o.icon ? o.label : undefined} title={o.title ?? (o.icon ? o.label : undefined)}>{(o.icon) ? (<><Raw html={o.icon} /></>) : (<>{o.label}</>)}</pm-segment></>))}</pm-segmented></>
  )
}
