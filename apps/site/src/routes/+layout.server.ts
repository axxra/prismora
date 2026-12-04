import { DEFAULT_THEME, buildThemeCss } from '@prismora/theme';
import { SITE_THEME } from '$lib/themes';
import { isArchiveBuild } from '$lib/versions';

export const prerender = true;

export const load = () => ({
  // A build from a release-line branch is the frozen site of an earlier version: it says so on every page.
  archive: isArchiveBuild(process.env),
  // Showcase themes compiled at build time (the default theme ships in @prismora/css).
  // `data-theme="default"` re-scopes a subtree to the stock theme: component demos stay independent of the site theme.
  themeCss:
    buildThemeCss(SITE_THEME, { includeSurfaces: false }) +
    buildThemeCss(DEFAULT_THEME, { includeSurfaces: false, selector: ':root[data-theme="default"], [data-theme="default"]' }),
});
