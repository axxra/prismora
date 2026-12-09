import './HeroScene.css'
import { computed } from 'fyrqo'
import { each, state } from '#lib/reactive.ts'
import { EDGES, FACETS, OUTLINE, SPARK } from '@prismora/brand'
import { SITE_THEME } from '#lib/themes.ts'
import { onMount } from '#lib/reactive.ts'

export function HeroScene(props: Record<string, any>) {
  'use island';
  /**
     * Illustrated hero: white light enters the crystal and leaves as a spectrum that "becomes" UI.
     * The scene cycles real themes (data-theme), so the floating components recolour from one seed.
     * Decorative only (aria-hidden); motion runs only with prefers-reduced-motion: no-preference.
     */
    
    
    

    /** The site's own themes the scene cycles through, with their seeds (lib/themes.ts). */
    const CYCLE = [
      { theme: 'default', seed: String(SITE_THEME.seed) },
      ...(['ocean', 'sunset', 'forest', 'rose'] as const).map((theme) => ({ theme, seed: String(SITE_THEME.themes?.[theme]?.seed ?? SITE_THEME.seed) })),
    ];
    const i = state(0);
    const cur = computed(() => CYCLE[i.value]!);

    onMount(() => {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)');
      let timer: ReturnType<typeof setInterval> | undefined;
      const start = () => {
        clearInterval(timer);
        if (!reduce.matches && document.documentElement.dataset.motion !== 'none') timer = setInterval(() => { if (!document.hidden) i.value = (i.value + 1) % CYCLE.length; }, 3200);
      };
      start();
      reduce.addEventListener('change', start);
      return () => { clearInterval(timer); reduce.removeEventListener('change', start); };
    });

    const RAYS = ['accent', 'secondary', 'success', 'info', 'warning'] as const;
  return (
    <><div class="scene s-hero-scene" data-theme={cur.value.theme} aria-hidden="true" inert><svg class="art" viewBox="0 0 560 460"><defs><clipPath id="hs-clip"><path d={OUTLINE}></path></clipPath>{' '}
<linearGradient id="hs-beam" x1="0" x2="1"><stop offset="0" stop-color="var(--pm-color-fg)" stop-opacity="0"></stop><stop offset="1" stop-color="var(--pm-color-fg)" stop-opacity=".9"></stop></linearGradient>{' '}
<radialGradient id="hs-glow"><stop offset="0" stop-color="var(--pm-accent-8)" stop-opacity=".55"></stop><stop offset="1" stop-color="var(--pm-accent-8)" stop-opacity="0"></stop></radialGradient></defs>{' '}
<circle class="glow" cx="245" cy="215" r="215" fill="url(#hs-glow)"></circle>{' '}
<g class="orbits" fill="none" stroke="var(--pm-sf-control-border)" stroke-dasharray="2 9" stroke-linecap="round"><circle class="orbit a" cx="245" cy="215" r="160"></circle>{' '}
<circle class="orbit b" cx="245" cy="215" r="212"></circle></g>
{/* incoming white light */}
<path d="M-10 300 L168 246" stroke="url(#hs-beam)" stroke-width="5" stroke-linecap="round"></path>{' '}
<path class="photons" d="M-10 300 L168 246" stroke="var(--pm-color-fg)" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 26"></path>
{/* spectrum fan */}
{each(RAYS, (r, k) => { const y = 120 + k * 52; return (<>{' '}
<path d={`M312 232 L560 ${y - 10} L560 ${y + 22} Z`} fill={`var(--pm-color-${r}-solid)`} opacity=".2"></path>{' '}
<path class="ray" d={`M312 232 L556 ${y + 6}`} stroke={`var(--pm-color-${r}-solid)`} stroke-width="4" stroke-linecap="round" stroke-dasharray="14 18" style={`--k: ${k}`}></path></>) })}
{/* the crystal (same geometry as the mark), coloured by the active theme */}
<svg class="crystal" x="130" y="95" width="230" height="230" viewBox="0 0 64 64" overflow="visible"><g clip-path="url(#hs-clip)"><path d={FACETS.left} fill="color-mix(in oklab, var(--pm-accent-9) 40%, white)"></path>{' '}
<path d={FACETS.right} fill="var(--pm-accent-9)"></path>{' '}
<path d={FACETS.bottom} fill="var(--pm-secondary-8, var(--pm-accent-10))"></path>{' '}
<path class="sheen" d={FACETS.left} fill="#fff" opacity=".2"></path>{' '}
<path d={EDGES} stroke="#fff" stroke-opacity=".6" stroke-width=".5" stroke-linecap="round"></path></g>{' '}
<path class="spark" d={SPARK} fill="var(--pm-color-warning-solid)"></path></svg></svg>
{/* Floating UI: Prismora's own pieces (glass cards, a button, a switch, a badge, swatches), recoloured by the theme. */}
<div class="pm-card chip c1" data-surface="glass" data-size="sm"><span class="pm-cluster"><span class="pm-color-swatch dot" style={{ "--_c": cur.value.seed }}></span><code class="pm-text-xs">seed{' '}{cur.value.seed}</code></span></div>
<div class="chip c2"><span class="pm-button" data-size="sm">Get started</span></div>
<div class="pm-card chip c3" data-surface="glass" data-size="sm"><label class="pm-cluster"><input class="pm-switch" type="checkbox" role="switch" checked={i.value % 2 === 0} tabindex={-1} /><span class="pm-text-sm">Dark mode</span></label></div>
<div class="chip c4"><span class="pm-badge" data-tone="success" data-size="md">+12% this week</span></div>
<div class="pm-card pm-stack chip c5" data-surface="glass" data-size="sm"><span class="pm-color-swatches swatch-row">{each([3, 5, 7, 9, 11], (s) => (<><span class="pm-color-swatch" style={{ "--_c": `var(--pm-accent-${s})` }}></span></>))}</span>{' '}
<span class="pm-text-xs pm-muted">{cur.value.theme}</span></div></div></>
  )
}
