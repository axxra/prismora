/** Safari can end composition before delivering its final keydown. */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;

/** The repeats of Enter or Space that is held: it acts once. In a text it goes on, as Space does in an input. */
export const held = (e: KeyboardEvent): boolean => {
  const [at] = e.composedPath();
  if (!e.repeat || (e.key !== 'Enter' && e.key !== ' ') || !(at instanceof Element) || at.closest(e.key === ' ' ? 'input, textarea, [contenteditable]' : 'textarea, [contenteditable]')) return false;
  e.preventDefault();
  return true;
};
