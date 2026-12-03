import { createHash } from 'node:crypto';
import { noFlashScript } from '@prismora/theme';

export const prerender = true;

/** CSP hash of the current no-flash script, so the docs never go stale. */
export const load = () => ({
  hash: `sha256-${createHash('sha256').update(noFlashScript).digest('base64')}`,
});
