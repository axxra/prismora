/**
 * The showcase themes as one stylesheet, compiled at build time. It is served from an address that has its content
 * in its name (/site-themes/<hash>.css), so browsers keep it for good and no page carries it inline.
 */
import { createHash } from 'node:crypto';
import { DEFAULT_THEME, buildThemeCss, surfaceDeclarations } from '@prismora/theme';
import stockText from '@prismora/css/theme.css' with { type: 'text' };

// Imported as text (Bun), typed by the CSS module declaration.
const stock = stockText as unknown as string;
import { SITE_SURFACE, SITE_THEME } from '#lib/themes.ts';

const squeeze = (text: string) => text.replace(/\s+/g, '');

/** What the site's default surface declares: its name and its tokens. */
const SURFACE_LINES = new Set([`--pm-surface: ${SITE_SURFACE};`, ...surfaceDeclarations(SITE_SURFACE)].map(squeeze));

/**
 * The site's root theme is the stock one, which @prismora/css already declares on `:root`. A declaration said there
 * with the same value is dropped here; one that differs (a changed seed) stays.
 *
 * The site's default surface is not the stock one. Its tokens are declared where no surface is chosen
 * (`:root:not([data-surface])`): that is more specific than the stock `:root`, whichever stylesheet loads first, and
 * it steps aside for a visitor's choice (`data-surface` on <html>, set before first paint by the no-flash script).
 */
function withoutStock(css: string): string {
  const shipped = /@layer pm\.themes\s*\{\s*:root\s*\{([^{}]*)\}/.exec(stock)?.[1];
  if (!shipped) return css;
  const same = new Set(shipped.split(';').map(squeeze));
  return css.replace(/:root \{\n([^{}]*)\n\s*\}\n*/, (_all, body: string) => {
    const kept = body.split('\n').filter((line) => !same.has(squeeze(line).replace(/;$/, '')));
    const surface = kept.filter((line) => SURFACE_LINES.has(squeeze(line)));
    const other = kept.filter((line) => !SURFACE_LINES.has(squeeze(line)));
    return (other.length ? `:root {\n${other.join('\n')}\n}\n` : '') + (surface.length ? `:root:not([data-surface]) {\n${surface.join('\n')}\n}\n` : '');
  });
}

/**
 * Showcase themes (the default theme ships in @prismora/css).
 * `data-theme="default"` re-scopes a subtree to the stock theme's colours: component demos stay independent of the
 * theme a visitor picked for the site. It is drawn on the site's surface, like the showcase themes, so a demo that
 * names no surface has the one around it.
 */
export const SITE_THEMES_CSS = (
  withoutStock(buildThemeCss(SITE_THEME, { includeSurfaces: false })) +
  buildThemeCss({ ...DEFAULT_THEME, surface: SITE_SURFACE }, { includeSurfaces: false, selector: ':root[data-theme="default"], [data-theme="default"]' })
).replace(/^\s+/gm, '');

export const SITE_THEMES_FILE = `${createHash('sha256').update(SITE_THEMES_CSS).digest('hex').slice(0, 12)}.css`;
export const SITE_THEMES_PATH = `/site-themes/${SITE_THEMES_FILE}`;
