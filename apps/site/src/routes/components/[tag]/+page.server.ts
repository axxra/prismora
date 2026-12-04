/**
 * The templates a component is used in, found when the site is built. Looking for them on the page itself meant
 * loading every template (markup, data and behaviour) to list a few names.
 */
import { PATTERNS } from '@prismora/elements/patterns';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
  const used = new RegExp(`<pm-${params.tag}[\\s>]`);
  return { usedIn: PATTERNS.filter((p) => used.test(p.html)).map((p) => ({ id: p.id, title: p.title })) };
};
