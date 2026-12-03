import { error } from '@sveltejs/kit';
import { TOP_LEVEL, catalogEntry, component } from '$lib/api';
import { CATALOG } from '@prismora/elements/catalog';
import type { EntryGenerator, PageLoad } from './$types';

export const entries: EntryGenerator = () => TOP_LEVEL.map((e) => ({ tag: e.tag.replace(/^pm-/, '') }));

export const load: PageLoad = ({ params }) => {
  const tag = `pm-${params.tag}`;
  const api = component(tag);
  const entry = catalogEntry(tag);
  if (!api || !entry || entry.childOf) error(404, 'Unknown component');
  const children = CATALOG.filter((e) => e.childOf === tag).map((e) => component(e.tag)!);
  return { api, entry, children };
};
