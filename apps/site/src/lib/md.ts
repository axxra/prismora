/** Text helpers that import nothing, so a page that only writes text does not load the component manifest with `#lib/api.ts`. */

/** Escape text and render inline Markdown used in JSDoc: `code`, **bold**, *emphasis*. Code spans are left untouched. */
export function inlineMd(text = ''): string {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return esc
    .split(/(`[^`]+`)/g)
    .map((part) => (part.startsWith('`') && part.endsWith('`') && part.length > 1
      ? `<code>${part.slice(1, -1)}</code>`
      : part.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[\s(])\*([^*\s][^*]*)\*(?=[\s.,;:)]|$)/g, '$1<em>$2</em>')))
    .join('');
}
