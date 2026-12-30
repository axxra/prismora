/**
 * Headings: one slug function shared by the on-this-page list (docs layout), site search and the changelog's
 * anchors, so their anchors always agree.
 */

const ENTITIES: Readonly<Record<string, string>> = { lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'", nbsp: ' ' };

/** Visible text of a heading's inner markup: tags and expressions removed (a count in brackets with its brackets), entities decoded. */
function headingText(inner: string): string {
  return inner
    .replace(/\{'([^']*)'\}|\{"([^"]*)"\}|\{`([^`]*)`\}/g, (_m, a?: string, b?: string, c?: string) => a ?? b ?? c ?? '')
    .replace(/\s*\(\{[^}]*\}\)/g, '')
    .replace(/\{[^}]*\}/g, '')
    .replace(/<[^>]+>/g, '')
    // One pass, so `&amp;lt;` decodes to `&lt;`, not `<`.
    .replace(/&(lt|gt|amp|quot|#39|nbsp);/g, (_m, name: string) => ENTITIES[name] ?? '')
    .replace(/\s+/g, ' ').trim();
}

/** A heading's anchor: lower case words joined by hyphens (`section` when nothing is left). */
export function slugify(text: string): string {
  return text.toLowerCase().replace(/['’"“”`]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

const HEADING = /<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/g;

/** Every h2/h3 of a page's markup with the id it has (or will get). */
export interface Heading { level: number; id: string; text: string }

export function pageHeadings(source: string): Heading[] {
  // Until nothing changes: removing one block can join the text around it into another.
  // The docs include TSX code samples. Preserve line boundaries without indexing their markup.
  let markup = source.replace(/\bcode\s*=\s*\{\s*`(?:\\[\s\S]|[^`\\])*`\s*\}/g, ' ');
  for (let prev = ''; prev !== markup;) { prev = markup; markup = markup.replace(/<script\b[\s\S]*?<\/script\b[^>]*>|<style\b[\s\S]*?<\/style\b[^>]*>/gi, ''); }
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
