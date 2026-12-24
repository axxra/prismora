/**
 * A theme as Figma variables: one design tokens file per mode, which is what "Import mode" in Figma reads.
 */
import { ROLES, toHex, toSrgb, type Oklch, type Palette } from '../color/index';
import { durations } from '../motion/index';
import {
  FONT_PAIRINGS, HEADING_STEPS, ICON_STEPS, RADIUS_ROLES, TYPE_STEPS, blur, controlSteps,
  fontFamily, fontStack, fontWeight, radiusSteps, space, width, zIndex, type FontPairing,
} from '../tokens/index';
import { resolveThemes, tuningOptions } from './build';
import { DEFAULT_THEME, type NamedTheme, type ThemeConfig, type Typography } from './config';
import { STYLE_CONTROLS, controlDefault, controlValue, type ParamId } from './controls';
import { parseThemeConfig } from './validate';

// Figma's native mode importer accepts a subset of DTCG. All modes of one collection
// must agree on names and types. Each file is self-contained, including aliases.
type Alias = `{${string}}`;
type Token = { $description: string } & (
  | { $type: 'color'; $value: Alias | { colorSpace: 'srgb'; components: number[]; alpha: number; hex: string } }
  | { $type: 'number'; $value: number }
  | { $type: 'fontFamily'; $value: string }
  | { $type: 'dimension'; $value: Alias | { value: number; unit: 'px' } }
  | { $type: 'duration'; $value: { value: number; unit: 's' } }
);
/** One mode of the collection: the variables by group and name. */
export type FigmaMode = Record<string, Record<string, Token>>;

function rounded(n: number): number {
  if (!Number.isFinite(n)) throw new Error('A theme value is not finite');
  return Number(n.toFixed(6));
}

function color(value: Oklch, name: string, alias?: Alias): Token {
  if (alias) return { $type: 'color', $value: alias, $description: name };
  const alpha = value.alpha ?? 1;
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) throw new Error(`Invalid opacity for ${name}`);
  return {
    $type: 'color', $description: name,
    $value: { colorSpace: 'srgb', components: toSrgb(value).map(rounded), alpha, hex: toHex({ ...value, alpha: 1 }) },
  };
}

function colors(palette: Palette): FigmaMode {
  const mode: FigmaMode = {};
  const references = new Map<Oklch, Alias>();
  for (const role of ROLES) {
    const group: Record<string, Token> = {};
    palette.scales[role].forEach((value, i) => {
      group[String(i + 1)] = color(value, `--pm-${role}-${i + 1}`);
      references.set(value, `{${role}.${i + 1}}`);
    });
    mode[role] = group;
  }
  // The palette shares objects for semantic references. Two unrelated colors can have
  // identical hex values, so comparing their rendered colors would create false aliases.
  const semantic: Record<string, Token> = {};
  for (const [key, value] of Object.entries(palette.semantic)) {
    semantic[key] = color(value, `--pm-color-${key}`, references.get(value));
    if (!references.has(value)) references.set(value, `{semantic.${key}}`);
  }
  mode['semantic'] = semantic;
  return mode;
}

function dimension(name: string, value: number | Alias): Token {
  return { $description: name, $type: 'dimension', $value: typeof value === 'number' ? { value: rounded(value), unit: 'px' } : value };
}

function pixels(value: string, root: number): number {
  if (value === '0') return 0;
  if (value.endsWith('rem')) return Number.parseFloat(value) * root;
  if (value.endsWith('px')) return Number.parseFloat(value);
  throw new Error(`Unsupported static length ${value}`);
}

function property(group: unknown, name: string): unknown {
  return group && typeof group === 'object' && Object.hasOwn(group, name) ? Reflect.get(group, name) : undefined;
}

const firstFamily = (stack = '') => {
  const match = /^\s*(?:'([^']+)'|"([^"]+)"|([^,()]+)(?=,|$))/.exec(stack);
  return (match?.[1] ?? match?.[2] ?? match?.[3])?.trim();
};

const withPairing = (t: Typography): Typography & { pairing?: FontPairing | undefined } => ({ ...t, pairing: t.font && FONT_PAIRINGS[t.font] });
/** The fonts of a theme: those it names itself or with its pairing, else those of the page around it. */
function fonts(own: Typography, page: Typography): Record<string, Token> {
  const group: Record<string, Token> = {};
  const from = [own, page].map(withPairing);
  for (const role of ['sans', 'display', 'serif', 'mono'] as const) {
    const [stack = fontFamily[role]] = from.flatMap((t) => t[role] ?? (t.pairing ? fontStack(t.pairing.families[role], role) : []));
    // Figma accepts one family per token. CSS fallback stacks cannot be imported, nor can `var(--font)`.
    const first = [stack, fontFamily[role]].map(firstFamily).find(Boolean) ?? 'system-ui';
    group[role] = { $description: `--pm-font-${role}`, $type: 'fontFamily', $value: first };
  }
  const [body = 'sans'] = from.flatMap((t) => t.body ?? (t.pairing ? t.pairing.body ?? 'sans' : []));
  group['body'] = { $description: '--pm-font-body', $type: 'fontFamily', $value: `{font.${body}}` };
  return group;
}

