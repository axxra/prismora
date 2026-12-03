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
 */

export type Surface = 'flat' | 'outline' | 'gradient' | 'glass' | 'neumorphic';
export const SURFACES: Surface[] = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'];

const NEU_LIGHT = 'light-dark(oklch(100% 0 0 / 0.85), oklch(100% 0 0 / 0.06))';
const NEU_DARK = 'light-dark(oklch(35% 0.03 var(--pm-neutral-hue) / 0.22), oklch(0% 0 0 / 0.55))';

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
      'linear-gradient(150deg in oklab, color-mix(in oklab, var(--pm-color-accent-soft) 75%, transparent), transparent 55%, color-mix(in oklab, var(--pm-color-secondary-soft) 70%, transparent))',
    'sf-border': 'color-mix(in oklab, var(--pm-color-accent-border) 70%, var(--pm-color-border))',
    'sf-shadow': 'var(--pm-elevation-2)',
    'sf-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-surface)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise': 'var(--pm-elevation-2)',
    'sf-press': 'var(--pm-elevation-1)',
    'sf-solid-image':
      'linear-gradient(160deg in oklab, oklch(100% 0 0 / 0.22), oklch(100% 0 0 / 0) 50%, oklch(0% 0 0 / 0.12))',
    'sf-soft-mix': '100%',
  },
  glass: {
    'sf-bg': 'color-mix(in oklab, var(--pm-color-bg-surface) var(--pm-glass-opacity, 58%), transparent)',
    'sf-image':
      'linear-gradient(160deg in oklab, light-dark(oklch(100% 0 0 / 0.5), oklch(100% 0 0 / 0.08)), oklch(100% 0 0 / 0) 40%)',
    'sf-border': 'light-dark(oklch(100% 0 0 / 0.6), oklch(100% 0 0 / 0.14))',
    'sf-shadow':
      'inset 0 1px 0 light-dark(oklch(100% 0 0 / 0.7), oklch(100% 0 0 / 0.1)), var(--pm-elevation-3)',
    'sf-backdrop': 'blur(var(--pm-glass-blur, 18px)) saturate(170%)',
    'sf-control-bg': 'color-mix(in oklab, var(--pm-color-bg-surface) 70%, transparent)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'inset 0 1px 0 light-dark(oklch(100% 0 0 / 0.5), oklch(100% 0 0 / 0.06))',
    'sf-raise': 'inset 0 1px 0 oklch(100% 0 0 / 0.25), var(--pm-elevation-1)',
    'sf-press': 'none',
    'sf-solid-image': 'linear-gradient(180deg, oklch(100% 0 0 / 0.2), oklch(100% 0 0 / 0) 60%)',
    'sf-soft-mix': '72%',
  },
  neumorphic: {
    'sf-bg': 'var(--pm-color-bg-canvas)',
    'sf-image': 'none',
    // A visible boundary is kept so components meet WCAG 1.4.11 without relying on shadows.
    'sf-border': 'color-mix(in oklab, var(--pm-color-border) 70%, transparent)',
    'sf-shadow': `-6px -6px 14px ${NEU_LIGHT}, 6px 6px 16px ${NEU_DARK}`,
    'sf-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-canvas)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': `inset 3px 3px 6px ${NEU_DARK}, inset -3px -3px 6px ${NEU_LIGHT}`,
    'sf-raise': `-3px -3px 8px ${NEU_LIGHT}, 3px 3px 8px ${NEU_DARK}`,
    'sf-press': `inset 2px 2px 5px ${NEU_DARK}, inset -2px -2px 5px ${NEU_LIGHT}`,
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
  return `${blocks.join('\n')}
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
