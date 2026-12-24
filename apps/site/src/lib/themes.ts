import type { RadiusOptions, Surface, ThemeConfig } from '@prismora/elements/theme';
import { SYSTEM_STACKS } from '@prismora/fonts';

// Keep the text's measure while the variable face arrives. The local faces
// in site.css cover the default sans pairing only.
const sans = `'Inter Variable', 'Inter', 'Inter Arial', 'Inter DejaVu', ${SYSTEM_STACKS.sans}`;
export const SITE_TEXT = { sans, display: sans };

/**
 * The surface the site is drawn on until a visitor picks another in Display settings. Everything that needs to
 * know reads it here: the site's stylesheet, the settings panel, the previews.
 */
export const SITE_SURFACE = 'neumorphic' satisfies Surface;

/** 15 px for cards, panels, overlays and controls; chips (keys, inline code) half that. */
export const SITE_CORNERS = { base: 15, surface: 1, control: 1, chip: 0.5 } satisfies RadiusOptions;

/** The site's own theme: the default seed plus showcase themes selectable in the header. */
export const SITE_THEME: ThemeConfig = {
  name: 'prismora-site',
  // A brighter violet than the package default, with pink beside it.
  seed: '#6d4aff',
  secondary: '#ec4899',
  harmony: 'analogous',
  surface: SITE_SURFACE,
  radius: SITE_CORNERS,
  // Where you are, pressed in as a key that is on: the neumorphic surface's press (the fill alone on a surface a
  // visitor picks that draws none).
  currentMark: 'pressed',
  themes: {
    ocean: { seed: '#0ea5e9', harmony: 'analogous' },
    sunset: { seed: '#f97316', harmony: 'analogous', secondary: '#e11d48' },
    forest: { seed: '#16a34a', harmony: 'analogous', neutralChroma: 0.01 },
    rose: { seed: '#e11d48', harmony: 'split' },
    midnight: { seed: '#8b5cf6', scheme: 'dark', secondary: '#22d3ee', neutralChroma: 0.03 },
    mono: { seed: '#3f3f46', harmony: 'mono', neutralChroma: 0 },
  },
};

export const THEME_NAMES = ['default', ...Object.keys(SITE_THEME.themes ?? {})];
