/**
 * Each guide as Markdown, for assistants and for people who read in an editor: `/docs/theming.md` beside `/docs/theming`,
 * and all of them in `/llms-full.txt`. They are made of the built pages, so a guide is written once.
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { detectLang, type Lang } from '@prismora/elements/highlight';
import { type DefaultTreeAdapterTypes as Tree, defaultTreeAdapter as tree, parse } from 'parse5';
import { DOC_NAV } from '../src/lib/docs';
import { DOCS } from '../src/lib/seo';
import { SITE } from '../src/lib/seo-page';

/** What a reader only operates or sees: controls of a demo, pictures and the page's own code. */
const LEFT_OUT = new Set(['button', 'fieldset', 'input', 'output', 'script', 'search', 'select', 'style', 'svg', 'template', 'textarea']);
const INLINE = new Set(['a', 'b', 'br', 'code', 'em', 'i', 'kbd', 'label', 'mark', 'small', 'span', 'strong', 'sub', 'sup', '#text']);
/** Releases have a page of their own in the text for assistants: they are longer than all guides together. */
const ONLY_LINKED = new Set(['/docs/changelog']);

const attribute = (node: Tree.Element, name: string) => node.attrs.find((a) => a.name === name)?.value;
/** What a page shows and does not say: a demo box, or a part that it marks with `data-demo`. */
const isDemo = (node: Tree.Element) => /(?:^| )site-demo-box(?: |$)/.test(attribute(node, 'class') ?? '')
  || attribute(node, 'data-demo') !== undefined || attribute(node, 'aria-hidden') === 'true';
/** The names that Markdown knows for the languages of a code block. */
const FENCES: Record<Lang, string> = { markup: 'html', js: 'ts', css: 'css', shell: 'sh', json: 'json', text: '' };
const childrenOf = (node: Tree.Node): Tree.ChildNode[] => ('childNodes' in node ? node.childNodes : []);
const textOf = (node: Tree.Node): string => (tree.isTextNode(node) ? node.value : childrenOf(node).map(textOf).join(''));

/** A code span with as many marks around it as its text needs. */
function codeSpan(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map(([marks]) => marks.length));
  const marks = '`'.repeat(longest + 1);
  return longest ? `${marks} ${text} ${marks}` : `${marks}${text}${marks}`;
}

