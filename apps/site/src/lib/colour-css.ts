import { buildThemeCss, type ThemeConfig } from '@prismora/elements/theme'
import { SITE_THEME } from '#lib/themes.ts'
import type { Colour } from '#lib/tuning.ts'

/** Only the colour tokens of a theme's root (the palette, the colour roles, the shadow ink): nothing else changes. */
const COLOUR_LINE = /^\s*--pm-(color-|(accent|secondary|neutral|success|warning|danger|info)-\d|neutral-hue|shadow-)/

/**
 * The CSS that draws the page in the chosen colours: the site's own theme with this seed, as the colour tokens of
 * the root and of the stock-theme sections (component demos). Empty when nothing is chosen.
 */
export function colourCss(colour: Colour): string {
  const config: ThemeConfig = { ...SITE_THEME, themes: {}, ...colour, seed: colour.seed ?? SITE_THEME.seed }
  let css: string
  try { css = buildThemeCss(config, { includeSurfaces: false, layer: false }) } catch { return '' }
  const root = /:root \{\n([^{}]*)\n\}/.exec(css)?.[1] ?? ''
  const lines = root.split('\n').filter((l) => COLOUR_LINE.test(l))
  return `@layer pm.themes { :root:not([data-theme]), :root[data-theme="default"], [data-theme="default"] {\n${lines.join('\n')}\n} }`
}
