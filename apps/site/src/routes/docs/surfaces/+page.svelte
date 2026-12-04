<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import StyleControls from '$lib/components/StyleControls.svelte';
  import { STYLE_COLORS, STYLE_CONTROLS, type StyleColor, type StyleControl, controlDefault } from '@prismora/theme';

  // The playground: one surface, and the controls it has. What is set goes on the box as custom properties.
  let surface = $state('neumorphic');
  let values = $state<Record<string, number>>({});
  let colors = $state<Record<string, string>>({});
  const get = (c: StyleControl) => values[c.token];
  const set = (c: StyleControl, v: number | null) => { if (v === null) delete values[c.token]; else values[c.token] = v; };
  const getColor = (c: StyleColor) => colors[c.token];
  const setColor = (c: StyleColor, v: string | null) => { if (v === null) delete colors[c.token]; else colors[c.token] = v; };
  const declared = $derived([
    ...STYLE_CONTROLS.filter((c) => values[c.token] !== undefined).map((c) => `${c.token}: ${values[c.token]}${c.unit}`),
    ...STYLE_COLORS.filter((c) => colors[c.token] !== undefined).map((c) => `${c.token}: ${colors[c.token]}`),
  ]);
  const config = $derived.by(() => {
    const out: Record<string, Record<string, number | string>> = {};
    for (const c of STYLE_CONTROLS) if (values[c.token] !== undefined) (out[c.group] ??= {})[c.key] = values[c.token]!;
    for (const c of STYLE_COLORS) if (colors[c.token] !== undefined) (out[c.group] ??= {})[c.key] = colors[c.token]!;
    return out;
  });
  const range = (c: StyleControl) => `${c.min} to ${c.max}${c.unit === '' ? '' : ` ${c.unit}`}`;
  const standard = (c: StyleControl) => `${c.default}${c.unit}${c.defaults ? Object.entries(c.defaults).map(([s, v]) => ` (${s}: ${v}${c.unit})`).join('') : ''}`;
  const surfaces = [
    ['flat', 'Solid surfaces, hairline borders, soft elevation. The default.'],
    ['outline', 'Transparent fills with strong 3:1 borders. Great for dense tools.'],
    ['gradient', 'OKLCH gradients from the accent and secondary hues, with a sheen on solid controls.'],
    ['glass', 'Backdrop blur, translucent tint and a specular edge. Falls back to opaque with prefers-reduced-transparency or without blur support.'],
    ['neumorphic', 'Dual light/dark shadows from the canvas colour. Always keeps a visible boundary for WCAG 1.4.11.'],
  ];
</script>



<h1>Surfaces</h1>
<p class="lead">A surface is a set of inherited UI tokens (<code>--pm-sf-*</code>). Components only read these tokens, so every component supports every surface automatically.</p>