function fence(code: string, named?: string): string {
  const language = new Map<string, string>(Object.entries(FENCES)).get(named ?? detectLang(code)) ?? named;
  const longest = Math.max(2, ...[...code.matchAll(/^`+/gm)].map(([marks]) => marks.length));
  const marks = '`'.repeat(longest + 1);
  return `${marks}${language}\n${code.replace(/^\n+|\s+$/g, '')}\n${marks}`;
}

/** The text of a line: links with their whole address, code and emphasis. */
function inline(node: Tree.Node, page: string): string {
  if (tree.isTextNode(node)) return node.value.replace(/\s+/g, ' ').replace(/([\\*_[\]<])/g, '\\$1');
  if (!tree.isElementNode(node)) return childrenOf(node).map((child) => inline(child, page)).join('');
  if (LEFT_OUT.has(node.tagName) || isDemo(node)) return '';
  if (node.tagName === 'br') return '\n';
  if (node.tagName === 'code' || node.tagName === 'kbd') return codeSpan(textOf(node));
  const text = childrenOf(node).map((child) => inline(child, page)).join('');
  if (!text.trim()) return text;
  if (node.tagName === 'strong' || node.tagName === 'b') return `**${text.trim()}**`;
  if (node.tagName === 'em' || node.tagName === 'i') return `*${text.trim()}*`;
  const href = node.tagName === 'a' ? attribute(node, 'href') : undefined;
  return href === undefined ? text : `[${text.trim()}](${new URL(href, `${SITE.url}${page}`).href})`;
}

const elementsIn = (node: Tree.Node, name: string): Tree.Element[] =>
  childrenOf(node).filter(tree.isElementNode).flatMap((child) => [...(child.tagName === name ? [child] : []), ...elementsIn(child, name)]);

function table(node: Tree.Element, page: string): string {
  const rows = elementsIn(node, 'tr').map((row) => childrenOf(row)
    .filter((cell): cell is Tree.Element => tree.isElementNode(cell) && (cell.tagName === 'td' || cell.tagName === 'th'))
    .map((cell) => blocks(cell, page).join(' ').replace(/\s*\n\s*/g, ' ').replaceAll('|', '\\|')));
  const width = Math.max(0, ...rows.map((row) => row.length));
  if (width === 0) return '';
  // Without a head in the page, the columns have no names: Markdown needs the row all the same.
  const [head, ...body] = elementsIn(node, 'th').length ? rows : [[], ...rows];
  const line = (cells: readonly string[] = []) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  return [line(head), line(Array(width).fill('---')), ...body.map(line)].join('\n');
}

function list(node: Tree.Element, page: string): string {
  const items = childrenOf(node).filter(tree.isElementNode).filter((item) => item.tagName === 'li');
  return items.flatMap((item, i) => {
    const text = blocks(item, page).join('\n').trim();
    const mark = node.tagName === 'ol' ? `${i + 1}. ` : '- ';
    return text ? [mark + text.replaceAll('\n', `\n${' '.repeat(mark.length)}`)] : [];
  }).join('\n');
}

/** Whether it is a part of a line: a `<span>` can have paragraphs in it as well. */
const isInline = (node: Tree.Node): boolean =>
  (tree.isElementNode(node) ? INLINE.has(node.tagName) || LEFT_OUT.has(node.tagName) : true) && childrenOf(node).every(isInline);

/** The parts of an element, one below the other. Text beside blocks is a part as well. */
function blocks(parent: Tree.Node, page: string): string[] {
  const out: string[] = [];
  let line = '';
  const end = () => {
    if (line.trim()) out.push(line.trim().replace(/ {2,}/g, ' '));
    line = '';
  };
  for (const node of childrenOf(parent)) {
    if (isInline(node)) { line += inline(node, page); continue; }
    if (!tree.isElementNode(node)) continue;
    const name = node.tagName;
    end();
    if (isDemo(node)) continue;
    if (/^h[1-6]$/.test(name)) out.push(`${'#'.repeat(Number(name[1]))} ${inline(node, page).trim()}`);
    else if (name === 'pm-code-block' || name === 'pre') out.push(fence(textOf(node), attribute(node, 'lang')));
    else if (name === 'table') out.push(table(node, page));
    else if (name === 'ul' || name === 'ol') out.push(list(node, page));
    else if (name === 'blockquote') out.push(blocks(node, page).join('\n\n').replace(/^/gm, '> '));
    // Any other element of the library in a guide shows itself: what it does is in the text beside it.
    else if (!name.startsWith('pm-')) out.push(...blocks(node, page));
  }
  end();
  return out.filter(Boolean);
}

/** Without the headings of parts that are only shown: nothing stands below them. */
function headed(parts: readonly string[]): string[] {
  const level = (part = '#') => /^#+(?= |$)/.exec(part)?.[0].length ?? Number.POSITIVE_INFINITY;
  return parts.reduceRight<string[]>((kept, part) => (level(part) >= level(kept[0]) && level(part) <= 6 ? kept : [part, ...kept]), []);
}

/** The guide of a built page. `page`: its path, for the links in it. */
export function guideMarkdown(html: string, page: string): string {
  const article = elementsIn(parse(html), 'article')[0];
  if (!article) throw new Error(`${page} has no <article>`);
  const text = `${headed(blocks(article, page)).join('\n\n')}\n`;
  if (!text.startsWith('# ')) throw new Error(`The Markdown of ${page} does not begin with its title: ${text.slice(0, 80)}`);
  return text;
}

/** The paths of all guides, in the order of the menu. */
export const GUIDES = DOC_NAV.flatMap((group) => group.items.map(({ href }) => href));

/** Writes the guides beside their pages in `output`, and to the end of the text with everything. */
export function writeGuides(output: string): number {
  const texts = GUIDES.map((page) => {
    const text = guideMarkdown(readFileSync(join(output, `${page}.html`), 'utf8'), page);
    writeFileSync(join(output, `${page}.md`), text);
    return ONLY_LINKED.has(page) ? '' : `<!-- ${SITE.url}${page} · ${DOCS[page]?.description ?? ''} -->\n\n${text}`;
  });
  appendFileSync(join(output, 'llms-full.txt'), `\n# Guides\n\n${texts.filter(Boolean).join('\n')}`);
  return GUIDES.length;
}
