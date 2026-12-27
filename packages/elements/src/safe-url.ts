/** Browsers drop tabs, line breaks and other control characters from an address before reading its scheme; so do these checks. */
const plain = (value: unknown): string => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, '').trim() : '';

/** Addresses that run script when they are followed. A `data:` address is a document; a kind that holds no script, such as a CSV or a calendar entry to download, is none of them. A kind that ends in `+xml` can hold some. */
const RUNS = /^(?:javascript:|vbscript:|data:(?!(?:text\/(?:csv|plain|calendar|(?:x-)?vcard)|application\/(?:json|pdf|zip|octet-stream|vnd\.[^;,+]+)|(?:image|audio|video|font)\/[^;,+]+)(?:[;,]|$)))/i;
let told = false;

/**
 * The address an app gives a link, or undefined for one that would run script, which the console says once. Every
 * other scheme stays: `sms:`, `webcal:`, `blob:`, an app's own. For an address that others wrote (a model's answer,
 * pasted HTML) there is `safeUrl`.
 */
export function appUrl(value: unknown): string | undefined {
  const url = plain(value);
  if (!RUNS.test(url)) return url || undefined;
  if (!told) console.warn(`Prismora: a link has no address, because "${url.slice(0, 60)}" would run script. Handle the click instead.`);
  told = true;
  return undefined;
}

/**
 * A link or image address from content that others wrote, when it is safe to put in the page, or undefined.
 * Links: https, http, mailto, tel, and addresses of this site. Images: https, http and inline PNG, JPEG, GIF or WebP.
 * Never `javascript:`, `data:` documents or anything else with a scheme, also not one written with character references
 * (`javascript&colon;`): it would become one in HTML that is put together as text.
 */
export function safeUrl(value: unknown, kind: 'link' | 'image' = 'link'): string | undefined {
  const url = plain(value);
  if (!url) return undefined;
  if (!/^[a-z][a-z\d+.-]*:/i.test(url)) return /^(?:[\\/]{2}|[^/?#]*&(?:#|\w+;))/.test(url) ? undefined : url;
  if (/^https?:/i.test(url)) return url;
  if (kind === 'link') return /^(?:mailto|tel):/i.test(url) ? url : undefined;
  return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(url) ? url : undefined;
}
