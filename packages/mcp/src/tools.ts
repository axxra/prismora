/**
 * Pure tool implementations shared by the MCP server and the `prismora` CLI.
 * No I/O here: everything is derived from components.json, the catalog and @prismora/elements/theme.
 */
import { COMPONENTS, type ApiComponent } from '@prismora/elements/manifest';
import { CATALOG, CHILDREN, FRAMEWORKS, catalogEntry, layoutSnippet, pascalName, snippet, type Framework } from '@prismora/elements/catalog';
import { PATTERNS, shellLayout } from '@prismora/elements/patterns';
import { PATTERN_SOURCES } from '@prismora/elements/patterns/sources';
import { UI_TYPES, type UiAction, checkUi, uiPrompt, uiTool } from '@prismora/elements/ai';
import { ROLES } from '@prismora/elements/color';
import { eventProp, kebabCase, pascalCase } from '@prismora/elements/utils/names';
import { isOneOf } from '@prismora/elements/utils/validate';
import { SITE_URL } from '@prismora/elements/version';
import {
  DEFAULT_THEME, STYLE_COLORS, STYLE_CONTROLS, TONE_KEYS, auditTheme, buildThemeCss, decodeTheme, encodeTheme, themeParamFromUrl, type ThemeConfig,
} from '@prismora/elements/theme';

export const SITE = SITE_URL;

export type { ApiAttribute, ApiComponent } from '@prismora/elements/manifest';
export { COMPONENTS };
const byTag = new Map(COMPONENTS.map((c) => [c.tag, c]));

/** Whether markup has text outside its tags (one linear pass, no regex). */
function hasText(markup: string): boolean {
  let inTag = false;
  for (const c of markup) {
    if (c === '<') inTag = true;
    else if (c === '>') inTag = false;
    else if (!inTag && c.trim()) return true;
  }
  return false;
}

/** Accepts `pm-button`, `button`, `Button`, `ButtonGroup`, `button-group`. */
export function findComponent(name: string): ApiComponent | undefined {
  const n = name.trim().replace(/^<|>$/g, '');
  const kebab = kebabCase(n);
  const tag = kebab.startsWith('pm-') ? kebab : `pm-${kebab}`;
  return byTag.get(tag);
}

