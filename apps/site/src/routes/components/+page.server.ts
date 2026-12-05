/**
 * The list of the components page, worked out when the site is built. The page shows a name and one line of each
 * component; importing them itself, it loaded the whole component manifest.
 */
import { CATEGORIES, TOP_LEVEL, component, pascalName } from '#lib/api.ts';

export const load = () => ({
  categories: [...CATEGORIES] as string[],
  components: TOP_LEVEL.map((e) => ({
    tag: e.tag,
    title: pascalName(e.tag),
    category: e.category as string,
    about: component(e.tag)?.description.split('\n')[0] ?? '',
  })),
});
