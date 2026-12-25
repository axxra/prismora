/**
 * Formatting that stands in the style of an element, as Google Docs and Word write it: bold is a <span> with a weight,
 * and all that is copied out of Google Docs stands in a <b> that is not bold. Both text editors read it here.
 */

/** The marks its style draws on the text of an element. */
export function drawnMarks(el: Element): string[] {
  if (!(el instanceof HTMLElement)) return [];
  const { fontWeight, fontStyle, textDecoration, textDecorationLine, verticalAlign } = el.style;
  // Safari writes the kind of line alone, and then the short form has no value.
  const lines = textDecoration || textDecorationLine;
  const marks: [mark: string, on: boolean][] = [
    // A heading is bold already, and a link has its line.
    ['STRONG', (/^bold/.test(fontWeight) || Number(fontWeight) >= 600) && !el.closest('h1, h2, h3, h4, h5, h6')],
    ['EM', fontStyle === 'italic'],
    ['U', lines.includes('underline') && !el.closest('a')],
    ['S', lines.includes('line-through')],
    ['SUP', verticalAlign === 'super'],
    ['SUB', verticalAlign === 'sub'],
  ];
  return marks.filter(([, on]) => on).map(([mark]) => mark);
}

/** The marks its style ends for the text in it: a part of a bold line that is not bold. */
export function endedMarks(el: Element): string[] {
  if (!(el instanceof HTMLElement)) return [];
  const { fontWeight, fontStyle } = el.style;
  return [...(/^(?:normal|lighter|[1-4]\d\d)$/.test(fontWeight) ? ['STRONG'] : []), ...(fontStyle === 'normal' ? ['EM'] : [])];
}
/** What an element says of the text in it that an element inside can take back. */
interface Unseen { invisible?: boolean | undefined; tiny?: boolean | undefined }
/** Not shown, with all that is in it: by its style, its attribute, or as the hidden text of Word. */
const isHidden = (el: HTMLElement): boolean =>
  /mso-hide:\s*all/i.test(el.getAttribute('style') ?? '') || (el.style.display || (el.hasAttribute('hidden') && 'none')) === 'none';

/** Take out of a copied page what nobody saw on it. Says whether there was something. */
export function dropUnseen(from: Element, around: Unseen = {}): boolean {
  let dropped = false;
  for (const node of [...from.childNodes]) {
    if (node instanceof Text) {
      // A space stays: it keeps the words around it apart.
      if ((!around.invisible && !around.tiny) || !node.data.trim()) continue;
      // The box of a checklist item may be hidden behind a drawn one: it still says whether the item is ticked.
    } else if (!(node instanceof HTMLElement) || node.tagName === 'INPUT') continue;
    else if (!isHidden(node)) {
      const { fontSize, visibility } = node.style;
      const some = dropUnseen(node, {
        invisible: visibility ? /^(?:hidden|collapse)$/.test(visibility) : around.invisible,
        // A part of nothing is nothing.
        tiny: fontSize ? parseFloat(fontSize) === 0 || (around.tiny && /(?:\dem|%|er)$/.test(fontSize)) : around.tiny,
      });
      dropped ||= some;
      // A line or a link without its text is nothing either. A cell keeps the place of its column.
      if (!some || /^T/.test(node.tagName) || node.textContent?.trim() || node.querySelector('br, hr, img, iframe, video, audio, td')) continue;
    }
    node.remove();
    dropped = true;
  }
  return dropped;
}
