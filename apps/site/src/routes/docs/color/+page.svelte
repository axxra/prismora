<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import { generatePalette, toHex, ROLES } from '@prismora/color';
  const light = generatePalette({ seed: '#7c5cff', mode: 'light' });
  const dark = generatePalette({ seed: '#7c5cff', mode: 'dark' });
  const steps = [
    ['1–2', 'App and subtle backgrounds'],
    ['3–5', 'Component backgrounds: normal, hover, active'],
    ['6–8', 'Borders: subtle, normal, strong (8 meets 3:1)'],
    ['9–10', 'Solid fills: normal, hover'],
    ['11', 'Low-contrast text (≥ 4.5:1)'],
    ['12', 'High-contrast text (≥ 7:1)'],
  ];
</script>

<svelte:head><title>Colour engine — Prismora</title></svelte:head>

<h1>Colour engine</h1>
<p class="lead"><code>@prismora/color</code> generates perceptually even 12-step scales in OKLCH, maps them into the sRGB gamut, and checks every text and boundary pair against WCAG 2.x. APCA is reported for information.</p>

<h2>Scale roles</h2>
<table>
  <thead><tr><th>Steps</th><th>Use</th></tr></thead>
  <tbody>{#each steps as [s, d]}<tr><td>{s}</td><td>{d}</td></tr>{/each}</tbody>
</table>

<h2>Generated from <code>#7c5cff</code></h2>
{#each [['Light', light], ['Dark', dark]] as [label, p]}
  <h3>{label}</h3>
  <div class="scales" data-mode={label === 'Dark' ? 'dark' : 'light'}>
    {#each ROLES as role}
      <span class="pm-text-xs pm-muted role">{role}</span>
      {#each (p as typeof light).scales[role] as c, i}
        <span class="swatch" style="background:{toHex(c)}" title="{role}-{i + 1} {toHex(c)}"></span>
      {/each}
    {/each}
  </div>
{/each}

<h2>API</h2>
<Code code={`import { generatePalette, auditPalette, toHex, extractColors } from '@prismora/color';

const p = generatePalette({ seed: '#7c5cff', mode: 'dark', harmony: 'triadic' });
p.scales.accent[8];          // step 9 (OKLCH object)
p.semantic['accent-on-solid'];

auditPalette(p).filter((c) => !c.pass); // [] — guaranteed by the test-suite

// Brand colours from a logo (ImageData.data)
extractColors(imageData.data, { count: 5 })[0].color;`} />

<h2>Why generated in JavaScript?</h2>
<p>Browsers do not yet gamut-map relative colours, so deriving tints with <code>oklch(from …)</code> in CSS gives unpredictable results for vivid seeds. Prismora computes scales ahead of time (at build time or in the generator) with proper gamut mapping, and only uses <code>color-mix(in oklab, …)</code> at runtime for translucency.</p>

<style>
  .scales { display: grid; grid-template-columns: 6rem repeat(12, 1fr); gap: 4px; align-items: center; padding: var(--pm-space-3); border-radius: var(--pm-radius-lg); background: var(--pm-color-bg-canvas); }
  .role { text-transform: capitalize; }
</style>
