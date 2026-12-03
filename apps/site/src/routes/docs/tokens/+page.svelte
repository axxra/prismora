<script lang="ts">
  import { space, radiusBase, elevation, typeScale } from '@prismora/tokens';
  const type = typeScale(1.2);
</script>

<svelte:head><title>Tokens — Prismora</title></svelte:head>

<h1>Tokens</h1>
<p class="lead">Four tiers, all prefixed <code>--pm-</code>. Use the highest tier that fits: semantic and UI tokens adapt to themes, modes and surfaces automatically.</p>

<table>
  <thead><tr><th>Tier</th><th>Examples</th></tr></thead>
  <tbody>
    <tr><td>1 · Primitive</td><td><code>--pm-accent-9</code> <code>--pm-space-4</code> <code>--pm-radius-md</code> <code>--pm-duration-fast</code></td></tr>
    <tr><td>2 · Semantic</td><td><code>--pm-color-fg</code> <code>--pm-color-accent-solid</code> <code>--pm-color-danger-text</code> <code>--pm-color-ring</code></td></tr>
    <tr><td>3 · UI</td><td><code>--pm-sf-bg</code> <code>--pm-sf-shadow</code> <code>--pm-control-height-md</code> <code>--pm-tone-solid</code></td></tr>
    <tr><td>4 · Component</td><td><code>--pm-dialog-width</code> <code>--pm-default-button-variant</code></td></tr>
  </tbody>
</table>

<h2>Semantic colours</h2>
<div class="pm-grid" style="--pm-grid-min: 11rem; --pm-gap: .5rem">
  {#each ['bg-canvas', 'bg-surface', 'bg-muted', 'bg-hover', 'fg', 'fg-muted', 'border', 'border-strong', 'ring', 'accent-solid', 'accent-soft', 'accent-text', 'secondary-solid', 'success-solid', 'warning-solid', 'danger-solid', 'info-solid'] as t}
    <div class="pm-cluster" style="flex-wrap: nowrap"><span class="swatch" style="inline-size: 2rem; aspect-ratio: 1; background: var(--pm-color-{t})"></span><code class="pm-text-xs">--pm-color-{t}</code></div>
  {/each}
</div>

<h2>Space</h2>
<table><tbody>{#each Object.entries(space) as [k, v]}<tr><td><code>--pm-space-{k}</code></td><td>{v}</td><td><span style="display:block;block-size:.6rem;inline-size:{v};background:var(--pm-color-accent-solid);border-radius:2px"></span></td></tr>{/each}</tbody></table>

<h2>Radius</h2>
<div class="pm-cluster">{#each Object.keys(radiusBase) as k}<div style="inline-size:4rem;aspect-ratio:1;border:2px solid var(--pm-color-accent-border-strong);border-radius:var(--pm-radius-{k});display:grid;place-items:center" class="pm-text-xs">{k}</div>{/each}</div>

<h2>Type scale (fluid)</h2>
<div class="pm-stack" style="--pm-gap: .25rem">{#each Object.entries(type) as [k, v]}<div style="font-size: var(--pm-font-size-{k}); line-height: 1.2">{k} — The quick brown fox <code class="pm-text-xs pm-muted">{v}</code></div>{/each}</div>

<h2>Elevation</h2>
<div class="pm-cluster" style="gap: 1.5rem">{#each Object.keys(elevation) as k}<div class="pm-card" data-size="sm" data-elevation={k} style="inline-size: 6rem">{k}</div>{/each}</div>
