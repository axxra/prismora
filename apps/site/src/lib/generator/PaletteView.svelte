<script lang="ts">
  import { toHex, ROLES, type Role } from '@prismora/color';
  import { resolveThemes, type ThemeConfig } from '@prismora/theme';
  let { config, mode, theme = 'default', onpin }:
    { config: ThemeConfig; mode: 'light' | 'dark'; theme?: string; onpin?: (key: string, hex: string) => void } = $props();
  const palette = $derived.by(() => {
    const all = resolveThemes(config);
    return (all.find((t) => t.name === theme) ?? all[0]!)[mode];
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
</script>

<div class="pal" data-mode={mode}>
  <span></span>
  {#each Array.from({ length: 12 }, (_, i) => i + 1) as n (n)}<span class="num pm-text-xs pm-muted">{n}</span>{/each}
  {#each ROLES as role (role)}
    <span class="role pm-text-xs pm-muted">{role}</span>
    {#each palette.scales[role as Role] as c, i}
      {@const hex = toHex(c)}
      {@const key = `${role}-${i + 1}`}
      <button type="button" class="pm-color-swatch sw" style="--_c: {hex}" title="{key} · {hex} — click to copy{onpin ? ', alt-click to pin' : ''}"
        aria-label="{key} {hex}" onclick={(e) => (e.altKey && onpin ? onpin(key, hex) : copy(hex, key))}></button>
    {/each}
  {/each}
</div>

<style>
  /* One row per role: its name, then its twelve steps as Prismora's colour swatches, as wide as their column. */
  .pal { display: grid; grid-template-columns: max-content repeat(12, minmax(0, 1fr)); gap: var(--pm-space-0-5) var(--pm-space-1); padding: var(--pm-space-3); border-radius: var(--pm-radius-lg); background: var(--pm-sf-page); color: var(--pm-color-fg); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .num { text-align: center; }
  .role { text-transform: capitalize; align-self: center; padding-inline-end: var(--pm-space-2); }
  .sw { inline-size: auto; block-size: var(--pm-control-height-sm); }
</style>
