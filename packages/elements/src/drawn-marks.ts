/**
 * Formatting that stands in the style of an element, as Google Docs and Word write it: bold is a <span> with a weight,
 * and all that is copied out of Google Docs stands in a <b> that is not bold. Both text editors read it here.
 */

/** The marks its style draws on the text of an element. */
export function drawnMarks(el: Element): string[] {
  if (!(el instanceof HTMLElement)) return [];
  const { fontWeight, fontStyle, textDecoration, verticalAlign } = el.style;
  const marks: [mark: string, on: boolean][] = [
    // A heading is bold already, and a link has its line.
    ['STRONG', (fontWeight === 'bold' || Number(fontWeight) >= 600) && !el.closest('h1, h2, h3, h4, h5, h6')],
    ['EM', fontStyle === 'italic'],
    ['U', textDecoration.includes('underline') && !el.closest('a')],
    ['S', textDecoration.includes('line-through')],
    ['SUP', verticalAlign === 'super'],
    ['SUB', verticalAlign === 'sub'],
  ];
  return marks.filter(([, on]) => on).map(([mark]) => mark);
}

/** Its style takes back what its tag says: a <b> that is not bold, an <em> that is not slanted. */
export const takenBack = (el: Element): boolean => el instanceof HTMLElement
  && ((/^(?:B|STRONG)$/.test(el.tagName) && /^(?:normal|400)$/.test(el.style.fontWeight)) || (/^(?:I|EM)$/.test(el.tagName) && el.style.fontStyle === 'normal'));
