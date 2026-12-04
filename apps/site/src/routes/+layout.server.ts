import '$lib/server/icon-copies';
import { metaFor } from '$lib/seo';
import { SITE_THEMES_PATH } from '$lib/server/site-themes';
import { isArchiveBuild } from '$lib/versions';

export const prerender = true;

export const load = ({ url }: { url: URL }) => ({
  // A build from a release-line branch is the frozen site of an earlier version: it says so on every page.
  archive: isArchiveBuild(process.env),
  // Showcase themes compiled at build time: one stylesheet every page links, never inline in a page or in its data.
  themes: SITE_THEMES_PATH,
  // Titles, descriptions and structured data are worked out here, so the browser gets one page's and not the code for all.
  meta: metaFor(url.pathname),
});
