/**
 * Surface styles. Each surface is a set of inherited UI-tier tokens (`--pm-sf-*`).
 * Components only read these tokens, so every component supports every surface,
 * and a surface can be set on any ancestor (nearest wins through inheritance) or
 * on a single component.
 *
 * Contract:
 *  --pm-sf-bg            container background colour
 *  --pm-sf-image         extra background layer (gradient / sheen) or `none`
 *  --pm-sf-border        container border colour (meets 3:1 where it is the only boundary)
 *  --pm-sf-shadow        container shadow
 *  --pm-sf-backdrop      backdrop-filter value or `none`
 *  --pm-sf-control-bg    text-input / select field background
 *  --pm-sf-control-border field border colour (≥ 3:1)
 *  --pm-sf-control-shadow field shadow (inset for neumorphic)
 *  --pm-sf-raise         shadow for raised controls (buttons, switches)
 *  --pm-sf-press         shadow for pressed controls
 *  --pm-sf-solid-image   overlay for solid fills (gradient sheen) or `none`
 *  --pm-sf-soft-mix      % of the soft tone mixed with transparency (glass translucency)
 *
 * No size, angle, strength or colour of a surface is fixed here: each one reads a style control (controls.ts) and
 * says in its `var()` what applies when the control is not set.
 */
import { shadowDeclarations, shadowLayer, shadowVector } from '@prismora/tokens';

export type Surface = 'flat' | 'outline' | 'gradient' | 'glass' | 'neumorphic';
export const SURFACES: Surface[] = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'];

/** `k` times the control, as an alpha or any other number. */
const times = (k: number, control: string) => `calc(${k}*var(${control}, 1))`;
/** White at `light` (light mode) or `dark` (dark mode) opacity, times a control. */
const white = (light: number, dark: number, control: string) =>
  `light-dark(oklch(100% 0 0 / ${times(light, control)}), oklch(100% 0 0 / ${times(dark, control)}))`;
/** A colour at `light` or `dark` percent of itself, times a control: the rest is transparent. */
const part = (colour: string, light: number, dark: number, control: string) => {
  const mix = (percent: number) => `color-mix(in oklab, ${colour} calc(${percent}%*var(${control}, 1)), transparent)`;
  return `light-dark(${mix(light)}, ${mix(dark)})`;
};
/** The direction a highlight runs in: away from the light. `from` is where the light is when no control says. */
const awayFromLight = (from: string) => `calc(var(--pm-light-angle, ${from}) + 180deg)`;

/** Shadow colours: the ink (controls.ts: `shadow.color`) at three strengths, times `--pm-shadow-strength`. */
export const shadowColorDeclarations = (): string[] => [
  `--pm-shadow-color-soft: ${part('var(--pm-shadow-ink)', 8, 30, '--pm-shadow-strength')};`,
  `--pm-shadow-color: ${part('var(--pm-shadow-ink)', 14, 45, '--pm-shadow-strength')};`,
  `--pm-shadow-color-strong: ${part('var(--pm-shadow-ink)', 24, 60, '--pm-shadow-strength')};`,
];

const GLASS = 'var(--pm-glass-tint, var(--pm-color-bg-surface))';
const EDGE = '--pm-glass-edge';
const neu = { vector: 'neu' } as const;
const value = (declaration: string) => declaration.slice(declaration.indexOf(': ') + 2, -1);
const [neuX, neuY] = shadowVector('neu', '315deg') as [string, string];
const NEU_VECTOR = { x: value(neuX), y: value(neuY) };
const LIT = 'var(--pm-neu-lit)';
const SHADE = 'var(--pm-neu-shade)';
const CURVE = 'var(--pm-neu-curve, 0)';
/** The face of a neumorphic surface: lighter towards the light when rounded out, darker when hollowed. */
const curve = (amount: string, order: 'out' | 'in') => {
  const lit = `light-dark(oklch(100% 0 0 / calc(0.6*${amount})), oklch(100% 0 0 / calc(0.07*${amount})))`;
  const dim = `light-dark(oklch(0% 0 0 / calc(0.1*${amount})), oklch(0% 0 0 / calc(0.3*${amount})))`;
  return `linear-gradient(${awayFromLight('315deg')}, ${order === 'out' ? `${lit}, ${dim}` : `${dim}, ${lit}`})`;
};

