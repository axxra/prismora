<script lang="ts">
  import { space, radiusBase, elevation, typeScale } from '@prismora/tokens';
  const type = typeScale(1.2);
</script>



<h1>Tokens</h1>
<p class="pm-lead">Four tiers, all prefixed <code>--pm-</code>. Use the highest tier that fits: semantic and UI tokens adapt to themes, modes and surfaces automatically.</p>

<table class="pm-table">
  <thead><tr><th>Tier</th><th>Examples</th></tr></thead>
  <tbody>
    <tr><td>1 · Primitive</td><td><code>--pm-accent-9</code> <code>--pm-space-4</code> <code>--pm-radius-md</code> <code>--pm-duration-fast</code></td></tr>
    <tr><td>2 · Semantic</td><td><code>--pm-color-fg</code> <code>--pm-color-accent-solid</code> <code>--pm-color-danger-text</code> <code>--pm-color-ring</code></td></tr>
    <tr><td>3 · UI</td><td><code>--pm-sf-bg</code> <code>--pm-sf-shadow</code> <code>--pm-control-height-md</code> <code>--pm-tone-solid</code></td></tr>
    <tr><td>4 · Component</td><td><code>--pm-dialog-width</code> <code>--pm-default-button-variant</code></td></tr>
  </tbody>
</table>

<h2>Semantic colours</h2>
<div class="pm-grid colours">
  {#each ['bg-canvas', 'bg-surface', 'bg-muted', 'bg-hover', 'fg', 'fg-muted', 'border', 'border-strong', 'ring', 'accent-solid', 'accent-soft', 'accent-text', 'secondary-solid', 'success-solid', 'warning-solid', 'danger-solid', 'info-solid'] as t}
    <div class="pm-cluster colour"><span class="pm-color-swatch" style:--_c="var(--pm-color-{t})"></span><code class="pm-text-xs">--pm-color-{t}</code></div>
  {/each}
</div>

<h2>Space</h2>
<table class="pm-table"><tbody>{#each Object.entries(space) as [k, v]}<tr><td><code>--pm-space-{k}</code></td><td>{v}</td><td><span class="space-bar" style:inline-size="var(--pm-space-{k})"></span></td></tr>{/each}</tbody></table>

<h2>Radius</h2>
<div class="pm-cluster">{#each Object.keys(radiusBase) as k}<div class="radius pm-text-xs" style:border-radius="var(--pm-radius-{k})">{k}</div>{/each}</div>

<h2>Type scale (fluid)</h2>
<div class="pm-stack type-scale">{#each Object.entries(type) as [k, v]}<div style:font-size="var(--pm-font-size-{k})">{k} — The quick brown fox <code class="pm-text-xs pm-muted">{v}</code></div>{/each}</div>

<h2>Elevation</h2>
<div class="pm-cluster elevations">{#each Object.keys(elevation) as k}<div class="pm-card" data-size="sm" data-elevation={k}>{k}</div>{/each}</div>

<style>
  /* Specimens of the tokens, drawn with the tokens themselves. */
  .colours { --pm-grid-min: calc(var(--pm-space-20) * 2.75); --pm-gap: var(--pm-space-2); }
  .colour { flex-wrap: nowrap; }
  .space-bar { display: block; block-size: var(--pm-space-2-5); border-radius: var(--pm-radius-xs); background: var(--pm-color-accent-solid); }
  .radius { display: grid; place-items: center; inline-size: var(--pm-space-16); aspect-ratio: 1; border: calc(var(--pm-border-width, 1px) * 2) solid var(--pm-color-accent-border-strong); }
  .type-scale { --pm-gap: var(--pm-space-1); line-height: var(--pm-line-height-tight); }
  .elevations { --pm-gap: var(--pm-space-6); }
  .elevations .pm-card { inline-size: var(--pm-space-24); }
</style>
