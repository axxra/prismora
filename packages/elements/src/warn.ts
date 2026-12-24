const told = new Set<string>();

/** Say something to the developer once, however often it comes up. `about` names it where its text can differ. */
export function warnOnce(text: string, about = text): void {
  if (told.has(about)) return;
  told.add(about);
  console.warn(`Prismora: ${text}`);
}

/**
 * The value of a setting that an element can use, or nothing: it draws with its default then, and the console says once
 * which setting that was. One wrong attribute never leaves an element empty.
 */
export function usable<T>(el: Element, name: string, value: T, ok: boolean): T | undefined {
  if (ok) return value;
  const about = `<${el.localName}> cannot use ${name}=`;
  warnOnce(`${about}"${el.getAttribute(name) ?? String(value)}" and draws with its default.`, about);
  return undefined;
}
