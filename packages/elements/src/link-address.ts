import { safeUrl } from './safe-url';

/**
 * The address a person means by what they typed in a link box, or undefined when it cannot be one.
 * A name such as `example.com` gets `https://`, and `ada@example.com` becomes `mailto:`. An address with a scheme and one
 * of this site (`/docs`, `../docs`, `docs/start`, `about.html`, `?page=2`, `#part`) stay as they are.
 */
export function linkAddress(text: string): string | undefined {
  const typed = text.trim();
  if (/^(?:https?|mailto|tel):./i.test(typed)) return URL.canParse(typed) ? safeUrl(typed) : undefined;
  if (/^(?:[/?#]|\.\.?\/)/.test(typed)) return safeUrl(typed);
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(typed)) return `mailto:${typed}`;
  // No site ends in ".html": that is a page beside this one.
  if (/^[^\s/:?#]+\.html?(?:[?#]|$)/i.test(typed)) return typed;
  // A name with a dot, or this computer. A port, a path, a search or a fragment may follow.
  if (/^(?:localhost|[^\s/:?#@.]+(?:\.[^\s/:?#@.]+)+\.?)(?::\d+)?(?:[/?#]|$)/i.test(typed)) {
    // A server on one's own computer has no certificate.
    const url = `${/^localhost(?:[:/?#]|$)/i.test(typed) ? 'http' : 'https'}://${typed}`;
    return URL.canParse(url) ? url : undefined;
  }
  return /^[^\s/:@]+\/[^\s:]*$/.test(typed) ? typed : undefined;
}
