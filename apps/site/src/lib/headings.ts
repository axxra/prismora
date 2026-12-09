/**
 * Docs headings: one slug function shared by the build step that adds `id`s to <h2>/<h3> in docs pages
 * (scripts/port: ids written into the pages), the on-this-page list (docs layout) and site search, so their anchors always agree.
 */

/** Visible text of a heading's inner markup: tags and Svelte expressions removed, entities decoded. */
export function headingText(inner: string): string {
  return inner
    .replace(/\{'([^']*)'\}|\{"([^"]*)"\}|\{`([^`]*)`\}/g, (_m, a?: string, b?: string, c?: string) => a ?? b ?? c ?? '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ').trim();
}

export function slugify(text: string): string {
  return text.toLowerCase().replace(/['’"“”`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

const HEADING = /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g;

/** Every h2/h3 of a page's markup with the id it has (or will get). */
export interface Heading { level: number; id: string; text: string }

export function pageHeadings(source: string): Heading[] {
  const markup = source.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  const used = new Set<string>();
  const out: Heading[] = [];
  for (const m of markup.matchAll(HEADING)) {
    const attrs = m[2] ?? '';
    if (/\sclass="[^"]*pm-visually-hidden/.test(attrs)) continue;
    const text = headingText(m[3] ?? '');
    if (!text) continue;
    let id = /\sid="([^"{]+)"/.exec(attrs)?.[1];
    if (!id) { const base = slugify(text); id = base; for (let n = 2; used.has(id); n++) id = `${base}-${n}`; }
    used.add(id);
    out.push({ level: Number(m[1]), id, text });
  }
  return out;
}

/** Add the ids to headings that have none (markup only; scripts and styles are left alone). */
export function addHeadingIds(source: string): string {
  const ids = pageHeadings(source);
  let i = 0;
  const parts = source.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>)/);
  return parts.map((part) => (/^<(script|style)/.test(part) ? part : part.replace(HEADING, (all: string, level: string, attrs: string = '', inner: string) => {
    if (/\sclass="[^"]*pm-visually-hidden/.test(attrs) || !headingText(inner)) return all;
    const h = ids[i++];
    return /\sid=/.test(attrs) || !h ? all : `<h${level} id="${h.id}"${attrs}>${inner}</h${level}>`;
  }))).join('');
}
