/** The changes that an example app needs for one version of its framework (`frameworks.json`). */

/** `from` is the text as it stands; `pattern` is a regular expression, for a text with a number that changes. */
export type Edit = { file: string; to: string } & ({ from: string; pattern?: never } | { pattern: string; from?: never });

/** `text` after the change. `whose`: the framework and version, for the message when the file has no such text. */
export function edited(text: string, edit: Edit, whose: string): string {
  const { file, to } = edit;
  const sought = edit.pattern === undefined ? edit.from : new RegExp(edit.pattern);
  const found = typeof sought === 'string' ? text.includes(sought) : sought.test(text);
  if (!found) throw new Error(`${whose}: "${edit.pattern ?? edit.from}" is not in ${file}`);
  return text.replace(sought, () => to);
}
