/**
 * The key of a shortcut, in lower case. A keyboard of another script has its own letter there (`л` for Ctrl+K on a
 * Russian one): then it is the letter, or the digit, that is printed in that place on a Latin keyboard. A Latin letter
 * is meant as it is typed, wherever the keyboard has it.
 */
export function shortcutKey(e: Pick<KeyboardEvent, 'key'> & Partial<Pick<KeyboardEvent, 'code'>>): string {
  const key = e.key.toLowerCase();
  const place = /^(?:Key|Digit)(\w)$/.exec(e.code ?? '')?.[1];
  return place && /^(?![\p{Script=Latin}\d])[\p{L}\p{M}\p{Nd}]/u.test(key) ? place.toLowerCase() : key;
}
