// This module and the pass writer run without installing project dependencies.
import { isRecord } from '../packages/elements/src/utils/validate';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NEVER_CACHED } from './registry.config';
import { createHash } from 'node:crypto';
const ROOT = join(import.meta.dir, '..');
export const STORE = '.preflight/status.json';
/** Where the groups of a split suite save their results, for the suite's lists unit. */
export const RESULTS = '.preflight/results';
export interface RunRecord {
  hash: string;
  result: 'pass' | 'fail' | 'incomplete';
  pass: number;
  fail: number;
  skip: number;
  seconds: number;
  date: string;
  commit: string;
  /** The tree the inputs were in (git's tree hash of the work tree, new files included). */
  tree: string;
  /** What outside the repository was part of the hash. */
  env: { [key: string]: string };
  /** The hash of the results a group saved for its suite's lists. */
  saved?: string | undefined;
}

export interface Store { tree?: string; commit?: string; date?: string; units: { [id: string]: RunRecord } }
const isStore = (v: unknown): v is Store => isRecord(v) && isRecord(v.units) && Object.values(v.units).every((r) => isRecord(r) && typeof r.hash === 'string');
export const sha = (text: string | Uint8Array) => createHash('sha256').update(text).digest('hex').slice(0, 32);
export function loadStore(root = ROOT): Store {
  const file = join(root, STORE);
  if (!existsSync(file)) return { units: {} };
  // A store cut short (a cancelled run's cache) or in an older shape is no store: everything runs again.
  try {
    const parsed: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isStore(parsed) ? parsed : { units: {} };
  } catch { return { units: {} }; }
}
/** Whether a unit can be skipped: a recorded pass with this hash. */
export function cached(record: RunRecord | undefined, hash: string, id: string, noCache: boolean): boolean {
  return !noCache && !NEVER_CACHED[id] && record?.result === 'pass' && record.hash === hash;
}
