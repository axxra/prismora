/**
 * A link or image address that is safe to put in the page, or undefined.
 * Links: https, http, mailto, tel, and addresses of this site. Images: https, http and inline PNG, JPEG, GIF or WebP.
 * Never `javascript:`, `data:` documents or anything else with a scheme.
 */
export function safeUrl(value: unknown, kind: 'link' | 'image' = 'link'): string | undefined {
  if (typeof value !== 'string') return undefined;
  // Browsers drop tabs, line breaks and other control characters from an address before reading its scheme; so does this check.
  const url = value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, '').trim();
  if (!url) return undefined;
  if (!/^[a-z][a-z\d+.-]*:/i.test(url)) return /^[\\/]{2}/.test(url) ? undefined : url;
  if (/^https?:/i.test(url)) return url;
  if (kind === 'link') return /^(?:mailto|tel):/i.test(url) ? url : undefined;
  return /^data:image\/(png|jpeg|gif|webp);base64,[a-z0-9+/=]+$/i.test(url) ? url : undefined;
}
