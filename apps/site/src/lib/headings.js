/**
 * Docs headings: one slug function shared by the build step that adds `id`s to <h2>/<h3> in docs pages
 * (svelte.config.js), the on-this-page list (docs layout) and site search, so their anchors always agree.
 * Plain JS: svelte.config.js imports it before any TypeScript tooling runs.
 */

/** Visible text of a heading's inner markup: tags and Svelte expressions removed, entities decoded. */
export function headingText(inner) {
  return inner
    .replace(/\{'([^']*)'\}|\{"([^"]*)"\}|\{`([^`]*)`\}/g, (_m, a, b, c) => a ?? b ?? c ?? '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function slugify(text) {
  return text.toLowerCase().replace(/['’"“”`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

const HEADING = /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g;

/** Every h2/h3 of a page's markup with the id it has (or will get). */
export function pageHeadings(source) {
  const markup = source.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  const used = new Set();
  const out = [];
  for (const m of markup.matchAll(HEADING)) {
    const attrs = m[2] ?? '';
    if (/\sclass="[^"]*pm-visually-hidden/.test(attrs)) continue;
    const text = headingText(m[3]);
    if (!text) continue;
    let id = /\sid="([^"{]+)"/.exec(attrs)?.[1];
    if (!id) { const base = slugify(text); id = base; for (let n = 2; used.has(id); n++) id = `${base}-${n}`; }
    used.add(id);
    out.push({ level: Number(m[1]), id, text });
  }
  return out;
}

/** Add the ids to headings that have none (markup only; scripts and styles are left alone). */
export function addHeadingIds(source) {
  const ids = pageHeadings(source);
  let i = 0;
  const parts = source.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/);
  return parts.map((part) => (/^<(script|style)/.test(part) ? part : part.replace(HEADING, (all, level, attrs = '', inner) => {
    if (/\sclass="[^"]*pm-visually-hidden/.test(attrs) || !headingText(inner)) return all;
    const h = ids[i++];
    return /\sid=/.test(attrs) ? all : `<h${level} id="${h.id}"${attrs}>${inner}</h${level}>`;
  }))).join('');
}
