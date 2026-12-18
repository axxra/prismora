import './PrismField.css'
import { attach, each, state, onMount } from '#lib/reactive.ts'
import { motionInView } from '#lib/in-view.ts'
import { FIELD_KEY } from './field.ts'

export function PrismField(props: {
    /** Where the light comes from: the start corner (headers) or the middle (centred sections). */
    origin?: 'start' | 'center';
    /** Overall strength, 0–1: lower behind dense content. */
    intensity?: number;
    /** Across the top of the page, under a page header in a centred container. */
    band?: boolean;
    /** Light running along the lattice; off where people read (the docs), so nothing crosses the text. */
    pulses?: boolean;
  }) {
  'use island';
  /**
     * Prismora's backdrop: light running through a prism. A lattice of triangular facets fans out from one point at
     * the top, under a glow of the theme's colour, and pulses of light run along its lines, each a streak of the
     * spectrum from the accent to the secondary with a bright head, as a ray leaves a facet. Every colour comes from
     * the theme, so it changes with the generator, the theme menu and light or dark mode.
     *
     * The lattice is three families of parallel lines (0°, 60° and -60°) through the same point. Each family is one
     * layer turned to its angle, and its pulses ride inside that layer, so a pulse always lies exactly on a line and
     * only its `translate` animates.
     *
     * Decorative only. Place it as the first child of a section; the section becomes its positioning box. With `band`
     * it lies across the top of the page instead (`#main` is its box), full width even where the content is centred.
     * Motion only plays when it is welcome (no reduced-motion preference, site motion not "reduced" or "none"),
     * pauses while off screen, and the button in the corner stops it on every page (WCAG 2.2.2).
     */
    
    

    

    const still = state(false);

    // More than one field can share the same page and pause preference.
    onMount(() => {
      const root = document.documentElement;
      const sync = () => { still.value = root.dataset.field === 'still'; };
      sync();
      const observer = new MutationObserver(sync);
      observer.observe(root, { attributeFilter: ['data-field'] });
      return () => observer.disconnect();
    });

    /** The pulses: which family (angle), which line of it (from the point, in lattice steps), how long a run takes,
     * where in its run it starts, its colour, and the way it runs. */
    // Every line here crosses the field whether the light is at the start corner or the middle: horizontal lines
    // below the point, 60° lines to its end side (negative), -60° lines below it (positive).
    const PULSES = [
      { angle: 0, line: 2, dur: 9, at: -1, tone: 'a', back: false },
      { angle: 0, line: 6, dur: 12, at: -7, tone: 'b', back: true },
      { angle: 0, line: 10, dur: 10, at: -4, tone: 'm', back: false },
      { angle: 0, line: 13, dur: 11, at: -9, tone: 'a', back: true },
      { angle: 60, line: -14, dur: 8, at: -3, tone: 'm', back: false },
      { angle: 60, line: -8, dur: 11, at: -9, tone: 'a', back: true },
      { angle: 60, line: -3, dur: 9.5, at: -5, tone: 'b', back: false },
      { angle: 60, line: 2, dur: 10, at: -1, tone: 'a', back: false },
      { angle: -60, line: 3, dur: 10.5, at: -2, tone: 'b', back: true },
      { angle: -60, line: 8, dur: 8.5, at: -6, tone: 'a', back: false },
      { angle: -60, line: 13, dur: 12.5, at: -10, tone: 'm', back: false },
      { angle: -60, line: 18, dur: 9, at: -4, tone: 'b', back: true },
    ] as const;
    const FAMILIES = [0, 60, -60] as const;

    function toggle() {
      still.value = !still.value;
      const root = document.documentElement;
      if (still.value) root.dataset.field = 'still'; else delete root.dataset.field;
      try { if (still.value) localStorage.setItem(FIELD_KEY, 'still'); else localStorage.removeItem(FIELD_KEY); } catch { /* private mode */ }
    }
  return (
    <><div class="pf s-prism-field" data-origin={(props.origin ?? 'start')} data-band={(props.band ?? false) || undefined} style={{ "--pf-k": (props.intensity ?? 1) }} ref={attach(motionInView)}><div class="art" aria-hidden="true"><div class="pool a"></div>
<div class="pool b"></div>
<div class="spot"></div>
{each(FAMILIES, (angle) => (<><div class="family" style={{ "rotate": `${angle}deg` }}><div class="lines"></div>
{each((props.pulses ?? true) ? PULSES.filter((p) => p.angle === angle) : [], (p, i) => (<><i class="pulse" data-tone={p.tone} data-back={p.back || undefined} style={{ "--line": p.line, "animation-duration": `${p.dur}s`, "animation-delay": `${p.at}s` }}></i></>))}</div></>))}</div>
<button class="pm-button pause" type="button" data-variant="soft" data-tone="neutral" data-size="xs" data-icon onClick={toggle} aria-label={still.value ? 'Play background animation' : 'Pause background animation'} title={still.value ? 'Play background animation' : 'Pause background animation'}>{(still.value) ? (<><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M5 3.5v9l7-4.5z" fill="currentColor"></path></svg></>) : (<><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" fill="currentColor"></path></svg></>)}</button></div></>
  )
}
