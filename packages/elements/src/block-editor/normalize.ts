import { rangeNear } from '../selection';
import { restore, selectionIn } from './caret';
import { codeText, writeCode } from './code';
import { emptyLine, isBlock, tagOf } from './tags';

/** The tags of the blocks a caret can always go to: after anything else, the document ends with an empty line. */
const TEXT = /^(?:P|H[1-4]|BLOCKQUOTE|ASIDE|[UO]L)$/;
const STAND = '\uE000';

/** Only blocks stand in the document: loose text and what a browser wraps around it become paragraphs. */
function blocksOnly(root: HTMLElement): void {
  const caret = selectionIn(root)?.a;
  for (const node of [...root.childNodes]) {
    if (!(node instanceof HTMLElement)) {
      if (node.nodeType !== Node.TEXT_NODE || (!node.nodeValue?.trim() && node !== caret)) { node.remove(); continue; }
    } else if (node.tagName === tagOf(node) && isBlock(node)) continue;
    const p = document.createElement('p');
    node.replaceWith(p);
    if (node instanceof HTMLElement && isBlock(node)) { p.append(...node.childNodes); if (node.style.textAlign) p.style.textAlign = node.style.textAlign; } else p.append(node);
  }
}

/** A code block is one <code> of plain text: what a browser puts beside it, and its line breaks, go in as text. */
function plainCode(root: HTMLElement): void {
  for (const pre of root.querySelectorAll(':scope > pre')) {
    const code = pre.firstElementChild;
    const plain = code?.tagName === 'CODE' && pre.childNodes.length === 1 && [...code.childNodes].every((n) => n instanceof Text || (n === code.lastChild && n.nodeName === 'BR'));
    if (plain && code.firstChild) continue;
    const caret = rangeNear(pre);
    const here = pre.contains(caret?.startContainer ?? null);
    // A character of its own holds the place of the caret while the lines are put together.
    if (here) caret?.insertNode(document.createTextNode(STAND));
    const text = codeText(pre);
    const at = text.indexOf(STAND);
    pre.replaceChildren();
    if (here) writeCode(pre, text.replace(STAND, ''), Math.max(0, at));
    else { const made = document.createElement('code'); made.append(text || document.createElement('br')); pre.append(made); }
  }
}

/**
 * Keep the document a list of blocks: loose text and wrappers become paragraphs, spans a browser adds when blocks merge
 * are unwrapped, pictures and videos are islands with an editable caption, and there is always a line to type on after
 * the last block. The caret stays where it was.
 */
export function normalize(root: HTMLElement, caption: string, locked: boolean): void {
  const selection = selectionIn(root);
  blocksOnly(root);
  for (const span of root.querySelectorAll('span, font')) span.replaceWith(...span.childNodes);
  for (const el of root.querySelectorAll<HTMLElement>('[style]')) {
    const align = isBlock(el) ? el.style.textAlign : '';
    if (align && el.style.length === 1) continue;
    el.removeAttribute('style');
    if (/^(?:center|right|justify|end)$/.test(align)) el.style.textAlign = align;
  }
  for (const island of root.querySelectorAll<HTMLElement>(':scope > :is(figure, hr)')) {
    island.setAttribute('contenteditable', 'false');
    if (island.tagName === 'HR') continue;
    // While editing, Tab goes past a linked picture and the players of videos, out of the editor.
    for (const stop of island.querySelectorAll<HTMLElement>('a, iframe')) stop.tabIndex = locked ? 0 : -1;
    const cap = island.querySelector('figcaption') ?? island.appendChild(document.createElement('figcaption'));
    cap.setAttribute('contenteditable', String(!locked));
    cap.setAttribute('data-placeholder', caption);
    // Reached with a press or from the menu of the picture.
    cap.tabIndex = -1;
    const img = island.querySelector('img');
    if (img) { img.draggable = false; img.setAttribute('loading', 'lazy'); }
  }
  for (const li of root.querySelectorAll(':not([data-checklist]) > li[data-checked]')) li.removeAttribute('data-checked');
  if (selection) restore(root, selection);
  plainCode(root);
  // An empty line holds a <br>: without one a browser has no line to put the caret on.
  for (const line of root.querySelectorAll(':scope > :is(p, h1, h2, h3, h4, blockquote, aside), li, td, th')) {
    if (!line.textContent && !line.querySelector('br, img, ul, ol, pre, table')) line.replaceChildren(document.createElement('br'));
  }
  const last = root.lastElementChild;
  if (!last || !TEXT.test(last.tagName)) root.append(emptyLine());
}
