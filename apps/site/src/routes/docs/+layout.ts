import { DOC_NAV } from '$lib/docs';
import { pageHeadings } from '$lib/headings.js';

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
  };
};
