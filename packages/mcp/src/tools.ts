/**
 * Pure tool implementations shared by the MCP server and the `prismora` CLI.
 * No I/O here: everything is derived from components.json, the catalog and @prismora/theme.
 */
import { COMPONENTS, type ApiComponent } from '@prismora/elements/manifest';
import { CATALOG, FRAMEWORKS, catalogEntry, pascalName, snippet, type Framework } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import {
  DEFAULT_THEME, auditTheme, buildThemeCss, decodeTheme, encodeTheme, themeParamFromUrl, type ThemeConfig,
} from '@prismora/theme';

export const SITE = 'https://prismora.design';

export type { ApiAttribute, ApiComponent } from '@prismora/elements/manifest';
export { COMPONENTS };

/** Accepts `pm-button`, `button`, `Button`, `ButtonGroup`, `button-group`. */
export function findComponent(name: string): ApiComponent | undefined {
  const n = name.trim().replace(/^<|>$/g, '');
  const kebab = n.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  const tag = kebab.startsWith('pm-') ? kebab : `pm-${kebab}`;
  return COMPONENTS.find((c) => c.tag === tag);
}

/* ------------------------------------------------------------------ */
export function listComponents() {
  return CATALOG.map((e) => {
    const c = COMPONENTS.find((x) => x.tag === e.tag)!;
    return {
      tag: e.tag,
      name: pascalName(e.tag),
      category: e.category,
      ...(e.childOf && { childOf: e.childOf }),
      summary: c.description.split('\n')[0],
      formAssociated: c.formAssociated,
    };
  });
}

/* ------------------------------------------------------------------ */
export function getComponent(name: string, framework: Framework = 'html') {
  const c = findComponent(name);
  if (!c) {
    const suggestions = COMPONENTS.filter((x) => x.tag.includes(name.toLowerCase().replace(/^pm-/, ''))).map((x) => x.tag);
    throw new Error(`Unknown component "${name}".${suggestions.length ? ` Did you mean ${suggestions.join(', ')}?` : ''} Use list_components.`);
  }
  const entry = catalogEntry(c.tag);
  const parent = entry?.childOf ? catalogEntry(entry.childOf) : undefined;
  const demo = parent?.demo ?? entry?.demo;
  return {
    ...c,
    attributes: c.attributes.filter((a) => !a.context),
    contextAttributes: c.attributes.filter((a) => a.context).map((a) => a.name),
    category: entry?.category,
    ...(entry?.childOf && { childOf: entry.childOf }),
    children: CATALOG.filter((e) => e.childOf === c.tag).map((e) => e.tag),
    docs: `${SITE}/components/${(entry?.childOf ?? c.tag).slice(3)}`,
    framework,
    example: demo ? snippet(demo, framework) : undefined,
    events: c.events.map((e) => ({ ...e, prop: framework === 'react' || framework === 'svelte' ? `on${e.name.split('-').map((p) => p[0]!.toUpperCase() + p.slice(1)).join('')}` : framework === 'solid' ? `on:${e.name}` : framework === 'vue' ? `@${e.name}` : e.name })),
  };
}

/* ------------------------------------------------------------------ */
export interface TokenInfo { name: string; value: string; category: string }

const CATEGORY_RULES: [RegExp, string][] = [
  [/^--pm-color-/, 'semantic colour'],
  [/^--pm-(accent|secondary|neutral|success|warning|danger|info)-\d+$/, 'colour scale'],
  [/^--pm-tone-/, 'tone context'],
  [/^--pm-sf-/, 'surface'],
  [/^--pm-space-/, 'space'],
  [/^--pm-radius-/, 'radius'],
  [/^--pm-font-size-/, 'type size'],
  [/^--pm-font-/, 'font'],
  [/^--pm-line-height-/, 'line height'],
  [/^--pm-elevation-|^--pm-shadow-/, 'elevation'],
  [/^--pm-(duration|ease)-/, 'motion'],
  [/^--pm-z-/, 'z-index'],
  [/^--pm-control-height-/, 'control size'],
  [/^--pm-default-/, 'component default'],
];

let tokenCache: TokenInfo[] | undefined;
export function tokenIndex(): TokenInfo[] {
  if (tokenCache) return tokenCache;
  const css = buildThemeCss(DEFAULT_THEME, { layer: false });
  const seen = new Map<string, TokenInfo>();
  for (const m of css.matchAll(/(--pm-[\w-]+):\s*([^;]+);/g)) {
    const name = m[1]!;
    if (seen.has(name)) continue;
    const category = CATEGORY_RULES.find(([re]) => re.test(name))?.[1] ?? 'other';
    seen.set(name, { name, value: m[2]!.trim().replace(/\s+/g, ' ').slice(0, 160), category });
  }
  for (const k of ['solid', 'solid-hover', 'on-solid', 'soft', 'soft-hover', 'soft-active', 'border', 'border-strong', 'text', 'text-strong']) {
    seen.set(`--pm-tone-${k}`, { name: `--pm-tone-${k}`, value: `var(--pm-color-<tone>-${k})`, category: 'tone context' });
  }
  tokenCache = [...seen.values()];
  return tokenCache;
}

