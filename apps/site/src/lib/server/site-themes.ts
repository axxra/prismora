/**
 * The showcase themes as one stylesheet, compiled at build time. It is served from an address that has its content
 * in its name (/site-themes/<hash>.css), so browsers keep it for good and no page carries it inline.
 */
import { createHash } from 'node:crypto';
import { DEFAULT_THEME, buildThemeCss } from '@prismora/elements/theme';
import { minifyCss, stripComments } from '../../../../../tools/css-minify.ts';
import { SYSTEM_STACKS } from '@prismora/fonts';
import { SITE_SURFACE, SITE_TEXT, SITE_THEME } from '#lib/themes.ts';

// Use the device monospace for inline examples. Explicit pairings still
// draw their own typefaces. The exported design has no site-only fallbacks.
const typography = { ...SITE_TEXT, mono: SYSTEM_STACKS.mono };

// This is the site's only theme sheet. Demos can still opt
// into the package palette. Put shared surface selectors last so a visitor's
// explicit surface wins even inside a demo with its own palette.
const demo = buildThemeCss(
  { ...DEFAULT_THEME, typography, surface: SITE_SURFACE, currentMark: SITE_THEME.currentMark },
  { includeSurfaces: false, selector: ':root[data-theme="default"], [data-theme="default"]' },
);

export const SITE_THEMES_CSS = minifyCss(stripComments(demo + buildThemeCss({ ...SITE_THEME, typography })), 'site-themes.css');
export const SITE_THEMES_FILE = `${createHash('sha256').update(SITE_THEMES_CSS).digest('hex').slice(0, 12)}.css`;
export const SITE_THEMES_PATH = `/site-themes/${SITE_THEMES_FILE}`;
