/** Code as plain text: every line of it, wherever it comes from, and the spaces at the start of its lines. */
import { rangeNear } from '../selection';
import { isBlock, isList } from './tags';

/**
 * The text of a piece of a document, line by line: a <br> ends a line, and so does the edge of a block (many editors
 * write each line of code as a <div>). `tail` says that the last line break came from there and not from the text.
 * Outside code (`prose`) white space is only layout, and the items of a list in a list start two spaces further in.
 */
export function linesOf(from: Node, prose = false): { text: string; tail: boolean } {
  let text = '';
  let tail = false;
  const line = () => { if (text && !text.endsWith('\n')) { text += '\n'; tail = true; } };
  const walk = (node: Node, pad: string, exact: boolean) => {
    for (const n of node.childNodes) {
      if (n.nodeType === Node.TEXT_NODE) {
        const start = !text || text.endsWith('\n');
        let part = n.nodeValue ?? '';
        if (!exact) {
          part = part.replace(/[ \t\r\n\f]+/g, ' ');
          if (start) part = part.replace(/^ /, '');
          part = part.replace(/\u00a0/g, ' ');
        }
        if (part) { text += (start ? pad : '') + part; tail = false; }
      } else if (n.nodeName === 'BR') { text += '\n'; tail = true; }
      else if (isBlock(n)) {
        line();
        walk(n, !exact && isList(n) && node.nodeName === 'LI' ? `${pad}  ` : pad, exact || n.nodeName === 'PRE');
        line();
      } else walk(n, pad, exact);
    }
  };
  walk(from, '', !prose);
  return { text, tail };
}

/** The text of code: its lines, without the line break that only an edge or a <br> leaves at the end. */
export function codeText(from: Node, prose = false): string {
  const { text, tail } = linesOf(from, prose);
  return tail ? text.slice(0, -1) : text;
}

/** The part of a code block that is selected, in characters of its text. */
export function codeSelection(pre: Element): { text: string; start: number; end: number } {
  const text = pre.textContent ?? '';
  const selection = rangeNear(pre);
  const at = (node: Node, offset: number) => {
    const before = document.createRange();
    before.selectNodeContents(pre);
    // A selection of several blocks can begin before this one, or end after it.
    const side = before.comparePoint(node, offset);
    if (side) return side < 0 ? 0 : text.length;
    before.setEnd(node, offset);
    return before.toString().length;
  };
  return { text, start: selection ? at(selection.startContainer, selection.startOffset) : 0, end: selection ? at(selection.endContainer, selection.endOffset) : 0 };
}

/**
 * Write the text of a code block, and select a part of it. A browser shows no line after the last line break of a
 * text: a <br> stands on the empty line a person is about to type on. It is no part of the code (see {@link codeText}).
 */
export function writeCode(pre: Element, text: string, start: number, end = start): void {
  const code = pre.querySelector('code') ?? pre.appendChild(document.createElement('code'));
  const line = !text || (text.endsWith('\n') && (start === text.length || code.lastChild?.nodeName === 'BR'));
  const node = text ? document.createTextNode(text) : code;
  code.replaceChildren(...(text ? [node] : []), ...(line ? [document.createElement('br')] : []));
  document.getSelection()?.setBaseAndExtent(node, start, node, end);
}

/** Move the lines a selection touches two spaces in (or out). The selection stays on the same characters. */
export function indentLines(text: string, start: number, end: number, out: boolean): { text: string; start: number; end: number } {
  const first = start ? text.lastIndexOf('\n', start - 1) + 1 : 0;
  // A selection that ends right after a line break does not reach into the next line.
  const stop = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  const last = stop < 0 ? text.length : stop;
  const moved = { start, end };
  let from = first;
  const lines = text.slice(first, last).split('\n').map((line) => {
    const cut = out ? (/^(?: {1,2}|\t)/.exec(line)?.[0].length ?? 0) : 0;
    const by = (pos: number) => (pos < from ? 0 : out ? -Math.min(cut, pos - from) : line ? 2 : 0);
    moved.start += by(start);
    moved.end += by(end);
    from += line.length + 1;
    return out || !line ? line.slice(cut) : `  ${line}`;
  });
  return { text: text.slice(0, first) + lines.join('\n') + text.slice(last), ...moved };
}
