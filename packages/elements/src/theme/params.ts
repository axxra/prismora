/**
 * The parameters: the single source of truth for every number an app or a visitor may choose (corners, space, type,
 * icons, motion, focus ring, shadows and the make-up of each surface) and every colour a surface is made of.
 *
 * Each parameter is one custom property, its unit, its range and step, and what applies when it is not set. The
 * system never declares a parameter: the CSS that reads it carries the default (`controlVar()`), so it can be set
 * anywhere and the nearest one wins (a theme config, a `style`, a `data-tune` scope, a visitor's tuning).
 *
 * From this one table come the types of a theme config's groups and of a visitor's tuning (`Tune`), the tokens worked
 * out from the parameters (tokens/index.ts), the theme builder, the cleaning of saved tunings, the tuning panel, the
 * export and the docs. Labels and descriptions are in controls.ts, checked against this table by the type system, so
 * the runtime controller, which needs only the numbers, carries no prose.
 */
import type { Surface } from './surfaces';

export const PARAM_GROUPS = ['shadow', 'border', 'focus', 'glass', 'gradient', 'neumorphic', 'radius', 'space', 'typography', 'icon', 'motion'] as const;
export type ParamGroup = (typeof PARAM_GROUPS)[number];
export type ParamUnit = '' | 'deg' | 'px' | '%' | 'rem' | 'em';

const p = <G extends ParamGroup, K extends string, T extends `--pm-${string}`, U extends ParamUnit>(
  group: G, key: K, token: T, range: readonly [min: number, max: number, step: number, unit: U], def: number,
  /** `byPlace`: what applies without it depends on the place, so it is never registered (typedProperties). */
  more: { defaults?: Partial<Record<Surface, number>>; surfaces?: readonly Surface[]; byPlace?: true } = {},
) => ({ id: `${group}.${key}` as `${G}.${K}`, group, key, token, min: range[0], max: range[1], step: range[2], unit: range[3], default: def, ...more });
const k = <G extends ParamGroup, K extends string, T extends `--pm-${string}`>(group: G, key: K, token: T, surfaces?: readonly Surface[]) =>
  ({ id: `${group}.${key}` as `${G}.${K}`, group, key, token, ...(surfaces && { surfaces }) });

/** The numeric parameters. */
export const PARAMS = [
  p('shadow', 'angle', '--pm-light-angle', [0, 360, 5, 'deg'], 0, { defaults: { neumorphic: 315 } }),
  p('shadow', 'depth', '--pm-shadow-depth', [0, 3, 0.05, ''], 1),
  p('shadow', 'softness', '--pm-shadow-softness', [0, 3, 0.05, ''], 1),
  p('shadow', 'strength', '--pm-shadow-strength', [0, 3, 0.05, ''], 1),
  p('border', 'width', '--pm-border-width', [0, 4, 0.5, 'px'], 1),
  p('focus', 'width', '--pm-ring-width', [1, 4, 0.5, 'px'], 2),
  p('focus', 'offset', '--pm-ring-offset', [0, 4, 0.5, 'px'], 2),
  p('glass', 'blur', '--pm-glass-blur', [0, 60, 1, 'px'], 18, { surfaces: ['glass'] }),
  p('glass', 'opacity', '--pm-glass-opacity', [0, 100, 1, '%'], 58, { surfaces: ['glass'] }),
  p('glass', 'saturation', '--pm-glass-saturation', [100, 300, 5, '%'], 170, { surfaces: ['glass'] }),
  p('glass', 'sheen', '--pm-glass-sheen', [0, 3, 0.05, ''], 1, { surfaces: ['glass'] }),
  p('glass', 'edge', '--pm-glass-edge', [0, 3, 0.05, ''], 1, { surfaces: ['glass'] }),
  p('glass', 'backdrop', '--pm-glass-backdrop', [0, 3, 0.05, ''], 1, { surfaces: ['glass'] }),
  p('gradient', 'angle', '--pm-gradient-angle', [0, 360, 5, 'deg'], 150, { surfaces: ['gradient'] }),
  p('gradient', 'strength', '--pm-gradient-strength', [0, 1.3, 0.05, ''], 1, { surfaces: ['gradient'] }),
  p('gradient', 'sheen', '--pm-gradient-sheen', [0, 3, 0.05, ''], 1, { surfaces: ['gradient'] }),
  p('neumorphic', 'highlight', '--pm-neu-highlight', [0, 3, 0.05, ''], 1, { surfaces: ['neumorphic'] }),
  p('neumorphic', 'curve', '--pm-neu-curve', [-1, 1, 0.05, ''], 0, { surfaces: ['neumorphic'] }),
  p('radius', 'base', '--pm-radius', [0, 40, 1, 'px'], 8),
  p('radius', 'surface', '--pm-radius-surface-ratio', [0, 4, 0.05, ''], 2),
  p('radius', 'control', '--pm-radius-control-ratio', [0, 10, 0.05, ''], 1),
  p('radius', 'chip', '--pm-radius-chip-ratio', [0, 4, 0.05, ''], 0.5),
  p('space', 'density', '--pm-density', [0.6, 1.6, 0.01, ''], 1),
  p('space', 'scale', '--pm-spacing', [0.5, 2, 0.05, ''], 1),
  p('space', 'control', '--pm-control-height', [1.5, 4, 0.125, 'rem'], 2.5),
  p('typography', 'base', '--pm-type-base', [0.75, 1.5, 0.025, ''], 1),
  p('typography', 'scale', '--pm-type-ratio', [1.05, 1.6, 0.005, ''], 1.2),
  p('typography', 'headingWeight', '--pm-heading-weight', [300, 900, 50, ''], 600),
  p('typography', 'bodyLeading', '--pm-body-leading', [1.2, 2, 0.05, ''], 1.5),
  // A title in an element stands as the text around it until a theme sets this.
  p('typography', 'headingLeading', '--pm-heading-leading', [0.9, 1.6, 0.05, ''], 1.15, { byPlace: true }),
  p('typography', 'tracking', '--pm-body-tracking', [-0.05, 0.1, 0.005, 'em'], 0),
  p('typography', 'headingTracking', '--pm-heading-tracking', [-0.08, 0.05, 0.005, 'em'], -0.015),
  p('typography', 'code', '--pm-code-size', [0.7, 1.1, 0.01, 'em'], 0.9),
  p('icon', 'size', '--pm-icon-base', [0.75, 1.5, 0.0625, 'rem'], 1),
  p('icon', 'stroke', '--pm-icon-stroke', [1, 3, 0.25, ''], 2),
  p('motion', 'speed', '--pm-motion-scale', [0, 3, 0.05, ''], 1),
  p('motion', 'spring', '--pm-motion-spring', [0, 1, 0.05, ''], 0.5),
] as const;

