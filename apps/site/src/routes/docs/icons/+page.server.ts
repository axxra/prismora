import { BRAND_ICONS } from '@prismora/icons/meta';

/** Only the count goes into the page; the brand list itself is fetched from brands.json when it is needed. */
export const load = () => ({ brandCount: BRAND_ICONS.length });
