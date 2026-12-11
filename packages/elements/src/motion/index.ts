/**
 * @prismora/elements/motion — motion tokens, physics-based CSS `linear()` easings and small helpers.
 * All helpers respect `prefers-reduced-motion` and the `data-motion` attribute.
 */

export interface SpringOptions {
  /** Stiffness (k). Higher = snappier. */
  stiffness?: number;
  /** Damping (c). Lower = bouncier. */
  damping?: number;
  /** Mass (m). */
  mass?: number;
  /** Number of sample points in the generated curve. */
  samples?: number;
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

export const easings = {
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  decelerate: 'cubic-bezier(0, 0, 0, 1)',
  accelerate: 'cubic-bezier(0.3, 0, 1, 1)',
  emphasized: 'cubic-bezier(0.3, 0, 0, 1.0)',
  spring: spring({ stiffness: 260, damping: 22 }).easing,
  bounce: spring({ stiffness: 300, damping: 12 }).easing,
  gentle: spring({ stiffness: 120, damping: 18 }).easing,
} as const;

/** CSS declarations for motion tokens (scaled by --pm-motion-scale: 0 | 0.5 | 1). */
export function motionDeclarations(): string[] {
  const d: string[] = [];
  for (const [k, v] of Object.entries(durations))
    d.push(`--pm-duration-${k}: calc(${v}ms * var(--pm-motion-scale, 1));`);
  for (const [k, v] of Object.entries(easings)) d.push(`--pm-ease-${k}: ${v};`);
  return d;
}

export type MotionLevel = 'none' | 'reduced' | 'full';

/** Effective motion level for an element (data-motion attribute wins, then OS preference). */
export function motionLevel(el: Element = document.documentElement): MotionLevel {
  const attr = el.closest('[data-motion]')?.getAttribute('data-motion');
  if (attr === 'none' || attr === 'reduced' || attr === 'full') return attr;
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
}

/**
 * Run a DOM update inside a same-document View Transition when supported and motion is allowed.
 * Always applies the update (final state preserved) even without support.
 */
export async function withViewTransition(
  update: () => void | Promise<void>,
  opts: { types?: string[] } = {},
): Promise<void> {
  const doc = document as Document & {
    startViewTransition?: (arg: unknown) => unknown;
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
  opts: { duration?: number; delay?: number; easing?: string; reverse?: boolean } = {},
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
