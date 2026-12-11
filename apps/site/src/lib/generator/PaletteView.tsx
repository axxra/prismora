import './PaletteView.css'
import { computed } from 'fyrqo'
import { each } from '#lib/reactive.ts'
import { toHex, ROLES, type Role } from '@prismora/elements/color'
import { resolveThemes, type ThemeConfig } from '@prismora/elements/theme'

export function PaletteView(props: { config: ThemeConfig; mode: 'light' | 'dark'; theme?: string; onpin?: (key: string, hex: string) => void }) {
  'use island';
  const palette = computed(() => {
      const all = resolveThemes(props.config);
      return (all.find((t) => t.name === (props.theme ?? 'default')) ?? all[0]!)[props.mode];
    });
    /** Copies a step's hex and says so in Prismora's toast (a swatch has no room for a label of its own). */
    async function copy(hex: string, key: string) {
      const { toast } = await import('@prismora/elements/toast');
      try {
        await navigator.clipboard.writeText(hex);
        toast({ id: 'palette-copy', title: `Copied ${hex}`, description: key, tone: 'success', duration: 2000 });
      } catch {
        toast({ id: 'palette-copy', title: 'Could not copy', description: `${key} is ${hex}`, tone: 'danger' });
      }
    }
  return (
    <><div class="pal s-palette-view" data-mode={props.mode}><span></span>
{each(Array.from({ length: 12 }, (_, i) => i + 1), (n) => (<><span class="num pm-text-xs pm-muted">{n}</span></>))}
{each(ROLES, (role) => (<><span class="role pm-text-xs pm-muted">{role}</span>
{each(palette.value.scales[role as Role], (c, i) => { const hex = toHex(c); const key = `${role}-${i + 1}`; return (<>{' '}
{' '}
<button class="pm-color-swatch sw" type="button" title={`${key} · ${hex} — click to copy${props.onpin ? ', alt-click to pin' : ''}`} aria-label={`${key} ${hex}`} onClick={(e) => (e.altKey && props.onpin ? props.onpin(key, hex) : copy(hex, key))} style={`--_c: ${hex}`}></button></>) })}</>))}</div></>
  )
}