{#each surfaces as [s, d]}
  <h2 style="text-transform: capitalize">{s}</h2>
  <p>{d}</p>
  <div class="demo-box" style={s === 'neumorphic' ? 'background: var(--pm-color-bg-canvas)' : ''}>
    <div class="pm-card" data-surface={s} style="max-inline-size: 26rem">
      <div class="pm-card-title">Invite teammates</div>
      <div class="pm-field"><label for="inv-{s}">Email</label><input id="inv-{s}" class="pm-input" placeholder="name@company.com" /></div>
      <div class="pm-cluster">
        <label class="pm-check-label"><input type="checkbox" switch role="switch" class="pm-switch" checked /> Admin</label>
        <span class="pm-spacer"></span>
        <button class="pm-button" data-variant="ghost" data-tone="neutral">Cancel</button>
        <button class="pm-button">Send invite</button>
      </div>
    </div>
  </div>
{/each}

<h2 id="controls">Controls</h2>
<p>Nothing about a surface is fixed. Where the light comes from, how far, soft and dark shadows are, how wide borders are, and what glass, gradient and neumorphic surfaces are made of: each is a control you set, or leave to the theme. Try them:</p>

<div class="play">
  <div class="play-controls">
    <div class="pm-field">
      <label for="play-surface">Surface</label>
      <select id="play-surface" class="pm-select" data-size="sm" bind:value={surface}>
        {#each surfaces as [s]}<option value={s}>{s}</option>{/each}
      </select>
    </div>
    <StyleControls id="play" {surface} {get} {set} {getColor} {setColor} />
    <button type="button" class="pm-button" data-variant="soft" data-size="sm" disabled={!declared.length} onclick={() => { values = {}; colors = {}; }}>Back to the theme's values</button>
  </div>
  <div class="play-stage" data-surface={surface} style={declared.join('; ')}>
    <div class="pm-card" style="inline-size: min(100%, 24rem)">
      <div class="pm-card-title">Invite teammates</div>
      <div class="pm-field"><label for="play-email">Email</label><input id="play-email" class="pm-input" placeholder="name@company.com" /></div>
      <div class="pm-cluster">
        <label class="pm-check-label"><input type="checkbox" switch role="switch" class="pm-switch" checked /> Admin</label>
        <span class="pm-spacer"></span>
        <button class="pm-button" data-variant="ghost" data-tone="neutral">Cancel</button>
        <button class="pm-button">Send invite</button>
      </div>
    </div>
    <div class="pm-cluster">
      {#each ['1', '3', '5'] as e}<div class="pm-surface chip" data-elevation={e}>Elevation {e}</div>{/each}
    </div>
  </div>
</div>

<h3>Three ways to set them</h3>
<p><strong>In the theme</strong>, for the whole app. The <a href="/generator">generator</a> has the same sliders and writes this for you:</p>
<Code lang="js" code={`import { defineTheme } from '@prismora/theme';

export default defineTheme(${JSON.stringify({ seed: '#7c5cff', surface, ...(Object.keys(config).length ? config : { shadow: { angle: 315, depth: 1.5 } }) }, null, 2)});`} />
<p><strong>In CSS</strong>, on the root or on anything that has <code>data-surface</code> (or a component's <code>surface</code>). The nearest one wins, so one card or one section can differ from the rest:</p>
<Code lang="markup" code={`<section data-surface="${surface}" style="${declared.length ? declared.join('; ') : '--pm-light-angle: 315deg; --pm-shadow-depth: 1.5'}">
  …
</section>`} />
<p><strong>By the people who use your app</strong>, saved with their other display choices. This site's Display settings do it this way (Fine-tune):</p>
<Code lang="js" code={`import { STYLE_CONTROLS, ThemeController } from '@prismora/theme';

const theme = new ThemeController();
theme.tune({ '--pm-shadow-depth': 1.5, '--pm-light-angle': 315 });  // saved, applied before first paint next time
theme.tune({ '--pm-shadow-depth': null });                          // back to the theme's value

// STYLE_CONTROLS lists every control with its label, range, step and default: build your own sliders from it.`} />

<h3>Every control</h3>
<div class="pm-table-wrap">
  <table class="pm-table">
    <thead><tr><th>In a theme</th><th>Custom property</th><th>What it does</th><th>Range</th><th>When not set</th></tr></thead>
    <tbody>
      {#each STYLE_CONTROLS as c}
        <tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.about}{c.surfaces ? ` ${c.surfaces.join(', ')} only.` : ''}</td><td>{range(c)}</td><td>{standard(c)}</td></tr>
      {/each}
      {#each STYLE_COLORS as c}
        <tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.about}{c.surfaces ? ` ${c.surfaces.join(', ')} only.` : ''}</td><td>any colour</td><td>{c.default}</td></tr>
      {/each}
    </tbody>
  </table>
</div>
<p>Shadows are also three tokens you can read in your own CSS: <code>--pm-shadow-x</code> and <code>--pm-shadow-y</code> (the direction, times the depth) and <code>--pm-shadow-blur</code>. Every elevation (<code>--pm-elevation-1</code> to <code>5</code>) is built from them, so your own shadows can follow the same light.</p>
<p>A border narrower than one pixel, or shadows with no strength, can leave a surface without a visible edge. The defaults meet WCAG 1.4.11; check contrast again when you go below them.</p>

<h2>Usage</h2>
<Code code={`<!-- whole app -->
<html data-surface="glass">

<!-- one region or one component -->
<section data-surface="neumorphic">…</section>
<pm-card surface="gradient">…</pm-card>`} />

<h2>Token contract</h2>
<Code code={`--pm-sf-bg  --pm-sf-image  --pm-sf-border  --pm-sf-shadow  --pm-sf-backdrop
--pm-sf-control-bg  --pm-sf-control-border  --pm-sf-control-shadow
--pm-sf-raise  --pm-sf-press  --pm-sf-solid-image  --pm-sf-soft-mix`} />
<p>To create your own surface, define these tokens under a selector such as <code>[data-surface="paper"]</code>.</p>

<style>
  .play { display: grid; grid-template-columns: minmax(13rem, 15rem) minmax(0, 1fr); gap: var(--pm-space-5); margin-block: var(--pm-space-4); align-items: start; }
  .play-controls { display: grid; gap: var(--pm-space-4); }
  .play-stage { display: grid; gap: var(--pm-space-6); justify-items: center; align-content: center; min-block-size: 22rem; padding: var(--pm-space-8) var(--pm-space-5);
    border-radius: var(--pm-radius-lg); background: var(--pm-color-bg-canvas); border: var(--pm-border-width, 1px) solid var(--pm-color-border); position: sticky; inset-block-start: 5rem; }
  .play-stage[data-surface="glass"], .play-stage[data-surface="gradient"] { background: linear-gradient(135deg, var(--pm-color-accent-soft), var(--pm-color-secondary-soft)); }
  .chip { padding: var(--pm-space-3) var(--pm-space-4); font-size: var(--pm-font-size-sm); }
  @media (width < 48rem) { .play { grid-template-columns: minmax(0, 1fr); } .play-stage { position: static; order: -1; } }
</style>
