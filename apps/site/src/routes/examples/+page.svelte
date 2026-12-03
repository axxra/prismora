<script lang="ts">
  import { EXAMPLES, type ExampleId } from '$lib/examples';
  import { THEME_NAMES } from '$lib/themes';

  let active = $state<ExampleId>('dashboard');
  let surface = $state('flat');
  let theme = $state('default');
  let mode = $state<'light' | 'dark'>('light');
  let radius = $state('rounded');
  let density = $state('comfortable');
  const current = $derived(EXAMPLES.find((e) => e.id === active)!);
</script>

<svelte:head><title>Examples — Prismora</title></svelte:head>

<div class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-10)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Examples</span>
    <h1>Real screens, any style</h1>
    <p class="pm-muted">Each screen is plain markup. Change the surface, theme, mode, radius and density below; no component code changes.</p>
  </div>

  <div class="toolbar">
    <div class="seg" role="radiogroup" aria-label="Example">
      {#each EXAMPLES as e}
        <label><input type="radio" name="ex" value={e.id} checked={active === e.id} onchange={() => (active = e.id)} />{e.label}</label>
      {/each}
    </div>
    <span class="pm-spacer"></span>
    {#each [
      { label: 'Surface', get: () => surface, set: (v: string) => (surface = v), opts: ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] },
      { label: 'Theme', get: () => theme, set: (v: string) => (theme = v), opts: THEME_NAMES },
      { label: 'Mode', get: () => mode, set: (v: string) => (mode = v as 'light' | 'dark'), opts: ['light', 'dark'] },
      { label: 'Radius', get: () => radius, set: (v: string) => (radius = v), opts: ['none', 'sharp', 'rounded', 'soft', 'pill'] },
      { label: 'Density', get: () => density, set: (v: string) => (density = v), opts: ['compact', 'comfortable', 'spacious'] },
    ] as c}
      <label class="pm-text-xs pm-muted ctl">{c.label}
        <select class="pm-select" data-size="sm" value={c.get()} onchange={(e) => c.set(e.currentTarget.value)}>
          {#each c.opts as o}<option value={o}>{o}</option>{/each}
        </select>
      </label>
    {/each}
  </div>

  <div class="frame" data-surface={surface} data-theme={theme} data-mode={mode} data-radius={radius} data-density={density}>
    {#key `${active}${surface}${theme}${mode}${radius}${density}`}
      <current.component uid="ex" />
    {/key}
  </div>
</div>

<style>
  .toolbar { display: flex; flex-wrap: wrap; gap: var(--pm-space-3); align-items: end; }
  .ctl { display: grid; gap: 2px; }
  .seg { display: flex; flex-wrap: wrap; gap: 2px; padding: 3px; border-radius: var(--pm-radius-md); background: var(--pm-color-bg-muted); }
  .seg label { position: relative; padding: .35rem .8rem; border-radius: var(--pm-radius-sm); font-size: var(--pm-font-size-sm); cursor: pointer; color: var(--pm-color-fg-muted); }
  .seg input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .seg label:has(:checked) { background: var(--pm-color-bg-surface); color: var(--pm-color-fg); box-shadow: var(--pm-elevation-1); }
  .seg label:has(:focus-visible) { outline: 2px solid var(--pm-color-ring); outline-offset: 2px; }
  .frame {
    padding: clamp(1rem, 3vw, 2.5rem); border-radius: var(--pm-radius-xl); border: 1px solid var(--pm-color-border);
    color: var(--pm-color-fg);
    background:
      radial-gradient(circle at 10% 0%, color-mix(in oklab, var(--pm-accent-5) 70%, transparent), transparent 40%),
      radial-gradient(circle at 100% 100%, color-mix(in oklab, var(--pm-secondary-5) 70%, transparent), transparent 45%),
      var(--pm-color-bg-canvas);
  }
  .frame[data-surface='neumorphic'] { background: var(--pm-color-bg-canvas); }
</style>
