import { expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildThemeCss, DEFAULT_THEME, defineTheme, STYLE_CONTROLS, toFigmaVariables } from '@prismora/elements/theme';
import { buildFigma } from './build';
import { figmaLibrary, type FigmaMode } from './library';

const theme = defineTheme({
  seed: '#2b6ad3',
  themes: {
    night: { scheme: 'dark', surface: 'neumorphic', dark: { pins: { 'accent-9': '#0055ff' } } },
    paper: { scheme: 'light', border: { width: 3 } },
  },
});

function token(mode: FigmaMode, path: string) {
  const [group, key] = path.split('/');
  const value = group && key && mode[group]?.[key];
  if (!value) throw new Error(`Missing variable ${path}`);
  return value;
}

function resolve(mode: FigmaMode, path: string) {
  const seen = new Set<string>();
  let current = token(mode, path);
  while (typeof current.$value === 'string' && current.$value.startsWith('{')) {
    const target = current.$value.slice(1, -1).split('.').join('/');
    if (seen.has(target)) throw new Error(`Cyclic alias ${target}`);
    seen.add(target);
    const next = token(mode, target);
    if (next.$type !== current.$type) throw new Error(`Incompatible alias ${path} → ${target}`);
    current = next;
  }
  return current.$value;
}

test('Figma modes share one DTCG schema, with resolvable aliases and real CSS names', () => {
  const modes = figmaLibrary(theme);
  const names = new Set([...(buildThemeCss(theme).match(/--pm-[a-z0-9-]+/g) ?? []), ...STYLE_CONTROLS.map((c) => c.token)]);
  expect([...modes.keys()]).toEqual([
    'default-light.tokens.json', 'default-dark.tokens.json', 'night-dark.tokens.json', 'paper-light.tokens.json',
  ]);
  const shapes = new Set<string>();
  for (const mode of modes.values()) {
    const entries: string[] = [];
    for (const [group, tokens] of Object.entries(mode)) {
      for (const [key, t] of Object.entries(tokens)) {
        const path = `${group}/${key}`;
        entries.push(`${path}:${t.$type}`);
        expect(path).toMatch(/^[\w-]+\/[\w-]+$/);
        expect(names.has(t.$description.split(' ')[0] ?? ''), t.$description).toBe(true);
        const value = resolve(mode, path);
        if (typeof value === 'object' && 'components' in value) {
          expect(value.colorSpace).toBe('srgb');
          expect(value.components.length).toBe(3);
          expect([...value.components, value.alpha].every((x) => x >= 0 && x <= 1)).toBe(true);
          expect(value.hex).toMatch(/^#[0-9a-f]{6}$/);
        } else if (typeof value === 'object') {
          expect(value.unit).toBe(t.$type === 'duration' ? 's' : 'px');
          expect(Number.isFinite(value.value)).toBe(true);
        } else if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
        else expect(value.length).toBeGreaterThan(0);
      }
    }
    shapes.add(entries.join('\n'));
  }
  expect(shapes.size).toBe(1);
});

test('every resolved color matches the shipped Figma export, including alpha and pinned roles', () => {
  const modes = figmaLibrary(theme);
  const { variables } = toFigmaVariables(theme);
  for (const v of variables) {
    for (const [name, expected] of Object.entries(v.valuesByMode)) {
      const mode = modes.get(`${name.split('/').join('-')}.tokens.json`);
      if (!mode) continue; // Fixed-scheme themes export only the active mode.
      const value = resolve(mode, v.name);
      if (!expected || typeof value !== 'object' || !('components' in value)) throw new Error(v.name);
      const byte = (n: number) => Math.round(255 * n);
      expect(value.components.map(byte)).toEqual([expected.r, expected.g, expected.b].map(byte));
      expect(value.alpha).toBe(expected.a);
    }
  }
  const light = modes.get('default-light.tokens.json');
  const night = modes.get('night-dark.tokens.json');
  if (!light || !night) throw new Error('Missing mode');
  expect(token(light, 'semantic/bg-canvas').$value).toBe('{neutral.2}');
  expect(token(night, 'semantic/bg-canvas').$value).toBe('{neutral.1}');
  expect(resolve(night, 'controls/light-angle')).toBe(315);
});

test('custom controls use the framework scales, px lengths, single font families and seconds', () => {
  const modes = figmaLibrary({
    ...DEFAULT_THEME, space: { scale: 1.25, density: 0.8 }, radius: { base: 10, chip: 0.6 }, motion: 0.5,
    typography: { base: 1.1, sans: '"Example Sans", sans-serif' },
  }, 20);
  const light = modes.get('default-light.tokens.json');
  if (!light) throw new Error('Missing mode');
  function px(path: string, value: number) {
    expect(resolve(light ?? {}, path)).toEqual({ value, unit: 'px' });
  }
  px('space/4', 25);
  px('space/px', 1);
  px('radius/chip', 6);
  px('radius/lg', 15);
  px('control-height/md', 40);
  px('font-size/md', 22);
  px('icon/sm', 20);
  expect(resolve(light, 'font/body')).toBe('Example Sans');
  expect(resolve(light, 'duration/normal')).toEqual({ value: 0.1, unit: 's' });
});

test('offline rebuilds are byte-identical, remove stale generated modes and preserve local work', () => {
  const dir = mkdtempSync(join(tmpdir(), 'prismora-figma-'));
  const file = join(dir, 'theme.json');
  const args = ['--theme', file, '--out', dir];
  try {
    writeFileSync(file, JSON.stringify(theme));
    const paths = buildFigma(args);
    const read = (path: string) => readFileSync(path, 'utf8');
    const initial = paths.map(read);
    expect(buildFigma(args).map(read)).toEqual(initial);
    expect(initial).toEqual([...figmaLibrary(theme).values()].map((value) => JSON.stringify(value, null, 2) + '\n'));
    writeFileSync(file, JSON.stringify(DEFAULT_THEME));
    expect(buildFigma(args)).toHaveLength(2);
    expect(existsSync(join(dir, 'night-dark.tokens.json'))).toBe(false);
    const edited = join(dir, 'default-light.tokens.json');
    writeFileSync(edited, 'manually edited');
    expect(() => buildFigma(args)).toThrow('edited');
    expect(read(edited)).toBe('manually edited');
    writeFileSync(file, '{}');
    expect(() => buildFigma(args)).toThrow('seed');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('ambiguous mode names, paths and invalid dimensions fail before writing', () => {
  for (const name of ['default', 'DEFAULT', 'a/b', '..', 'a\\b', '']) {
    expect(() => figmaLibrary({ ...DEFAULT_THEME, themes: { [name]: {} } })).toThrow('theme name');
  }
  for (const n of [0, -1, Infinity, NaN]) expect(() => figmaLibrary(DEFAULT_THEME, n)).toThrow('Root size');
});
