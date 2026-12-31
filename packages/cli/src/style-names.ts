/**
 * The names in a project's styles that Prismora does not have: a custom property a letter off
 * (`--pm-dialog-widht`), and a part that its element does not draw (`pm-badge::part(label)`). Neither fails anywhere:
 * the browser leaves the rule out. What there is, the installed package says itself, so it fits the project's version.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_SWITCHES, type ThemeConfig } from '@prismora/elements/theme';
import { nearest } from '@prismora/elements/utils/nearest';
import { isRecord } from '@prismora/elements/utils/validate';
import { ancestors } from './init';
import { codeIn, sources } from './sources';

const TOKEN = /--pm-[a-z0-9]+(?:-[a-z0-9]+)*(?![\w-]|\$?\{)/g;
/** The element nearest to the part it is asked for: `pm-dialog pm-button[data-x]::part(base)`. */
const PART = /(?<![\w-])(pm-[a-z0-9-]+)[^\s,{}>+~]{0,200}?::part\(([\w\s-]+)\)/g;
/** `--pm-default-button-variant`: the elements read these by a name they put together. */
const DEFAULTS = '--pm-default-';
/** More than two letters off is another word, most likely the project's own. */
const SLIPS = 2;

interface Known { tokens: ReadonlySet<string>; parts: ReadonlyMap<string, readonly string[]> }

const namesOf = (list: unknown): string[] => (Array.isArray(list) ? list.flatMap((x) => (isRecord(x) && typeof x['name'] === 'string' ? [x['name']] : [])) : []);

/** The names the installed package has. Undefined when it is not installed, or older than its list of parts (0.24.0). */
function known(cwd: string): Known | undefined {
  const home = ancestors(cwd).map((dir) => join(dir, 'node_modules/@prismora/elements')).find((dir) => existsSync(join(dir, 'components.json')));
  if (!home) return undefined;
  const manifest: unknown = JSON.parse(readFileSync(join(home, 'components.json'), 'utf8'));
  const components = isRecord(manifest) && Array.isArray(manifest['components']) ? manifest['components'].filter(isRecord) : [];
  if (!components.some((c) => 'cssProperties' in c)) return undefined;
  const css = join(home, 'css/dist');
  const sheets = existsSync(css) ? readdirSync(css).filter((name) => name.endsWith('.css')).map((name) => readFileSync(join(css, name), 'utf8')) : [];
  return {
    tokens: new Set([...sheets.flatMap((sheet) => sheet.match(TOKEN) ?? []), ...components.flatMap((c) => namesOf(c['cssProperties']))]),
    parts: new Map(components.map((c) => [String(c['tag']), namesOf(c['parts'])])),
  };
}

/** One warning for each name that is not there. */
export function styleNameChecks(cwd: string) {
  const names = known(cwd);
  if (!names) return [];
  const tokens = new Map<string, { files: Set<string>; set: boolean; read: boolean }>();
  const parts = new Map<string, Set<string>>();
  for (const file of sources()) {
    const code = codeIn(file);
    if (!code.includes('pm-')) continue;
    for (const m of code.matchAll(TOKEN)) {
      if (names.tokens.has(m[0]) || m[0].startsWith(DEFAULTS)) continue;
      const seen = tokens.get(m[0]) ?? { files: new Set(), set: false, read: false };
      tokens.set(m[0], seen);
      seen.files.add(file);
      if (/var\(\s*$/.test(code.slice(Math.max(0, m.index - 20), m.index))) seen.read = true;
      else seen.set = true;
    }
    for (const [, tag = '', list = ''] of code.matchAll(PART)) {
      const has = names.parts.get(tag);
      for (const part of has ? list.trim().split(/\s+/) : []) {
        if (!has?.includes(part)) parts.set(`${tag}::part(${part})`, (parts.get(`${tag}::part(${part})`) ?? new Set()).add(file));
      }
    }
  }
  const warn = (message: string) => ({ level: 'warn' as const, message });
  return [
    // One that the project sets and reads is its own, however near.
    ...[...tokens].filter(([, t]) => !(t.set && t.read)).flatMap(([name, t]) => {
      const meant = nearest(name, names.tokens, SLIPS);
      return meant ? [warn(`${name} is no custom property of Prismora (${[...t.files].join(', ')}) — did you mean ${meant}?`)] : [];
    }),
    ...[...parts].map(([name, files]) => {
      const [tag = '', part = ''] = name.slice(0, -1).split('::part(');
      const has = names.parts.get(tag) ?? [];
      const meant = nearest(part, has);
      const instead = meant ? `did you mean ${meant}?` : has.length ? `it has ${has.join(', ')}` : 'it has none: style its classes';
      return warn(`${name}: <${tag}> draws no such part (${[...files].join(', ')}) — ${instead}`);
    }),
  ];
}

/** The props of every element that are switches: `<pm-card surface="glass">` writes `data-surface` on itself. */
const SWITCHING_PROPS = ['surface', 'radius', 'density', 'motion'] as const;

/** What a project switches though its theme is built without the rules for it: nothing would happen. */
export function switchChecks(run: string, config?: ThemeConfig) {
  const used = new Map<string, Set<string>>();
  const add = (name: string, where: string) => used.set(name, (used.get(name) ?? new Set()).add(where));
  for (const [name, defaults] of Object.entries(config?.components ?? {})) {
    for (const prop of SWITCHING_PROPS) if (isRecord(defaults) && defaults[prop] !== undefined) add(`${prop} of ${name}`, 'components in the theme config');
  }
  for (const file of sources()) {
    const code = codeIn(file);
    // `<html data-font="inter">`, `data-surface={x}`; not the selector `[data-surface="glass"]`.
    for (const name of THEME_SWITCHES) if (new RegExp(`(?<![\\w[-])${name}\\s*=`).test(code)) add(name, file);
    // The elements by their tag, or by the name of a wrapper.
    const tag = code.includes('@prismora/elements/') ? '(?:pm-[a-z]|[A-Z])' : 'pm-[a-z]';
    for (const prop of SWITCHING_PROPS) if (new RegExp(`<${tag}[\\w-]*(?=\\s)[^<>]{0,1000}?\\s:?${prop}\\s*=`).test(code)) add(prop, file);
    if (/<(?:pm-theme-settings|ThemeSettings)\b/.test(code)) add('pm-theme-settings', file);
  }
  return [...used].map(([name, files]) => {
    const what = name === 'pm-theme-settings' ? 'offers looks that change nothing' : 'changes nothing';
    return { level: 'warn' as const, message: `${name} (${[...files].join(', ')}) ${what}: the theme is built without switches — ${run} theme build --switches` };
  });
}
