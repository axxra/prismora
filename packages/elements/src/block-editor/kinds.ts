import type { MessageKey } from '../messages';
import { shortcutKey } from '../shortcut-key';
import type { TONES } from './content';

/** What the editor offers: the kinds of blocks, the marks, the alignments, and the keys for them. No DOM here. */

/** What a block can be turned into (the slash menu, the block menu and the toolbar's block type). */
export interface Kind { id: string; label: MessageKey; icon: string; hint?: string | undefined; words: string; text: boolean }
export const KINDS: Kind[] = [
  { id: 'p', label: 'Text', icon: 'pilcrow', words: 'paragraph text plain', text: true },
  { id: 'h1', label: 'Heading 1', icon: 'heading1', hint: '#', words: 'title h1 heading', text: true },
  { id: 'h2', label: 'Heading 2', icon: 'heading2', hint: '##', words: 'h2 heading section', text: true },
  { id: 'h3', label: 'Heading 3', icon: 'heading3', hint: '###', words: 'h3 heading subheading', text: true },
  { id: 'h4', label: 'Heading 4', icon: 'heading4', hint: '####', words: 'h4 heading', text: true },
  { id: 'ul', label: 'Bulleted list', icon: 'list', hint: '-', words: 'bullet unordered list', text: true },
  { id: 'ol', label: 'Numbered list', icon: 'listOrdered', hint: '1.', words: 'number ordered list', text: true },
  { id: 'check', label: 'Checklist', icon: 'listChecks', hint: '[]', words: 'todo task checklist checkbox', text: true },
  { id: 'quote', label: 'Quote', icon: 'quote', hint: '>', words: 'quote blockquote citation', text: true },
  { id: 'callout', label: 'Callout', icon: 'info', words: 'callout note tip warning info', text: true },
  { id: 'code', label: 'Code', icon: 'squareCode', hint: '```', words: 'code snippet pre', text: true },
  { id: 'image', label: 'Image', icon: 'image', words: 'image picture photo upload', text: false },
  { id: 'embed', label: 'Video', icon: 'play', hint: 'YouTube, Vimeo', words: 'video youtube vimeo embed', text: false },
  { id: 'table', label: 'Table', icon: 'table', words: 'table grid rows columns', text: false },
  { id: 'hr', label: 'Divider', icon: 'minus', hint: '---', words: 'divider separator line rule', text: false },
];
const NAMES: Record<string, string> = { blockquote: 'quote', aside: 'callout', pre: 'code' };

/** The kind of a block of the document. */
export function kindOf(block: Element): Kind | undefined {
  const tag = block.localName;
  const id = tag === 'figure' ? (block.querySelector('iframe') ? 'embed' : 'image') : tag === 'ul' && block.hasAttribute('data-checklist') ? 'check' : NAMES[tag] ?? tag;
  return KINDS.find((kind) => kind.id === id);
}
/** A block of text: what can be turned into another kind. */
export const isText = (block: Element): boolean => !!kindOf(block)?.text;

/** The kinds a person means by what they typed after "/": each word starts a word of the name or of what else it is called. */
export function matchKinds(query: string, nameOf: (kind: Kind) => string): Kind[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return KINDS.filter((kind) => {
    const names = `${nameOf(kind)} ${kind.label} ${kind.words}`.toLowerCase().split(/\s+/);
    return words.every((word) => names.some((name) => name.startsWith(word)));
  });
}

/** A mark on text: the element it is, how it is found, and the browser's command to have it on for what is typed next. */
export interface Mark { id: string; tag: string; selector: string; command?: string; label: MessageKey; icon: string; keys: string }
export const MARKS: Mark[] = [
  { id: 'bold', tag: 'strong', selector: 'strong, b', command: 'bold', label: 'Bold', icon: 'bold', keys: 'Mod+B' },
  { id: 'italic', tag: 'em', selector: 'em, i', command: 'italic', label: 'Italic', icon: 'italic', keys: 'Mod+I' },
  { id: 'underline', tag: 'u', selector: 'u', command: 'underline', label: 'Underline', icon: 'underline', keys: 'Mod+U' },
  { id: 'strike', tag: 's', selector: 's, strike', command: 'strikeThrough', label: 'Strikethrough', icon: 'strikethrough', keys: 'Mod+Shift+X' },
  { id: 'code', tag: 'code', selector: ':not(pre) > code', label: 'Inline code', icon: 'code', keys: 'Mod+E' },
  { id: 'mark', tag: 'mark', selector: 'mark', label: 'Highlight', icon: 'highlighter', keys: 'Mod+Shift+H' },
  { id: 'link', tag: 'a', selector: 'a', label: 'Link', icon: 'link', keys: 'Mod+K' },
];
export const TONE_NAMES: Record<(typeof TONES)[number], MessageKey> = { info: 'Info', success: 'Success', warning: 'Warning', danger: 'Danger', neutral: 'Neutral' };
export const ALIGNS: { id: string; label: MessageKey; icon: string }[] = [
  { id: '', label: 'Align start', icon: 'alignLeft' },
  { id: 'center', label: 'Align centre', icon: 'alignCenter' },
  { id: 'right', label: 'Align end', icon: 'alignRight' },
  { id: 'justify', label: 'Justify', icon: 'alignJustify' },
];

/** What the start of a line becomes when a space follows it (Markdown). */
const STARTS = new Map([['#', 'h1'], ['##', 'h2'], ['###', 'h3'], ['####', 'h4'], ['-', 'ul'], ['*', 'ul'], ['1.', 'ol'], ['[]', 'check'], ['[ ]', 'check'], ['>', 'quote'], ['!', 'callout']]);
/** The kind a line that was just typed asks for ("# ", "- ", "1. "), or undefined. */
export const kindTyped = (line: string): string | undefined => (/\s$/.test(line) ? STARTS.get(line.slice(0, -1).replace(/\s/g, ' ')) : undefined);

/** Shortcuts with Ctrl or ⌘, and with Shift beside it: the command each one gives. */
const MOD: Record<string, string> = { b: 'mark:bold', i: 'mark:italic', u: 'mark:underline', e: 'mark:code', k: 'mark:link', z: 'undo', y: 'redo', enter: 'tick' };
const MOD_SHIFT: Record<string, string> = { x: 'mark:strike', h: 'mark:mark', z: 'redo', y: 'redo', l: 'align:', e: 'align:center', r: 'align:right', j: 'align:justify' };
/** The command a key press in the text stands for, or undefined. */
export function shortcut(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'> & Partial<Pick<KeyboardEvent, 'code'>>): string | undefined {
  const key = shortcutKey(e);
  if (e.ctrlKey || e.metaKey) {
    if (e.altKey) return /^[0-4]$/.test(key) ? `turn:${key === '0' ? 'p' : `h${key}`}` : undefined;
    // On many keyboards "/" is typed with Shift.
    return key === '/' ? 'menu' : (e.shiftKey ? MOD_SHIFT : MOD)[key];
  }
  if (!e.altKey) return undefined;
  if (key === 'f10') return 'tools';
  return e.shiftKey && (key === 'arrowup' || key === 'arrowdown') ? (key === 'arrowup' ? 'up' : 'down') : undefined;
}
