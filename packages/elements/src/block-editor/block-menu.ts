import { TONES, WIDTHS } from './content';
import { ALIGNS, kindOf, KINDS, TONE_NAMES } from './kinds';
import type { MenuItem } from './menu';
import { hasHeader } from './tables';

/** The menu of a block: what it can be turned into, and what else there is to set on its kind. */
export function blockMenu(block: HTMLElement, align: string): MenuItem[] {
  const kind = kindOf(block);
  const items: MenuItem[] = [];
  if (kind?.text) {
    for (const { id, label, icon, text } of KINDS) if (text) items.push({ id: `kind:${id}`, label, icon, group: 'Turn into', checked: id === kind.id });
    if (kind.id !== 'code') for (const { id, label, icon } of ALIGNS) items.push({ id: `align:${id}`, label, icon, group: 'Align', checked: id === align });
  }
  if (kind?.id === 'callout') for (const tone of TONES) items.push({ id: `tone:${tone}`, label: TONE_NAMES[tone], group: 'Tone', checked: block.getAttribute('data-tone') === tone });
  if (kind?.id === 'image' || kind?.id === 'embed') {
    const now = block.getAttribute('data-width') ?? 'normal';
    for (const width of WIDTHS) items.push({ id: `width:${width}`, label: width === 'normal' ? 'Text width' : width === 'wide' ? 'Wide' : 'Full width', group: 'Width', checked: width === now });
  }
  if (kind?.id === 'image') {
    items.push({ id: 'replace-upload', label: 'Upload another picture', icon: 'image', group: 'Picture' }, { id: 'replace-url', label: 'Picture address…', icon: 'link', group: 'Picture' },
      { id: 'alt', label: 'Alternative text…', group: 'Picture' }, { id: 'caption', label: 'Caption…', group: 'Picture' });
  }
  if (kind?.id === 'embed') items.push({ id: 'video-url', label: 'Video address…', icon: 'link', group: 'Video' }, { id: 'caption', label: 'Caption…', group: 'Video' });
  if (kind?.id === 'code') {
    const lang = block.getAttribute('data-lang');
    items.push({ id: 'lang', icon: 'squareCode', group: 'Code', ...(lang ? { label: 'Language: {label}', values: { label: lang } } : { label: 'Language…' }) });
  }
  if (block instanceof HTMLTableElement) {
    items.push({ id: 'row:1', label: 'Add a row', icon: 'plus', group: 'Table' }, { id: 'col:1', label: 'Add a column', icon: 'plus', group: 'Table' },
      { id: 'row:0', label: 'Remove the row', group: 'Table' }, { id: 'col:0', label: 'Remove the column', group: 'Table' },
      { id: 'header', label: 'Header row', group: 'Table', checked: hasHeader(block), toggle: true });
  }
  return [...items, { id: 'up', label: 'Move up', icon: 'arrowUp', hint: 'Alt+Shift+↑', group: 'Block' }, { id: 'down', label: 'Move down', icon: 'arrowDown', hint: 'Alt+Shift+↓', group: 'Block' },
    { id: 'copy', label: 'Duplicate', icon: 'copy', group: 'Block' }, { id: 'delete', label: 'Delete', icon: 'trash2', group: 'Block', danger: true }];
}
