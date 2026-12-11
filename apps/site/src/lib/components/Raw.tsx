/**
 * Markup given as a string, drawn in place: Svelte's `{@html}` where it sits beside other content. An SVG (the
 * site's icons) becomes the `<svg>` element itself, with its attributes, so the page holds exactly that element; any
 * other markup goes in an element that does not take part in layout.
 */
const SVG = /^\s*<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/;
const ATTR = /([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;

const unescape = (v: string) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export function Raw(props: { html: string | undefined | null }) {
  const html = props.html ?? '';
  const svg = SVG.exec(html);
  if (!svg) return <span style="display:contents" innerHTML={html} />;
  const attrs: Record<string, string> = {};
  for (const m of (svg[1] ?? '').matchAll(ATTR)) attrs[m[1]!] = unescape(m[2] ?? m[3] ?? m[4] ?? '');
  if (typeof document === 'undefined') return <svg {...attrs} innerHTML={svg[2] ?? ''} />;
  // In the browser the style is an attribute like the others, written only when the element does not have it yet.
  // Fyrqo (0.8) binds `style` by assigning it, also while it takes over the served element: every icon in the page
  // had its style written a second time, with the same declarations, as the page started.
  const { style, ...rest } = attrs;
  const styled = (el: Element) => { if (style !== undefined && el.getAttribute('style') !== style) el.setAttribute('style', style); };
  return <svg {...rest} ref={styled} innerHTML={svg[2] ?? ''} />;
}