/* ------------------------------------------------------------------ */
export function listComponents() {
  return CATALOG.map((e) => {
    const c = byTag.get(e.tag)!;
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
export function getComponent(name: string, framework: Framework | 'fyrqo' = 'html') {
  if (framework === 'fyrqo') {
    const item = getComponentCode(name, 'html');
    return { ...item, framework, example: item.example && fyrqoRoute(item.example), events: item.events.map((e) => ({ ...e, prop: 'on:' + e.name })) };
  }
  return getComponentCode(name, framework);
}

function getComponentCode(name: string, framework: Framework = 'html') {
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
    events: c.events.map((e) => ({ ...e, prop: framework === 'react' || framework === 'svelte' ? eventProp(e.name) : framework === 'solid' ? `on${e.name[0]!.toUpperCase()}${e.name.slice(1)}` : framework === 'angular' ? `(${e.name})` : framework === 'vue' ? `@${e.name}` : e.name })),
  };
}

/* ------------------------------------------------------------------ */
export interface TokenInfo { name: string; value: string; category: string }

const CATEGORY_RULES: [RegExp, string][] = [
  [/^--pm-color-/, 'semantic colour'],
  [new RegExp(`^--pm-(${ROLES.join('|')})-\\d+$`), 'colour scale'],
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
  for (const k of TONE_KEYS) {
    seen.set(`--pm-tone-${k}`, { name: `--pm-tone-${k}`, value: `var(--pm-color-<tone>-${k})`, category: 'tone context' });
  }
  // Style controls are never declared by the theme (the CSS says what applies when one is not set): listed from their own table.
  for (const c of STYLE_CONTROLS) seen.set(c.token, { name: c.token, value: `${c.default}${c.unit} when not set (${c.min} to ${c.max}). ${c.about}`, category: 'style control' });
  for (const c of STYLE_COLORS) seen.set(c.token, { name: c.token, value: `${c.default} when not set. ${c.about}`, category: 'style control' });
  tokenCache = [...seen.values()];
  return tokenCache;
}

const SYNONYMS = new Map(Object.entries({
  background: ['bg'], text: ['fg'], foreground: ['fg'], primary: ['accent'], brand: ['accent'], error: ['danger'],
  gap: ['space'], spacing: ['space'], padding: ['space'], margin: ['space'], corner: ['radius'], rounded: ['radius'],
  shadow: ['elevation'], animation: ['duration', 'ease'], transition: ['duration', 'ease'],
  outline: ['border', 'ring'], focus: ['ring'], card: ['surface', 'sf'],
}));

export function searchTokens(query: string, limit = 25) {
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const terms = new Set(words.flatMap((w) => [w, ...(SYNONYMS.get(w) ?? [])]));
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
export interface Issue { level: 'error' | 'warning'; line: number; message: string; tag?: string | undefined }

const GLOBAL_ATTRS = new Set([
  'id', 'class', 'style', 'slot', 'hidden', 'title', 'lang', 'dir', 'tabindex', 'role', 'part', 'exportparts', 'inert', 'autofocus',
  'popover', 'popovertarget', 'popovertargetaction', 'commandfor', 'command', 'interestfor', 'is', 'translate', 'draggable', 'key', 'ref',
]);
/** Named by their own text: `label` is needed only when there is none. A button is too; only an icon-only one needs `label`. */
const TEXT_LABELLED = new Set(['pm-checkbox', 'pm-switch']);
const NAMED_BY_CONTENT = new Set([...TEXT_LABELLED, 'pm-button']);
/** Every other form control needs `label`. Read from the manifest, so a new control is checked from the day it exists. */
const LABELLED = new Set(COMPONENTS.filter((c) => c.formAssociated && !NAMED_BY_CONTENT.has(c.tag) && c.attributes.some((a) => a.name === 'label')).map((c) => c.tag));
const HARD_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/i;

/**
 * Opening tags with their attributes. Values may be quoted, or {…} expressions with nested braces and strings
 * (JSX `columns={[{"key":"a"}]}`, Svelte `label={"{count} new"}`), which a regular expression cannot match.
 */
function* openTags(markup: string): Generator<{ raw: string; index: number; end: number; selfClosing: boolean; attrs: Map<string, string | true> }> {
  const n = markup.length;
  for (let i = markup.indexOf('<'); i !== -1; i = markup.indexOf('<', i + 1)) {
    if (markup.startsWith('<!--', i)) {
      const end = markup.indexOf('-->', i + 4);
      if (end < 0) break;
      i = end + 2;
      continue;
    }
    const name = /^<([A-Za-z][\w.-]*)/.exec(markup.slice(i, i + 200));
    if (!name) continue;
    const attrs = new Map<string, string | true>();
    let j = i + name[0].length;
    let ok = false;
    while (j < n) {
      while (j < n && /\s/.test(markup[j]!)) j++;
      if (markup[j] === '>' || markup.startsWith('/>', j)) { ok = true; break; }
      const an = /^[^\s=>/]+/.exec(markup.slice(j, j + 200));
      if (!an) break;
      j += an[0].length;
      if (markup[j] !== '=') { attrs.set(an[0], true); continue; }
      j++;
      const q = markup[j];
      if (q === '"' || q === "'") {
        const end = markup.indexOf(q, j + 1);
        if (end === -1) break;
        attrs.set(an[0], markup.slice(j + 1, end)); j = end + 1;
      } else if (q === '{') {
        let depth = 0; let k = j;
        for (; k < n; k++) {
          const ch = markup[k]!;
          if (ch === '"' || ch === "'" || ch === '`') { const e = markup.indexOf(ch, k + 1); if (e === -1) { k = n; break; } k = e; continue; }
          if (ch === '{') depth++;
          else if (ch === '}' && --depth === 0) break;
        }
        if (k >= n) break;
        attrs.set(an[0], markup.slice(j, k + 1)); j = k + 1;
      } else {
        const v = /^[^\s>]+/.exec(markup.slice(j, j + 500));
        if (!v) break;
        attrs.set(an[0], v[0]); j += v[0].length;
      }
    }
    if (ok) { const sc = markup[j] === '/'; yield { raw: name[1]!, index: i, end: j + (sc ? 2 : 1), selfClosing: sc, attrs }; }
  }
}

/** Static checks for agent-generated markup (HTML or JSX-ish): unknown tags, bad enum values, missing labels, hard-coded colours. */
export function validateMarkup(markup: string) {
  const issues: Issue[] = [];
  const ids = new Set<string>();
  const refs: { target: string; issue: Issue }[] = [];
  let offset = 0;
  let line = 1;

  for (const { raw, index, end, selfClosing, attrs } of openTags(markup)) {
    // Tags arrive in source order. Scan each line once, even on long pages.
    while (offset < index) if (markup[offset++] === '\n') line++;
    const id = attrs.get('id');
    if (typeof id === 'string' && id) ids.add(id);
    // Map JSX wrapper names (Button) to tags (pm-button).
    const wrapper = /^[A-Z]/.test(raw) ? findComponent(raw) : undefined;
    const tag = wrapper?.tag ?? raw.toLowerCase();
    const style = attrs.get('style');
    if (typeof style === 'string' && HARD_COLOUR.test(style)) {
      issues.push({ level: 'warning', line, tag, message: `Hard-coded colour in style on <${raw}>. Use --pm-* tokens (search_tokens) so themes and dark mode work.` });
    }
    if (tag === 'img' && !attrs.has('alt')) issues.push({ level: 'error', line, tag, message: '<img> needs alt text (alt="" if decorative).' });
    for (const ref of ['popovertarget', 'commandfor', 'for']) {
      const v = attrs.get(ref);
      if (typeof v === 'string' && !v.startsWith('{') && (tag.startsWith('pm-') || ref !== 'for') && !ids.has(v)) {
        refs.push({ target: v, issue: { level: 'warning', line, tag, message: `${ref}="${v}" on <${raw}> refers to an id not found in this markup.` } });
      }
    }
    if (!tag.startsWith('pm-')) continue;

    const c = wrapper ?? byTag.get(tag);
    if (!c) {
      const near = COMPONENTS.filter((x) => x.tag.split('-')[1]?.[0] === tag.split('-')[1]?.[0]).map((x) => x.tag).slice(0, 4);
      issues.push({ level: 'error', line, tag, message: `Unknown element <${tag}>.${near.length ? ` Did you mean ${near.join(', ')}?` : ''}` });
      continue;
    }
    for (const [written, value] of attrs) {
      // Angular: (event), [(two-way)] and *directives are not attributes; [prop] and [attr.name] are, with an expression as the value.
      if (/^\(.+\)$|^\[\(.+\)\]$|^\*|^\[(class|style)\./.test(written)) continue;
      const bound = /^\[(?:attr\.)?([\w-]+)\]$/.exec(written)?.[1];
      const name = bound ?? written;
      const lower = name.toLowerCase();
      if (GLOBAL_ATTRS.has(lower) || lower.startsWith('aria-') || lower.startsWith('data-') || /^on[:\w-]/i.test(name) || /^(on|prop|attr|bind|use|class|style):/.test(name) || /^[@:#]/.test(name) || name === 'className' || name === 'v-model' || name.startsWith('v-')) continue;
      const kebab = kebabCase(name);
      const a = c.attributes.find((x) => x.name === lower || x.name === kebab || x.property === name);
      if (!a) {
        issues.push({ level: 'warning', line, tag, message: `<${tag}> has no attribute "${written}". Known: ${c.attributes.filter((x) => !x.context).map((x) => x.name).join(', ') || '(context attributes only)'}.` });
        continue;
      }
      if (bound || typeof value !== 'string' || value.startsWith('{')) continue;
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
    // A bound label counts too: :label (Vue), [label] and [attr.label] (Angular), prop:label and attr:label (Solid).
    const named = (n: string) => [n, `:${n}`, `v-bind:${n}`, `[${n}]`, `[attr.${n}]`, `prop:${n}`, `attr:${n}`].some((k) => attrs.has(k));
    const hasName = named('label') || named('aria-label') || named('aria-labelledby');
    if (LABELLED.has(tag) && !hasName) issues.push({ level: 'error', line, tag, message: `<${tag}> needs label="…" (use hide-label to hide it visually).` });
    if (TEXT_LABELLED.has(tag) && !hasName && !selfClosing) {
      const close = markup.indexOf(`</${raw}>`, index);
      if (!(close > 0 && hasText(markup.slice(end, close)))) issues.push({ level: 'error', line, tag, message: `<${tag}> needs a text label as its content or label="…".` });
    }
    if (tag === 'pm-button' && attrs.has('icon') && !hasName) issues.push({ level: 'error', line, tag, message: 'Icon-only <pm-button icon> needs label="…" for its accessible name.' });
    if (tag === 'pm-tooltip' && !attrs.has('for')) issues.push({ level: 'error', line, tag, message: '<pm-tooltip> needs for="trigger-id".' });
  }
  if (refs.length) {
    for (const { target, issue } of refs) if (!ids.has(target)) issues.push(issue);
    issues.sort((a, b) => a.line - b.line);
  }
  const errors = issues.filter((i) => i.level === 'error').length;
  return { valid: errors === 0, errors, warnings: issues.length - errors, issues };
}

/* ------------------------------------------------------------------ */
export interface ScaffoldOptions {
  /** Folder of the template's data and behaviour files as the page imports them (default `./prismora/<id>`). */
  from?: string | undefined;
  /** JavaScript support files, for projects without TypeScript. */
  js?: boolean | undefined;
}

/**
 * One file a template needs besides its page. `path` is relative to the project's source folder. `shared` marks a
 * file several templates use (the app shell's): a copy that is already there is kept, with whatever was changed in it.
 */
export interface ScaffoldFile { path: string; code: string; shared?: boolean | undefined }

/** The app shell's data and behaviour, which every application template and the shell layout start. */
function shellFiles(js: boolean | undefined): ScaffoldFile[] {
  const sources = PATTERN_SOURCES['app-shell'] ?? {};
  const x = js ? 'js' : 'ts';
  return (['data', 'behavior'] as const).flatMap((k) => (sources[k] ? [{ path: `prismora/app-shell/${k}.${x}`, code: sources[k][x], shared: true }] : []));
}

export function scaffoldPage(pattern: string, framework: Framework | 'fyrqo' = 'html', opts: ScaffoldOptions = {}) {
  if (framework === 'fyrqo') {
    const page = scaffoldPageCode(pattern, 'html', opts);
    return { ...page, framework, setup: 'Run prismora init --framework fyrqo. Write the route and all support files with prismora add ' + pattern + ' --write.', code: fyrqoRoute(page.code) };
  }
  return scaffoldPageCode(pattern, framework, opts);
}

function scaffoldPageCode(pattern: string, framework: Framework = 'html', opts: ScaffoldOptions = {}) {
  const p = PATTERNS.find((x) => x.id === pattern);
  if (!p) throw new Error(`Unknown pattern "${pattern}". Available: ${PATTERNS.map((x) => x.id).join(', ')}.`);
  const setup: Record<Framework, string> = {
    html: "Run `npx @prismora/cli init` once, or load @prismora/elements/css/dist/prismora.css and @prismora/elements/dist/prismora.standalone.js.",
    react: "Run `npx @prismora/cli init` once, or import '@prismora/elements/css/foundation.css' in your root (app/layout.tsx or main.tsx).",
    vue: "Run `npx @prismora/cli init` once, or import '@prismora/elements/css/foundation.css' in main.ts and set compilerOptions.isCustomElement: (t) => t.startsWith('pm-').",
    svelte: "Run `npx @prismora/cli init` once, or import '@prismora/elements/css/foundation.css' in src/routes/+layout.svelte.",
    solid: "Run `npx @prismora/cli init` once, or import '@prismora/elements/css/foundation.css' in index.tsx.",
    angular: "Run `npx @prismora/cli init` once, or add @prismora/elements/css/foundation.css to the styles in angular.json. For ngModel and reactive forms add imports: [FormsModule, ...PRISMORA_FORMS].",
  };
  const name = `${pascalCase(p.id)}Page`;
  if (!p.source) return { id: p.id, title: p.title, description: p.description, framework, setup: setup[framework], code: snippet(p.html, framework, name), files: [] as ScaffoldFile[] };
  // A template with sample data and behaviour: the page renders from `data` and runs `setup` once mounted.
  const sources = PATTERN_SOURCES[p.id] ?? {};
  const x = opts.js ? 'js' : 'ts';
  const files: ScaffoldFile[] = (['data', 'behavior'] as const).flatMap((k) => (sources[k] ? [{ path: `prismora/${p.id}/${k}.${x}`, code: sources[k][x] }] : []));
  // An application template's behaviour starts the shell's, from the folder beside its own.
  if (sources.behavior?.ts.includes("'../app-shell/behavior'")) files.push(...shellFiles(opts.js));
  const code = snippet(p.source, framework, name, { data: p.data, behavior: !!sources.behavior, registrations: sources.behavior?.registrations, from: opts.from ?? `./prismora/${p.id}` });
  return {
    id: p.id, title: p.title, description: p.description, framework, setup: setup[framework], code, files,
    note: `The page imports ${files.map((f) => f.path).join(', ')}: write them next to your other source files (\`npx @prismora/cli add ${p.id} --write\` does it). data holds the sample rows to replace with your API; behavior makes the controls work (an application page also starts the app shell's, in prismora/app-shell; keep the copy you have).`,
  };
}

/**
 * The app shell as a layout component: sidebar, app bar and the place for the page. It is the shell of the
 * application templates, with navigation that highlights the open page by its URL.
 */
export function scaffoldShell(framework: Framework | 'fyrqo' = 'html', opts: ScaffoldOptions = {}) {
  if (framework === 'fyrqo') {
    const shell = scaffoldShellCode('html', opts);
    return { ...shell, framework, usage: 'Wrap props.children in <AppShell> inside +layout.tsx.', code: fyrqoRoute(shell.code, true) };
  }
  return scaffoldShellCode(framework, opts);
}

function scaffoldShellCode(framework: Framework = 'html', opts: ScaffoldOptions = {}) {
  const files = shellFiles(opts.js);
  return {
    id: 'app-shell', title: 'App shell', framework,
    description: 'Layout for an app: sidebar navigation, app bar with search and account menu, and the page. Sidebar, icon rail or drawer on the web; tab bar and labelled rail in native mode.',
    usage: framework === 'html'
      ? 'Put the page inside <main class="pm-app-content">.'
      : framework === 'angular'
        ? 'Add AppShellComponent to the imports of your root component and wrap <router-outlet /> in <app-app-shell>.'
        : 'Wrap your pages in <AppShell>…</AppShell>, in the root layout of your router. Change the navigation items, brand and account menu in the file.',
    code: layoutSnippet(shellLayout(CHILDREN), framework, 'AppShell', { behavior: true, registrations: PATTERN_SOURCES['app-shell']?.behavior?.registrations, from: opts.from ?? './prismora/app-shell' }),
    files,
    note: `The shell imports ${files.map((f) => f.path).join(', ')}: the workspace switcher and the command palette (⌘K / Ctrl+K). data holds the workspaces and palette entries to replace with your own.`,
  };
}

/* ---- AI answers drawn as components (<pm-ai-response>) ---- */

export interface AiUiOptions { actions?: UiAction[] | undefined; types?: string[] | undefined; tool?: boolean | undefined; compact?: boolean | undefined }

function uiPolicy({ types, actions }: AiUiOptions) {
  const names = types?.map((name) => {
    if (!isOneOf(UI_TYPES, name)) throw new Error(`Unknown component type: ${name}. Known: ${UI_TYPES.join(', ')}.`);
    return name;
  });
  return { types: names, actions };
}

/** What an app gives its model so the model answers with Prismora components, and how the app shows the answer. */
export function aiUiKit(opts: AiUiOptions = {}) {
  const options = { ...uiPolicy(opts), actions: opts.actions ?? [], compact: opts.compact };
  return {
    prompt: uiPrompt(options),
    ...(opts.tool ? { tool: uiTool(options) } : {}),
    usage: [
      "// Server: add the prompt to your system prompt (import { uiPrompt } from '@prismora/elements/ai').",
      "// Browser: import '@prismora/elements/ai-response'; then, for each chunk of the model's text:",
      "//   answer.streaming = true; answer.write(chunk);   and answer.streaming = false at the end",
      "// Set answer.types and answer.actions to the same allowed lists before streaming or assigning answer.ui.",
      "// Authorize pm-action events in the app before using their data.",
      '<pm-ai-response></pm-ai-response>',
    ].join('\n'),
    types: options.types ?? UI_TYPES,
    docs: `${SITE}/docs/ai-responses`,
  };
}

/** Check components a model wrote (a ```ui block or the input of the show_ui tool) against the catalogue. */
export function validateAiUi(ui: unknown, options: Pick<AiUiOptions, 'types' | 'actions'> = {}) {
  let value = ui;
  if (typeof ui === 'string') { try { value = JSON.parse(ui); } catch (e) { return { valid: false, components: 0, problems: [`Not valid JSON: ${(e as Error).message}`] }; } }
  const { nodes, problems } = checkUi(value, uiPolicy(options));
  return { valid: problems.length === 0, components: nodes.length, problems };
}

export const PATTERN_IDS = PATTERNS.map((p) => p.id);
export { FRAMEWORKS, type Framework };
export { VERSION } from './version';

/** Keep the generated HTML on the server and attach the template behaviour to its own root. */
function fyrqoRoute(code: string, shell = false) {
  const module = code.match(/^<script type="module">\n([\s\S]*?)<\/script>\n*/);
  const script = module?.[1] ?? '';
  const markup = code.slice(module?.[0].length ?? 0).trim();
  const lines = script.split('\n').map((line) => line.trim()).filter(Boolean);
  // Init already places the foundation in the layout. Custom elements carry their own styles.
  const imports = lines.filter((line) => line.startsWith('import ') && line !== "import '@prismora/elements/css';" && !/^import \{ (data|setup) \}/.test(line));
  for (const sheet of ['alert', 'badge', 'button', 'card', 'field', 'input', 'table']) {
    if (markup.includes('pm-' + sheet + ' ') || markup.includes('pm-' + sheet + '"')) imports.push(`import '@prismora/elements/css/components/${sheet}.css';`);
  }
  const register = lines.filter((line) => line.startsWith('registerIcons(')).join('\n    ');
  const data = script.match(/import \{ data \} from '([^']+)';/)?.[1];
  const behavior = script.match(/import \{ setup \} from '([^']+)';/)?.[1];
  return `import { onMount } from 'fyrqo'
${imports.join('\n')}

function BindTemplate() {
  'use island'
  onMount(() => {
    ${register}${behavior ? `
    const root = document.querySelector<HTMLElement>('[data-prismora-${shell ? 'shell' : 'page'}]')
    if (!root) return
    let stop: (() => void) | undefined
    let active = true
    void Promise.all([import('${behavior}')${data ? `, import('${data}')` : ''}]).then(([{ setup }${data ? ', { data }' : ''}]) => {
      if (active) stop = setup(root${data ? ', data' : ''})
    })
    return () => { active = false; stop?.() }` : ''}
  })
  return null
}

export default function ${shell ? "AppShell(props: import('fyrqo').ParentProps)" : 'Page()'} {
  return (
    <>
      ${shell ? '<div data-prismora-shell="" style="display: contents">' + markup.replaceAll('<hr>', '<hr />').replace('<!-- Your page goes here -->', '{props.children}') + '</div>' : '<div data-prismora-page="" innerHTML={' + JSON.stringify(markup) + '} />'}
      <BindTemplate client:load />
    </>
  )
}
`;
}
