/**
 * The style controls: every number and colour a surface is drawn with that an app may want to choose for itself.
 * Where the light comes from, how far, soft and dark shadows are, how wide borders are, and what glass, gradient
 * and neumorphic surfaces are made of.
 *
 * Each control is one custom property. The system never declares it: the CSS that reads it carries what applies
 * when it is not set. So it can be set anywhere, and the nearest one wins:
 * - in a theme config (`shadow: { depth: 1.5 }`), which writes it on the theme's root;
 * - in CSS or a `style` attribute, on the root or on any element that has `data-surface` (or a component's
 *   `surface`): surfaces and shadows are worked out again there;
 * - by a visitor, saved with their other preferences (`ThemeController.set({ tune })`).
 *
 * This one list is what the theme builder, the saved preferences, the generator, the site's settings and the docs
 * read. They cannot disagree about a name, a range or a default.
 *
 * No colour engine here: the browser build of the runtime controller imports this file.
 */
import type { ColorInput } from '@prismora/color';

import type { Surface as SurfaceName } from './surfaces';

export const STYLE_GROUPS = ['shadow', 'border', 'glass', 'gradient', 'neumorphic'] as const;
export type StyleGroup = (typeof STYLE_GROUPS)[number];

export interface StyleControl {
  /** Where it is set in a theme config: `shadow.depth`. */
  id: string;
  group: StyleGroup;
  key: string;
  /** The custom property it writes. */
  token: `--pm-${string}`;
  label: string;
  /** One sentence for docs and hints. */
  about: string;
  unit: '' | 'deg' | 'px' | '%';
  min: number;
  max: number;
  step: number;
  /** What applies when it is not set. */
  default: number;
  /** Surfaces where another value applies when it is not set. */
  defaults?: Partial<Record<SurfaceName, number>>;
  /** The surfaces it changes. Every surface when left out. */
  surfaces?: readonly SurfaceName[];
}

export interface StyleColor {
  id: string;
  group: StyleGroup;
  key: string;
  token: `--pm-${string}`;
  label: string;
  about: string;
  /** What applies when it is not set, in words. */
  default: string;
  surfaces?: readonly SurfaceName[];
}

/** The keys of a group in `StyleOptions` (below): its numbers and its colours. A control the theme config cannot set is a type error. */
type Options<G extends StyleGroup> = Required<NonNullable<StyleOptions[G]>>;
type NumberKey<G extends StyleGroup> = { [K in keyof Options<G>]: Options<G>[K] extends number ? K : never }[keyof Options<G>] & string;
type ColorKey<G extends StyleGroup> = Exclude<keyof Options<G> & string, NumberKey<G>>;

const control = <G extends StyleGroup>(group: G, key: NumberKey<G>, token: `--pm-${string}`, label: string, about: string, range: [min: number, max: number, step: number, unit: StyleControl['unit']], def: number, more: Partial<StyleControl> = {}): StyleControl =>
  ({ id: `${group}.${key}`, group, key, token, label, about, min: range[0], max: range[1], step: range[2], unit: range[3], default: def, ...more });
const color = <G extends StyleGroup>(group: G, key: ColorKey<G>, token: `--pm-${string}`, label: string, about: string, def: string, surfaces?: readonly SurfaceName[]): StyleColor =>
  ({ id: `${group}.${key}`, group, key, token, label, about, default: def, ...(surfaces && { surfaces }) });

const times: [number, number, number, ''] = [0, 3, 0.05, ''];

export const STYLE_CONTROLS: readonly StyleControl[] = [
  control('shadow', 'angle', '--pm-light-angle', 'Light direction', 'Where the light comes from: 0 is above (shadows fall straight down), 90 from the right, 315 from the top left. Shadows, glass and gloss highlights follow it.', [0, 360, 5, 'deg'], 0, { defaults: { neumorphic: 315 } }),
  control('shadow', 'depth', '--pm-shadow-depth', 'Shadow depth', 'How far shadows reach: 1 as designed, 0 no shadows, 2 twice as far.', times, 1),
  control('shadow', 'softness', '--pm-shadow-softness', 'Shadow softness', 'How much shadows blur: 1 as designed, 0 a hard edge.', times, 1),
  control('shadow', 'strength', '--pm-shadow-strength', 'Shadow strength', 'How dark shadows are: 1 as designed, 0 invisible.', times, 1),
  control('border', 'width', '--pm-border-width', 'Border width', 'The line around surfaces, fields and controls, in pixels.', [0, 4, 0.5, 'px'], 1),

  control('glass', 'blur', '--pm-glass-blur', 'Blur', 'How much the glass blurs what is behind it.', [0, 60, 1, 'px'], 18, { surfaces: ['glass'] }),
  control('glass', 'opacity', '--pm-glass-opacity', 'Opacity', 'How much of the glass is its own colour: 100 is solid.', [0, 100, 1, '%'], 58, { surfaces: ['glass'] }),
  control('glass', 'saturation', '--pm-glass-saturation', 'Saturation', 'How vivid the colours behind the glass become: 100 leaves them as they are.', [100, 300, 5, '%'], 170, { surfaces: ['glass'] }),
  control('glass', 'sheen', '--pm-glass-sheen', 'Sheen', 'The highlight across the glass: 1 as designed, 0 none.', times, 1, { surfaces: ['glass'] }),
  control('glass', 'edge', '--pm-glass-edge', 'Edge', 'How bright the rim of the glass is: 1 as designed, 0 none.', times, 1, { surfaces: ['glass'] }),
  control('glass', 'backdrop', '--pm-glass-backdrop', 'Backdrop', 'How much colour the page behind the glass carries: 1 as designed, 0 a plain page.', times, 1, { surfaces: ['glass'] }),

  control('gradient', 'angle', '--pm-gradient-angle', 'Direction', 'The direction the gradient runs in, like a CSS gradient: 180 runs down, 90 to the right.', [0, 360, 5, 'deg'], 150, { surfaces: ['gradient'] }),
  control('gradient', 'strength', '--pm-gradient-strength', 'Strength', 'How much colour the gradient carries: 1 as designed, 0 none.', [0, 1.3, 0.05, ''], 1, { surfaces: ['gradient'] }),
  control('gradient', 'sheen', '--pm-gradient-sheen', 'Gloss', 'The gloss on buttons and other solid fills: 1 as designed, 0 none.', times, 1, { surfaces: ['gradient'] }),

  control('neumorphic', 'highlight', '--pm-neu-highlight', 'Highlight', 'How bright the lit edge is: 1 as designed, 0 none. Shadow strength sets the shaded edge.', times, 1, { surfaces: ['neumorphic'] }),
  control('neumorphic', 'curve', '--pm-neu-curve', 'Curve', 'The shape of the face: 0 flat, 1 rounded out (convex), -1 hollowed (concave).', [-1, 1, 0.05, ''], 0, { surfaces: ['neumorphic'] }),
];

