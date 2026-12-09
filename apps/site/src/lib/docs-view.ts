import { deep } from '#lib/reactive.ts';

/** The section being read on a docs page: PageToc finds it, the docs menu marks it too. */
export const docsView = deep({ active: '' });
