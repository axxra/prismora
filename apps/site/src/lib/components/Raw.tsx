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
  if (!svg) return <span class="pm-contents" innerHTML={html} />;
  const attrs: Record<string, string> = {};
  for (const [, name = '', double, single, bare] of (svg[1] ?? '').matchAll(ATTR)) attrs[name] = unescape(double ?? single ?? bare ?? '');
  return <svg {...attrs} innerHTML={svg[2] ?? ''} />;
}
