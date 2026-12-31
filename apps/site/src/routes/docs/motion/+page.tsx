import './MotionPage.css'
import { each, state } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { PRESETS, easings, durations } from '@prismora/elements/motion'

const SCRIPT_ONLY: readonly string[] = ['slide-start', 'slide-end'];
/** Easings the stylesheet derives from expressiveness (the others are fixed curves). */
const DERIVED: readonly string[] = ['spring', 'bounce', 'gentle'];
/** The five words every element moves by: the token, what it does and the class for your own markup. */
const WORDS: [word: string, token: string, does: string, cls: string][] = [
  ['state', '--pm-transition-state', 'Colours, borders, shadows and the focus ring change smoothly (hover, checked, selected).', ''],
  ['press', '--pm-transition-press', 'A control gives a little under the pointer: scale: var(--pm-press-scale) on :active (--pm-press-scale-sm for a row of a list).', '.pm-press'],
  ['enter', '--pm-transition-enter', 'Fades in from --pm-enter-distance away and --pm-enter-scale smaller; exit is the reverse (popover, menu, dialog, drawer, sheet, tooltip, toast, listbox).', '.pm-enter'],
  ['indicator', '--pm-transition-indicator', 'The mark of the chosen tab or segment slides to the next one.', ''],
  ['expand', '--pm-transition-expand', 'A region opens to its own height (accordion, details, collapsible) where the browser can interpolate to auto, and at once elsewhere.', '.pm-expand'],
];
const DERIVED_TOKENS: [string, string][] = [
  ['--pm-motion-move', '1 where things may move; 0 at a duration scale of 0, under the reduced-motion setting and with data-motion="reduced" or "none"'],
  ['--pm-duration-move · -move-fast', '--pm-duration-moderate · -fast × --pm-motion-move: every movement uses these, so it takes no time where nothing may move'],
  ['--pm-ease-spring · -bounce · -gentle', 'cubic-bezier(…) whose overshoot is 1.1, 2 and 0.4 × --pm-motion-spring (none where nothing may move)'],
  ['--pm-press-scale · -sm', '1 − (0.015 + 0.03 × spring) and 1 − (0.004 + 0.012 × spring), × move'],
  ['--pm-enter-scale', '1 − (0.02 + 0.06 × spring) × move'],
  ['--pm-enter-distance', '(0.25rem + 0.5rem × spring) × move'],
  ['--pm-hover-lift', '−(1 + 2 × spring)px × move'],
];

