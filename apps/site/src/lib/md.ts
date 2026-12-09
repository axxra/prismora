/** Text helpers that import nothing, so a page that only writes text does not load the component manifest with `#lib/api.ts`. */

/** Text as HTML (or XML) content or a double-quoted attribute value. */
export const escapeHtml = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** At most `max` characters, the ellipsis included: a longer text ends at the last whole word that fits, then "…". */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

/** Escape text and render inline Markdown used in JSDoc: `code`, **bold**, *emphasis*. Code spans are left untouched. */
export function inlineMd(text = ''): string {
  return escapeHtml(text)
    .split(/(`[^`]+`)/g)
    .map((part) => (part.startsWith('`') && part.endsWith('`') && part.length > 1
      ? `<code>${part.slice(1, -1)}</code>`
      : part.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:)]|$)/g, '$1<em>$2</em>')))
    .join('');
}
