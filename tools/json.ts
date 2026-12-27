/** The one way the tools read JSON: a file is an object or an error that names it, and each part is what it is asked to be. */
import { readFileSync } from 'node:fs';
import { isRecord } from '../packages/elements/src/utils/validate';

export type Json = Record<string, unknown>;

/** The object that a JSON file holds. */
export function readJson(file: string): Json {
  const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
  if (!isRecord(value)) throw new Error(`${file} holds no JSON object`);
  return value;
}

/** An object, or an empty one for a part that is left out. */
export const jsonOf = (value: unknown): Json => (isRecord(value) ? value : {});

/** The objects of a list (none for a part that is left out). */
export const objectsOf = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isRecord) : []);

/** The texts of a list (none for a part that is left out). */
export const textsOf = (value: unknown): string[] => (Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []);

/** The entries of an object whose values are text: dependencies, exports. */
export const textEntries = (value: unknown): Record<string, string> => Object.fromEntries(Object.entries(jsonOf(value)).flatMap(([k, v]): [string, string][] => (typeof v === 'string' ? [[k, v]] : [])));

/** A text that has to be there. */
export function textOf(value: Json, key: string): string {
  const text = value[key];
  if (typeof text !== 'string') throw new Error(`"${key}" is missing, or no text`);
  return text;
}
