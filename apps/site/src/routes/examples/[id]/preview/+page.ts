import { error } from '@sveltejs/kit';
import { PATTERNS, patternById } from '@prismora/elements/patterns';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => PATTERNS.map((p) => ({ id: p.id }));

export const load: PageLoad = ({ params }) => {
  const pattern = patternById(params.id);
  if (!pattern) error(404, 'Unknown template');
  return { pattern };
};
