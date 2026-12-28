/** The `<script>` elements of a page or a component, for the tools that read what is in them. */

export interface ScriptTag {
  /** What stands in its start tag, after the name. */
  attributes: string;
  /** Where the element starts and ends. */
  from: number;
  to: number;
  /** Where its code starts and ends. */
  start: number;
  end: number;
}

/** The script elements of `source`, in order. One that is never closed goes to the end, as in a browser. */
export function scriptTags(source: string): ScriptTag[] {
  const found: ScriptTag[] = [];
  const opening = /<script\b([^>]*)>/gi;
  for (let open = opening.exec(source); open; open = opening.exec(source)) {
    const closing = /<\/script\b[^>]*>/gi;
    closing.lastIndex = opening.lastIndex;
    const close = closing.exec(source);
    const end = close?.index ?? source.length;
    found.push({ attributes: open[1] ?? '', from: open.index, start: opening.lastIndex, end, to: close ? closing.lastIndex : end });
    opening.lastIndex = close ? closing.lastIndex : end;
  }
  return found;
}
