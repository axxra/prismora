import type { ColorInput } from '@prismora/elements/color'
import { toHexSafe } from './model'

export function ColorField(props: { label: string; value: ColorInput | undefined; onchange: (v: string | undefined) => void; clearable?: boolean; placeholder?: string }) {
  'use island';
  /**
     * A colour of the theme: Prismora's colour picker (<pm-color-picker>), with its swatch, hex field and popup.
     * `clearable` fields go back to their default (`undefined`) when the text is cleared.
     */
    
    
    const pick = (v: string) => { if (v) props.onchange(v); else if ((props.clearable ?? false)) props.onchange(undefined); };
  return (
    <><pm-color-picker class="cf" label={props.label} placeholder={(props.placeholder ?? 'auto')} value={props.value ? toHexSafe(props.value) : ''} onPm-input={(e: CustomEvent<{ value: string }>) => pick(e.detail.value)} onPm-change={(e: CustomEvent<{ value: string }>) => pick(e.detail.value)}></pm-color-picker></>
  )
}
