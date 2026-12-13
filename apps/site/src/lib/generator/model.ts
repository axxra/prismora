import { HARMONIES as ALL_HARMONIES, ROLES, STATUS_SEEDS, parseColor, toHex, type Harmony, type Oklch, type StatusRole } from '@prismora/elements/color';
import { COMPONENTS } from '@prismora/elements/manifest';
import { DEFAULT_THEME, SURFACES, auditTheme, buildThemeCss, tuningOptions, type ThemeConfig } from '@prismora/elements/theme';

// Every option list comes from the package that owns it; only the order shown is chosen here.
/** The harmonies with a second hue first, one colour last. */
export const HARMONIES: Harmony[] = [...ALL_HARMONIES.filter((h) => h !== 'mono'), 'mono'];
export { SURFACES };
/** A theme's corners in a few words: the base radius, and "round controls" where the controls are pills. */
export function radiusLabel(radius: ThemeConfig['radius']): string {
  const r = tuningOptions({ radius }).radius;
  return `${r?.base ?? 8} px corners${(r?.control ?? 1) >= 4 ? ', round controls' : ''}`;
}
export const STATUS = Object.keys(STATUS_SEEDS) as StatusRole[];
export const PIN_ROLES = ROLES;

/** System font stacks (no web-font downloads; works offline). */
export const FONT_STACKS: { id: string; label: string; stack: string }[] = [
  { id: 'system', label: 'System UI', stack: 'system-ui, sans-serif' },
  { id: 'neo-grotesque', label: 'Neo-grotesque', stack: "Inter, Roboto, 'Helvetica Neue', 'Arial Nova', 'Nimbus Sans', Arial, sans-serif" },
  { id: 'geometric', label: 'Geometric', stack: "Avenir, Montserrat, Corbel, 'URW Gothic', source-sans-pro, sans-serif" },
  { id: 'humanist', label: 'Humanist', stack: "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', source-sans-pro, sans-serif" },
  { id: 'rounded', label: 'Rounded', stack: "ui-rounded, 'Hiragino Maru Gothic ProN', Quicksand, Comfortaa, Manjari, 'Arial Rounded MT', Calibri, source-sans-pro, sans-serif" },
  { id: 'transitional', label: 'Transitional serif', stack: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif" },
  { id: 'old-style', label: 'Old-style serif', stack: "'Iowan Old Style', 'Palatino Linotype', 'URW Palladio L', P052, serif" },
  { id: 'industrial', label: 'Industrial', stack: "Bahnschrift, 'DIN Alternate', 'Franklin Gothic Medium', 'Nimbus Sans Narrow', sans-serif-condensed, sans-serif" },
];

/** Component defaults exposed in the generator: component → prop. The allowed values are the element's own, from the manifest. */
export const COMPONENT_DEFAULTS: { component: string; prop: string; values: readonly string[] }[] = ([
  ['button', 'variant'], ['button', 'radius'], ['badge', 'variant'], ['card', 'surface'], ['card', 'elevation'], ['input', 'surface'], ['tabs', 'variant'], ['dialog', 'surface'],
] as const).map(([component, prop]) => ({
  component, prop, values: COMPONENTS.find((c) => c.tag === `pm-${component}`)?.attributes.find((a) => a.name === prop)?.values ?? [],
}));

/** The system's default theme, with the two palette options the generator shows a value for. */
export const DEFAULT_CONFIG: ThemeConfig = { ...DEFAULT_THEME, name: 'my-theme', neutralChroma: 0.012, contrast: 'normal', typography: { ...DEFAULT_THEME.typography } };

export const PRESETS: { name: string; config: ThemeConfig }[] = [
  { name: 'Prismora', config: DEFAULT_CONFIG },
  { name: 'Ocean glass', config: { ...DEFAULT_CONFIG, name: 'ocean-glass', seed: '#0ea5e9', secondary: '#6366f1', surface: 'glass', radius: { base: 12 } } },
  { name: 'Sunset', config: { ...DEFAULT_CONFIG, name: 'sunset', seed: '#f97316', secondary: '#e11d48', surface: 'gradient', radius: { base: 8, control: 10 } } },
  { name: 'Forest', config: { ...DEFAULT_CONFIG, name: 'forest', seed: '#15803d', harmony: 'analogous', neutralChroma: 0.008, radius: { base: 4 }, typography: { scale: 1.2, sans: FONT_STACKS[3]!.stack } } },
  { name: 'Sand neu', config: { ...DEFAULT_CONFIG, name: 'sand', seed: '#b45309', neutralChroma: 0.025, surface: 'neumorphic', radius: { base: 12 } } },
  { name: 'Mono ink', config: { ...DEFAULT_CONFIG, name: 'mono-ink', seed: '#27272a', harmony: 'mono', neutralChroma: 0, surface: 'outline', radius: { base: 0 }, typography: { scale: 1.25, sans: FONT_STACKS[1]!.stack } } },
  { name: 'Rose editorial', config: { ...DEFAULT_CONFIG, name: 'rose', seed: '#e11d48', harmony: 'split', typography: { scale: 1.333, sans: FONT_STACKS[5]!.stack } } },
  { name: 'Midnight', config: { ...DEFAULT_CONFIG, name: 'midnight', seed: '#8b5cf6', secondary: '#22d3ee', neutralChroma: 0.03, surface: 'glass', themes: { midnight: { scheme: 'dark', seed: '#a78bfa', secondary: '#22d3ee', neutralChroma: 0.035 } } } },
];

export const toHexSafe = (c: string | Oklch | undefined, fallback = '#000000') => {
  if (!c) return fallback;
  try { return toHex(typeof c === 'string' ? parseColor(c) : c); } catch { return fallback; }
};

export interface Locks { seed: boolean; secondary: boolean; style: boolean; type: boolean }

/** A theme kept under a name (Save). */
export interface SavedTheme { name: string; config: ThemeConfig }
/** A theme a change replaced, and when (History). */
export interface PastTheme { at: number; config: ThemeConfig }

/** A plain object (not null, not an array). */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A theme config as the generator stores it: an object of options (each is optional). */
export const isThemeConfig = (v: unknown): v is ThemeConfig => isRecord(v);
export const isSavedTheme = (v: unknown): v is SavedTheme => isRecord(v) && typeof v.name === 'string' && isThemeConfig(v.config);
export const isPastTheme = (v: unknown): v is PastTheme => isRecord(v) && typeof v.at === 'number' && isThemeConfig(v.config);

/** What localStorage holds under `key`, parsed: undefined when there is nothing, it is not JSON or storage is blocked. */
export function storedJson(key: string): unknown {
  try {
    const text = localStorage.getItem(key);
    return text === null ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

const pick = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]!;

/** Random but tasteful theme; locked groups keep their current values. */
export function randomize(cfg: ThemeConfig, locks: Locks): ThemeConfig {
  const next: ThemeConfig = structuredClone(cfg);
  if (!locks.seed) {
    const h = Math.round(Math.random() * 360);
    const c = 0.11 + Math.random() * 0.12;
    const l = 0.52 + Math.random() * 0.16;
    next.seed = toHex({ l, c, h });
    next.harmony = pick(HARMONIES.filter((h) => h !== 'mono'));
    next.neutralChroma = Math.round(Math.random() * 25) / 1000;
  }
  if (!locks.secondary) delete next.secondary;
  // A part that is randomized always changes: picking what it already has would leave the theme as it was (and put a
  // copy of it in the history).
  if (!locks.style) {
    // Any corners: a base radius from square to very round, controls now and then fully round.
    do { next.surface = pick(SURFACES); next.radius = { base: Math.round(Math.random() * 20), ...(Math.random() < 0.2 && { control: 10 }) }; }
    while (next.surface === cfg.surface && JSON.stringify(next.radius) === JSON.stringify(cfg.radius));
  }
  if (!locks.type) {
    do next.typography = { scale: pick([1.125, 1.2, 1.25, 1.333]), sans: pick(FONT_STACKS).stack };
    while (next.typography.scale === cfg.typography?.scale && next.typography.sans === cfg.typography?.sans);
  }
  return next;
}

/** Strip undefined/empty values so exports and share links stay minimal. */
export function clean(cfg: ThemeConfig): ThemeConfig {
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const o: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const w = walk(x);
        if (w === undefined || w === '' || (w && typeof w === 'object' && !Array.isArray(w) && !Object.keys(w).length)) continue;
        o[k] = w;
      }
      return o;
    }
    return v;
  };
  return walk(cfg) as ThemeConfig;
}

