/** What the browser tests make hostile content of, and how they look at what became of it. */

export const RUN = 'hit(1)';
export const ADDRESSES = [
  `javascript:${RUN}`, `JaVaScRiPt:${RUN}`, `java\tscript:${RUN}`, `java\nscript:${RUN}`, `\u0001javascript:${RUN}`, ` javascript:${RUN}`,
  `\u00a0javascript:${RUN}`, `javascript&colon;${RUN}`, `&#106;avascript:${RUN}`, `javascript&Tab;:${RUN}`, `vbscript:${RUN}`, `data:text/html,<script>top.${RUN}</script>`,
  `data:application/xhtml+xml,<x xmlns="http://www.w3.org/1999/xhtml"><script>top.${RUN}</script></x>`, `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" onload="top.${RUN}"/>`,
  '//evil.example/a', '\\\\evil.example', '/\t/evil.example', 'https://ok.example/?a=1&b=2', 'mailto:a@b.example', '/here', '#there', 'blob:x', 'data:image/png;base64,AAAA', 'x:y',
  `https://www.youtube.com/watch?v=abcdefghij"onload="${RUN}`, 'https://www.youtube.com/watch?v=abcdefghijk',
];
export const TAGS = ['p', 'div', 'a', 'b', 'i', 'span', 'svg', 'math', 'mtext', 'mglyph', 'malignmark', 'annotation-xml', 'foreignObject', 'desc', 'title', 'style', 'script', 'template', 'noscript', 'noembed', 'xmp', 'plaintext', 'textarea', 'select', 'option', 'table', 'tr', 'td', 'caption', 'form', 'input', 'button', 'iframe', 'object', 'embed', 'img', 'video', 'source', 'audio', 'details', 'pre', 'code', 'ul', 'ol', 'li', 'figure', 'figcaption', 'aside', 'blockquote', 'h1', 'h2', 'hr', 'br', 'mark', 'base', 'link', 'meta', 'frameset', 'pm-button', 'pm-editor', 'x-y'];
export const ATTRIBUTES = ['href', 'src', 'xlink:href', 'action', 'formaction', 'srcdoc', 'srcset', 'poster', 'data', 'style', 'class', 'id', 'name', 'is', 'slot', 'alt', 'title', 'data-tone', 'data-lang', 'data-width', 'data-embed', 'data-checked', 'start', 'colspan', 'encoding', 'http-equiv', 'content', 'target'];
export const EVENTS = ['onload', 'onerror', 'onclick', 'onfocus', 'ontoggle', 'onanimationstart', 'onbeforeinput', 'ONLOAD', 'on\u0000load'];
export const LOOSE = ['<!--', '-->', '--!>', '<!-->', '<![CDATA[', ']]>', '<?x', '</', '<', '>', '"', "'", '`', '&lt;script&gt;', '&lt;img src=x onerror=hit(1)&gt;', '&#0;', '\u0000', '\u2028', '{{', '}}', '</style>', '</title>', '</textarea>', '</noscript>', '</p>', '</table>', 'text', ' ', '\n'];

const LINKS = /^(?:https?|mailto|tel):$/;
export interface Keeps { tags: Set<string>; attributes: Set<string> }
/** What may stand on the page, beside elements of this package in a model's answer. */
export const KEEPS: Record<'editor' | 'blocks', Keeps> = {
  editor: { tags: new Set('p br strong b em i u s h2 h3 ul ol li blockquote code pre a'.split(' ')), attributes: new Set(['href', 'rel']) },
  blocks: {
    tags: new Set('p br strong em u s code mark a sub sup h1 h2 h3 h4 h5 h6 ul ol li blockquote pre aside hr figure figcaption img iframe table thead tbody tfoot tr th td colgroup col caption'.split(' ')),
    attributes: new Set('href rel target src alt style width height allow allowfullscreen loading title start colspan rowspan scope data-tone data-width data-embed data-lang data-checklist data-checked decoding referrerpolicy sandbox class'.split(' ')),
  },
};

/**
 * What a part of a page has that content of others may not bring there, also inside the elements. With `keeps` it may
 * have nothing else than that. `anyScheme` allows every address that runs nothing.
 */
export function oddities(root: ParentNode, { keeps, anyScheme = false }: { keeps?: Keeps | undefined; anyScheme?: boolean } = {}): string[] {
  const found: string[] = [];
  const say = (why: string) => { found.push(why); };
  for (const el of root.querySelectorAll('*')) {
    if (keeps && !keeps.tags.has(el.localName)) say(`<${el.localName}>`);
    if (/^(?:script|object|embed|base|meta|link|frame|foreignobject)$/i.test(el.localName)) say(`<${el.localName}>`);
    for (const { name, value } of el.attributes) {
      if (keeps && !keeps.attributes.has(name)) say(`${el.localName}[${name}]`);
      if (/^on/i.test(name)) say(`${el.localName}[${name}="${value}"]`);
      if (!/^(?:href|src|action|formaction|xlink:href|data|srcdoc)$/i.test(name)) continue;
      if (name === 'srcdoc') { if (/<\w/.test(value)) say(`srcdoc="${value}"`); continue; }
      const url = URL.parse(value, 'https://here.example/a/');
      const picture = el.localName === 'img' || el.localName === 'image';
      if (el.localName === 'iframe' && keeps && !/^https:\/\/(?:www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\/[\w-]+$/.test(value)) say(`iframe "${value}"`);
      const fine = !url || LINKS.test(url.protocol) || (picture && /^(?:data|blob):$/.test(url.protocol)) || (!keeps && /^data:image\/(?:png|jpeg|gif|webp);/.test(url.href)) || (anyScheme && !/^(?:javascript|vbscript|data):$/.test(url.protocol));
      if (!fine) say(`${el.localName}[${name}="${value}"]`);
      // `//other.example` and its spellings look like an address of this site.
      if (url && keeps && !picture && el.localName !== 'iframe' && url.host !== 'here.example' && /^https?:$/.test(url.protocol) && !/^\s*https?:/i.test(value)) say(`another site as "${value}"`);
    }
    if (el.shadowRoot) found.push(...oddities(el.shadowRoot, { anyScheme }));
  }
  return found;
}
