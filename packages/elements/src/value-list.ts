/**
 * Several chosen values under one `value`. A control with a selection (checkbox group, toggle group, and combobox
 * and tree select with `multiple`) keeps it as a list; `value` is the short way to write it in HTML, joined with
 * commas. A list survives that trip only while no value holds a comma: "Portland, OR" came back as two values, was
 * sent as two form entries and drew unchecked. So the list is kept, and the text is only read when it is not the
 * text the list was written as.
 */

/** A list of values from an array, a JSON array (`'["a","b"]'`) or comma-separated text. */
export function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  const text = typeof v === 'string' ? v.trim() : '';
  if (text.startsWith('[')) {
    try { const list: unknown = JSON.parse(text); if (Array.isArray(list)) return list.map(String); } catch { /* not JSON: commas */ }
  }
  return text.split(',').map((x) => x.trim()).filter(Boolean);
}

/** The selection behind a `value` text: `read(value)` in the control's `values` getter, `value = write(list)` in its setter. */
export class ValueList {
  #list: string[] = [];
  /** The text `#list` was read from or written as. */
  #text = '';

  /** The list `text` stands for: the kept one when `text` is what it was written as, otherwise `text` read as a list. */
  read(text: string | undefined): string[] {
    if ((text ?? '') !== this.#text) { this.#text = text ?? ''; this.#list = toList(this.#text); }
    return [...this.#list];
  }

  /** Keep `list` as it is, commas included, and return the text that now stands for it. */
  write(list: unknown): string {
    this.#list = toList(list ?? []);
    return (this.#text = this.#list.join(','));
  }

  /** The list as form state: text that reads back as the same list (`value` alone would split at a comma). */
  state(text: string | undefined): string { return JSON.stringify(this.read(text)); }
}
