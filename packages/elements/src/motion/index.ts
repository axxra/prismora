/**
 * @prismora/elements/motion — motion tokens, physics-based CSS `linear()` easings and small helpers.
 * All helpers respect `prefers-reduced-motion` and the `data-motion` attribute.
 */
import { type MotionChoice, motionChoice } from '../reduced-motion';

export interface SpringOptions {
  /** Stiffness (k). Higher = snappier. */
  stiffness?: number | undefined;
  /** Damping (c). Lower = bouncier. */
  damping?: number | undefined;
  /** Mass (m). */
  mass?: number | undefined;
  /** Number of sample points in the generated curve. */
  samples?: number | undefined;
}

export interface SpringEasing {
  /** CSS `linear()` easing function. */
  easing: string;
  /** Natural settle duration in ms (use as animation/transition duration). */
  duration: number;
}

/**
 * Damped harmonic oscillator sampled into a CSS `linear()` timing function.
 * Settles when displacement and velocity drop below threshold.
 */
export function spring(opts: SpringOptions = {}): SpringEasing {
  const { stiffness = 170, damping = 18, mass = 1, samples = 40 } = opts;
  const dt = 1 / 600;
  let x = 0;
  let v = 0;
  const points: number[] = [];
  let t = 0;
  let settledFor = 0;
  // Integrate until settled (max 3s).
  const all: number[] = [];
  while (t < 3) {
    const a = (-stiffness * (x - 1) - damping * v) / mass;
    v += a * dt;
    x += v * dt;
    t += dt;
    all.push(x);
    if (Math.abs(x - 1) < 0.001 && Math.abs(v) < 0.01) {
      settledFor += dt;
      if (settledFor > 0.05) break;
    } else settledFor = 0;
  }
  for (let i = 0; i < samples; i++) {
    const idx = Math.round((i / (samples - 1)) * (all.length - 1));
    points.push(all[idx] ?? 1);
  }
  points[points.length - 1] = 1;
  const easing = `linear(${[0, ...points.slice(1)].map((p) => Math.round(p * 1000) / 1000).join(', ')})`;
  return { easing, duration: Math.round(t * 1000) };
}

export const durations = {
  instant: 50,
  fast: 120,
  normal: 200,
  moderate: 280,
  slow: 400,
  slower: 600,
} as const;

/**
 * The periods of the loops that show something is busy or live (a spinner's turn, a pulse, a sweep, a caret's
 * blink). A loop is not a motion of the duration scale: it keeps its period at any speed, and where motion is reduced
 * it turns `REDUCED_LOOP` times slower instead of stopping.
 */
const loops = { spin: 800, pulse: 1600, sweep: 1400, blink: 1100 } as const;
const REDUCED_LOOP = 3;

export const easings = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  decelerate: 'cubic-bezier(0, 0, 0, 1)',
  accelerate: 'cubic-bezier(0.3, 0, 1, 1)',
  emphasized: 'cubic-bezier(0.3, 0, 0, 1.0)',
  spring: spring({ stiffness: 260, damping: 22 }).easing,
  bounce: spring({ stiffness: 300, damping: 12 }).easing,
  gentle: spring({ stiffness: 120, damping: 18 }).easing,
} as const;

/**
 * CSS declarations for the motion tokens, derived from two parameters: the duration scale (`--pm-motion-scale`, 0 to
 * 3) and expressiveness (`--pm-motion-spring`, 0 to 1). `--pm-motion-move` is 1 where things may move and 0 where
 * they may only fade or change at once (a duration scale of 0, reduced motion, `data-motion="reduced"` or `"none"`).
 * The `--pm-transition-*` tokens are the shared vocabulary every element uses: state (colours and shadows), press,
 * enter (and exit, its reverse), indicator and expand.
 */
