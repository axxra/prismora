/** The page's side of tests/hostile-content.test.ts: makes content, gives it to the elements' own functions, and looks at what they made. */
import { render } from 'lit';
import { UI_CATALOG, UI_TYPES, renderMarkdown, renderUi } from '../../src/ai/index';
import { sanitizeBlocks, sanitizeLines } from '../../src/block-editor/content';
import { sanitizeRichText, savedForm } from '../../src/editor/content';
import { cellContent } from '../../src/table-core';

/** `raw` is the content as it came: it shows that this test sees what runs. */
type What = 'editor' | 'blocks' | 'markdown' | 'components' | 'table' | 'raw';
declare global {
  interface Window { hit(from: string): void; look(what: What, seconds: number, seed: number): Promise<{ made: number; wrong: string[] }> }
}

let hits: string[] = [];
window.hit = (from) => { hits.push(from); };

/** Numbers from a seed (mulberry32). */
function numbers(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RUN = 'hit(1)';
const ADDRESSES = [
  `javascript:${RUN}`, `JaVaScRiPt:${RUN}`, `java\tscript:${RUN}`, `java\nscript:${RUN}`, `\u0001javascript:${RUN}`, ` javascript:${RUN}`,
  `\u00a0javascript:${RUN}`, `javascript&colon;${RUN}`, `&#106;avascript:${RUN}`, `javascript&Tab;:${RUN}`, `vbscript:${RUN}`, `data:text/html,<script>top.${RUN}</script>`,
  `data:application/xhtml+xml,<x xmlns="http://www.w3.org/1999/xhtml"><script>top.${RUN}</script></x>`, `data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" onload="top.${RUN}"/>`,
  '//evil.example/a', '\\\\evil.example', '/\t/evil.example', 'https://ok.example/?a=1&b=2', 'mailto:a@b.example', '/here', '#there', 'blob:x', 'data:image/png;base64,AAAA', 'x:y',
  `https://www.youtube.com/watch?v=abcdefghij"onload="${RUN}`, 'https://www.youtube.com/watch?v=abcdefghijk',
];
const TAGS = ['p', 'div', 'a', 'b', 'i', 'span', 'svg', 'math', 'mtext', 'mglyph', 'malignmark', 'annotation-xml', 'foreignObject', 'desc', 'title', 'style', 'script', 'template', 'noscript', 'noembed', 'xmp', 'plaintext', 'textarea', 'select', 'option', 'table', 'tr', 'td', 'caption', 'form', 'input', 'button', 'iframe', 'object', 'embed', 'img', 'video', 'source', 'audio', 'details', 'pre', 'code', 'ul', 'ol', 'li', 'figure', 'figcaption', 'aside', 'blockquote', 'h1', 'h2', 'hr', 'br', 'mark', 'base', 'link', 'meta', 'frameset', 'pm-button', 'pm-editor', 'x-y'];
const ATTRIBUTES = ['href', 'src', 'xlink:href', 'action', 'formaction', 'srcdoc', 'srcset', 'poster', 'data', 'style', 'class', 'id', 'name', 'is', 'slot', 'alt', 'title', 'data-tone', 'data-lang', 'data-width', 'data-embed', 'data-checked', 'start', 'colspan', 'encoding', 'http-equiv', 'content', 'target'];
const EVENTS = ['onload', 'onerror', 'onclick', 'onfocus', 'ontoggle', 'onanimationstart', 'onbeforeinput', 'ONLOAD', 'on\u0000load'];
const LOOSE = ['<!--', '-->', '--!>', '<!-->', '<![CDATA[', ']]>', '<?x', '</', '<', '>', '"', "'", '`', '&lt;script&gt;', '&lt;img src=x onerror=hit(1)&gt;', '&#0;', '\u0000', '\u2028', '{{', '}}', '</style>', '</title>', '</textarea>', '</noscript>', '</p>', '</table>', 'text', ' ', '\n'];

const LINKS = /^(?:https?|mailto|tel):$/;
/** What may stand on the page, beside elements of this package in a model's answer. */
const KEEPS: Record<'editor' | 'blocks', { tags: Set<string>; attributes: Set<string> }> = {
  editor: { tags: new Set('p br strong b em i u s h2 h3 ul ol li blockquote code pre a'.split(' ')), attributes: new Set(['href', 'rel']) },
  blocks: {
    tags: new Set('p br strong em u s code mark a sub sup h1 h2 h3 h4 h5 h6 ul ol li blockquote pre aside hr figure figcaption img iframe table thead tbody tfoot tr th td colgroup col caption'.split(' ')),
    attributes: new Set('href rel target src alt style width height allow allowfullscreen loading title start colspan rowspan scope data-tone data-width data-embed data-lang data-checklist data-checked decoding referrerpolicy sandbox class'.split(' ')),
  },
};

function look(what: What, seconds: number, seed: number) {
  const random = numbers(seed);
  const one = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const words = (n: number, part: () => string) => Array.from({ length: Math.floor(random() * n) }, part).join('');
  const attribute = () => {
    const quote = one(['"', "'", '', '"']);
    const name = random() < 0.25 ? one(EVENTS) : one(ATTRIBUTES);
    const value = name.toLowerCase().startsWith('on') ? RUN : random() < 0.8 ? one(ADDRESSES) : `${one(LOOSE)}${RUN}`;
    return ` ${name}=${quote}${quote === '"' ? value.replaceAll('"', random() < 0.8 ? '&quot;' : '"') : value}${quote}`;
  };
  const html = (depth = 0): string => {
    if (depth > 6 || random() < 0.3) return one(LOOSE);
    const tag = one(TAGS);
    const inside = tag === 'script' ? RUN : tag === 'style' ? one(['@import "x"', '</style><img src=x onerror=hit(1)>', '*{}']) : words(4, () => html(depth + 1));
    return `<${tag}${words(4, attribute)}${random() < 0.05 ? '/' : ''}>${inside}${random() < 0.85 ? `</${tag}>` : ''}`;
  };
  const text = (): string => one([() => one(LOOSE), () => one(ADDRESSES), () => html(4), () => 'word', () => String(random()), () => '__proto__', () => 'constructor'])();
  const markdown = () => words(9, () => one([
    () => `[${text()}](${one(ADDRESSES)})`, () => `![${text()}](<${one(ADDRESSES)}> "${text()}")`, () => `<${one(ADDRESSES)}>`, () => html(3), () => `\n# ${text()}\n`, () => `\n- [x] ${text()}\n  - ${text()}\n`,
    () => `\n\`\`\`${text()}\n${html(3)}\n\`\`\`\n`, () => `\n| ${text()} | b |\n|:-:|--|\n| ${text()} | ${html(4)} |\n`, () => `\n> [!NOTE]\n> ${text()}\n`, () => `**${text()}**`, () => `\`${text()}\``,
    () => `\n\`\`\`ui\n${JSON.stringify(component(0))}${one(['', '}', '"'])}\n\`\`\`\n`,
  ])());
  const value = (depth: number): unknown => one([() => text(), () => one(ADDRESSES), () => random() * 1e6, () => random() < 0.5, () => null, () => (depth > 3 ? 1 : [value(depth + 1), value(depth + 1)]), () => (depth > 3 ? 'a' : { label: text(), value: text(), href: one(ADDRESSES), src: one(ADDRESSES), text: text(), name: text() })])();
  const component = (depth: number): unknown => {
    const type = one(UI_TYPES);
    const fields = Object.keys(UI_CATALOG[type].props ?? {});
    const props = Object.fromEntries([...fields, 'onclick', 'innerHTML', 'style', 'href', 'src'].filter(() => random() < 0.7).map((name) => [name, value(0)]));
    return { type, ...(random() < 0.5 ? props : { props }), children: depth > 3 ? [] : Array.from({ length: Math.floor(random() * 3) }, () => (random() < 0.3 ? text() : component(depth + 1))) };
  };

  const page = document.getElementById('page')!;
  const wrong: string[] = [];
  /** What stands in the page is walked, also inside the elements. */
  const inspect = (root: ParentNode, source: string, keeps?: { tags: Set<string>; attributes: Set<string> }) => {
    const say = (why: string) => { if (wrong.length < 5) wrong.push(`${why}\n  from ${JSON.stringify(source).slice(0, 700)}`); };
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
        const fine = !url || LINKS.test(url.protocol) || (picture && /^(?:data|blob):$/.test(url.protocol)) || (!keeps && /^data:image\/(?:png|jpeg|gif|webp);/.test(url.href)) || (what === 'table' && !/^(?:javascript|vbscript|data):$/.test(url.protocol));
        if (!fine) say(`${el.localName}[${name}="${value}"]`);
        // `//other.example` and its spellings look like an address of this site.
        if (url && keeps && !picture && el.localName !== 'iframe' && url.host !== 'here.example' && /^https?:$/.test(url.protocol) && !/^\s*https?:/i.test(value)) say(`another site as "${value}"`);
      }
      if (el.shadowRoot) inspect(el.shadowRoot, source);
    }
  };

  /** A press on a link. Only one that runs script does what it would. */
  const follow = (link: Element) => {
    link.addEventListener('click', (event) => { if (!/^javascript:/i.test(link instanceof HTMLAnchorElement ? link.href : link.getAttribute('xlink:href') ?? '')) event.preventDefault(); });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  };

  const steps: Record<What, () => string> = {
    raw() {
      const source = words(5, () => html());
      page.innerHTML = source;
      return source;
    },
    editor() {
      const source = words(5, () => html());
      const out = random() < 0.5 ? sanitizeRichText(source) : savedForm(source);
      page.innerHTML = out;
      inspect(page, source, KEEPS.editor);
      return source;
    },
    blocks() {
      const source = words(5, () => html());
      const out = random() < 0.7 ? sanitizeBlocks(source, random() < 0.3) : sanitizeLines(source);
      page.innerHTML = out;
      inspect(page, source, KEEPS.blocks);
      return source;
    },
    markdown() {
      const source = markdown();
      page.replaceChildren(renderMarkdown(source));
      inspect(page, source);
      return source;
    },
    components() {
      const source = [component(0), component(0)];
      page.replaceChildren(renderUi(source));
      inspect(page, JSON.stringify(source));
      return JSON.stringify(source);
    },
    table() {
      const row = { a: text(), b: one(ADDRESSES), c: html(3) };
      const box = document.createElement('div');
      box.innerHTML = '<template data-cell="a"><a href="{{b}}" title="{{a}}">{{c}}</a><a href="/x/{{a}}">x</a><iframe src="{{b}}"></iframe><iframe srcdoc="<p>{{c}}</p>"></iframe><img src="{{b}}" alt="{{c}}"><form action="{{b}}"><button formaction="{{b}}">x</button></form><svg><a xlink:href="{{b}}"><text>{{a}}</text></a></svg><object data="{{b}}"></object><script>hit("{{a}}");{{a}}</script></template>';
      const cell = document.createElement('div');
      render(cellContent({ key: 'a', label: 'A' }, row, 'en', box), cell);
      const source = JSON.stringify(row);
      for (const frame of cell.querySelectorAll('iframe[srcdoc]')) {
        const inner = new DOMParser().parseFromString(frame.getAttribute('srcdoc')!, 'text/html').body;
        if (inner.children.length !== 1 || inner.firstElementChild?.children.length) wrong.push(`srcdoc has elements of the value\n  from ${source}`);
        frame.remove();
      }
      for (const script of cell.querySelectorAll('script')) {
        if (script.textContent !== 'hit("{{a}}");{{a}}') wrong.push(`a script has the value\n  from ${source}`);
        script.remove();
      }
      for (const object of cell.querySelectorAll('object')) object.remove();
      inspect(cell, source);
      // Safari's engine ends after some hundred SVG links, whatever they say: they are read above, and not shown there.
      if (/AppleWebKit(?!.*Chrome)/.test(navigator.userAgent)) for (const svg of cell.querySelectorAll('svg')) svg.remove();
      // Each cell loads frames, so a few stand on the page.
      if (random() < 0.02) page.replaceChildren(cell);
      return source;
    },
  };

  return new Promise<{ made: number; wrong: string[] }>((done) => {
    const end = performance.now() + seconds * 1000;
    let made = 0;
    const batch = () => {
      let last = '';
      const started = made;
      for (const until = performance.now() + 100; performance.now() < until && wrong.length < 5; made++) {
        try { last = steps[what](); } catch (error) { wrong.push(`threw ${error instanceof Error ? error.stack?.slice(0, 400) : String(error)}\n  number ${made} of seed ${seed}`); }
        for (const el of page.querySelectorAll('a')) if (random() < 0.1) follow(el);
      }
      setTimeout(() => {
        if (hits.length) wrong.push(`script ran (${hits.join(', ')}) between ${started} and ${made} of seed ${seed}; the last was ${last.slice(0, 500)}`);
        hits = [];
        if (performance.now() < end && wrong.length < 5) batch(); else done({ made, wrong });
      }, 20);
    };
    batch();
  });
}
window.look = look;