const SYNONYMS: Record<string, string[]> = {
  background: ['bg'], text: ['fg', 'text'], foreground: ['fg'], primary: ['accent'], brand: ['accent'], error: ['danger'],
  gap: ['space'], spacing: ['space'], padding: ['space'], margin: ['space'], corner: ['radius'], rounded: ['radius'],
  shadow: ['elevation', 'shadow'], animation: ['duration', 'ease'], transition: ['duration', 'ease'], font: ['font'],
  outline: ['border', 'ring'], focus: ['ring'], hover: ['hover'], muted: ['muted'], card: ['surface', 'sf'],
};

export function searchTokens(query: string, limit = 25) {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const terms = words.flatMap((w) => [w, ...(SYNONYMS[w] ?? [])]);
  const scored = tokenIndex().map((t) => {
    const hay = `${t.name} ${t.category}`.toLowerCase();
    let score = 0;
    for (const term of terms) if (hay.includes(term)) score += t.name.includes(term) ? 2 : 1;
    if (words.every((w) => hay.includes(w))) score += 3;
    return { t, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score || a.t.name.length - b.t.name.length).slice(0, limit).map((s) => s.t);
}

/* ------------------------------------------------------------------ */
export function auditSummary(config: ThemeConfig) {
  const groups = auditTheme(config);
  const failures = groups.flatMap((g) => g.checks.filter((c) => !c.pass).map((c) => ({ theme: g.theme, mode: g.mode, fg: c.fg, bg: c.bg, ratio: +c.ratio.toFixed(2), required: c.required })));
  return { checks: groups.reduce((n, g) => n + g.checks.length, 0), failures };
}

export async function generateTheme(config: Partial<ThemeConfig> & { seed: string }) {
  const full: ThemeConfig = { ...DEFAULT_THEME, ...config };
  const code = await encodeTheme(full);
  return {
    config: full,
    css: buildThemeCss(full),
    audit: auditSummary(full),
    shareUrl: `${SITE}/generator#t=${code}`,
  };
}

export async function importThemeUrl(urlOrCode: string) {
  const code = /^https?:/.test(urlOrCode) ? themeParamFromUrl(urlOrCode) : urlOrCode.replace(/^#?t=/, '');
  if (!code) throw new Error('No theme found in that URL (expected …/generator#t=1.xxxxx).');
  const config = await decodeTheme(code);
  return { config, css: buildThemeCss(config), audit: auditSummary(config) };
}

/* ------------------------------------------------------------------ */
export interface Issue { level: 'error' | 'warning'; line: number; message: string; tag?: string }

const GLOBAL_ATTRS = new Set([
  'id', 'class', 'style', 'slot', 'hidden', 'title', 'lang', 'dir', 'tabindex', 'role', 'part', 'exportparts', 'inert', 'autofocus',
  'popover', 'popovertarget', 'popovertargetaction', 'commandfor', 'command', 'interestfor', 'is', 'translate', 'draggable', 'key', 'ref',
]);
const LABELLED = new Set(['pm-input', 'pm-textarea', 'pm-select', 'pm-slider', 'pm-radio-group']);
const TEXT_LABELLED = new Set(['pm-checkbox', 'pm-switch']);
const HARD_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/i;

/** Static checks for agent-generated markup (HTML or JSX-ish): unknown tags, bad enum values, missing labels, hard-coded colours. */
export function validateMarkup(markup: string) {
  const issues: Issue[] = [];
  const lineAt = (i: number) => markup.slice(0, i).split('\n').length;
  const ids = new Set([...markup.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]!));
  const tagRe = /<([A-Za-z][\w.-]*)((?:\s+[^\s=>/]+(?:=(?:"[^"]*"|'[^']*'|\{\{[^}]*\}\}|\{[^}]*\}|[^\s>]+))?)*)\s*(\/?)>/g;

  for (const m of markup.matchAll(tagRe)) {
    const raw = m[1]!;
    const line = lineAt(m.index!);
    const attrs = new Map<string, string | true>();
    for (const a of (m[2] ?? '').matchAll(/([^\s=>/]+)(?:=(?:"([^"]*)"|'([^']*)'|(\{\{[^}]*\}\}|\{[^}]*\})|([^\s>]+)))?/g)) {
      attrs.set(a[1]!, a[2] ?? a[3] ?? a[4] ?? a[5] ?? true);
    }
    // Map JSX wrapper names (Button) to tags (pm-button).
    const isWrapper = /^[A-Z]/.test(raw) && findComponent(raw);
    const tag = isWrapper ? findComponent(raw)!.tag : raw.toLowerCase();
    const style = attrs.get('style');
    if (typeof style === 'string' && HARD_COLOUR.test(style)) {
      issues.push({ level: 'warning', line, tag, message: `Hard-coded colour in style on <${raw}>. Use --pm-* tokens (search_tokens) so themes and dark mode work.` });
    }
    if (tag === 'img' && !attrs.has('alt')) issues.push({ level: 'error', line, tag, message: '<img> needs alt text (alt="" if decorative).' });
    for (const ref of ['popovertarget', 'commandfor', 'for']) {
      const v = attrs.get(ref);
      if (typeof v === 'string' && !v.startsWith('{') && (tag.startsWith('pm-') || ref !== 'for') && !ids.has(v)) {
        issues.push({ level: 'warning', line, tag, message: `${ref}="${v}" on <${raw}> refers to an id not found in this markup.` });
      }
    }
    if (!tag.startsWith('pm-')) continue;

    const c = COMPONENTS.find((x) => x.tag === tag);
    if (!c) {
      const near = COMPONENTS.filter((x) => x.tag.split('-')[1]?.[0] === tag.split('-')[1]?.[0]).map((x) => x.tag).slice(0, 4);
      issues.push({ level: 'error', line, tag, message: `Unknown element <${tag}>.${near.length ? ` Did you mean ${near.join(', ')}?` : ''}` });
      continue;
    }
    for (const [name, value] of attrs) {
      const lower = name.toLowerCase();
      if (GLOBAL_ATTRS.has(lower) || lower.startsWith('aria-') || lower.startsWith('data-') || /^on[:\w-]/i.test(name) || /^(on|prop|attr|bind|use|class|style):/.test(name) || /^[@:#]/.test(name) || name === 'className' || name === 'v-model' || name.startsWith('v-')) continue;
      const kebab = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
      const a = c.attributes.find((x) => x.name === lower || x.name === kebab || x.property === name);
      if (!a) {
        issues.push({ level: 'warning', line, tag, message: `<${tag}> has no attribute "${name}". Known: ${c.attributes.filter((x) => !x.context).map((x) => x.name).join(', ') || '(context attributes only)'}.` });
        continue;
      }
      if (typeof value !== 'string' || value.startsWith('{')) continue;
      if (a.type === 'enum' && a.values && !a.values.includes(value)) {
        issues.push({ level: 'error', line, tag, message: `${a.name}="${value}" is not valid on <${tag}>. Use one of: ${a.values.join(', ')}.` });
      }
      if (a.type === 'boolean' && value === 'false') {
        issues.push({ level: 'warning', line, tag, message: `${a.name}="false" still enables the boolean attribute in HTML. Remove the attribute instead.` });
      }
      if (a.type === 'json' && value.trimStart().startsWith('[')) {
        try { JSON.parse(value); } catch {
          issues.push({ level: 'error', line, tag, message: `${a.name} on <${tag}> is not valid JSON. Set the ${a.property} property from JS, or fix the JSON (double-quoted keys and strings).` });
        }
      }
      if (a.type === 'number' && value !== '' && Number.isNaN(Number(value))) {
        issues.push({ level: 'error', line, tag, message: `${a.name} on <${tag}> expects a number, got "${value}".` });
      }
    }
    const hasName = attrs.has('label') || attrs.has('aria-label') || attrs.has('aria-labelledby');
    if (LABELLED.has(tag) && !hasName) issues.push({ level: 'error', line, tag, message: `<${tag}> needs label="…" (use hide-label to hide it visually).` });
    if (TEXT_LABELLED.has(tag) && !hasName && !m[3]) {
      const close = markup.indexOf(`</${raw}>`, m.index!);
      const inner = close > 0 ? markup.slice(m.index! + m[0].length, close).replace(/<[^>]+>/g, '').trim() : '';
      if (!inner) issues.push({ level: 'error', line, tag, message: `<${tag}> needs a text label as its content or label="…".` });
    }
    if (tag === 'pm-button' && attrs.has('icon') && !hasName) issues.push({ level: 'error', line, tag, message: 'Icon-only <pm-button icon> needs label="…" for its accessible name.' });
    if (tag === 'pm-tooltip' && !attrs.has('for')) issues.push({ level: 'error', line, tag, message: '<pm-tooltip> needs for="trigger-id".' });
  }
  const errors = issues.filter((i) => i.level === 'error').length;
  return { valid: errors === 0, errors, warnings: issues.length - errors, issues };
}

/* ------------------------------------------------------------------ */
export function scaffoldPage(pattern: string, framework: Framework = 'html') {
  const p = PATTERNS.find((x) => x.id === pattern);
  if (!p) throw new Error(`Unknown pattern "${pattern}". Available: ${PATTERNS.map((x) => x.id).join(', ')}.`);
  const setup: Record<Framework, string> = {
    html: "Load once: <link rel=\"stylesheet\" href=\"…/@prismora/css/dist/prismora.css\"> and import '@prismora/elements/define'.",
    react: "Import '@prismora/css' once in your root (e.g. app/layout.tsx or main.tsx).",
    vue: "Import '@prismora/css' in main.ts and set compilerOptions.isCustomElement: (t) => t.startsWith('pm-').",
    svelte: "Import '@prismora/css' in +layout.svelte.",
    solid: "Import '@prismora/css' and call definePrismora() in index.tsx.",
  };
  return { id: p.id, title: p.title, description: p.description, framework, setup: setup[framework], code: snippet(p.html, framework) };
}

export const PATTERN_IDS = PATTERNS.map((p) => p.id);
export { FRAMEWORKS, type Framework };