export function motionDeclarations(): string[] {
  const d: string[] = [];
  const scale = 'var(--pm-motion-scale, 1)';
  const s = 'var(--pm-motion-spring, 0.5)';
  const move = 'var(--pm-motion-move)';
  for (const [k, v] of Object.entries(durations)) d.push(`--pm-duration-${k}: calc(${v}ms * ${scale});`);
  for (const [k, v] of Object.entries(loops)) d.push(`--pm-loop-${k}: ${v}ms;`);
  d.push(`--pm-loop-reduced: ${REDUCED_LOOP};`);
  for (const [k, v] of Object.entries(easings)) if (!['spring', 'bounce', 'gentle'].includes(k)) d.push(`--pm-ease-${k}: ${v};`);
  d.push(
    `--pm-motion-move: calc(clamp(0, ${scale} * 100, 1) * var(--pm-motion-moves, 1));`,
    // Overshoot grows with expressiveness (none at 0); no overshoot where nothing may move.
    `--pm-ease-spring: cubic-bezier(0.3, calc(1 + 1.1 * ${s} * ${move}), 0.4, 1);`,
    `--pm-ease-bounce: cubic-bezier(0.3, calc(1 + 2 * ${s} * ${move}), 0.35, 1);`,
    `--pm-ease-gentle: cubic-bezier(0.25, calc(1 + 0.4 * ${s} * ${move}), 0.4, 1);`,
    `--pm-press-scale: calc(1 - (0.015 + 0.03 * ${s}) * ${move});`,
    `--pm-press-scale-sm: calc(1 - (0.004 + 0.012 * ${s}) * ${move});`,
    `--pm-hover-lift: calc(-1px * (1 + 2 * ${s}) * ${move});`,
    `--pm-enter-scale: calc(1 - (0.02 + 0.06 * ${s}) * ${move});`,
    `--pm-enter-distance: calc((0.25rem + 0.5rem * ${s}) * ${move});`,
    // Durations of movement: 0 where nothing may move, so a press, an indicator or a height changes at once there.
    `--pm-duration-move-fast: calc(var(--pm-duration-fast) * ${move});`,
    `--pm-duration-move: calc(var(--pm-duration-moderate) * ${move});`,
    '--pm-transition-state: color var(--pm-duration-fast) var(--pm-ease-standard), background-color var(--pm-duration-fast) var(--pm-ease-standard), border-color var(--pm-duration-fast) var(--pm-ease-standard), box-shadow var(--pm-duration-fast) var(--pm-ease-standard), outline-color var(--pm-duration-fast) var(--pm-ease-standard), outline-offset var(--pm-duration-move-fast) var(--pm-ease-standard), text-decoration-color var(--pm-duration-fast) var(--pm-ease-standard), opacity var(--pm-duration-fast) var(--pm-ease-standard);',
    '--pm-transition-press: scale var(--pm-duration-move-fast) var(--pm-ease-spring), translate var(--pm-duration-move) var(--pm-ease-spring);',
    '--pm-transition-enter: opacity var(--pm-duration-normal) var(--pm-ease-decelerate), translate var(--pm-duration-move) var(--pm-ease-spring), scale var(--pm-duration-move) var(--pm-ease-spring), display var(--pm-duration-normal), overlay var(--pm-duration-normal);',
    // An indicator travels far (across a row of tabs): the gentle overshoot, so it does not swing past its tab.
    '--pm-transition-indicator: inset var(--pm-duration-move) var(--pm-ease-gentle), translate var(--pm-duration-move) var(--pm-ease-gentle), inline-size var(--pm-duration-move) var(--pm-ease-gentle), block-size var(--pm-duration-move) var(--pm-ease-gentle), opacity var(--pm-duration-fast) var(--pm-ease-standard);',
    '--pm-transition-expand: block-size var(--pm-duration-move) var(--pm-ease-standard), opacity var(--pm-duration-normal) var(--pm-ease-standard), content-visibility var(--pm-duration-move), display var(--pm-duration-move);',
  );
  return d;
}

/**
 * Move elements to their new places and let each glide there from where it was (first, last, invert, play): `mutate`
 * changes the DOM (or starts a render and resolves when it is drawn), and every element in `els` that moved slides
 * from its old box. The speed and the distance follow the motion parameters where the elements are; where nothing
 * may move (reduced motion, a duration scale of 0) they are simply in their new places.
 */
export async function flip(els: Iterable<Element>, mutate: () => void | Promise<void>): Promise<void> {
  const list = [...els];
  const before = new Map(list.map((el) => [el, el.getBoundingClientRect()]));
  await mutate();
  // The tokens are calc() text until something uses them: a probe beside the elements reads them as a browser would.
  const parent = list[0]?.parentElement;
  if (!parent) return;
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;transition-duration:var(--pm-duration-move,0s);transition-timing-function:var(--pm-ease-spring,ease-out)';
  parent.append(probe);
  const pcs = getComputedStyle(probe);
  const ms = (Number.parseFloat(pcs.transitionDuration) || 0) * 1000;
  const easing = pcs.transitionTimingFunction || 'ease-out';
  probe.remove();
  if (ms <= 0) return;
  for (const el of list) {
    const was = before.get(el);
    if (!was || !el.isConnected || typeof (el as HTMLElement).animate !== 'function') continue;
    const now = el.getBoundingClientRect();
    const dx = was.left - now.left;
    const dy = was.top - now.top;
    if (!dx && !dy) continue;
    (el as HTMLElement).animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: ms, easing });
  }
}