/** Theme CSS scoped to the preview container (named themes too), so the site chrome is unaffected. */
export function previewCss(cfg: ThemeConfig, scope = '.gen-scope'): string {
  const css = buildThemeCss(cfg, { includeSurfaces: false, selector: scope });
  return css
    .replace(/^(\s*)\[data-theme="([^"]+)"\] \{/gm, `$1${scope}[data-theme="$2"], ${scope} [data-theme="$2"] {`)
    .replace(/^(\s*):root, \[data-theme\] \{/gm, `$1${scope}, ${scope} [data-theme] {`)
    .replace(/^\s*\[data-mode="(light|dark)"\] \{ color-scheme: \w+; \}$/gm, '');
}

export interface AuditSummary {
  total: number;
  failed: { theme: string; mode: string; fg: string; bg: string; ratio: number; required: number; apca: number; kind: string }[];
  groups: ReturnType<typeof auditTheme>;
}

export function audit(cfg: ThemeConfig): AuditSummary {
  const groups = auditTheme(cfg);
  const failed = groups.flatMap((g) => g.checks.filter((c) => !c.pass).map((c) => ({ theme: g.theme, mode: g.mode, ...c })));
  return { total: groups.reduce((n, g) => n + g.checks.length, 0), failed, groups };
}

/**
 * Try fixes in order until the audit passes:
 * 1. drop pins on roles that fail, 2. drop all pins, 3. raise contrast to "more".
 */
export function autoFix(cfg: ThemeConfig): { config: ThemeConfig; applied: string[] } {
  const applied: string[] = [];
  let next = structuredClone(cfg);
  const failing = () => audit(next).failed;
  let f = failing();
  if (!f.length) return { config: next, applied };
  const roles = new Set(f.flatMap((x) => [x.fg.split('-')[0], x.bg.split('-')[0]]));
  const stripPins = (o: { pins?: Record<string, unknown> } | undefined, all: boolean) => {
    if (!o?.pins) return;
    for (const k of Object.keys(o.pins)) if (all || roles.has(k.split('-')[0]!)) { delete o.pins[k]; applied.push(`removed pin ${k}`); }
  };
  const scopes = () => [next, next.light, next.dark, ...Object.values(next.themes ?? {}), ...Object.values(next.themes ?? {}).flatMap((t) => [t.light, t.dark])];
  for (const s of scopes()) stripPins(s, false);
  f = failing();
  if (f.length) { for (const s of scopes()) stripPins(s, true); f = failing(); }
  if (f.length && next.contrast !== 'more') { next = { ...next, contrast: 'more' }; applied.push('contrast → more'); }
  return { config: next, applied };
}

export function aiPrompt(cfg: ThemeConfig, url: string): string {
  return `Apply this Prismora theme to the project.

1. Install: \`bun add @prismora/elements\` (or npm/pnpm).
2. Generate the theme CSS: \`npx @prismora/cli theme import "${url}" -o src/prismora.theme.css\`
   (or save the config below as prismora.theme.ts and run \`npx @prismora/cli theme build prismora.theme.ts -o src/prismora.theme.css\`).
3. Import order in the app entry: '@prismora/elements/css' first, then './prismora.theme.css'.
4. Add the no-flash script from @prismora/elements/theme (\`noFlashScript\`) inline in <head>.
5. Build UI only with Prismora components and --pm-* tokens; do not hard-code colours. See https://www.prismora.design/llms.txt.

prismora.theme.ts:
\`\`\`ts
import { defineTheme } from '@prismora/elements/theme';
export default defineTheme(${JSON.stringify(clean(cfg), null, 2)});
\`\`\``;
}

/* ---------- tiny store-only ZIP writer (no deps) ---------- */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b: Uint8Array) { let c = 0xffffffff; for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function zip(files: { name: string; content: string }[]): Blob {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.content);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true); local.setUint16(4, 20, true); local.setUint16(6, 0x0800, true);
    local.setUint32(14, crc, true); local.setUint32(18, data.length, true); local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    chunks.push(new Uint8Array(local.buffer), name, data);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, data.length, true); cen.setUint32(24, data.length, true);
    cen.setUint16(28, name.length, true); cen.setUint32(42, offset, true);
    central.push(new Uint8Array(cen.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, size, true); end.setUint32(16, offset, true);
  return new Blob([...chunks, ...central, new Uint8Array(end.buffer)] as BlobPart[], { type: 'application/zip' });
}

export function download(name: string, data: Blob | string, type = 'text/plain') {
  const blob = typeof data === 'string' ? new Blob([data], { type }) : data;
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
  // URL revoked before then fails the download with an InvalidStateError.
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
