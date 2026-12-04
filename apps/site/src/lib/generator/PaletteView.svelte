<script lang="ts">
  import { toHex, ROLES, type Role } from '@prismora/color';
  import { resolveThemes, type ThemeConfig } from '@prismora/theme';
  let { config, mode, theme = 'default', onpin }:
    { config: ThemeConfig; mode: 'light' | 'dark'; theme?: string; onpin?: (key: string, hex: string) => void } = $props();
  const palette = $derived.by(() => {
    const all = resolveThemes(config);
    return (all.find((t) => t.name === theme) ?? all[0]!)[mode];
  });
  let copied = $state('');
  async function copy(hex: string, key: string) {
    await navigator.clipboard?.writeText(hex);
    copied = key;
    setTimeout(() => (copied = ''), 1200);
  }
</script>

<div class="pal" data-mode={mode}>
  <span></span>
  {#each Array.from({ length: 12 }, (_, i) => i + 1) as n}<span class="num">{n}</span>{/each}
  {#each ROLES as role (role)}
    <span class="role">{role}</span>
    {#each palette.scales[role as Role] as c, i}
      {@const hex = toHex(c)}
      {@const key = `${role}-${i + 1}`}
      <button type="button" class="sw" style="background: {hex}" title="{key} · {hex} — click to copy{onpin ? ', alt-click to pin' : ''}"
        aria-label="{key} {hex}" onclick={(e) => (e.altKey && onpin ? onpin(key, hex) : copy(hex, key))}>
        {#if copied === key}<span class="ok">✓</span>{/if}
      </button>
    {/each}
  {/each}
</div>

<style>
  .pal { display: grid; grid-template-columns: 5.5rem repeat(12, minmax(0, 1fr)); gap: 3px; padding: .75rem; border-radius: var(--pm-radius-lg); background: var(--pm-sf-page); color: var(--pm-color-fg); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); }
  .num { font-size: 10px; text-align: center; color: var(--pm-color-fg-muted); }
  .role { font-size: var(--pm-font-size-xs); text-transform: capitalize; align-self: center; color: var(--pm-color-fg-muted); }
  .sw { block-size: 1.6rem; border: 0; border-radius: 4px; cursor: pointer; display: grid; place-items: center; padding: 0; }
  .sw:focus-visible { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .ok { color: white; mix-blend-mode: difference; font-weight: 700; }
</style>
