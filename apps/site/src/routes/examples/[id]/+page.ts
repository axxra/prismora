import { error } from '@sveltejs/kit';
import { PATTERNS, patternById } from '@prismora/elements/patterns';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => PATTERNS.map((p) => ({ id: p.id }));

export const load: PageLoad = async ({ params }) => {
  const pattern = patternById(params.id);
  if (!pattern) error(404, 'Unknown template');
  const i = PATTERNS.indexOf(pattern);
  // The text of the template's data and behaviour files (only templates with working controls have them).
  const files = pattern.source ? (await import('@prismora/elements/patterns/sources')).PATTERN_SOURCES[pattern.id] : undefined;
  return { pattern, files, prev: PATTERNS[i - 1], next: PATTERNS[i + 1] };
};
