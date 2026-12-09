import type { ColorInput, Harmony, StatusRole } from '@prismora/color';
import type { Density, RadiusPreset } from '@prismora/tokens';
import type { Surface } from './surfaces';
import type { StyleOptions } from './controls';

import type { MotionLevel } from '@prismora/motion';

export type { MotionLevel };
export type Scheme = 'both' | 'light' | 'dark';

/** Colour options that can be set globally, per mode, or per named theme. */
export interface PaletteOptions {
  seed?: ColorInput;
  secondary?: ColorInput;
  harmony?: Harmony;
  neutralChroma?: number;
  contrast?: 'normal' | 'more';
  status?: Partial<Record<StatusRole, ColorInput>>;
  /** Pin individual scale steps, e.g. `{ 'accent-9': '#7c5cff' }`. */
  pins?: Record<string, ColorInput>;
}

export interface NamedTheme extends PaletteOptions, StyleOptions {
  /** `both` follows light/dark mode; `light`/`dark` force a fixed scheme (e.g. "midnight"). */
  scheme?: Scheme;
  light?: PaletteOptions;
  dark?: PaletteOptions;
  surface?: Surface;
}

export interface Typography {
  /** Font pairing id from FONT_PAIRINGS (system, inter, figtree, jakarta, manrope, grotesk, friendly, editorial). */
  font?: string;
  /** Explicit CSS font-family values (override the pairing). */
  sans?: string;
  display?: string;
  serif?: string;
  mono?: string;
  /** Running text in the sans (default) or the serif family. */
  body?: 'sans' | 'serif';
  /** Modular type-scale ratio (1.125 – 1.5). */
  scale?: number;
  /** How much everything in rem grows from a 1280px to a 1920px wide screen (default 1.125; 1 keeps it fixed). */
  growth?: number;
}

export type ComponentDefaults = Record<string, Record<string, string>>;

export interface ThemeConfig extends PaletteOptions, StyleOptions {
  name?: string;
  seed: ColorInput;
  /** Per-mode overrides of the root theme. */
  light?: PaletteOptions;
  dark?: PaletteOptions;
  /** Extra named themes selectable with `data-theme="<name>"`. They inherit the root options. */
  themes?: Record<string, NamedTheme>;
  /** The surface style. Its shadows, borders and make-up are the style options: `shadow`, `border`, `glass`, `gradient`, `neumorphic`. */
  surface?: Surface;
  radius?: RadiusPreset;
  density?: Density;
  motion?: MotionLevel;
  typography?: Typography;
  /** Default props per component, e.g. `{ button: { variant: 'soft' } }`. */
  components?: ComponentDefaults;
}

export const DEFAULT_THEME: ThemeConfig = {
  name: 'prismora',
  seed: '#7c5cff',
  harmony: 'analogous',
  surface: 'flat',
  radius: 'rounded',
  density: 'comfortable',
  motion: 'full',
  typography: { scale: 1.2 },
};

/** Identity helper that gives editors full type-checking & autocomplete. */
export function defineTheme<T extends ThemeConfig>(config: T): T {
  return config;
}
