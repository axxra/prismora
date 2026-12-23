/** What each HTML element is to the block editor. */

/** The blocks a document is made of. */
const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'FIGURE', 'HR', 'ASIDE', 'TABLE']);
/** Elements the editor has another name for. */
const SAME: Record<string, string> = { B: 'STRONG', I: 'EM', STRIKE: 'S', DEL: 'S', INS: 'U', KBD: 'CODE', SAMP: 'CODE', TT: 'CODE', H5: 'H4', H6: 'H4', MENU: 'UL', DIR: 'UL' };
/** Elements it does not know that stand on lines of their own: each is a paragraph, so its words stay apart from the next ones. */
const APART = new Set(['ADDRESS', 'ARTICLE', 'CAPTION', 'CENTER', 'DD', 'DETAILS', 'DIALOG', 'DIV', 'DL', 'DT', 'FIELDSET', 'FIGCAPTION', 'FOOTER', 'FORM', 'HEADER', 'HGROUP', 'LEGEND', 'LI', 'MAIN', 'NAV', 'SEARCH', 'SECTION', 'SUMMARY', 'TBODY', 'TD', 'TFOOT', 'TH', 'THEAD', 'TR']);

/** The tag an element is kept as: a block, a mark, or its own name when the editor has none for it. */
export function tagOf(node: Node): string {
  const name = node.nodeName.toUpperCase();
  return SAME[name] ?? (APART.has(name) ? 'P' : name);
}
export const isBlock = (node: Node): boolean => BLOCKS.has(tagOf(node));
export const isList = (node: Node | null | undefined): node is HTMLUListElement | HTMLOListElement => /^[UO]L$/.test(node?.nodeName ?? '');

/** What holds a line of text in the document, as a selector. */
export const LINES = 'p, h1, h2, h3, h4, li, blockquote, aside, td, th, figcaption, pre';

/** The kind of a list, as "Turn into" names it. */
export const listKind = (list: Element): string => (list.nodeName === 'OL' ? 'ol' : list.hasAttribute('data-checklist') ? 'check' : 'ul');
/** An empty list of a kind. */
export function newList(kind: string): HTMLElement {
  const list = document.createElement(kind === 'ol' ? 'ol' : 'ul');
  list.toggleAttribute('data-checklist', kind === 'check');
  return list;
}

/** A line without anything on it. Its <br> gives a browser a line to put the caret on. */
export const emptyLine = (): HTMLElement => { const line = document.createElement('p'); line.append(document.createElement('br')); return line; };
/** Nothing is in a block: no words, no picture, nothing nested. */
export const isBare = (block: Element): boolean => !block.textContent?.trim() && !block.querySelector('img, iframe, li, pre, table');
export const isEmptyLine = (block: Element): boolean => block.tagName === 'P' && isBare(block);
/** What stands on its own in an item, a quote or a cell, under the words. */
export const isNested = (node: Node | null | undefined): node is HTMLElement => /^(?:UL|OL|PRE|TABLE)$/.test(node?.nodeName ?? '');
/** The words of an item, a quote or a cell, without what is nested in it. */
export function wordsOf(block: Element): ChildNode[] {
  const nodes = [...block.childNodes];
  const nested = nodes.findIndex(isNested);
  return nested < 0 ? nodes : nodes.slice(0, nested);
}