export type MotionLevel = MotionChoice;

/**
 * Effective motion level for an element: the nearest `data-motion` (across shadow roots, as `reducedMotion` reads
 * it) wins, then the system setting.
 */
export function motionLevel(el: Element = document.documentElement): MotionLevel {
  return motionChoice(el);
}

/**
 * Run a DOM update inside a same-document View Transition when supported and motion is allowed.
 * Always applies the update (final state preserved) even without support.
 */
export async function withViewTransition(
  update: () => void | Promise<void>,
  opts: { types?: string[] | undefined } = {},
): Promise<void> {
  const doc = document as Document & {
    startViewTransition?: ((arg: unknown) => unknown) | undefined;
  };
  if (!doc.startViewTransition || motionLevel() !== 'full') {
    await update();
    return;
  }
  type VT = { ready: Promise<void>; updateCallbackDone: Promise<void>; finished: Promise<void> };
  let vt: VT;
  try {
    vt = (opts.types ? doc.startViewTransition({ update, types: opts.types }) : doc.startViewTransition(update)) as VT;
  } catch {
    // A browser without transition types refuses the object: the change is made without one.
    await update();
    return;
  }
  // Skipped (another transition started, the tab hidden): the update still runs, once; only the animation is lost.
  vt.ready.catch(() => {});
  vt.finished.catch(() => {});
  // An error thrown by `update` reaches the caller.
  await vt.updateCallbackDone;
  await vt.finished.catch(() => {});
}

/** Every preset (`data-animate` in CSS, `animate()` here). The type comes from this list. */
export const PRESETS = ['fade', 'scale', 'pop', 'slide-up', 'slide-down', 'slide-start', 'slide-end', 'blur'] as const;
export type Preset = (typeof PRESETS)[number];

const KEYFRAMES: Record<Preset, Keyframe[]> = {
  fade: [{ opacity: 0 }, { opacity: 1 }],
  scale: [{ opacity: 0, scale: '0.96' }, { opacity: 1, scale: '1' }],
  pop: [{ opacity: 0, scale: '0.85' }, { opacity: 1, scale: '1' }],
  'slide-up': [{ opacity: 0, translate: '0 12px' }, { opacity: 1, translate: '0 0' }],
  'slide-down': [{ opacity: 0, translate: '0 -12px' }, { opacity: 1, translate: '0 0' }],
  'slide-start': [{ opacity: 0, translate: '-16px 0' }, { opacity: 1, translate: '0 0' }],
  'slide-end': [{ opacity: 0, translate: '16px 0' }, { opacity: 1, translate: '0 0' }],
  blur: [{ opacity: 0, filter: 'blur(8px)' }, { opacity: 1, filter: 'blur(0)' }],
};

/**
 * Play a preset with the Web Animations API. Reduced motion → opacity-only; none → no-op.
 * Final state is always the element's natural style (fill: none), so content is never left hidden.
 */
export function animate(
  el: Element,
  preset: Preset,
  opts: { duration?: number | undefined; delay?: number; easing?: string | undefined; reverse?: boolean } = {},
): Animation | null {
  const level = motionLevel(el);
  if (level === 'none') return null;
  const frames = level === 'reduced' ? KEYFRAMES.fade : KEYFRAMES[preset];
  return el.animate(opts.reverse ? [...frames].reverse() : frames, {
    duration: opts.duration ?? durations.moderate,
    delay: opts.delay ?? 0,
    easing: opts.easing ?? (preset === 'pop' ? easings.spring : easings.standard),
    fill: opts.reverse ? 'forwards' : 'none',
  });
}

/** Stagger a preset across children. */
export function stagger(parent: Element, preset: Preset = 'slide-up', step = 40): Animation[] {
  return [...parent.children]
    .map((child, i) => animate(child, preset, { delay: i * step }))
    .filter((a): a is Animation => a !== null);
}
export { VERSION } from '../version';

export { TRANSITIONS, type TransitionName, type TransitionStart, type TransitionEnd, type TransitionEvents } from '../transition';
