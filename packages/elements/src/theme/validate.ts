import { parseColor } from '../color/format';
import { HARMONIES } from '../color/palette';
import { isRecord } from '../utils/validate';
import type { ThemeConfig } from './config';
import { COLOR_PARAMS, PARAM_GROUPS, PARAMS } from './params';
import { SURFACES } from './surfaces';

const palette = ['seed', 'secondary', 'harmony', 'neutralChroma', 'contrast', 'pins', 'status'];
const named = [...palette, 'surface', 'scheme', 'light', 'dark', ...PARAM_GROUPS];
const root = [...named, 'name', 'themes', 'density', 'components', 'currentMark'];
const fonts = ['sans', 'display', 'serif', 'mono'];

function invalid(path: string): never {
  throw new Error(`Invalid theme field: ${path}`);
}

function color(value: unknown, path: string) {
  if (typeof value === 'string') { parseColor(value); return value; }
  if (!isRecord(value)) invalid(path);
  const { l, c, h, alpha } = value;
  if (typeof l !== 'number' || typeof c !== 'number' || typeof h !== 'number'
    || (alpha !== undefined && typeof alpha !== 'number')
    || ![l, c, h, alpha ?? 1].every(Number.isFinite)) invalid(path);
  return { l, c, h, ...(alpha === undefined ? {} : { alpha }) };
}

// Only family names, literal stacks and custom property fallbacks are meaningful here.
function stack(value: unknown, path: string) {
  if (typeof value !== 'string' || !/^[\p{L}\p{N} _.,'"\-()]+$/u.test(value)) invalid(path);
  let quote = ''; let depth = 0;
  for (const [i, ch] of [...value].entries()) {
    if (quote) { if (quote === ch) quote = ''; }
    else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') {
      if (!/\bvar$/.test(value.slice(0, i)) || !value.startsWith('--', i + 1)) invalid(path);
      depth++;
    } else if (ch === ')' && --depth < 0) invalid(path);
  }
  if (depth || quote) invalid(path);
  return value;
}

/** Validate shared JSON before it can reach selectors, comments or CSS declarations. */
export function parseThemeConfig(input: unknown): ThemeConfig {
  if (!isRecord(input) || !Object.hasOwn(input, 'seed') || input['seed'] == null) invalid('seed');
  const read = (source: unknown, group: string, path: string, depth: number): Record<string, unknown> => {
    if (depth > 5 || !isRecord(source)) invalid(path);
    const result: Record<string, unknown> = {};
    const keys = group === 'root' ? root : group === 'named' ? named : group === 'light' || group === 'dark' ? palette : undefined;
    for (const [key, value] of Object.entries(source)) {
      if (value === undefined) continue;
      const at = path + '.' + key;
      if (!/^[\w-]+$/.test(key) || Object.hasOwn(Object.prototype, key)) invalid(path);
      if (keys && !keys.includes(key)) continue;
      if (group === 'themes') {
        result[key] = read(value, 'named', at, depth + 1);
      } else if (group === 'components') {
        result[key] = read(value, 'component', at, depth + 1);
      } else if (group === 'component') {
        if (!['string', 'boolean', 'number'].includes(typeof value) || !/^[\w-]+$/.test(String(value))) invalid(at);
        result[key] = value;
      } else if (COLOR_PARAMS.some(p => p.group === group && p.key === key)) {
        try { result[key] = color(value, at); } catch { /* Ignore an invalid optional surface colour. */ }
      } else if (group === 'pins' || group === 'status' || key === 'secondary' || key === 'seed') {
        if (group !== 'root' || key !== 'seed') result[key] = color(value, at);
      } else if (group === 'typography' && fonts.includes(key)) {
        result[key] = stack(value, at);
      } else if (['themes', 'light', 'dark', 'status', 'pins', 'components'].includes(key)
        || (isRecord(value) && PARAM_GROUPS.some(g => g === key))) {
        result[key] = read(value, key, at, depth + 1);
      } else if (key === 'neutralChroma' || key === 'growth' || PARAMS.some(p => p.group === group && p.key === key)
        || (typeof value === 'number' && ['radius', 'motion', 'density'].includes(key))) {
        if (!Number.isFinite(value)) invalid(at);
        result[key] = value;
      } else {
        if (typeof value !== 'string' || !(key === 'name' ? /^[\p{L}\p{N} _.-]+$/u : /^[\w-]+$/).test(value)) invalid(at);
        if (key === 'surface' && !SURFACES.some(s => s === value)) invalid(at);
        if (key === 'harmony' && !HARMONIES.some(h => h === value)) invalid(at);
        if (key === 'body' && value !== 'sans' && value !== 'serif') invalid(at);
        result[key] = value;
      }
    }
    return result;
  };
  return { ...read(input, 'root', 'theme', 0), seed: color(input['seed'], 'seed') };
}
