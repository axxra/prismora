/**
 * Splits a stylesheet in two: what a page of classes can match, and the rules that need a `pm-…` element on the page
 * (the room an element takes before its script has run, and what stands in one).
 */
import { splitList, withoutComments } from './css-rules';

/** Where the group that opens at `from` ends: the index of its closing mark. Strings are passed over. */
function closing(text: string, from: number, open: string, close: string): number {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'") { i++; while (i < text.length && text[i] !== ch) i += text[i] === '\\' ? 2 : 1; continue; }
    if (ch === open) depth++;
    else if (ch === close && --depth === 0) return i;
  }
  throw new Error(`css-elements: "${text.slice(from, from + 60)}" is not closed`);
}

/** Whether a selector matches only where a `pm-…` element is: the part itself, one around it or one in it. */
export function needsElement(selector: string): boolean {
  let plain = '';
  for (let i = 0; i < selector.length; i++) {
    const call = /^:(is|where|has|not|[a-z-]+)\(/.exec(selector.slice(i));
    if (!call) {
      if (selector[i] === '[') { i = closing(selector, i, '[', ']'); plain += '[]'; } else plain += selector[i];
      continue;
    }
    const open = i + call[0].length - 1;
    const end = closing(selector, open, '(', ')');
    // One of a list is enough to match, so each of them has to need an element. What is ruled out needs none.
    if (/^(?:is|where|has)$/.test(call[1] ?? '') && splitList(selector.slice(open + 1, end)).every(needsElement)) return true;
    i = end;
  }
  return /(?:^|[\s>+~])pm-[a-z]/.test(plain);
}

/** The two halves of `css`. Together, the second after the first, they have every rule of it and no other. */
export function splitByElement(css: string): { classes: string; elements: string } {
  const text = withoutComments(css);
  let classes = '';
  let elements = '';
  let from = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"' || ch === "'") { i++; while (i < text.length && text[i] !== ch) i += text[i] === '\\' ? 2 : 1; continue; }
    // A statement (`@layer a, b;`) sets the order for both.
    if (ch === ';') { const statement = text.slice(from, i + 1); classes += statement; elements += statement; from = i + 1; continue; }
    if (ch !== '{') continue;
    const end = closing(text, i, '{', '}');
    const head = text.slice(from, i).trim();
    const body = text.slice(i + 1, end);
    if (/^@(?:layer|media|supports|container)\b/.test(head)) {
      const inner = splitByElement(body);
      if (inner.classes) classes += `${head}{${inner.classes}}`;
      if (inner.elements) elements += `${head}{${inner.elements}}`;
    } else if (head.startsWith('@')) classes += `${head}{${body}}`;
    else {
      const all = splitList(head);
      const own = all.filter(needsElement);
      const rest = all.filter((selector) => !own.includes(selector));
      if (rest.length) classes += `${rest.join(',')}{${body}}`;
      if (own.length) elements += `${own.join(',')}{${body}}`;
    }
    from = end + 1;
    i = end;
  }
  return { classes, elements };
}
