/** Markup or code moved right by `by`: every line that has text starts with it, empty lines stay empty. */
export const indent = (text: string, by: string): string => text.split('\n').map((l) => (l ? by + l : l)).join('\n');