export const STYLE_COLORS: readonly StyleColor[] = [
  color('shadow', 'color', '--pm-shadow-ink', 'Shadow colour', 'The colour shadows are made of. Strength decides how much of it shows.', 'a dark tone of the neutral hue, black in dark mode'),
  color('glass', 'tint', '--pm-glass-tint', 'Tint', 'The colour of the glass.', 'the surface colour', ['glass']),
  color('gradient', 'from', '--pm-gradient-from', 'From', 'The colour the gradient starts with.', 'the soft accent colour', ['gradient']),
  color('gradient', 'to', '--pm-gradient-to', 'To', 'The colour the gradient ends with.', 'the soft secondary colour', ['gradient']),
  color('neumorphic', 'light', '--pm-neu-light', 'Highlight colour', 'The colour of the lit edge.', 'white', ['neumorphic']),
  color('neumorphic', 'base', '--pm-neu-base', 'Base colour', 'The colour of the page and of everything made from it.', 'the canvas colour, a tone darker in light mode and lighter in dark mode', ['neumorphic']),
];

/** Shadows, borders and the make-up of each surface, as a theme config sets them. Every key is optional. */
export interface StyleOptions {
  /** Shadows of every surface. `angle`: where the light comes from, in degrees (0 above, 90 from the right). `depth`, `softness`, `strength`: 1 as designed. */
  shadow?: { angle?: number; depth?: number; softness?: number; strength?: number; color?: ColorInput };
  /** `width` of the line around surfaces, fields and controls, in pixels. */
  border?: { width?: number };
  /** Glass: `blur` in pixels, `opacity` and `saturation` in percent, `sheen`, `edge` and `backdrop` (the colour behind the glass) 1 as designed. */
  glass?: { blur?: number; opacity?: number; saturation?: number; sheen?: number; edge?: number; backdrop?: number; tint?: ColorInput };
  /** Gradient: `angle` in degrees (180 runs down), `strength` and `sheen` 1 as designed. */
  gradient?: { angle?: number; strength?: number; sheen?: number; from?: ColorInput; to?: ColorInput };
  /** Neumorphic: `highlight` 1 as designed, `curve` from -1 (hollowed) through 0 (flat) to 1 (rounded out), `base` the colour everything is made of. */
  neumorphic?: { highlight?: number; curve?: number; light?: ColorInput; base?: ColorInput };
}

/** What a control is when it is not set, on a surface. */
export const controlDefault = (c: StyleControl, surface?: string): number => c.defaults?.[surface as SurfaceName] ?? c.default;

/** The controls and colours that change a surface. */
export const controlsFor = <T extends { surfaces?: readonly SurfaceName[] }>(list: readonly T[], surface: string): T[] =>
  list.filter((c) => !c.surfaces || c.surfaces.includes(surface as SurfaceName));

/** A number as the control's CSS value, kept inside its range; `undefined` when it is not a number. */
export function controlValue(c: StyleControl, value: unknown): string | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return undefined;
  return `${+Math.min(c.max, Math.max(c.min, n)).toFixed(3)}${c.unit}`;
}

const TOKENS = new Map(STYLE_CONTROLS.map((c) => [c.token as string, c]));

/**
 * A visitor's saved fine-tuning, cleaned: only the controls above, each as a number inside its range.
 * Keys are the custom properties (`--pm-shadow-depth`), values numbers or CSS numbers.
 */
export function cleanTune(tune: unknown): Record<string, string> | null {
  if (!tune || typeof tune !== 'object') return null;
  const out: Record<string, string> = {};
  for (const [token, raw] of Object.entries(tune as Record<string, unknown>)) {
    const c = TOKENS.get(token);
    const value = c && controlValue(c, typeof raw === 'string' ? raw.replace(/(deg|px|%)$/, '') : raw);
    if (value !== undefined) out[token] = value;
  }
  return Object.keys(out).length ? out : null;
}
