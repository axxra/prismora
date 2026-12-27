/**
 * A small Markdown reader for AI answers: the Markdown models actually write (headings, lists, task lists, tables,
 * quotes and notes, code, links, emphasis), read into plain data. Nothing here touches the DOM and nothing is ever
 * turned into HTML text: the renderer builds elements from this data, so markup in an answer stays text.
 *
 * It accepts text that is still arriving: an unclosed code fence or `**bold` is read as what it will become.
 */

export type MdInline = string
  | { t: 'b' | 'i' | 's'; c: MdInline[] }
  | { t: 'code'; text: string }
  | { t: 'a'; href: string; c: MdInline[] }
  | { t: 'img'; src: string; alt: string }
  | { t: 'br' };

const NOTES = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type MdNote = (typeof NOTES)[number];
export type MdBlock = (
  | { t: 'p'; c: MdInline[] }
  | { t: 'h'; level: number; c: MdInline[] }
  | { t: 'code'; lang: string; text: string; open: boolean }
  /** A fenced block with the language `ui`: JSON for components. */
  | { t: 'ui'; text: string; open: boolean }
  | { t: 'list'; ordered: boolean; start: number; items: { task?: boolean | undefined; blocks: MdBlock[] }[] }
  | { t: 'quote'; note?: MdNote | undefined; blocks: MdBlock[] }
  /** A row has the cells its line has: fewer than the head where the line ends early, never more. */
  | { t: 'table'; head: MdInline[][]; align: ('start' | 'center' | 'end' | undefined)[]; rows: MdInline[][][] }
  | { t: 'hr' }
) & {
  /** The source of a top-level block: the same source means the same block, so what is drawn for it can be kept. */
  raw?: string | undefined;
};

