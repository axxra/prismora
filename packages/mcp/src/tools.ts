/**
 * Pure tool implementations shared by the MCP server and the `prismora` CLI.
 * No I/O here: everything is derived from components.json, the catalog and @prismora/elements/theme.
 */
import { COMPONENTS, type ApiAttribute, type ApiComponent } from '@prismora/elements/manifest';
import { CATALOG, CHILDREN, FRAMEWORKS, catalogEntry, htmlToJsx, layoutSnippet, pascalName, snippet, snippetSheets, type Framework, type SnippetOptions } from '@prismora/elements/catalog';
import { PATTERNS, shellLayout } from '@prismora/elements/patterns';
import { PATTERN_SOURCES } from '@prismora/elements/patterns/sources';
import { UI_TYPES, type UiAction, checkUi, uiPrompt, uiTool } from '@prismora/elements/ai';
import { ROLES } from '@prismora/elements/color';
import { eventProp, kebabCase, pascalCase } from '@prismora/elements/utils/names';
import { nearest } from '@prismora/elements/utils/nearest';
import { isOneOf } from '@prismora/elements/utils/validate';
import { SITE_URL } from '@prismora/elements/version';
import {
  DEFAULT_THEME, STYLE_COLORS, STYLE_CONTROLS, TONE_KEYS, auditTheme, buildThemeCss, decodeTheme, encodeTheme, themeParamFromUrl, themeWarnings, type ThemeConfig,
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
  return CATALOG.flatMap((e) => {
    const c = byTag.get(e.tag);
    return c ? [{
      tag: e.tag,
      name: pascalName(e.tag),
      category: e.category,
      ...(e.childOf && { childOf: e.childOf }),
      summary: c.description.split('\n')[0],
      ...(e.aka && { aka: e.aka }),
      formAssociated: c.formAssociated,
    }] : [];
  });
}

/** The element that people know by `name` ("snackbar", "pm-data-grid"): its other names are in the catalog. */
function knownAs(name: string): string | undefined {
  const words = name.toLowerCase().replace(/^pm-/, '').replace(/[\s-]+/g, '');
  return CATALOG.find((e) => e.aka?.some((other) => other.toLowerCase().replace(/[\s-]+/g, '') === words))?.tag;
}

/* ------------------------------------------------------------------ */
export function getComponent(name: string, framework: Framework | 'fyrqo' = 'html') {
  if (framework === 'fyrqo') {
    const item = getComponentCode(name, 'html');
    return { ...item, framework, example: item.example && fyrqoRoute(item.example, item.styles), events: item.events.map((e) => ({ ...e, prop: 'on:' + e.name })) };
  }
  return getComponentCode(name, framework);
}

