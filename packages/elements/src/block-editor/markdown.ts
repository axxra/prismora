import { linesOf } from './code';
import { parse, sanitizeBlocks } from './content';
import { gridOf } from './tables';
import { isList, isNested } from './tags';

/** The document as GitHub flavoured Markdown. Read back, it has the same words, lines, pictures, links and ticks. */

const CALLOUT: Record<string, string> = { info: 'NOTE', success: 'TIP', warning: 'WARNING', danger: 'CAUTION', neutral: 'NOTE' };
/** An address typed as text is a link as it stands. A backslash would become a part of it, so its signs are written by number. */
const ADDRESS = /(?:https?:\/\/|www\.)[^\s<>]+|(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gi;
const inAddress = (url: string) => url.replace(/[\\`*[\]~]|(?<!\w)_|_(?!\w)|&(?=#?\w+;)/g, (c) => `&#${c.charCodeAt(0)};`);
const LINE_BREAK = '  \n';

const escaped = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/([\\`*_[\]~])/g, '\\$1');
function escapeMd(text: string): string {
  let out = '';
  let from = 0;
  for (const found of text.matchAll(ADDRESS)) { out += escaped(text.slice(from, found.index)) + inAddress(found[0]); from = found.index + found[0].length; }
  return out + escaped(text.slice(from));
}
/** Lines that are text and not a heading, an item, a rule, a tag alone, or the line under a heading or the head of a table. */
const textLines = (text: string) => text.trim().replace(/^<br>\n/, '<br>')
  .replace(/^([ \t]*)(#{1,6}|[+-])(?=\s|$)/gm, '$1\\$2')
  .replace(/^([ \t]*\d+)([.)])(?=\s|$)/gm, '$1\\$2')
  .replace(/^([ \t]*)(?=[-=:|][-=:| \t]*$)/gm, '$1\\');
const target = (url: string) => url.replace(/[()\s\\<>]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`);
const fence = (text: string, min: number) => '`'.repeat(Math.max(min, ...(text.match(/`+/g) ?? []).map((run) => run.length + 1)));

const word = (c: string) => /[^\s\p{P}\p{S}]/u.test(c);
const MARKS: Record<string, string> = { STRONG: '**', EM: '_', S: '~~', MARK: '==' };
/** A mark around text. Where its delimiters would only be read as characters (`x**"y"**`), it is written as a tag. */
function marked(inner: string, tag: string, mark: string, left: string, right: string): string {
  const core = inner.trim();
  if (!core) return inner;
  const at = inner.indexOf(core);
  const plain = left === mark[0] || right === mark[0] || (word(left) && /^[\p{P}\p{S}]/u.test(core)) || (word(right) && /[\p{P}\p{S}]$/u.test(core));
  const [open, close] = mark && !plain ? [mark, mark] : [`<${tag.toLowerCase()}>`, `</${tag.toLowerCase()}>`];
  return inner.slice(0, at) + open + core + close + inner.slice(at + core.length);
}

/** The character a piece of a line begins with in Markdown. */
const first = (node: Node | undefined) => (!node ? '' : node.nodeType === Node.TEXT_NODE ? node.nodeValue?.[0] ?? '' : node.nodeName === 'BR' ? '\n' : MARKS[node.nodeName]?.[0] ?? '[');
const same = (a: Node, b: Node | undefined) => a instanceof Element && b instanceof Element && a.tagName === b.tagName && !/^(?:BR|IMG|IFRAME)$/.test(a.tagName) && a.getAttribute('href') === b.getAttribute('href');

/** The text of a piece of a line, with a character where a picture stands. */
const shown = (node: Node): string => (node.nodeName === 'IMG' ? '!' : node.hasChildNodes() ? [...node.childNodes].map(shown).join('') : node.nodeValue ?? '');

/** A line with its marks, links and pictures, between two characters. */
function inline(nodes: Node[], br: string, before = '', after = ''): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!(node instanceof Element)) { out += escapeMd((node?.nodeValue ?? '').replace(/[ \t\r\n\f]+/g, ' ')); continue; }
    // Neighbours with the same mark are one: `**one****two**` would show its stars.
    const inner = [...node.childNodes];
    while (same(node, nodes[i + 1])) inner.push(...(nodes[++i]?.childNodes ?? []));
    const text = inner.map(shown).join('');
    const left = /^\s/.test(text) ? ' ' : out.at(-1) ?? before;
    const right = /\s$/.test(text) ? ' ' : first(nodes[i + 1]) || after;
    const tag = node.tagName;
    switch (tag) {
      case 'BR': out += out.endsWith('\n') ? '<br>\n' : br; break;
      case 'IMG': out += `![${escapeMd(node.getAttribute('alt') ?? '')}](${target(node.getAttribute('src') ?? '')})`; break;
      case 'IFRAME': out += `[${escapeMd(node.getAttribute('title') ?? '')}](${target(node.getAttribute('src') ?? '')})`; break;
      // "!" before a link would make a picture of it.
      case 'A': out = `${out.replace(/!$/, '\\!')}[${inline(inner, br, '[', ']')}](${target(node.getAttribute('href') ?? '')})`; break;
      case 'CODE': { const f = fence(text, 1); out += f + (/^`|`$|^ .* $/.test(text) ? ` ${text} ` : text) + f; break; }
      // "_" is no mark inside a word.
      default: { const mark = tag === 'EM' && (word(left) || word(right)) ? '*' : MARKS[tag] ?? ''; out += marked(inline(inner, br, mark[0] ?? '>', mark[0] ?? '<'), tag, mark, left, right); }
    }
  }
  return out;
}

/** What is in a block: its text first, then the lists, code and tables in it and the text between them. */
function parts(el: Element): { text: string; own: boolean }[] {
  const list: { text: string; own: boolean }[] = [];
  let run: Node[] = [];
  const line = () => { list.push({ text: textLines(inline(run, LINE_BREAK)), own: true }); run = []; };
  for (const n of el.childNodes) {
    if (isNested(n)) { line(); list.push({ text: block(n), own: false }); }
    else run.push(n);
  }
  line();
  return list.filter((part, i) => i === 0 || part.text);
}

function listMd(list: Element): string {
  const start = Number(list.getAttribute('start') ?? 1);
  return [...list.children].map((li, i) => {
    const marker = list.tagName === 'OL' ? `${start + i}. ` : '- ';
    const box = list.hasAttribute('data-checklist') ? (li.getAttribute('data-checked') === 'true' ? '[x] ' : '[ ] ') : '';
    // Code, and a list that begins with words, go on right under the text. Anything else needs an empty line before it.
    const text = parts(li).map((part, n) => (n === 0 ? '' : !part.own && /^(?:(?:-|1\.) \S|`{3})/.test(part.text) ? '\n' : '\n\n') + part.text).join('');
    return (marker + box + text).trimEnd().replace(/\n(?=.)/g, `\n${' '.repeat(Math.max(4, marker.length))}`);
  }).join('\n');
}

/** A cell is one line: its line breaks, and the lines of a list or of code in it, are written as <br>. */
function cellMd(cell: Element): string {
  const lines: string[] = [];
  let run: Node[] = [];
  const line = () => { lines.push(inline(run, '<br>').trim().replace(/(?:<br>)+$/, '')); run = []; };
  for (const n of cell.childNodes) {
    if (!isNested(n)) { run.push(n); continue; }
    line();
    lines.push(escapeMd(linesOf(n, n.nodeName !== 'PRE').text.trim()).replace(/\n/g, '<br>'));
  }
  line();
  // (A backslash of the text has its own before it already.)
  return lines.filter(Boolean).join('<br>').split('|').join('\\|');
}

function tableMd(table: HTMLTableElement): string {
  const grid = gridOf(table);
  const columns = Array.from({ length: Math.max(0, ...grid.map((row) => row.length)) }, (_, c) => c);
  if (!columns.length) return '';
  // A joined cell is written once. The other places it covers stay empty, so every row has its columns.
  const written = new Set<Element>();
  const rows = grid.map((row) => columns.map((c) => {
    const cell = row[c];
    if (!cell || written.has(cell)) return '';
    written.add(cell);
    return cellMd(cell);
  }));
  const top = table.rows[0]?.cells;
  const head = !!table.tHead || top?.[top.length - 1]?.tagName === 'TH';
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const names = (head ? rows.shift() : undefined) ?? columns.map(() => '');
  return [line(names), line(names.map(() => '---')), ...rows.map(line)].join('\n');
}

const quoted = (lines: string) => lines.split('\n').map((line) => `> ${line}`.trimEnd()).join('\n');

function block(el: HTMLElement): string {
  if (el instanceof HTMLTableElement) return tableMd(el);
  if (isList(el)) return listMd(el);
  const inner = () => parts(el).map((part) => part.text).filter(Boolean).join('\n\n');
  switch (el.tagName) {
    case 'P': return textLines(inline([...el.childNodes], LINE_BREAK));
    case 'BLOCKQUOTE': return inner() && quoted(inner());
    case 'ASIDE': return quoted(`[!${CALLOUT[el.getAttribute('data-tone') ?? ''] ?? 'NOTE'}]\n${inner()}`);
    case 'PRE': {
      const code = el.textContent ?? '';
      const f = fence(code, 3);
      return `${f}${el.getAttribute('data-lang') ?? ''}\n${code.replace(/\n$/, '')}\n${f}`;
    }
    case 'HR': return '---';
    case 'FIGURE': {
      const caption = el.querySelector('figcaption');
      const text = caption ? inline([...caption.childNodes], ' ').trim() : '';
      const picture = inline([...el.childNodes].filter((n) => n !== caption), ' ').trim();
      return picture + (text ? `\n${caption?.querySelector('em') ? textLines(text) : marked(text, 'EM', '_', '', '')}` : '');
    }
    default: {
      // A heading is one line; "#" at its end would be taken for its closing marks.
      const text = inline([...el.childNodes], '<br>').trim().replace(/(?:<br>)+$/, '').replace(/(^|\s)(#+)$/, '$1\\$2');
      return text && `${'#'.repeat(Number(el.tagName[1]))} ${text}`;
    }
  }
}

/** The document as Markdown (GitHub flavoured: tables, task lists, `> [!NOTE]` callouts). */
export function toMarkdown(html: string): string {
  return [...parse(sanitizeBlocks(html)).querySelectorAll<HTMLElement>(':scope > *')].map(block).filter(Boolean).join('\n\n');
}
