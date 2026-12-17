/**
 * The tuning panel's model: what a visitor tuned (the style controls, saved by the site's ThemeController, and the
 * colours, saved here), applied to the page, and written out as CSS and as a theme config to take into an app.
 */
import { STYLE_COLORS, STYLE_CONTROLS, buildThemeCss, type ThemeConfig } from '@prismora/elements/theme'
import { SITE_THEME } from '#lib/themes.ts'

/** The colours of the page, from any seed: a number each, left out where the theme's own applies. */
export interface Colour {
  seed?: string | undefined
  /** How much of the seed's hue the greys carry, 0 (pure grey) to 0.05. */
  neutralChroma?: number | undefined
  contrast?: 'normal' | 'more' | undefined
  /** The surface colours (STYLE_COLORS: shadow ink, glass tint, gradient ends, neumorphic light and base), by custom property. */
  tokens?: Record<string, string> | undefined
}

const COLOUR_TOKENS = new Set<string>(STYLE_COLORS.map((c) => c.token))
/** A colour as a custom property may hold it: short, and nothing that ends the declaration. */
const safeColour = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 64 && !/[;{}<>]/.test(v)

const KEY = 'pm-site-colour'

/** The colours saved in this browser (nothing when none, or when what is saved is not a colour choice). */
export function loadColour(): Colour {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    const out: Colour = {}
    if (typeof raw.seed === 'string' && raw.seed.length < 64) out.seed = raw.seed
    if (typeof raw.neutralChroma === 'number' && raw.neutralChroma >= 0 && raw.neutralChroma <= 0.05) out.neutralChroma = raw.neutralChroma
    if (raw.contrast === 'more' || raw.contrast === 'normal') out.contrast = raw.contrast
    if (raw.tokens && typeof raw.tokens === 'object') {
      const tokens = Object.fromEntries(Object.entries(raw.tokens).filter(([k, v]) => COLOUR_TOKENS.has(k) && safeColour(v)))
      if (Object.keys(tokens).length) out.tokens = tokens
    }
    return out
  } catch {
    return {}
  }
}

export function saveColour(colour: Colour): void {
  try {
    if (Object.keys(colour).length) localStorage.setItem(KEY, JSON.stringify(colour))
    else localStorage.removeItem(KEY)
  } catch { /* storage blocked: applies for this visit */ }
}

/** Only the colour tokens of a theme's root (the palette, the colour roles, the shadow ink): nothing else changes. */
const COLOUR_LINE = /^\s*--pm-(color-|(accent|secondary|neutral|success|warning|danger|info)-\d|neutral-hue|shadow-)/

/**
 * The CSS that draws the page in the chosen colours: the site's own theme with this seed, as the colour tokens of
 * the root and of the stock-theme sections (component demos). Empty when nothing is chosen.
 */
export function colourCss(colour: Colour): string {
  if (!colour.seed && colour.neutralChroma === undefined && !colour.contrast) return ''
  const config: ThemeConfig = { ...SITE_THEME, themes: {}, ...colour, seed: colour.seed ?? SITE_THEME.seed }
  let css: string
  try { css = buildThemeCss(config, { includeSurfaces: false, layer: false }) } catch { return '' }
  const root = /:root \{\n([^{}]*)\n\}/.exec(css)?.[1] ?? ''
  const lines = root.split('\n').filter((l) => COLOUR_LINE.test(l))
  return `@layer pm.themes { :root:not([data-theme]), :root[data-theme="default"], [data-theme="default"] {\n${lines.join('\n')}\n} }`
}

let sheet: CSSStyleSheet | undefined
/** Draw the page in the chosen colours (or in the theme's own again). */
export function applyColour(colour: Colour): void {
  if (typeof document === 'undefined') return
  // The surface colours on the root, as a tuned parameter is: every surface on the page reads them.
  const style = document.documentElement.style
  for (const token of COLOUR_TOKENS) {
    const v = colour.tokens?.[token]
    if (v) style.setProperty(token, v); else style.removeProperty(token)
  }
  const css = colourCss(colour)
  if (!sheet) {
    if (!css) return
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(css)
}

/** The style controls a tuning sets, by group and key, as numbers. */
function groups(tune: Record<string, string> | null | undefined): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {}
  for (const c of STYLE_CONTROLS) {
    const v = tune?.[c.token]
    if (v === undefined) continue
    const n = Number.parseFloat(v)
    if (Number.isFinite(n)) (out[c.group] ??= {})[c.key] = n
  }
  return out
}

/** The tuning as CSS: the parameters and surface colours on `:root`, for an app's own stylesheet (the seed needs the theme config). */
export function exportCss(tune: Record<string, string> | null | undefined, colour: Colour = {}): string {
  const lines = STYLE_CONTROLS.filter((c) => tune?.[c.token] !== undefined).map((c) => `  ${c.token}: ${tune?.[c.token]};`)
  for (const c of STYLE_COLORS) if (colour.tokens?.[c.token]) lines.push(`  ${c.token}: ${colour.tokens[c.token]};`)
  return lines.length ? `:root {\n${lines.join('\n')}\n}\n` : '/* Nothing tuned: the defaults apply. */\n'
}

/** The tuning as a theme config (prismora.theme.ts), colours included. */
export function exportConfig(tune: Record<string, string> | null | undefined, colour: Colour): string {
  const config: Record<string, unknown> = { seed: colour.seed ?? SITE_THEME.seed }
  if (colour.neutralChroma !== undefined) config.neutralChroma = colour.neutralChroma
  if (colour.contrast) config.contrast = colour.contrast
  const tuned: Record<string, Record<string, number | string>> = groups(tune)
  for (const c of STYLE_COLORS) { const v = colour.tokens?.[c.token]; if (v) (tuned[c.group] ??= {})[c.key] = v }
  Object.assign(config, tuned)
  return `import { defineTheme } from '@prismora/elements/theme';\n\nexport default defineTheme(${JSON.stringify(config, null, 2)});\n`
}
