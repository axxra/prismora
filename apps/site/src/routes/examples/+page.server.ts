/**
 * The list of the templates page, worked out when the site is built. The page shows a title and a line of each
 * template; importing them itself, it loaded every template's markup, data and behaviour.
 */
import { PATTERNS, PATTERN_CATEGORIES } from '@prismora/elements/patterns';

export const load = () => ({
  categories: [...PATTERN_CATEGORIES] as string[],
  patterns: PATTERNS.map((p) => ({ id: p.id, title: p.title, description: p.description, category: p.category as string, tags: [...(p.tags ?? [])], app: !!p.app })),
});
