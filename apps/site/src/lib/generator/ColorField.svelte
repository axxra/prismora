<script lang="ts">
  /**
   * A colour of the theme: Prismora's colour picker (<pm-color-picker>), with its swatch, hex field and popup.
   * `clearable` fields go back to their default (`undefined`) when the text is cleared.
   */
  import { toHexSafe } from './model';
  let { label, value, onchange, clearable = false, placeholder = 'auto' }:
    { label: string; value: string | undefined; onchange: (v: string | undefined) => void; clearable?: boolean; placeholder?: string } = $props();
  const pick = (v: string) => { if (v) onchange(v); else if (clearable) onchange(undefined); };
</script>

<pm-color-picker class="cf" {label} {placeholder} value={value ? toHexSafe(value) : ''}
  onpm-input={(e: CustomEvent<{ value: string }>) => pick(e.detail.value)}
  onpm-change={(e: CustomEvent<{ value: string }>) => pick(e.detail.value)}></pm-color-picker>