/** The colour parameters (CSS colours; the theme builder reads any colour format). */
export const COLOR_PARAMS = [
  k('shadow', 'color', '--pm-shadow-ink'),
  k('glass', 'tint', '--pm-glass-tint', ['glass']),
  k('gradient', 'from', '--pm-gradient-from', ['gradient']),
  k('gradient', 'to', '--pm-gradient-to', ['gradient']),
  k('neumorphic', 'light', '--pm-neu-light', ['neumorphic']),
  k('neumorphic', 'base', '--pm-neu-base', ['neumorphic']),
] as const;

export type Param = (typeof PARAMS)[number];
export type ColorParam = (typeof COLOR_PARAMS)[number];
/** `radius.base`, `shadow.depth`… */
export type ParamId = Param['id'];
export type ColorParamId = ColorParam['id'];
/** `--pm-radius`, `--pm-shadow-depth`… */
export type ParamToken = Param['token'];

/** A visitor's tuning, as saved and written on the root: parameter → CSS value (`'12px'`, `'0.9'`). */
export type Tune = Partial<Record<ParamToken, string>>;
/** A change to a tuning: a number, a CSS value, or null to put the parameter back to its default. */
export type TuneInput = Partial<Record<ParamToken, number | string | null>>;

/** The numbers a theme config sets in one group: `{ base: 12, surface: 2 }` for `radius`. */
export type ParamOptions<G extends ParamGroup> = { [P in Extract<Param, { group: G }> as P['key']]?: number | undefined };

const BY_TOKEN: ReadonlyMap<string, Param> = new Map(PARAMS.map((c) => [c.token, c]));

/** The parameter a custom property is, if it is one. */
export const paramOf = (token: string): Param | undefined => BY_TOKEN.get(token);

/** A parameter read with what applies when it is not set: `var(--pm-radius, 8px)`. */
export function controlVar(token: ParamToken): string {
  const c = BY_TOKEN.get(token);
  if (!c) throw new Error(`Not a parameter: ${token}`);
  return `var(${token}, ${c.default}${c.unit})`;
}

/** A number as the parameter's CSS value, kept inside its range; `undefined` when it is not a number. */
export function paramValue(c: Pick<Param, 'min' | 'max' | 'unit'>, value: unknown): string | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return undefined;
  return `${+Math.min(c.max, Math.max(c.min, n)).toFixed(4)}${c.unit}`;
}

const isParamToken = (token: string): token is ParamToken => BY_TOKEN.has(token);

/**
 * A visitor's saved tuning, cleaned: only the parameters above, each as a number inside its range.
 * Keys are the custom properties (`--pm-shadow-depth`), values numbers or CSS numbers.
 */
export function cleanTune(tune: unknown): Tune | null {
  if (!tune || typeof tune !== 'object') return null;
  const out: Tune = {};
  for (const [token, raw] of Object.entries(tune)) {
    const c = BY_TOKEN.get(token);
    const value = c && paramValue(c, typeof raw === 'string' ? raw.replace(/(deg|px|%|rem|em)$/, '') : raw);
    if (value !== undefined && isParamToken(token)) out[token] = value;
  }
  return Object.keys(out).length ? out : null;
}
