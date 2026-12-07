/**
 * The list of the components page, worked out when the site is built. The page shows a name, one line and a live
 * copy of the demo of each component; importing them itself, it loaded the whole component manifest.
 */
import { CATEGORIES, TOP_LEVEL, catalogEntry, component, pascalName } from '#lib/api.ts';
import { FOUNDATION_DEMOS, stageOf } from '#lib/gallery.ts';

export const load = () => ({
  categories: [...CATEGORIES] as string[],
  components: TOP_LEVEL.map((e) => ({
    tag: e.tag,
    title: pascalName(e.tag),
    category: e.category as string,
    about: component(e.tag)?.description.split('\n')[0] ?? '',
    demo: catalogEntry(e.tag)?.demo ?? '',
    stage: stageOf(e.tag),
  })),
  foundations: Object.fromEntries(FOUNDATION_DEMOS.map((f) => [f.name, f.demo])) as Record<string, string>,
});
