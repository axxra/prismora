/** The keys of a table in the code, as the names they are (`Object.keys` says only that they are text). */
export function keysOf<T extends object>(table: T): Extract<keyof T, string>[] {
  const keys: Extract<keyof T, string>[] = [];
  for (const key in table) keys.push(key);
  return keys;
}

/** What a table has under a name from outside, if it has that name: nothing for `constructor` or another name of every object. */
export const entryOf = <T>(table: Readonly<Record<string, T>>, name: string): T | undefined => (Object.hasOwn(table, name) ? table[name] : undefined);