function dimensions(config: ThemeConfig, name: string, root: number): FigmaMode {
  const named: NamedTheme = (name === 'default' ? undefined : config.themes?.[name]) ?? {};
  const [own, page] = [named, config].map((c) => ({ ...c, ...tuningOptions(c) }));
  const controls: Record<string, Token> = {};
  const settings = new Map<ParamId, number>();
  for (const c of STYLE_CONTROLS) {
    const raw = property(property(own, c.group), c.key) ?? property(property(page, c.group), c.key);
    const css = controlValue(c, raw);
    const n = css === undefined ? controlDefault(c, named.surface ?? config.surface) : Number.parseFloat(css);
    settings.set(c.id, n);
    controls[c.token.slice('--pm-'.length)] = c.unit === 'px' || c.unit === 'rem'
      ? dimension(c.token, c.unit === 'px' ? n : root * n)
      : { $type: 'number', $value: rounded(n), $description: c.unit ? `${c.token} (${c.unit})` : c.token };
  }
  const at = (id: ParamId): number => {
    const value = settings.get(id);
    if (value === undefined) throw new Error(`Missing style control ${id}`);
    return value;
  };
  const group = (prefix: string, values: Record<string, number | string>, size: (value: number, key: string) => number | Alias) =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [
      key, dimension(`--pm-${prefix}-${key}`, size(typeof value === 'number' ? value : pixels(value, root), key)),
    ]));
  const numbers = (prefix: string, values: Record<string, number | string>): Record<string, Token> =>
    Object.fromEntries(Object.entries(values).map(([key, value]) => [
      key, { $type: 'number', $description: `--pm-${prefix}-${key}`, $value: rounded(Number(value)) },
    ]));
  const radius = group('radius', radiusSteps, (n) => n * at('radius.base'));
  for (const key of Object.keys(RADIUS_ROLES)) {
    const ratio = key === 'surface' ? at('radius.surface') : key === 'control' ? at('radius.control') : at('radius.chip');
    radius[key] = dimension(`--pm-radius-${key}`, at('radius.base') * ratio);
  }
  // A Figma variable is a scalar, so use the upper endpoint of the responsive type scale.
  const size = (step: number) => root * at('typography.base') * at('typography.scale') ** step;
  const text = group('font-size', TYPE_STEPS, size);
  for (const [key, step] of Object.entries(HEADING_STEPS)) {
    const alias = Object.entries(TYPE_STEPS).find(([, n]) => n === step)?.[0];
    text[key] = dimension(`--pm-font-size-${key}`, alias ? `{font-size.${alias}}` : size(step));
  }
  const duration: Record<string, Token> = {};
  for (const [key, ms] of Object.entries(durations)) {
    duration[key] = {
      $description: `--pm-duration-${key}`, $type: 'duration',
      $value: { value: rounded(ms * at('motion.speed') / 1000), unit: 's' },
    };
  }
  return {
    controls, radius, duration, font: fonts(named.typography ?? {}, config.typography ?? {}), 'font-size': text,
    'font-weight': numbers('font-weight', { ...fontWeight, heading: at('typography.headingWeight') }),
    space: group('space', space, (n, key) => key === 'px' ? n : n * at('space.scale')),
    width: group('width', width, (n) => n),
    blur: group('blur', blur, (n) => n),
    icon: group('icon', ICON_STEPS, (n) => n * at('icon.size') * root),
    'control-height': group('control-height', controlSteps, (n) => n * at('space.control') * at('space.density') * root),
    z: numbers('z', zIndex),
  };
}

/**
 * The files of a theme for Figma, by name: one per mode (`default-light.tokens.json`), which **Import mode** reads.
 * Figma names a mode after its file, so a theme's name keeps its letters and digits, and two that agree get a number.
 * Lengths are pixels, with `rootPx` for one rem.
 */
export function figmaLibrary(config: ThemeConfig = DEFAULT_THEME, rootPx = 16): Map<string, FigmaMode> {
  if (!Number.isFinite(rootPx) || rootPx <= 0) throw new Error('Root size must be a positive number of pixels');
  const theme = parseThemeConfig({ ...DEFAULT_THEME, ...config });
  const modes = new Map<string, FigmaMode>();
  const files = new Set<string>();
  for (const { name, ...resolved } of resolveThemes(theme)) {
    const words = name.replace(/[^\p{L}\p{M}\p{N}_]+/gu, '-').replace(/^-+|-+$/g, '') || 'theme';
    let file = words;
    for (let n = 2; files.has(file.toLowerCase()); n++) file = `${words}-${n}`;
    files.add(file.toLowerCase());
    const shared = dimensions(theme, name, rootPx);
    for (const scheme of ['light', 'dark'] as const) {
      if (resolved.scheme !== 'both' && resolved.scheme !== scheme) continue;
      modes.set(`${file}-${scheme}.tokens.json`, { ...colors(resolved[scheme]), ...shared });
    }
  }
  return modes;
}
