import { CATALOG, catalogEntry, pascalName } from '@prismora/elements/catalog';

import { COMPONENTS, type ApiAttribute, type ApiComponent } from '@prismora/elements/manifest';
export { COMPONENTS, type ApiAttribute, type ApiComponent };
export const component = (tag: string) => COMPONENTS.find((c) => c.tag === tag);
export const TOP_LEVEL = CATALOG.filter((e) => !e.childOf);
export const CATEGORIES = ['Actions', 'Forms', 'Display', 'Data', 'Overlays', 'Navigation'] as const;
export { catalogEntry, pascalName };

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

/**
 * Block Markdown for JSDoc descriptions: paragraphs (blank-line separated, soft-wrapped lines joined) and "- " bullet
 * lists whose indented lines continue the item. Output is escaped; only the tags produced here are HTML.
 */
export function blockMd(text = ''): string {
  const out: string[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  const flushPara = () => { if (para.length) out.push(`<p>${inlineMd(para.join(' '))}</p>`); para = []; };
  const flushList = () => { if (list) out.push(`<ul>${list.map((i) => `<li>${inlineMd(i)}</li>`).join('')}</ul>`); list = null; };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) { flushPara(); flushList(); continue; }
    const bullet = line.match(/^\s*[-*] (.*)$/);
    if (bullet) { flushPara(); (list ??= []).push(bullet[1]!); continue; }
    if (list && /^\s+/.test(line)) { list[list.length - 1] += ` ${line.trim()}`; continue; }
    flushList();
    para.push(line.trim());
  }
  flushPara();
  flushList();
  return out.join('');
}

/** Attributes on the first opening tag of `tag` in demo markup (boolean attributes → true), so playground controls start in sync. */
export function demoAttrs(html: string, tag: string): Record<string, string | boolean> {
  const m = html.match(new RegExp(`<${tag}((?:\\s+[\\w:-]+(?:=(?:"[^"]*"|'[^']*'))?)*)\\s*>`));
  const out: Record<string, string | boolean> = {};
  if (!m) return out;
  for (const a of m[1]!.matchAll(/([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'))?/g)) {
    const v = a[2] ?? a[3];
    out[a[1]!] = v === undefined ? true : v === 'false' ? false : v;
  }
  return out;
}

/** Override attributes on every opening tag of `tag` in canonical demo markup. */
export function applyAttrs(html: string, tag: string, attrs: Record<string, string | boolean | undefined>): string {
  return html.replace(new RegExp(`<${tag}((?:\\s+[\\w:-]+(?:=(?:"[^"]*"|'[^']*'))?)*)\\s*>`, 'g'), (_, raw: string) => {
    const map = new Map<string, string | true>();
    for (const a of raw.matchAll(/([\w:-]+)(?:=(?:"([^"]*)"|'([^']*)'))?/g)) map.set(a[1]!, a[2] ?? (a[3] !== undefined ? `'${a[3]}'` : true));
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === false || v === '') map.delete(k);
      else map.set(k, v === true ? true : v);
    }
    const s = [...map].map(([k, v]) => (v === true ? k : v.startsWith("'") ? `${k}=${v}` : `${k}="${v}"`)).join(' ');
    return `<${tag}${s ? ` ${s}` : ''}>`;
  });
}

/** Split a JSDoc description into its summary (first paragraph) and the details that follow. */
export function splitDoc(text = ''): { summary: string; details: string } {
  const [summary = '', ...rest] = text.trim().split(/\n\s*\n/);
  return { summary: summary.replace(/\s*\n\s*/g, ' '), details: rest.join('\n\n') };
}