export default function MotionPage() {
  'use island';
  const key = state(0);
    // Presets that only animate() plays: the stylesheet has no data-animate rule for them (packages/mcp/test/drift.test.ts checks this list against the CSS).
    
    const presets = PRESETS.filter((p) => !SCRIPT_ONLY.includes(p));
  return (
    <><h1 class="s-motion-page">Motion</h1>
<p class="pm-lead s-motion-page">Every element moves by two parameters: the duration scale{' '}<code>--pm-motion-scale</code>{' '}(0 to 3, 1 as designed) and expressiveness{' '}<code>--pm-motion-spring</code>{' '}(0 to 1, 0.5): how far things travel, how deep a press goes and how much they overshoot. Where the visitor asks for reduced motion, with{' '}<code>data-motion="reduced"</code>{' '}or at a scale of 0 nothing moves: only fades and colour changes remain, and the final state is always kept.</p>
<h2 class="s-motion-page" id="vocabulary">One vocabulary</h2>
<p class="s-motion-page">Five words, one token each, shared by every element. The classes give your own markup the same motion.</p>
<table class="pm-table s-motion-page"><thead><tr><th>Word</th><th>Token</th><th>What moves</th><th>Class</th></tr></thead>
<tbody>{each(WORDS, ([w, t, d, c]) => (<><tr><td>{w}</td><td><code>{t}</code></td><td>{d}</td><td>{c ? <code>{c}</code> : '—'}</td></tr></>))}</tbody></table>
<h2 class="s-motion-page" id="derived">Worked out from the parameters</h2>
<table class="pm-table s-motion-page"><thead><tr><th>Token</th><th>Formula</th></tr></thead>
<tbody>{each(DERIVED_TOKENS, ([t, f]) => (<><tr><td><code>{t}</code></td><td>{f}</td></tr></>))}</tbody></table>
<p class="s-motion-page">Reorders glide: a kanban card or a sortable item moves and the others slide out of its way, with{' '}<code>flip(elements, change)</code>{' '}from{' '}<code>@prismora/elements/motion</code>{' '}for your own lists.</p>
<h2 class="s-motion-page" id="presets">Presets</h2>
<p class="s-motion-page">Add{' '}<code>data-animate</code>{' '}to any element. Entry plays on insertion via{' '}<code>@starting-style</code>, with no JavaScript.</p>
<div class="site-demo-box pm-stack s-motion-page"><button class="pm-button replay" data-size="sm" onClick={() => key.value++}>Replay</button>{' '}
<div class="pm-grid presets" data-demo data-stagger>{each(presets, (p) => (<><div class="pm-card" data-size="sm" data-animate={p}><code>{p}</code></div></>))}</div></div>
<h3 id="stable-controls">Keep tap targets in place</h3>
<p>Apply entry motion to a heading or illustration. Keep buttons and form fields outside the moving element, so a tap started during scrolling lands on the same control. The slide preset respects reduced motion.</p>
<Code code={`<section>
  <h2 data-animate="slide-up">Details</h2>
  <pm-button>Open details</pm-button>
</section>`} />
<h2 class="s-motion-page" id="visibility">Pause decorative loops</h2>
<p class="s-motion-page">The marquee, carousel autoplay and typewriter wait outside the viewport or in a hidden tab. Returning to the page preserves a manual pause: the marquee and the typewriter show a Pause button on keyboard focus. For a custom decoration, combine <code>inView</code> with the browser’s visibility event. Keep controls outside the moving area and keep text readable with animation disabled.</p>
<Code code={`import { inView } from '@prismora/elements/utils/dom'
import { motionLevel } from '@prismora/elements/motion'

export function observeDecoration(el: HTMLElement) {
  let near = false
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const update = () => el.toggleAttribute('data-playing',
    near && !document.hidden && motionLevel(el) === 'full')
  const stop = inView(el, visible => { near = visible; update() })
  document.addEventListener('visibilitychange', update)
  media.addEventListener('change', update)
  return () => {
    stop()
    document.removeEventListener('visibilitychange', update)
    media.removeEventListener('change', update)
    el.removeAttribute('data-playing')
  }
}`} />
<Code lang="css" code={`.decoration { animation-play-state: paused; }
.decoration[data-playing] { animation-play-state: running; }`} />
<p class="s-motion-page">Call it after mounting, run the returned cleanup on removal and refresh it if your app changes the motion setting on an ancestor. Keep a separate pause control for loops that run alongside other content.</p>
<h2 class="s-motion-page" id="tokens">Tokens</h2>
<table class="pm-table s-motion-page"><thead><tr><th>Duration</th><th>ms</th></tr></thead>
<tbody>{each(Object.entries(durations), ([k, v]) => (<><tr><td><code>--pm-duration-{k}</code></td><td>{v}</td></tr></>))}</tbody></table>
<table class="pm-table s-motion-page"><thead><tr><th>Easing</th><th>Value</th></tr></thead>
<tbody>{each(Object.entries(easings).filter(([k]) => !DERIVED.includes(k)), ([k, v]) => (<><tr><td><code>--pm-ease-{k}</code></td><td class="ease-value"><code>{v.length > 60 ? `${v.slice(0, 60)}…)` : v}</code></td></tr></>))}</tbody></table>
<h2 class="s-motion-page" id="springs">Springs</h2>
<Code code={`import { spring } from '@prismora/elements/motion';
const { easing, duration } = spring({ stiffness: 260, damping: 22 });
el.style.transition = \`scale \${duration}ms \${easing}\`;`} />
<h2 class="s-motion-page" id="scroll-driven-and-view-transitions">Scroll-driven and view transitions</h2>
<p class="s-motion-page">Use <code>data-reveal</code> on decorative artwork. A scroll can stop partway through a fade, leaving text hard to read. Keep labels, badges and controls outside the fading element so their contrast and position stay stable.</p>
<Code code={`<img src="/illustration.svg" alt="" data-reveal>
<img src="/texture.svg" alt="" data-parallax style="--pm-parallax: 30px">

import { withViewTransition, animate, stagger } from '@prismora/elements/motion';
await withViewTransition(() => list.sort());   // same-document VT when allowed
animate(card, 'pop');                           // WAAPI, reduced-motion aware`} />
<p class="s-motion-page"><code>animate()</code>{' '}plays every preset above and, from script only,{' '}{SCRIPT_ONLY.join(' and ')}.</p></>
  )
}
