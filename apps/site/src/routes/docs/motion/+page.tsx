import './MotionPage.css'
import { each, state } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { PRESETS, easings, durations } from '@prismora/elements/motion'

const SCRIPT_ONLY: readonly string[] = ['slide-start', 'slide-end'];

export default function MotionPage() {
  'use island';
  const key = state(0);
    // Presets that only animate() plays: the stylesheet has no data-animate rule for them (packages/mcp/test/drift.test.ts checks this list against the CSS).
    
    const presets = PRESETS.filter((p) => !SCRIPT_ONLY.includes(p));
  return (
    <><h1 class="s-motion-page">Motion</h1>
<p class="pm-lead s-motion-page">Motion tokens scale with{' '}<code>--pm-motion-scale</code>{' '}(set by{' '}<code>data-motion</code>{' '}or the OS reduced-motion preference). Spatial movement only plays for users who have not asked for reduced motion, and the final state is always kept.</p>
<h2 class="s-motion-page" id="presets">Presets</h2>
<p class="s-motion-page">Add{' '}<code>data-animate</code>{' '}to any element. Entry plays on insertion via{' '}<code>@starting-style</code>, with no JavaScript.</p>
<div class="site-demo-box pm-stack s-motion-page"><button class="pm-button replay" data-size="sm" onClick={() => key.value++}>Replay</button>{' '}
<div class="pm-grid presets" data-stagger>{each(presets, (p) => (<><div class="pm-card" data-size="sm" data-animate={p}><code>{p}</code></div></>))}</div></div>
<h2 class="s-motion-page" id="tokens">Tokens</h2>
<table class="pm-table s-motion-page"><thead><tr><th>Duration</th><th>ms</th></tr></thead>
<tbody>{each(Object.entries(durations), ([k, v]) => (<><tr><td><code>--pm-duration-{k}</code></td><td>{v}</td></tr></>))}</tbody></table>
<table class="pm-table s-motion-page"><thead><tr><th>Easing</th><th>Value</th></tr></thead>
<tbody>{each(Object.entries(easings), ([k, v]) => (<><tr><td><code>--pm-ease-{k}</code></td><td class="ease-value"><code>{v.length > 60 ? `${v.slice(0, 60)}…)` : v}</code></td></tr></>))}</tbody></table>
<h2 class="s-motion-page" id="springs">Springs</h2>
<Code code={`import { spring } from '@prismora/elements/motion';
const { easing, duration } = spring({ stiffness: 260, damping: 22 });
el.style.transition = \`scale \${duration}ms \${easing}\`;`} />
<h2 class="s-motion-page" id="scroll-driven-and-view-transitions">Scroll-driven and view transitions</h2>
<Code code={`<section data-reveal>…</section>          <!-- reveals as it enters the viewport -->
<img data-parallax style="--pm-parallax: 30px">

import { withViewTransition, animate, stagger } from '@prismora/elements/motion';
await withViewTransition(() => list.sort());   // same-document VT when allowed
animate(card, 'pop');                           // WAAPI, reduced-motion aware`} />
<p class="s-motion-page"><code>animate()</code>{' '}plays every preset above and, from script only,{' '}{SCRIPT_ONLY.join(' and ')}.</p></>
  )
}
