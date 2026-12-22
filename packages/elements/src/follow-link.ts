import { safeUrl } from './safe-url';
/**
 * Follows a link as a click on a real `<a href>`, not `location.assign()`: a client router (Next, SvelteKit, Nuxt…)
 * listens for link clicks and takes it without a full page load, and one that calls `preventDefault()` keeps the
 * page. The link is put in the body (not inside the element that chose it, whose children may be its items, and
 * which may be in a shadow root where a router would see only the host), hidden, and removed at once.
 */
export function followLink(href: string): void {
  const url = safeUrl(href);
  if (!url) return;
  const link = document.createElement('a');
  link.href = url;
  link.hidden = true;
  document.body.append(link);
  try { link.click(); } finally { link.remove(); }
}
