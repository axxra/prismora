import { DOC_NAV } from '#lib/docs.ts';
import { pageHeadings } from '#lib/headings.js';
import { releases } from '#lib/server/changelog.ts';
import changelog from '../../../../../CHANGELOG.md?raw';

/** The changelog's releases for the docs menu, which nests them under Changelog (no text, the page has that). */
const RELEASES = releases(changelog).map(({ id, version, date, sections }) => ({ id, version, date, sections }));

// On the server (the pages are prerendered): the source of every docs page is read here for its headings, and the
// browser gets the list for one page, not the text of all of them.
const SOURCES = import.meta.glob('/src/routes/docs/**/+page.svelte', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const PAGES = DOC_NAV.flatMap((g) => g.items);

/** Headings for the on-this-page list, and the previous/next docs pages in nav order. */
export const load = ({ url }: { url: URL }) => {
  const path = url.pathname.replace(/\/$/, '') || '/docs';
  const file = `/src/routes${path}/+page.svelte`;
  const i = PAGES.findIndex((p) => p.href === path);
  return {
    headings: (SOURCES[file] ? pageHeadings(SOURCES[file]) : []) as { level: number; id: string; text: string }[],
    prev: i > 0 ? PAGES[i - 1] : undefined,
    next: i >= 0 && i < PAGES.length - 1 ? PAGES[i + 1] : undefined,
    releases: RELEASES,
  };
};
