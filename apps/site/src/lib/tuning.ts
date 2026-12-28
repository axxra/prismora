/**
 * The tuning panel's model: what a visitor tuned (the style controls, saved by the site's ThemeController, and the
 * colours, saved here), applied to the page, and written out as CSS and as a theme config to take into an app.
 */
import { signal } from 'fyrqo'
import { STYLE_COLORS, STYLE_CONTROLS, STYLE_GROUPS, controlValue, type StyleGroup, type ThemeState } from '@prismora/elements/theme'
import { isKey, isRecord } from '@prismora/elements/utils/validate'
import { SITE_CORNERS, SITE_SURFACE, SITE_THEME } from '#lib/themes.ts'

/** The colours of the page, from any seed: a number each, left out where the theme's own applies. */
export interface Colour {
  seed?: string | undefined
  /** How much of the seed's hue the greys carry, 0 (pure grey) to 0.05. */
  neutralChroma?: number | undefined
  contrast?: 'normal' | 'more' | undefined
  /** The surface colours (STYLE_COLORS: shadow ink, glass tint, gradient ends, neumorphic light and base), by custom property. */
  tokens?: Record<string, string> | undefined
}

/** The groups of parameters that draw a surface, and those of the whole system: together every group there is. */
export const SURFACE_GROUPS: StyleGroup[] = ['shadow', 'border', 'glass', 'gradient', 'neumorphic']
export const SYSTEM_GROUPS: StyleGroup[] = STYLE_GROUPS.filter((g) => !SURFACE_GROUPS.includes(g))

/** The colours from any seed: one value for the whole site (the panel's sliders, the drawer's Reset and Export). */
export const colour = signal<Colour>({})

/** Change the colours: an empty or undefined value goes back to the theme's own. Saved in this browser. */
export function setColour(patch: Colour): void {
  const next: Colour = { ...colour.value, ...patch }
  if (next.tokens) next.tokens = Object.fromEntries(Object.entries(next.tokens).filter(([, v]) => v))
  if (next.tokens && !Object.keys(next.tokens).length) delete next.tokens
  let k: keyof Colour
  for (k in next) if (next[k] === undefined || next[k] === '') delete next[k]
  colour.value = next
  saveColour(next)
}

const COLOUR_TOKENS = new Set<string>(STYLE_COLORS.map((c) => c.token))
/** A colour as a custom property may hold it: short, and nothing that ends the declaration. */
const safeColour = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length < 64 && !/[;{}<>]/.test(v)

const KEY = 'pm-site-colour'

/** The colours saved in this browser (nothing when none, or when what is saved is not a colour choice). */
export function loadColour(): Colour {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const out: Colour = {}
    if (!isRecord(raw)) return out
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

let revision = 0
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
  // The palette builder is only needed for custom colours. Resetting while it loads wins.
  const current = ++revision
  if (!colour.seed && colour.neutralChroma === undefined && !colour.contrast) {
    sheet?.replaceSync('')
    return
  }
  void import('#lib/colour-css.ts').then(({ colourCss }) => {
    if (current === revision) replacePalette(colourCss(colour))
  }).catch(() => { /* offline: keep the last usable palette */ })
}

function replacePalette(css: string): void {
  if (!sheet) {
    if (!css) return
    sheet = new CSSStyleSheet()
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]
  }
  sheet.replaceSync(css)
}

/** The visitor's choices in Display settings that change the look, as the theme controller keeps them. */
export type Choices = Partial<Pick<ThemeState, 'theme' | 'surface' | 'font' | 'textSize' | 'motion' | 'tune'>>

/** The parameters the page is drawn with: the site's own corners, and what the visitor tuned. */
const parameters = (tune: Choices['tune']): Record<string, string> => ({
  ...Object.fromEntries(STYLE_CONTROLS.filter((c) => c.group === 'radius' && isKey(SITE_CORNERS, c.key)).map((c) => [c.token, controlValue(c, isKey(SITE_CORNERS, c.key) && SITE_CORNERS[c.key]) ?? ''])),
  ...tune,
})

const chosen = (values: Record<string, unknown>) => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== ''))

/** What an app writes on `<html>` for the choices that are no part of a theme. */
function attributes(values: Record<string, string | null | undefined>): string {
  return Object.entries(chosen(values)).map(([name, value]) => `${name}="${value}"`).join(' ')
}

/** The look of the page as CSS for an app's own stylesheet: the parameters and surface colours on `:root` (the colours need the theme config). */
export function exportCss(prefs: Choices, colour: Colour = {}): string {
  const values = parameters(prefs.tune)
  const lines = STYLE_CONTROLS.filter((c) => values[c.token] !== undefined).map((c) => `  ${c.token}: ${values[c.token]};`)
  for (const c of STYLE_COLORS) if (colour.tokens?.[c.token]) lines.push(`  ${c.token}: ${colour.tokens[c.token]};`)
  const html = attributes({
    'data-surface': prefs.surface ?? SITE_SURFACE, 'data-font': prefs.font, 'data-text-size': prefs.textSize, 'data-motion': prefs.motion,
    'data-current-mark': SITE_THEME.currentMark,
  })
  return `/* <html ${html}>. The colours are in the theme config. */\n:root {\n${lines.join('\n')}\n}\n`
}

/** The look of the page as a theme config (prismora.theme.ts): the site's theme, or the one that was chosen, with every change to it. */
export function exportConfig(prefs: Choices, colour: Colour): string {
  const named = prefs.theme ? SITE_THEME.themes?.[prefs.theme] : undefined
  const { scheme, ...own } = named ?? {}
  // The colours of the panel draw the site's own theme, as on the page (colour-css.ts). A named theme has its own.
  const { tokens = {}, ...panel } = colour
  const palette = named ? { harmony: SITE_THEME.harmony, ...own } : { seed: SITE_THEME.seed, secondary: SITE_THEME.secondary, harmony: SITE_THEME.harmony, ...panel }
  const groups: Record<string, Record<string, number | string>> = {}
  const values = parameters(prefs.tune)
  for (const c of STYLE_CONTROLS) {
    const n = Number.parseFloat(values[c.token] ?? '')
    if (Number.isFinite(n)) (groups[c.group] ??= {})[c.key] = n
  }
  for (const c of STYLE_COLORS) { const v = tokens[c.token]; if (v) (groups[c.group] ??= {})[c.key] = v }
  if (prefs.font) groups.typography = { font: prefs.font, ...groups.typography }
  const config = chosen({ ...palette, surface: prefs.surface ?? SITE_SURFACE, currentMark: SITE_THEME.currentMark, ...groups })
  const html = attributes({ 'data-mode': scheme === 'both' ? undefined : scheme, 'data-text-size': prefs.textSize, 'data-motion': prefs.motion })
  return `import { defineTheme } from '@prismora/elements/theme';\n\n${html && `// And on the page: <html ${html}>\n`}export default defineTheme(${JSON.stringify(config, null, 2)});\n`
}
