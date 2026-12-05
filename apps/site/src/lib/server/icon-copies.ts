/**
 * The site keeps its own copy of the few icons its header and footer use (`#lib/site-icons.ts`, which says why). This
 * runs when the site is built and stops the build if a copy is no longer the drawing in @prismora/icons.
 */
import * as stroke from '@prismora/icons';
import type { IconData } from '@prismora/icons';
import * as brands from '@prismora/icons/brands';
import * as copies from '#lib/site-icons.ts';

const real = { ...(stroke as unknown as Record<string, IconData>), ...(brands as Record<string, IconData>) };
for (const [key, copy] of Object.entries(copies)) {
  if (real[key]?.name !== copy.name || real[key]?.body !== copy.body) {
    throw new Error(`apps/site/src/lib/site-icons.ts: "${key}" is not the icon in @prismora/icons any more. Copy it again from packages/icons/src.`);
  }
}
