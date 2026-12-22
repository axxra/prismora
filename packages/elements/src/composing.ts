/** Safari can end composition before delivering its final keydown. */
export const composing = (e: KeyboardEvent) => e.isComposing || e.keyCode === 229;
