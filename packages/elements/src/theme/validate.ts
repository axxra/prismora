import { type ColorInput, HARMONIES, type Oklch, STATUS_SEEDS, parseColor } from '../color/index';
import { FONT_PAIRINGS } from '../tokens/index';
import { THEME_SETTINGS } from '../theme-options';
import { nearest } from '../utils/nearest';
import { isOneOf, isRecord } from '../utils/validate';
import { type PaletteOptions, SCALE_STEPS, type Scheme, type ThemeConfig, type Typography } from './config';
import { CURRENT_MARK_NAMES } from './current';
import { COLOR_PARAMS, PARAM_GROUPS, PARAMS, type Param, type ParamGroup, type ParamId } from './params';
import { SURFACES } from './surfaces';

/** Hears about everything that is left out or changed, with the path of the field. */
type Tell = (path: string, message: string) => void;
/** One field: what the theme uses of it, or undefined to leave it out. Throws where the value would write wrong CSS. */
type Read = (value: unknown, path: string, tell: Tell) => unknown;
type Fields = Readonly<Record<string, Read>>;

class Refused extends Error {
  constructor(path: string, readonly takes: string) { super(`Invalid theme field: ${path}. It takes ${takes}.`); }
}
function refuse(path: string, takes: string): never {
  throw new Refused(path, takes);
}
const quiet: Tell = () => {};