const UI_LANGS = new Set(['ui', 'prismora', 'pm-ui']);
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/;
const HEADING = /^ {0,3}(#{1,6})[ \t]+/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>[ \t]?/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])([ \t]+|$)/;
const DIVIDER = /^[ \t]*(?:\|[ \t]*)?:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*(?:\|[ \t]*)?$/;
const NOTE = /^\[!(\w+)\][ \t]*$/;

/* ---- Inline ---- */

/** An error in one part of an answer is shown there as text. It is still an error: the page's handlers hear of it. */
export const failed = (error: unknown): void => { if (typeof reportError === 'function') reportError(error); else console.error(error); };

/**
 * Text inside a block: emphasis, code, links, images, line breaks. Unclosed marks run to the end of the text.
 * A text that cannot be read stays as it was written, so it never takes the rest of the answer with it.
 */
export function parseInline(src: string): MdInline[] { try { return inline(src, 0); } catch (error) { failed(error); return [src]; } }
function inline(src: string, depth: number): MdInline[] {
  if (depth >= 24) return [src];
  const unclosed = new Set<string>();
  let brackets: Map<number, number> | undefined;
  const out: MdInline[] = [];
  let text = '';
  const flush = () => { if (text) { out.push(text); text = ''; } };
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    const rest = src.slice(i);
    if (ch === '\\' && i + 1 < src.length) {
      if (src[i + 1] === '\n') { flush(); out.push({ t: 'br' }); i += 2; continue; }
      if (/[!-/:-@[-`{-~]/.test(src.charAt(i + 1))) { text += src.charAt(i + 1); i += 2; continue; }
    }
    if (ch === '`') {
      const [ticks = ch] = /^`+/.exec(rest) ?? [];
      const end = src.indexOf(ticks, i + ticks.length);
      const body = end < 0 ? src.slice(i + ticks.length) : src.slice(i + ticks.length, end);
      flush();
      out.push({ t: 'code', text: body.replace(/\n/g, ' ').replace(/^ (.*) $/, '$1') });
      i = end < 0 ? src.length : end + ticks.length;
      continue;
    }
    if (ch === '\n') {
      flush();
      const last = out[out.length - 1];
      if (typeof last === 'string') out[out.length - 1] = last.trimEnd();
      // Two spaces before the line break make it a real one.
      if (typeof last === 'string' && last.endsWith('  ')) out.push({ t: 'br' }); else text = ' ';
      i++;
      while (src[i] === ' ') i++;
      continue;
    }
    if (ch === '<') {
      const br = /^<br\s*\/?>/i.exec(rest);
      if (br) { flush(); out.push({ t: 'br' }); i += br[0].length; continue; }
      const auto = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/i.exec(rest);
      if (auto) { const [whole, href = ''] = auto; flush(); out.push({ t: 'a', href, c: [href.replace(/^mailto:/i, '')] }); i += whole.length; continue; }
    }
    if (ch === '!' || ch === '[') {
      const image = ch === '!';
      if (!image || src[i + 1] === '[') {
        const at = image ? i + 1 : i;
        const link = readLink(src, at, (brackets ??= bracketPairs(src, at)).get(at));
        if (link) {
          flush();
          out.push(image ? { t: 'img', src: link.href, alt: link.label } : { t: 'a', href: link.href, c: inline(link.label, depth + 1) });
          i = link.end;
          continue;
        }
      }
    }
    // Only at the start of a word, and asked first: reading an address at every `h` of a long word would take the square of its length.
    const url = ch === 'h' && !/[\w/]/.test(text.slice(-1)) ? bareUrl(rest) : undefined;
    if (url) {
      flush();
      out.push({ t: 'a', href: url, c: [url] });
      i += url.length;
      continue;
    }
    if (ch === '*' || ch === '_' || ch === '~') {
      const size = src[i + 1] === ch ? 2 : ch === '~' ? 0 : 1;
      const before = src[i - 1];
      const after = src[i + size];
      // An opening mark is followed by text; `_` inside a word (snake_case) is not a mark.
      const opens = size > 0 && after !== undefined && !/\s/.test(after) && (ch !== '_' || !before || !/\w/.test(before));
      if (opens) {
        const mark = ch.repeat(size);
        const close = unclosed.has(mark) ? -1 : findClose(src, i + size, mark);
        if (close < 0) unclosed.add(mark);
        const inner = src.slice(i + size, close < 0 ? src.length : close);
        // `**bold` that is still arriving is read as bold; an underscore without its partner is far more often a name.
        if ((ch !== '_' || close >= 0) && inner.trim()) {
          flush();
          out.push({ t: ch === '~' ? 's' : size === 2 ? 'b' : 'i', c: inline(inner, depth + 1) });
          i = close < 0 ? src.length : close + size;
          continue;
        }
      }
      text += ch.repeat(Math.max(size, 1));
      i += Math.max(size, 1);
      continue;
    }
    text += ch;
    i++;
  }
  flush();
  return out;
}

/** The closing mark of emphasis: the same mark after text, outside code. -1 when there is none. */
function findClose(src: string, from: number, mark: string): number {
  for (let i = from; i < src.length; i++) {
    const ch = src.charAt(i);
    if (ch === '\\') { i++; continue; }
    if (ch === '`') { const [ticks = ch] = /^`+/.exec(src.slice(i)) ?? []; const end = src.indexOf(ticks, i + ticks.length); if (end < 0) return -1; i = end + ticks.length - 1; continue; }
    if (src.startsWith(mark, i) && !/\s/.test(src[i - 1] ?? ' ')) {
      // `**` must not be the first two of `***`: the bold closes at the last pair.
      if (mark.length === 2 && src[i + 2] === mark[0]) continue;
      if (mark === '*' && (src[i + 1] === '*' || src[i - 1] === '*')) { if (src[i + 1] === '*') i++; continue; }
      // `_` and `__` close only at the end of a word: `snake_case` and `window.__name` are not emphasis.
      if (mark[0] === '_' && /[^\W_]/.test(src[i + mark.length] ?? '')) continue;
      return i;
    }
  }
  return -1;
}

/** The address `rest` starts with. `https://` with nothing behind it is a word like any other. */
function bareUrl(rest: string): string | undefined {
  const url = /^https?:\/\/[^\s<>]+/.exec(rest)?.[0] ?? '';
  // Punctuation at the end belongs to the sentence; a closing bracket belongs to the address only when it opened one.
  let spare = url.split(')').length - url.split('(').length;
  let end = url.length;
  while (/[.,;:!?'"\]]/.test(url.charAt(end - 1)) || (url.charAt(end - 1) === ')' && spare-- > 0)) end--;
  return url.slice(0, end).split('://')[1] ? url.slice(0, end) : undefined;
}

/** For each `[` from `at` on, the `]` that closes it. Found once for a text, so one with many brackets reads as fast as any other. */
function bracketPairs(src: string, at: number): Map<number, number> {
  const pairs = new Map<number, number>();
  const open: number[] = [];
  for (let i = at; i < src.length; i++) {
    if (src[i] === '\\') i++;
    else if (src[i] === '[') open.push(i);
    else if (src[i] === ']') { const start = open.pop(); if (start !== undefined) pairs.set(start, i); }
  }
  return pairs;
}

/** `[label](address "title")` from the `[` at `at` to the `]` at `close`. */
function readLink(src: string, at: number, close: number | undefined): { label: string; href: string; end: number } | undefined {
  if (close === undefined) return undefined;
  const address = /^\(\s*(<[^<>\n]*>|(?:[^\s()\\]|\\.|\([^\s()]*\))*)/.exec(src.slice(close + 1));
  if (!address) return undefined;
  const [whole, written = ''] = address;
  const end = close + 1 + whole.length;
  const rest = /^(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/.exec(src.slice(end));
  if (!rest) return undefined;
  return { label: src.slice(at + 1, close), href: written.replace(/^<|>$/g, '').replace(/\\(.)/g, '$1'), end: end + rest[0].length };
}

/* ---- Blocks ---- */

const cells = (line: string): string[] => {
  const out: string[] = [];
  let cell = '';
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, (end, at: number, all: string) => (all[at - 1] === '\\' ? end : ''));
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '\\' && body[i + 1] === '|') { cell += '|'; i++; }
    else if (body[i] === '|') { out.push(cell.trim()); cell = ''; }
    else cell += body[i];
  }
  out.push(cell.trim());
  return out;
};

/** A heading's text without the `##` that may close it. */
function headingText(line: string): string {
  const text = line.trimEnd();
  let end = text.length;
  while (text[end - 1] === '#') end--;
  return /[ \t]/.test(text.charAt(end - 1)) ? text.slice(0, end).trimEnd() : text;
}

/** Does this line start a block that ends a paragraph? */
const startsBlock = (line: string) => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || /^ {0,3}([-*+]|\d{1,9}[.)])[ \t]+\S/.test(line);

/** Markdown source as blocks. Each top-level block carries its own source in `raw`. */
export function parseMarkdown(source: string): MdBlock[] {
  return blocks(source.replace(/\r\n?/g, '\n').split('\n'), true);
}

/** How many spaces a line starts with. */
const leading = (line: string): number => line.length - line.replace(/^ +/, '').length;

function blocks(lines: string[], top = false, depth = 0): MdBlock[] {
  if (depth >= 24) return [{ t: 'p', c: [lines.join('\n')] }];
  const out: MdBlock[] = [];
  let i = 0;
  const at = (n: number): string => lines[n] ?? '';
  const push = (block: MdBlock, from: number, end = '') => { if (top) block.raw = lines.slice(from, i).join('\n') + end; out.push(block); };
  while (i < lines.length) {
    const line = at(i);
    const from = i;
    if (!line.trim()) { i++; continue; }

    const fence = FENCE.exec(line);
    if (fence) {
      const [, mark = '', info = ''] = fence;
      const closing = new RegExp(`^ {0,3}${mark[0] === '`' ? '`' : '~'}{${mark.length},}[ \\t]*$`);
      const body: string[] = [];
      let closed = false;
      for (i++; i < lines.length; i++) { if (closing.test(at(i))) { closed = true; i++; break; } body.push(at(i)); }
      const lang = info.toLowerCase();
      const text = body.join('\n');
      push(UI_LANGS.has(lang) ? { t: 'ui', text, open: !closed } : { t: 'code', lang, text, open: !closed }, from);
      continue;
    }
    const heading = HEADING.exec(line);
    if (heading) { const [whole, marks = ''] = heading; i++; push({ t: 'h', level: marks.length, c: parseInline(headingText(line.slice(whole.length))) }, from); continue; }
    if (RULE.test(line)) { i++; push({ t: 'hr' }, from); continue; }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && QUOTE.test(at(i))) body.push(at(i++).replace(QUOTE, ''));
      const name = NOTE.exec(body[0] ?? '')?.[1]?.toLowerCase();
      const note = NOTES.find((one) => one === name);
      push({ t: 'quote', ...(note ? { note } : {}), blocks: blocks(note ? body.slice(1) : body, false, depth + 1) }, from);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && DIVIDER.test(at(i + 1)) && at(i + 1).includes('-')) {
      const head = cells(line);
      const align = cells(at(i + 1)).map((c) => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'end' : /^:-+/.test(c) ? 'start' : undefined));
      if (align.length === head.length) {
        i += 2;
        const rows: MdInline[][][] = [];
        while (at(i).trim() && at(i).includes('|')) {
          rows.push(cells(at(i++)).slice(0, head.length).map((c) => parseInline(c)));
        }
        push({ t: 'table', head: head.map((c) => parseInline(c)), align, rows }, from);
        continue;
      }
    }

    const item = ITEM.exec(line);
    if (item && (item[3] !== '' || i + 1 < lines.length)) {
      const [, , bullet = ''] = item;
      const ordered = /\d/.test(bullet);
      const kind = ordered ? bullet.slice(-1) : bullet;
      const list: MdBlock & { t: 'list' } = { t: 'list', ordered, start: ordered ? Number.parseInt(bullet, 10) : 1, items: [] };
      while (i < lines.length) {
        const m = ITEM.exec(at(i));
        if (!m) break;
        const [whole, before = '', marker = '', space = ''] = m;
        if (ordered ? !/\d/.test(marker) || marker.slice(-1) !== kind : marker !== kind) break;
        // The item's text starts after its marker; lines indented that far (or a paragraph simply continuing) belong to it.
        const indent = before.length + marker.length + Math.min(space.length || 1, 4);
        const body = [at(i).slice(whole.length)];
        i++;
        while (i < lines.length) {
          const next = at(i);
          if (!next.trim()) {
            // A blank line stays in the item only when text indented to the item follows it.
            let ahead = i + 1;
            while (ahead < lines.length && !at(ahead).trim()) ahead++;
            if (ahead === lines.length || leading(at(ahead)) < indent) break;
            for (; i < ahead; i++) body.push('');
            continue;
          }
          const lead = leading(next);
          if (lead >= indent) { body.push(next.slice(indent)); i++; continue; }
          if (lead >= 2 && ITEM.test(next.slice(lead))) { body.push(next.slice(Math.min(lead, indent))); i++; continue; }
          if (ITEM.test(next) || startsBlock(next)) break;
          body.push(next.trimStart());
          i++;
        }
        const [first = ''] = body;
        const task = /^\[([ xX])\][ \t]+/.exec(first);
        if (task) body[0] = first.slice(task[0].length);
        list.items.push({ ...(task ? { task: task[1] !== ' ' } : {}), blocks: blocks(body, false, depth + 1) });
        while (i + 1 < lines.length && !at(i).trim() && ITEM.test(at(i + 1))) i++;
      }
      // The empty line before what is no item of this list is not in it.
      if (!at(i - 1).trim()) i--;
      // A marker alone is a list only with a line after it (see above), so its source has the line break.
      push(list, from, item[3] === '' && i === from + 1 ? '\n' : '');
      continue;
    }

    const para: string[] = [line.trimStart()];
    for (i++; at(i).trim() && !startsBlock(at(i)); i++) {
      if (at(i).includes('|') && i + 1 < lines.length && DIVIDER.test(at(i + 1)) && at(i + 1).includes('-')) break;
      para.push(at(i).trimStart());
    }
    push({ t: 'p', c: parseInline(para.join('\n')) }, from);
  }
  return out;
}

/** The plain text of inline content (for a table's label or a copied answer). */
export const inlineText = (inline: MdInline[]): string => inline.map((n) => (typeof n === 'string' ? n : n.t === 'code' ? n.text : n.t === 'img' ? n.alt : n.t === 'br' ? ' ' : inlineText(n.c))).join('');
