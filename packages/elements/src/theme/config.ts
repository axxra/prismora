import { type ColorInput, type Harmony, ROLES, type Role, type StatusRole } from '../color/index';
import type { Density, FontPairingId, RadiusPreset } from '../tokens/index';
import type { Surface } from './surfaces';
import type { ComponentDefaults } from './component-defaults';
import type { CurrentMark } from './current';
import type { IconOptions, MotionOptions, RadiusOptions, SpaceOptions, StyleOptions, TypeOptions } from './controls';

import type { MotionLevel } from '../motion/index';

export type { MotionLevel };
export type Scheme = 'both' | 'light' | 'dark';

const STEPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;
/** One step of a colour scale: `accent-9`. */
export type ScaleStep = `${Role}-${(typeof STEPS)[number]}`;
/** Every step of every colour scale, by name: what `pins` takes. */
export const SCALE_STEPS: readonly ScaleStep[] = ROLES.flatMap((role) => STEPS.map((step) => `${role}-${step}` as const));

/** Colour options that can be set globally, per mode, or per named theme. */
export interface PaletteOptions {
  seed?: ColorInput | undefined;
  secondary?: ColorInput | undefined;
  harmony?: Harmony | undefined;
  neutralChroma?: number | undefined;
  contrast?: 'normal' | 'more' | undefined;
  status?: Partial<Record<StatusRole, ColorInput>> | undefined;
  /** Pin individual scale steps, e.g. `{ 'accent-9': '#7c5cff' }`. */
  pins?: Partial<Record<ScaleStep, ColorInput>> | undefined;
}

export interface Typography extends TypeOptions {
  /** Font pairing id from FONT_PAIRINGS (system, inter, figtree, jakarta, manrope, grotesk, friendly, editorial). */
  font?: FontPairingId | undefined;
  /** Explicit CSS font-family values (override the pairing). */
  sans?: string | undefined;
  display?: string | undefined;
  serif?: string | undefined;
  mono?: string | undefined;
  /** Running text in the sans (default) or the serif family. */
  body?: 'sans' | 'serif' | undefined;
  /** Modular type-scale ratio (1.05 – 1.6, default 1.2): how much larger each step is than the one below. */
  scale?: number | undefined;
  /** How much everything in rem grows from a 1280px to a 1920px wide screen (default 1.125; 1 keeps it fixed). */
  growth?: number | undefined;
}

export type { ComponentDefaults };

/** What the whole page and a named theme both take. */
interface ThemeOptions extends PaletteOptions, StyleOptions {
  /** Per-mode overrides of the colours. */
  light?: PaletteOptions | undefined;
  dark?: PaletteOptions | undefined;
  /** The surface style. Its shadows, borders and make-up are the style options: `shadow`, `border`, `glass`, `gradient`, `neumorphic`. */
  surface?: Surface | undefined;
  /**
   * Corners: the base radius in pixels (`radius: 12`), or `{ base, surface, control, chip }` (the roles as multiples of
   * the base). The names `none`, `sharp`, `rounded`, `soft` and `pill` are deprecated and removed in 1.0.
   */
  radius?: number | RadiusOptions | RadiusPreset | undefined;
  /** Padding inside components and control heights: a number (1 as designed). The names are deprecated (removed in 1.0). */
  density?: number | Density | undefined;
  /** Spacing: `{ density, scale, control }` (control height in rem). */
  space?: SpaceOptions | undefined;
  /** Icons: `{ size, stroke }` (the small icon in rem, the stroke on the 24-unit grid). */
  icon?: IconOptions | undefined;
  /** Motion: a duration scale (`motion: 0.5`), or `{ speed }`. The names `none`, `reduced`, `full` are deprecated (removed in 1.0). */
  motion?: number | MotionOptions | MotionLevel | undefined;
  typography?: Typography | undefined;
  /**
   * How every navigation element marks where you are (the page, the section, the tab): `track` (a line along the list
   * with a bar on it), `bar` (only the bar), `soft` (a soft fill) or `pill` (a raised pill). Default `track`.
   * `data-current-mark` on an element chooses it for what is inside.
   */
  currentMark?: CurrentMark | undefined;
  /** Default props per component, e.g. `{ button: { variant: 'soft' } }`. */
  components?: ComponentDefaults | undefined;
}

export interface NamedTheme extends ThemeOptions {
  /** `both` follows light/dark mode; `light`/`dark` force a fixed scheme (e.g. "midnight"). */
  scheme?: Scheme | undefined;
}

export interface ThemeConfig extends ThemeOptions {
  name?: string | undefined;
  seed: ColorInput;
  /** Extra named themes selectable with `data-theme="<name>"`. They inherit the root options, and take the same ones. */
  themes?: Record<string, NamedTheme> | undefined;
}

export const DEFAULT_THEME: ThemeConfig & { seed: string; surface: Surface } = {
  name: 'prismora',
  seed: '#7c5cff',
  harmony: 'analogous',
  surface: 'flat',
  // Corners, density, type, icons and motion are left to the parameters' own defaults (the style controls): a theme
  // that sets none of them declares none, so a value set later anywhere wins.
};

/** Identity helper that gives editors full type-checking & autocomplete. */
export function defineTheme(config: ThemeConfig): ThemeConfig {
  return config;
}