function getComponentCode(name: string, framework: Framework = 'html') {
  const c = findComponent(name);
  if (!c) {
    const known = knownAs(name);
    const suggestions = known ? [known] : COMPONENTS.filter((x) => x.tag.includes(name.toLowerCase().replace(/^pm-/, ''))).map((x) => x.tag);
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
    styles: demo ? snippetSheets(demo) : [],
    events: c.events.map((e) => ({ ...e, prop: framework === 'react' || framework === 'svelte' ? eventProp(e.name) : framework === 'solid' ? `on${e.name.charAt(0).toUpperCase()}${e.name.slice(1)}` : framework === 'angular' ? `(${e.name})` : framework === 'vue' ? `@${e.name}` : e.name })),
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
  for (const [, name = '', value = ''] of css.matchAll(/(--pm-[\w-]+):\s*([^;]+);/g)) {
    if (seen.has(name)) continue;
    const category = CATEGORY_RULES.find(([re]) => re.test(name))?.[1] ?? 'other';
    seen.set(name, { name, value: value.trim().replace(/\s+/g, ' ').slice(0, 160), category });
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
/** What of a theme config has no effect, the names of components and their props included. */
export function configWarnings(config: unknown) {
  const props = Object.fromEntries(COMPONENTS.flatMap(({ themed, attributes }) => (themed
    ? [[themed.name, Object.fromEntries(themed.props.map((prop) => [prop, attributes.find((a) => a.property === prop)?.values]))]]
    : [])));
  return themeWarnings(config, props);
}

export function auditSummary(config: ThemeConfig) {
  const groups = auditTheme(config);
  const failures = groups.flatMap((g) => g.checks.filter((c) => !c.pass).map((c) => ({ theme: g.theme, mode: g.mode, fg: c.fg, bg: c.bg, ratio: +c.ratio.toFixed(2), required: c.required })));
  return { checks: groups.reduce((n, g) => n + g.checks.length, 0), failures };
}

export async function generateTheme(config: ThemeConfig) {
  const full: ThemeConfig = { ...DEFAULT_THEME, ...config };
  const code = await encodeTheme(full);
  return {
    config: full,
    css: buildThemeCss(full),
    audit: auditSummary(full),
    shareUrl: `${SITE}/generator#t=${code}`,
  };
}

/** The theme of a generator link, or of the code in one, as a person pastes it: with spaces around it, without `https://`. */
export async function importThemeUrl(urlOrCode: string) {
  const text = urlOrCode.trim();
  const code = URL.canParse(text) ? themeParamFromUrl(text) : text.replace(/^.*\bt=/, '');
  if (!code) throw new Error('No theme found in that URL (expected …/generator#t=1.xxxxx).');
  const config = await decodeTheme(code).catch((e: unknown) => {
    throw new Error(`Could not read that theme link (${e instanceof Error ? e.message : e}). Copy it again from the generator: a part may be missing.`);
  });
  return { config, css: buildThemeCss(config), audit: auditSummary(config) };
}

/* ------------------------------------------------------------------ */
export interface Issue { level: 'error' | 'warning'; line: number; message: string; tag?: string | undefined }

/** The attributes every element takes, and what frameworks add to them. */
const GLOBAL_ATTRS = new Set([
  'accesskey', 'autocapitalize', 'autocorrect', 'autofocus', 'class', 'contenteditable', 'dir', 'draggable', 'enterkeyhint', 'exportparts', 'hidden', 'id',
  'inert', 'inputmode', 'is', 'itemid', 'itemprop', 'itemref', 'itemscope', 'itemtype', 'lang', 'nonce', 'part', 'popover', 'role', 'slot', 'spellcheck',
  'style', 'tabindex', 'title', 'translate', 'writingsuggestions',
  'popovertarget', 'popovertargetaction', 'commandfor', 'command', 'interestfor',
  'key', 'ref', 'classname', 'classlist', 'children', 'innerhtml', 'textcontent', 'dangerouslysetinnerhtml', 'suppresshydrationwarning', 'modelvalue', 'model-value',
]);
/** `on:click`, `client:load`, `transition:fade`, `v-model`, `@click`, `#default`, `ngModel`, `x-show`, `hx-post`: a framework's own words. */
const FRAMEWORK_WORDS = /^(?:aria-|data-|on[-\w]|v-|x-|hx-|i18n|router|ng[a-z]|formcontrol|[@#])|:/;
/** A value that the page fills in and nobody knows here: `{x}`, `${x}`, `{{ x }}`, `{% if x %}`, `<%= x %>`, `<?= x ?>`, `@Model.X`. */
const FILLED_IN = /^[{@]|\$\{|\{[{%]|<[%?]/;
/** Named by their own text: `label` is needed only when there is none. A button is too; only an icon-only one needs `label`. */
const TEXT_LABELLED = new Set(['pm-checkbox', 'pm-switch']);
const NAMED_BY_CONTENT = new Set([...TEXT_LABELLED, 'pm-button']);
/** Every other form control needs `label`. Read from the manifest, so a new control is checked from the day it exists. */
const LABELLED = new Set(COMPONENTS.filter((c) => c.formAssociated && !NAMED_BY_CONTENT.has(c.tag) && c.attributes.some((a) => a.name === 'label')).map((c) => c.tag));
const HARD_COLOUR = /#[0-9a-f]{3,8}\b|\b(rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(/i;

/** Where a string that starts at `at` ends, or `at` when its line ends first: an apostrophe in a text. */
function stringEnd(text: string, at: number): number {
  const quote = text[at];
  for (let i = at + 1; i < text.length; i++) {
    if (text[i] === '\\') i++;
    else if (text[i] === quote) return i;
    else if (quote !== '`') { if (text[i] === '\n') return at; }
    else if (text.startsWith('${', i)) {
      const end = bracesEnd(text, i + 1);
      if (end < 0) return at;
      i = end;
    }
  }
  return at;
}
/** Where `{…}` ends, with the braces, strings and comments in it. -1 when it does not. */
function bracesEnd(text: string, at: number): number {
  let depth = 0;
  for (let i = at; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'" || c === '`') i = stringEnd(text, i);
    else if (c === '/' && text[i + 1] === '*') { const end = text.indexOf('*/', i + 2); if (end > 0) i = end + 1; }
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i;
  }
  return -1;
}
/** Where a comment that starts at `at` ends (`<!-- -->`, and `/*` or `//` after code), or `at` when none does. */
function commentEnd(text: string, at: number): number {
  const until = (mark: string) => { const end = text.indexOf(mark, at + 2); return end < 0 ? text.length : end + mark.length; };
  if (text.startsWith('<!--', at)) return until('-->');
  if (text[at] !== '/' || (text[at + 1] !== '*' && text[at + 1] !== '/')) return at;
  let before = at - 1;
  while (text[before] === ' ' || text[before] === '\t') before--;
  // `image/*` and `https://` start none.
  return before < 0 || '\n;,{}()'.includes(text[before] ?? '') ? until(text[at + 1] === '*' ? '*/' : '\n') : at;
}
/** The text of a string literal that is the whole of `{…}`, or undefined. */
function literalOf(value: string): string | undefined {
  const text = value.slice(1, -1).trim();
  if (!/^["'`]/.test(text) || stringEnd(text, 0) !== text.length - 1 || (text[0] === '`' && text.includes('${'))) return undefined;
  return text.slice(1, -1).replace(/\\([\s\S])/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
}

interface Tag {
  name: string; index: number; end: number; selfClosing: boolean;
  attrs: Map<string, string | true>;
  /** `{...props}` or `v-bind="props"`: it has attributes that the markup does not name. */
  spread: boolean;
}
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);

/** The tag at a `<`, or undefined where it starts none: a comparison, or a type (`Map<PmInput, string>`). */
function tagAt(markup: string, index: number, nested: [number, number][]): Tag | undefined {
  const name = /^<([A-Za-z][\w.-]*)(?=[\s/>])/.exec(markup.slice(index, index + 200))?.[1];
  if (!name) return undefined;
  const attrs: Tag['attrs'] = new Map();
  let spread = false;
  let j = index + 1 + name.length;
  while (j < markup.length) {
    if (/\s/.test(markup[j] ?? '')) { j++; continue; }
    const selfClosing = markup.startsWith('/>', j);
    if (selfClosing || markup[j] === '>') return { name, index, end: j + (selfClosing ? 2 : 1), selfClosing, attrs, spread };
    const comment = commentEnd(markup, j);
    if (comment > j) { j = comment; continue; }
    if (markup[j] === '{') {
      const end = bracesEnd(markup, j);
      if (end < 0) return undefined;
      const code = markup.slice(j + 1, end).trim();
      if (code.startsWith('...')) spread = true;
      // Svelte's and Astro's `{label}` is `label={label}`.
      else if (/^[\w$]+$/.test(code)) attrs.set(code, `{${code}}`);
      j = end + 1;
      continue;
    }
    const attr = /^[^\s=>/|&,;)}"'`]+/.exec(markup.slice(j, j + 200))?.[0];
    if (!attr) return undefined;
    j += attr.length;
    if (markup[j] !== '=') { attrs.set(attr, true); continue; }
    const c = markup[++j];
    const quoted = c === '"' || c === "'";
    // JSX and Svelte write `{…}`, Lit `${…}`.
    const braces = c === '{' ? j : markup.startsWith('${', j) ? j + 1 : -1;
    const end = quoted ? markup.indexOf(c, j + 1) : braces > 0 ? bracesEnd(markup, braces) : j + (/^[^\s>]+/.exec(markup.slice(j, j + 500))?.[0].length ?? 0) - 1;
    if (end < j) return undefined;
    const value = markup.slice(quoted ? j + 1 : j, quoted ? end : end + 1);
    attrs.set(attr, value);
    if (attr === 'v-bind') spread = true;
    // An element can stand in an attribute: `icon={<Icon name="x" />}`.
    if (braces > 0 && literalOf(value) === undefined) nested.push([j, end]);
    j = end + 1;
  }
  return undefined;
}

/**
 * Opening tags with their attributes, in HTML and in the code of any framework: not those in a comment, in a script or
 * in the head of an Astro page. Values may be quoted, or `{…}` with nested braces and strings
 * (JSX `columns={[{"key":"a"}]}`, Svelte `label={"{count} new"}`), which a regular expression cannot match.
 */
function* openTags(markup: string, from = 0, to = markup.length): Generator<Tag> {
  for (let i = from; i < to; i++) {
    const comment = commentEnd(markup, i);
    if (comment > i) { i = comment - 1; continue; }
    if (markup[i] !== '<') continue;
    const nested: [number, number][] = [];
    const tag = tagAt(markup, i, nested);
    if (!tag) continue;
    yield tag;
    for (const [start, end] of nested) yield* openTags(markup, start, end);
    i = tag.end - 1;
    if (!tag.selfClosing && RAW_TEXT.has(tag.name)) i = Math.max(i, markup.indexOf(`</${tag.name}`, i) - 1);
  }
}

/** `useRef<Input>(null)`: a name in brackets that follows another name, and that nothing closes. */
function isType(markup: string, { name, index, end, attrs, spread }: Tag): boolean {
  if (attrs.size || spread || !/[\w$]/.test(markup[index - 1] ?? '')) return false;
  const close = markup.indexOf(`</${name}`, end);
  const next = markup.indexOf(`<${name}`, end);
  return close < 0 || (next > 0 && next < close);
}

/** The packages with the wrappers, and the names they had before. */
const WRAPPERS = /^@prismora\/(?:elements\/)?(?:react|vue|svelte|solid)$/;

/**
 * What the names that a file imports or declares stand for: `Button as Go` from the wrappers is a `Button`, and a
 * `Button` of the app or of another library is none of them.
 */
function namesIn(code: string): Map<string, string | undefined> {
  const names = new Map<string, string | undefined>();
  for (const [, name = ''] of code.matchAll(/\b(?:function|class|const|let|var)\s+([A-Z][\w$]*)/g)) names.set(name, undefined);
  // One walk over the file: what is imported stands between `import` and `from`, with none of these marks in it.
  let clause: number | undefined;
  for (const { 0: text, 1: type, 2: from, index } of code.matchAll(/\bimport\b(\s+type\b)?|\bfrom\s*["']([^"'\n]+)|['"();]/g)) {
    if (from !== undefined && clause !== undefined) {
      for (const part of code.slice(clause, index).split(/[{},]/)) {
        const [name = '', local = name] = part.trim().split(/\s+as\s+/);
        names.set(local, WRAPPERS.test(from) ? name : undefined);
      }
    }
    clause = text === 'import' && !type ? index + text.length : undefined;
  }
  return names;
}

/** An attribute under its own name: Vue writes `:x` and Angular `[x]` when the value is an expression, Lit `.x` and `?x`, Solid `prop:x` and `attr:x`. */
function ownName(written: string): { name: string; bound: boolean } {
  const [, vue, angular = vue] = /^(?::|v-bind:)([\w-]+)$|^\[(?:attr\.)?([\w-]+)\]$/.exec(written) ?? [];
  return { name: angular ?? /^(?:[.?]|prop:|attr:)([\w-]+)$/.exec(written)?.[1] ?? written, bound: angular !== undefined };
}

/** What is wrong with the value of an attribute, if anything is. */
function valueIssue(a: ApiAttribute, value: string, tag: string): Pick<Issue, 'level' | 'message'> | undefined {
  if (a.type === 'enum' && a.values && !a.values.includes(value)) {
    return { level: 'error', message: `${a.name}="${value}" is not valid on <${tag}>. Use one of: ${a.values.join(', ')}.` };
  }
  // One that an ancestor switches on, or that is on from the start, is switched off that way.
  if (a.type === 'boolean' && value === 'false' && !a.inherited && a.default !== 'true') {
    return { level: 'warning', message: `${a.name}="false" still enables the boolean attribute in HTML. Remove the attribute instead.` };
  }
  if (a.type === 'json' && value.trimStart().startsWith('[')) {
    // A server writes the quotes in an attribute as entities.
    try { JSON.parse(value.replace(/&(?:quot|#34|#x22);/gi, '"')); } catch {
      return { level: 'error', message: `${a.name} on <${tag}> is not valid JSON. Set the ${a.property} property from JS, or fix the JSON (double-quoted keys and strings).` };
    }
  }
  if (a.type === 'number' && value !== '' && Number.isNaN(Number(value))) return { level: 'error', message: `${a.name} on <${tag}> expects a number, got "${value}".` };
  return undefined;
}

/** Static checks for agent-generated markup (HTML or JSX-ish): unknown tags, bad enum values, missing labels, hard-coded colours. */
export function validateMarkup(markup: string) {
  const issues: Issue[] = [];
  const ids = new Set<string>();
  const refs: { target: string; issue: Issue }[] = [];
  const front = /^---\r?\n/.test(markup) ? markup.indexOf('\n---', 3) : -1;
  checkTags(markup, 1, { issues, ids, refs, names: namesIn(markup) }, Math.max(front, 0));
  if (refs.length) {
    for (const { target, issue } of refs) if (!ids.has(target)) issues.push(issue);
    issues.sort((a, b) => a.line - b.line);
  }
  const errors = issues.filter((i) => i.level === 'error').length;
  return { valid: errors === 0, errors, warnings: issues.length - errors, issues };
}

interface Found { issues: Issue[]; ids: Set<string>; refs: { target: string; issue: Issue }[]; names: Map<string, string | undefined> }

function checkTags(markup: string, line: number, found: Found, from = 0) {
  const { issues, ids, refs, names } = found;
  let offset = 0;
  for (const part of openTags(markup, from)) {
    const { name: raw, index, end, selfClosing, attrs, spread } = part;
    // Tags arrive in source order. Scan each line once, even on long pages.
    while (offset < index) if (markup[offset++] === '\n') line++;
    const id = attrs.get('id');
    if (typeof id === 'string' && id) ids.add(id);
    // HTML that is written as a string in the code: its own line breaks are escapes, so what it holds is on this line.
    const inner = attrs.get('innerHTML');
    const html = typeof inner === 'string' ? (inner.startsWith('{') ? literalOf(inner) : inner) : undefined;
    if (html) {
      const inside: Found = { issues: [], ids, refs: [], names };
      checkTags(html, 0, inside);
      const at = (issue: Issue) => { issue.line = line + (typeof inner === 'string' && inner.includes('\n') ? issue.line : 0); };
      for (const issue of inside.issues) { at(issue); issues.push(issue); }
      for (const ref of inside.refs) { at(ref.issue); refs.push(ref); }
    }
    // Map wrapper names (Button) to tags (pm-button). Another component is no element: `Img` is not `<img>`.
    const meant = names.has(raw) ? names.get(raw) : raw;
    const wrapper = meant && /^[A-Z]/.test(meant) ? findComponent(meant) : undefined;
    if (wrapper && isType(markup, part)) continue;
    const tag = wrapper?.tag ?? (/^[A-Z][a-z]/.test(raw) ? raw : raw.toLowerCase());
    const given = new Set([...attrs.keys()].map((written) => ownName(written).name));
    const style = attrs.get('style');
    if (typeof style === 'string' && HARD_COLOUR.test(style)) {
      issues.push({ level: 'warning', line, tag, message: `Hard-coded colour in style on <${raw}>. Use --pm-* tokens (search_tokens) so themes and dark mode work.` });
    }
    if (tag === 'img' && !given.has('alt') && !spread) issues.push({ level: 'error', line, tag, message: '<img> needs alt text (alt="" if decorative).' });
    for (const ref of ['popovertarget', 'commandfor', 'for']) {
      const v = attrs.get(ref);
      if (typeof v === 'string' && !FILLED_IN.test(v) && (tag.startsWith('pm-') || ref !== 'for') && !ids.has(v)) {
        refs.push({ target: v, issue: { level: 'warning', line, tag, message: `${ref}="${v}" on <${raw}> refers to an id not found in this markup.` } });
      }
    }
    if (!tag.startsWith('pm-')) continue;

    const c = wrapper ?? byTag.get(tag);
    if (!c) {
      const near = knownAs(tag) ?? nearest(tag, byTag.keys());
      issues.push({ level: 'error', line, tag, message: `Unknown element <${tag}>.${near ? ` Did you mean ${near}?` : ' list_components names them all.'}` });
      continue;
    }
    for (const [written, value] of attrs) {
      // Angular: (event), [(two-way)] and *directives are not attributes.
      if (/^\(.+\)$|^\[\(.+\)\]$|^\*|^\[(class|style)\./.test(written)) continue;
      const { name, bound } = ownName(written);
      const lower = name.toLowerCase();
      if (GLOBAL_ATTRS.has(lower) || (lower === 'form' && c.formAssociated) || FRAMEWORK_WORDS.test(lower)) continue;
      const kebab = kebabCase(name);
      const a = c.attributes.find((x) => x.name === lower || x.name === kebab || x.property === name);
      const dynamic = bound || (typeof value === 'string' && FILLED_IN.test(value));
      if (!a) {
        // A property without an attribute (`loader`): an expression sets it, a text does not.
        if (dynamic && c.properties.some((p) => p.name === name)) continue;
        const known = c.attributes.filter((x) => !x.context).map((x) => x.name);
        const near = nearest(kebab, known);
        issues.push({ level: 'warning', line, tag, message: `<${tag}> has no attribute "${written}".${near ? ` Did you mean ${near}?` : ''} Known: ${known.join(', ') || '(context attributes only)'}.` });
        continue;
      }
      // A text in an expression is known, too: `{"soft"}`, `:variant="'soft'"`.
      const text = typeof value !== 'string' ? undefined : dynamic ? literalOf(bound ? `{${value}}` : value) : value;
      const wrong = text === undefined ? undefined : valueIssue(a, text, tag);
      if (wrong) issues.push({ ...wrong, line, tag });
    }
    // What the markup does not name, it cannot be said to lack.
    if (spread) continue;
    const hasName = given.has('label') || given.has('aria-label') || given.has('aria-labelledby');
    if (LABELLED.has(tag) && !hasName) issues.push({ level: 'error', line, tag, message: `<${tag}> needs label="…" (use hide-label to hide it visually).` });
    if (TEXT_LABELLED.has(tag) && !hasName && !selfClosing) {
      const close = markup.indexOf(`</${raw}>`, index);
      if (!(close > 0 && hasText(markup.slice(end, close)))) issues.push({ level: 'error', line, tag, message: `<${tag}> needs a text label as its content or label="…".` });
    }
    if (tag === 'pm-button' && attrs.has('icon') && !hasName) issues.push({ level: 'error', line, tag, message: 'Icon-only <pm-button icon> needs label="…" for its accessible name.' });
    if (tag === 'pm-tooltip' && !given.has('for')) issues.push({ level: 'error', line, tag, message: '<pm-tooltip> needs for="trigger-id".' });
  }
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
    return { ...page, framework, setup: 'Run prismora init --framework fyrqo. Write the route and all support files with prismora add ' + pattern + ' --write.', code: fyrqoRoute(page.code, page.styles) };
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
    angular: "Run `npx @prismora/cli init` once, or add @prismora/elements/css/foundation.css to the styles in angular.json. Then `@import` the sheets listed under styles in src/styles.css: Angular does not import CSS from code. For ngModel and reactive forms add imports: [FormsModule, ...PRISMORA_FORMS].",
  };
  const name = `${pascalCase(p.id)}Page`;
  const about = { id: p.id, title: p.title, description: p.description, framework, setup: setup[framework] };
  const noFiles: ScaffoldFile[] = [];
  if (!p.source) return { ...about, styles: snippetSheets(p.html), code: snippet(p.html, framework, name), files: noFiles };
  // A template with sample data and behaviour: the page renders from `data` and runs `setup` once mounted.
  const sources = PATTERN_SOURCES[p.id] ?? {};
  const x = opts.js ? 'js' : 'ts';
  const files: ScaffoldFile[] = (['data', 'behavior'] as const).flatMap((k) => (sources[k] ? [{ path: `prismora/${p.id}/${k}.${x}`, code: sources[k][x] }] : []));
  // An application template's behaviour starts the shell's, from the folder beside its own.
  if (sources.behavior?.ts.includes("'../app-shell/behavior'")) files.push(...shellFiles(opts.js));
  const page: SnippetOptions = { data: p.data, behavior: !!sources.behavior, registrations: sources.behavior?.registrations, from: opts.from ?? `./prismora/${p.id}` };
  return {
    ...about, styles: snippetSheets(p.source, page), code: snippet(p.source, framework, name, page), files,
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
    return { ...shell, framework, usage: 'Wrap props.children in <AppShell> inside +layout.tsx.', code: fyrqoRoute(shell.code, shell.styles, true) };
  }
  return scaffoldShellCode(framework, opts);
}

function scaffoldShellCode(framework: Framework = 'html', opts: ScaffoldOptions = {}) {
  const files = shellFiles(opts.js);
  const markup = shellLayout(CHILDREN);
  const layout: SnippetOptions = { behavior: true, registrations: PATTERN_SOURCES['app-shell']?.behavior?.registrations, from: opts.from ?? './prismora/app-shell' };
  return {
    id: 'app-shell', title: 'App shell', framework,
    description: 'Layout for an app: sidebar navigation, app bar with search and account menu, and the page. Sidebar, icon rail or drawer on the web; tab bar and labelled rail in native mode.',
    usage: framework === 'html'
      ? 'Put the page inside <main class="pm-app-content">.'
      : framework === 'angular'
        ? 'Add AppShellComponent to the imports of your root component and wrap <router-outlet /> in <app-app-shell>.'
        : 'Wrap your pages in <AppShell>…</AppShell>, in the root layout of your router. Change the navigation items, brand and account menu in the file.',
    styles: snippetSheets(markup, layout),
    code: layoutSnippet(markup, framework, 'AppShell', layout),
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
  if (typeof ui === 'string') { try { value = JSON.parse(ui); } catch (e) { return { valid: false, components: 0, problems: [`Not valid JSON: ${e instanceof Error ? e.message : String(e)}`] }; } }
  const { nodes, problems } = checkUi(value, uiPolicy(options));
  return { valid: problems.length === 0, components: nodes.length, problems };
}

export const PATTERN_IDS = PATTERNS.map((p) => p.id);
export { FRAMEWORKS, type Framework };
export { VERSION } from './version';

/** The page as JSX that stays on the server, and an island that starts the template's behaviour in it. */
function fyrqoRoute(code: string, sheets: readonly string[], shell = false) {
  const module = code.match(/^<script type="module">\n([\s\S]*?)<\/script>\n*/);
  const script = module?.[1] ?? '';
  const markup = htmlToJsx(code.slice(module?.[0].length ?? 0).replace('<!-- Your page goes here -->', CHILDREN), '        ').replace(CHILDREN, '{props.children}');
  const lines = script.split('\n').map((line) => line.trim()).filter(Boolean);
  // Init already places the foundation in the layout. Custom elements carry their own styles, the classes need their sheets.
  const imports = lines.filter((line) => line.startsWith('import ') && line !== "import '@prismora/elements/css';" && !/^import \{ (data|setup) \}/.test(line));
  imports.push(...sheets.map((sheet) => `import '${sheet}';`));
  const register = lines.filter((line) => line.startsWith('registerIcons(')).join('\n    ');
  const data = script.match(/import \{ data \} from '([^']+)';/)?.[1];
  const behavior = script.match(/import \{ setup \} from '([^']+)';/)?.[1];
  const start = [register, behavior && `const root = document.querySelector<HTMLElement>('[data-prismora-${shell ? 'shell' : 'page'}]')
    if (!root) return
    let stop: (() => void) | undefined
    let active = true
    void Promise.all([import('${behavior}')${data ? `, import('${data}')` : ''}]).then(([{ setup }${data ? ', { data }' : ''}]) => {
      if (active) stop = setup(root${data ? ', data' : ''})
    })
    return () => { active = false; stop?.() }`].filter(Boolean).map((line) => `\n    ${line}`).join('');
  return `import { onMount } from 'fyrqo'
${imports.join('\n')}

function BindTemplate() {
  'use island'
  onMount(() => {${start && `${start}\n  `}})
  return null
}

export default function ${shell ? "AppShell(props: import('fyrqo').ParentProps)" : 'Page()'} {
  return (
    <>
      <div data-prismora-${shell ? 'shell' : 'page'}="" class="pm-contents">
${markup}
      </div>
      <BindTemplate client:load />
    </>
  )
}
`;
}
