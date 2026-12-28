/**
 * What the elements draw themselves: one drawing for each meaning, as the path of a line icon on the 24 grid.
 * `lineIcon` and `arrowIcon` (named-icon.ts) put one in a template, `drawIcon` (draw-icon.ts) makes its nodes.
 */
export const CLOSE = 'M18 6 6 18M6 6l12 12';
export const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
export const MINUS = 'M5 12h14';
export const PLUS = 'M12 5v14M5 12h14';
export const SEARCH = 'M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0zM20 20l-3.5-3.5';
/** What opens under it. */
export const DOWN = 'M6 9l6 6 6-6';
/** What comes before and after, in text that runs left to right (recipes.css turns them round where it does not). */
export const BEFORE = 'M15 6l-6 6 6 6';
export const AFTER = 'M9 6l6 6-6 6';
/** What goes up (a sort that begins with the least, the way back to the top, a message that is sent), what goes down, and a sort that is still to be chosen. */
export const RISE = 'M12 19V5M5 12l7-7 7 7';
export const FALL = 'M12 5v14M5 12l7 7 7-7';
export const EITHER = 'M8 9l4-4 4 4M8 15l4 4 4-4';
/** Where something is picked up, and where there is more to do. */
export const GRIP = 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01';
export const MORE = 'M5 12h.01M12 12h.01M19 12h.01';

export const RING = 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z';
const STAR = 'M12 3l2 5.5 5.5 1.5-5.5 2-2 5.5-2-5.5-5.5-2L10 8.5z';
const TONES: Readonly<Record<string, string>> = {
  success: `${RING}M8 12.5l2.5 2.5L16 9.5`,
  warning: 'M12 3.5L2.5 20h19zM12 10v4M12 17h.01',
  danger: `${RING}M15 9l-6 6M9 9l6 6`,
  accent: STAR,
  secondary: STAR,
};
/** The icon of a message in this tone. A tone that says nothing of its own (neutral) has the one of `info`. */
export const toneShape = (tone: string): string => TONES[tone] ?? `${RING}M12 11v5M12 8h.01`;