export const surfaceTokens: Record<Surface, Record<string, string>> = {
  flat: {
    'sf-bg': 'var(--pm-color-bg-surface)',
    'sf-image': 'none',
    'sf-border': 'var(--pm-color-border)',
    'sf-shadow': 'var(--pm-elevation-1)',
    'sf-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-surface)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise': 'var(--pm-elevation-1)',
    'sf-press': 'none',
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
  },
  outline: {
    'sf-bg': 'transparent',
    'sf-image': 'none',
    'sf-border': 'var(--pm-color-border-strong)',
    'sf-shadow': 'none',
    'sf-backdrop': 'none',
    'sf-control-bg': 'transparent',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise': 'none',
    'sf-press': 'none',
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
  },
  gradient: {
    'sf-bg': 'var(--pm-color-bg-surface)',
    'sf-image':
      `linear-gradient(var(--pm-gradient-angle, 150deg) in oklab, color-mix(in oklab, var(--pm-gradient-from, var(--pm-color-accent-soft)) calc(75%*var(--pm-gradient-strength, 1)), transparent), transparent 55%, color-mix(in oklab, var(--pm-gradient-to, var(--pm-color-secondary-soft)) calc(70%*var(--pm-gradient-strength, 1)), transparent))`,
    'sf-border': 'color-mix(in oklab, var(--pm-color-accent-border) 70%, var(--pm-color-border))',
    'sf-shadow': 'var(--pm-elevation-2)',
    'sf-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-surface)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise': 'var(--pm-elevation-2)',
    'sf-press': 'var(--pm-elevation-1)',
    'sf-solid-image':
      `linear-gradient(${awayFromLight('340deg')} in oklab, oklch(100% 0 0 / ${times(0.22, '--pm-gradient-sheen')}), oklch(100% 0 0 / 0) 50%, oklch(0% 0 0 / ${times(0.12, '--pm-gradient-sheen')}))`,
    'sf-soft-mix': '100%',
  },
  glass: {
    'sf-bg': `color-mix(in oklab, ${GLASS} var(--pm-glass-opacity, 58%), transparent)`,
    'sf-image': `linear-gradient(${awayFromLight('340deg')} in oklab, ${white(0.5, 0.08, '--pm-glass-sheen')}, oklch(100% 0 0 / 0) 40%)`,
    'sf-border': white(0.6, 0.14, EDGE),
    'sf-shadow': `inset 0 1px 0 ${white(0.7, 0.1, EDGE)}, var(--pm-elevation-3)`,
    'sf-backdrop': 'blur(var(--pm-glass-blur, 18px)) saturate(var(--pm-glass-saturation, 170%))',
    // Fields and soft fills are a little more solid than the glass they sit on.
    'sf-control-bg': `color-mix(in oklab, ${GLASS} calc(var(--pm-glass-opacity, 58%) + 12%), transparent)`,
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': `inset 0 1px 0 ${white(0.5, 0.06, EDGE)}`,
    'sf-raise': `inset 0 1px 0 oklch(100% 0 0 / ${times(0.25, EDGE)}), var(--pm-elevation-1)`,
    'sf-press': 'none',
    'sf-solid-image': `linear-gradient(${awayFromLight('0deg')}, oklch(100% 0 0 / ${times(0.2, '--pm-glass-sheen')}), oklch(100% 0 0 / 0) 60%)`,
    'sf-soft-mix': 'calc(var(--pm-glass-opacity, 58%) + 14%)',
  },
  neumorphic: {
    // Its own shadow numbers: lit from the top left unless a light direction is set.
    'neu-x': NEU_VECTOR.x,
    'neu-y': NEU_VECTOR.y,
    'neu-lit': part('var(--pm-neu-light, white)', 85, 6, '--pm-neu-highlight'),
    'neu-shade': part('var(--pm-shadow-ink)', 22, 55, '--pm-shadow-strength'),
    'sf-bg': 'var(--pm-color-bg-canvas)',
    'sf-image': `${curve(`max(0, ${CURVE})`, 'out')}, ${curve(`max(0, 0 - ${CURVE})`, 'in')}`,
    // A visible boundary is kept so components meet WCAG 1.4.11 without relying on shadows.
    'sf-border': 'color-mix(in oklab, var(--pm-color-border) 70%, transparent)',
    'sf-shadow': `${shadowLayer(-8.49, 14, LIT, neu)}, ${shadowLayer(8.49, 16, SHADE, neu)}`,
    'sf-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-canvas)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': `${shadowLayer(4.24, 6, SHADE, { ...neu, inset: true })}, ${shadowLayer(-4.24, 6, LIT, { ...neu, inset: true })}`,
    'sf-raise': `${shadowLayer(-4.24, 8, LIT, neu)}, ${shadowLayer(4.24, 8, SHADE, neu)}`,
    'sf-press': `${shadowLayer(2.83, 5, SHADE, { ...neu, inset: true })}, ${shadowLayer(-2.83, 5, LIT, { ...neu, inset: true })}`,
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
  },
};

export function surfaceDeclarations(surface: Surface): string[] {
  return Object.entries(surfaceTokens[surface]).map(([k, v]) => `--pm-${k}: ${v};`);
}

/** CSS for all `[data-surface]` selectors plus accessibility fallbacks. */
export function surfacesCss(): string {
  const blocks = SURFACES.map(
    (s) => `:root[data-surface="${s}"], [data-surface="${s}"] {\n  --pm-surface: ${s};\n  ${surfaceDeclarations(s).join('\n  ')}\n}`,
  );
  // A style control set where a surface is set (or above it) changes the shadows there: they are worked out again.
  const shadows = `:root[data-surface], [data-surface] {\n  ${[...shadowColorDeclarations(), ...shadowDeclarations()].join('\n  ')}\n}`;
  return `${shadows}\n${blocks.join('\n')}
/* Glass fallbacks: opaque when blur is unsupported or the user prefers less transparency. */
@supports not (backdrop-filter: blur(1px)) {
  [data-surface="glass"], :root { --pm-glass-opacity: 96%; }
}
@media (prefers-reduced-transparency: reduce) {
  :root, [data-surface] { --pm-glass-opacity: 96%; --pm-sf-backdrop: none; }
}
@media (prefers-contrast: more) {
  :root, [data-surface] { --pm-glass-opacity: 92%; --pm-sf-border: var(--pm-color-border-strong); }
}`;
}
