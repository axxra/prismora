import { error } from '@sveltejs/kit';
import { PATTERNS, patternById } from '@prismora/elements/patterns';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => PATTERNS.map((p) => ({ id: p.id }));

export const load: PageLoad = ({ params, data }) => {
  const pattern = patternById(params.id);
  if (!pattern) error(404, 'Unknown template');
  const i = PATTERNS.indexOf(pattern);
  // The template's files come from +page.server.ts: read at build time, not loaded in the browser.
  return { pattern, files: pattern.source ? data.files : undefined, prev: PATTERNS[i - 1], next: PATTERNS[i + 1] };
};