const shown = (value: unknown) => {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 40 ? `${text.slice(0, 40)}…` : text;
};
/** "Did you mean surface?", or the names there are when none is close and they fit in a sentence. */
const instead = (given: unknown, names: readonly string[]) => {
  const near = typeof given === 'string' ? nearest(given, names) : undefined;
  return near ? ` Did you mean ${near}?` : names.length && names.length < 16 ? ` It takes ${names.join(', ')}.` : '';
};
/** What the author of a config wrote for people and tools: `$schema`, `_why`, `// note`. */
const isNote = (key: string) => /^[$_#/]/.test(key);
const fieldPath = (path: string, key: string) => (/^\w+$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`);

/** An object, key by key. A key without a reader is left out: a note, a `$schema`, an option of another version. */
const object = (readerOf: (key: string) => Read | undefined, names: readonly string[] = []) => (value: unknown, path: string, tell: Tell): Record<string, unknown> => {
  if (!isRecord(value)) refuse(path, 'an object');
  return Object.fromEntries(Object.entries(value).flatMap(([key, v]) => {
    // `null` in JSON and an empty text from a form both say "not set".
    if (v == null || (typeof v === 'string' && !v.trim())) return [];
    const read = readerOf(key);
    if (!read && !isNote(key)) tell(fieldPath(path, key), `unknown option.${instead(key, names)}`);
    const kept = read?.(v, fieldPath(path, key), tell);
    return kept === undefined ? [] : [[key, kept]];
  }));
};
const group = (fields: Fields) => object((key) => (Object.hasOwn(fields, key) ? fields[key] : undefined), Object.keys(fields));

export const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
/** No number of a theme is larger. What is worked out from one that is (a font size, a share) would be no number any more. */
const LARGEST = 1e9;
const number = (value: unknown, path: string) => {
  const n = typeof value === 'string' ? Number(value) : value;
  return isNumber(n) ? Math.min(LARGEST, Math.max(-LARGEST, n)) : refuse(path, 'a number');
};
/** A parameter's number. One outside its range is written as the nearest that is inside (controls.ts). */
const inRange = ({ min, max }: Pick<Param, 'min' | 'max'>): Read => (value, path, tell) => {
  const n = number(value, path);
  if (n < min || n > max) tell(path, `${n} is outside of ${min} to ${max}: ${n < min ? min : max} is used.`);
  return n;
};

/** A colour in any of the forms a theme takes, if it is one. */
export function colorOf(value: unknown): Oklch | undefined {
  if (typeof value === 'string') try { return parseColor(value); } catch { return undefined; }
  if (!isRecord(value)) return undefined;
  const { l, c, alpha } = value;
  // Colour libraries give a grey no hue.
  const h = value['h'] ?? 0;
  return isNumber(l) && isNumber(c) && isNumber(h) && (alpha == null || isNumber(alpha)) ? { l, c, h, ...(isNumber(alpha) && { alpha }) } : undefined;
}
/** A text stays as it was written. */
function color(value: unknown, path: string): ColorInput {
  const read = colorOf(value) ?? refuse(path, 'a colour: hex, rgb(), hsl(), oklch() or { l, c, h }');
  return typeof value === 'string' ? value : read;
}

/** One of the names. Another one is refused: it would be written in the CSS. */
const oneOf = (names: readonly string[]): Read => (value, path) => (isOneOf(names, value) ? value : refuse(path, `one of ${names.join(', ')}`));
/** One of the names. Another one is left out: a name is only looked up, and the theme is the same without it. */
const known = (names: readonly string[]): Read => (value, path, tell) => {
  if (isOneOf(names, value)) return value;
  tell(path, `${shown(value)} is not one of its values.${instead(value, names)}`);
  return undefined;
};
/** What the theme can also do without is left out where it cannot be read. */
const optional = (read: Read): Read => (value, path, tell) => {
  try { return read(value, path, tell); } catch (e) {
    if (!(e instanceof Refused)) throw e;
    tell(path, `${shown(value)} is not used. It takes ${e.takes}.`);
    return undefined;
  }
};

/**
 * A `font-family` list: names, `var(--name, …)` and commas. A name in quotes may hold any sign, except those that could
 * end the quotes, the declaration or the `<style>` the sheet may stand in.
 */
function fonts(value: unknown, path: string): string {
  const refused = () => refuse(path, 'font names separated by commas; a name with other signs than letters, digits, "-", "_" and "." goes in quotes');
  const list = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : refused();
  if (/[\p{Cc}<>{};\\]/u.test(list)) refused();
  let quote = '';
  let depth = 0;
  for (let i = 0; i < list.length; i++) {
    const sign = list.charAt(i);
    if (quote) { if (sign === quote) quote = ''; }
    else if (sign === '"' || sign === "'") quote = sign;
    else if (sign === '(') {
      if (!/(?:^|[ ,(])var$/.test(list.slice(Math.max(0, i - 4), i)) || !/^--[\w\-\u00a0-\uffff]+ ?[,)]/.test(list.slice(i + 1))) refused();
      depth++;
    } else if (sign === ')') { if (--depth < 0) refused(); }
    else if (/[^\w ,.\-\u00a0-\uffff]/.test(sign)) refused();
  }
  return depth || quote ? refused() : list;
}

/** A component's default, written as the value of a custom property. */
const componentDefault: Read = (value, path) =>
  typeof value === 'boolean' || isNumber(value) || (typeof value === 'string' && /^[\p{L}\p{M}\p{N}_ .,%+-]+$/u.test(value))
    ? value : refuse(path, 'a word, a number, true or false');
/** Components and their props by name. The names are part of a custom property's: any other key is a note. */
const byName = (read: Read) => object((key) => (/^[\w-]+$/.test(key) ? read : undefined));

const palette = {
  seed: color,
  secondary: color,
  harmony: oneOf(HARMONIES),
  neutralChroma: number,
  contrast: known(['normal', 'more'] satisfies PaletteOptions['contrast'][]),
  pins: object((key) => (SCALE_STEPS.some((step) => step === key) ? color : undefined), SCALE_STEPS),
  status: object((key) => (Object.hasOwn(STATUS_SEEDS, key) ? color : undefined), Object.keys(STATUS_SEEDS)),
} satisfies Record<keyof PaletteOptions, Read>;

/** The parameters of a group (`radius`, `shadow`…): its numbers, its colours, and what only this group has. */
const params = (name: ParamGroup, more: Fields = {}): Read => {
  const fields: Fields = {
    ...Object.fromEntries(PARAMS.filter((p) => p.group === name).map((p) => [p.key, inRange(p)])),
    ...Object.fromEntries(COLOR_PARAMS.filter((p) => p.group === name).map((p) => [p.key, optional(color)])),
    ...more,
  };
  const read = group(fields);
  return (value, path, tell) => {
    if (isRecord(value)) return read(value, path, tell);
    tell(path, `${shown(value)} is not used. It takes { ${Object.keys(fields).join(', ')} }.`);
    return undefined;
  };
};
const styles: Fields = {
  ...Object.fromEntries(PARAM_GROUPS.map((name) => [name, params(name)])),
  typography: params('typography', {
    growth: number, font: known(Object.keys(FONT_PAIRINGS)), sans: fonts, display: fonts, serif: fonts, mono: fonts,
    body: oneOf(['sans', 'serif'] satisfies Typography['body'][]),
  }),
};
/** A number, one of its older names, or (`radius`, `motion`) the group of its parameters. */
const shorthand = (key: 'radius' | 'density' | 'motion', of: ParamId): Read => {
  const main = PARAMS.find((p) => p.id === of);
  const amount = main ? inRange(main) : number;
  const parameters = key in styles ? styles[key] : undefined;
  const keys = PARAMS.filter((p) => p.group === key).map((p) => p.key).join(', ');
  return (value, path, tell) => {
    if (isRecord(value) && parameters) return parameters(value, path, tell);
    if (isOneOf(THEME_SETTINGS[key], value)) return value;
    if (isNumber(typeof value === 'string' ? Number(value) : value)) return amount(value, path, tell);
    tell(path, `${shown(value)} is not used. It takes a number${parameters ? ` or { ${keys} }` : ''}.`);
    return undefined;
  };
};
/** What the whole page and a named theme both take. */
const theme: Fields = {
  ...palette,
  ...styles,
  surface: oneOf(SURFACES),
  light: group(palette),
  dark: group(palette),
  radius: shorthand('radius', 'radius.base'),
  density: shorthand('density', 'space.density'),
  motion: shorthand('motion', 'motion.speed'),
  components: byName(byName(componentDefault)),
  currentMark: oneOf(CURRENT_MARK_NAMES),
};
const root = group({
  ...theme,
  name: (value, path, tell) => (isRecord(value) ? tell(path, 'It takes a text.') : String(value)),
  themes: object(() => group({ ...theme, scheme: known(['both', 'light', 'dark'] satisfies Scheme[]) })),
});

/**
 * Reads a theme from outside (JSON, a share link, a saved file) before anything of it reaches the CSS. What the theme
 * has no use for is left out (`themeWarnings` names it). A value that would write wrong CSS is refused, with the field
 * and what it takes. A name may be any text: it is made safe where it is written.
 */
export function parseThemeConfig(input: unknown): ThemeConfig {
  const config = root(input, 'theme', quiet);
  return { ...config, seed: color(config['seed'], 'theme.seed') };
}

/** Something in a theme config that does not do what it seems to say. */
export interface ThemeWarning {
  /** Where it stands: `typography.font`. */
  path: string;
  /** What is wrong with it and what to write instead. */
  message: string;
}

/** The defaults elements take from a theme: component name → prop → the values it knows (undefined: any). */
export type ThemedProps = Readonly<Record<string, Readonly<Record<string, readonly string[] | undefined>>>>;

/**
 * What of a theme config has no effect, or another one than it says: a mistyped option, a name that is not on its list,
 * a number outside its range. The theme is built without it, so nothing else tells. With `props` (the manifest has them:
 * `themed`) the names below `components` are checked too. Throws where `parseThemeConfig` does.
 */
export function themeWarnings(config: unknown, props?: ThemedProps): ThemeWarning[] {
  const found: ThemeWarning[] = [];
  const tell: Tell = (path, message) => { found.push({ path: path.replace(/^theme\.?/, ''), message }); };
  const read = root(config, 'theme', tell);
  color(read['seed'], 'theme.seed');
  if (props) for (const [path, components] of componentsOf(read)) for (const [name, values] of Object.entries(components)) {
    const takes = Object.hasOwn(props, name) ? props[name] : undefined;
    if (!takes) { tell(fieldPath(path, name), `no component takes defaults by this name.${instead(name, Object.keys(props))}`); continue; }
    for (const [prop, value] of Object.entries(isRecord(values) ? values : {})) {
      const names = Object.hasOwn(takes, prop) ? takes[prop] : undefined;
      if (!Object.hasOwn(takes, prop)) tell(fieldPath(fieldPath(path, name), prop), `not a prop that ${name} takes from the theme.${instead(prop, Object.keys(takes))}`);
      else if (names && !names.includes(String(value))) tell(fieldPath(fieldPath(path, name), prop), `${shown(value)} is not one of its values.${instead(value, names)}`);
    }
  }
  return found;
}

/** The `components` of a config that was read, its own and those of its named themes, each with its path. */
function componentsOf(read: Record<string, unknown>): [path: string, components: Record<string, unknown>][] {
  const themes = isRecord(read['themes']) ? Object.entries(read['themes']) : [];
  return [['theme', read] as const, ...themes.map(([name, own]) => [fieldPath('theme.themes', name), own] as const)]
    .flatMap(([path, own]) => (isRecord(own) && isRecord(own['components']) ? [[`${path}.components`, own['components']]] : []));
}
