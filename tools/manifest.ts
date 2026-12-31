/**
 * Normalizes custom-elements.json (CEM analyzer output) into `components.json`:
 * a compact, framework-neutral, AI-friendly API description used by wrapper codegen,
 * the docs site, llms.txt and the MCP server.
 */
import { PLAIN_HTML } from '../packages/elements/src/plain';
import { isKey, isRecord } from '../packages/elements/src/utils/validate';
import { readJson } from './json';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { MOVED } from '../packages/cli/src/moved';
import { CONTEXT_ATTRS } from '../packages/elements/src/light-element';
import { camelCase } from '../packages/elements/src/utils/names';
import { INPUTS } from '../packages/elements/src/theme/inputs';
import type { ApiAttribute, ApiComponent, ApiCssProperty, ApiEvent, ApiManifest, ApiMember } from '../packages/elements/src/manifest';
export type { ApiAttribute, ApiComponent };

const pkg = join(import.meta.dir, '../packages/elements');

/* What the analyzer writes, as far as it is read here. */
type Declared = { name: string; inheritedFrom?: { name: string; module: string } };
type Field = Declared & { kind: string; static?: boolean; readonly?: boolean; privacy?: string; attribute?: string; deprecated?: boolean | string; description?: string; type?: { text: string } };
type Attribute = Declared & { translatable?: true; fieldName?: string; type?: { text: string }; default?: string; description?: string };
/** A type as the standard has it: its text, and where to import the names in it from (`start` and `end` are places in the text). */
interface TypeText { text: string; references?: { name: string; package: string; start: number; end: number }[] }
interface Declaration { kind: string; name: string; tagName?: string; description?: string; superclass?: { name: string }; attributes?: Attribute[]; members?: Field[]; events?: (ApiMember & { type?: TypeText })[]; slots?: ApiMember[]; cssParts?: ApiMember[]; cssProperties?: ApiCssProperty[] }
interface Module { path: string; declarations?: Declaration[] }

const isDeclaration = (v: unknown): v is Declaration => isRecord(v) && typeof v.kind === 'string' && typeof v.name === 'string'
  && [v.attributes, v.members].every((list) => list === undefined || (Array.isArray(list) && list.every((m) => isRecord(m) && typeof m.name === 'string')))
  && [v.events, v.slots, v.cssParts, v.cssProperties].every((list) => list === undefined || (Array.isArray(list) && list.every(isRecord)));
const isModule = (v: unknown): v is Module => isRecord(v) && typeof v.path === 'string' && (v.declarations === undefined || (Array.isArray(v.declarations) && v.declarations.every(isDeclaration)));
const { modules: written, ...head } = readJson(join(pkg, 'custom-elements.json'));
if (!Array.isArray(written) || !written.every(isModule)) throw new Error('custom-elements.json is not what the analyzer writes: run `bun run manifest`');
const cem = { ...head, modules: written };
// The analyzer lists modules in the order the file system returns them, which differs between runs and machines.
// Sorting by path keeps custom-elements.json stable: a diff then means the API changed (packages/elements/test/contract.test.ts).
cem.modules.sort((a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
// Restrict extraction to display copy. A string can also be a URL, opaque ID, submitted value or data key.
const COPY = new Set(['label', 'alt', 'heading', 'description', 'placeholder', 'hint', 'error', 'empty-text', 'results-group', 'summary-title', 'share-title', 'text']);

/** Types every component shares (`Tone`, `Size`, …) are declared here. */
const BASE = 'src/base.ts';
const CONTEXT = new Set<string>(CONTEXT_ATTRS);

const sources = new Map<string, string>();
/** A source file of the package, by its path in custom-elements.json (`src/components/tour.ts`); read once. */
function source(file: string): string {
  let text = sources.get(file);
  if (text === undefined) sources.set(file, (text = readFileSync(join(pkg, file), 'utf8')));
  return text;
}
/** The analyzer writes a module as `src/x.ts` in one place and `/src/x` in another. */
const modulePath = (m: string) => `${m.replace(/^\//, '').replace(/\.ts$/, '')}.ts`;

/** `{ a, type B, C as D }` → [name in this module, name where it comes from]. */
const specifiers = (list: string): [string, string][] =>
  list.split(',').map((s) => s.trim().replace(/^type\s+/, '')).filter(Boolean).map((s): [string, string] => { const [name = '', , alias = name] = s.split(/\s+/); return [alias, name]; });

const importMaps = new Map<string, Map<string, { file: string; name: string }>>();
/** What a module takes from its relative modules (imported or passed on): name → where it is declared. */
function imported(file: string): Map<string, { file: string; name: string }> {
  let out = importMaps.get(file);
  if (out) return out;
  importMaps.set(file, (out = new Map()));
  for (const [, list = '', from = ''] of source(file).matchAll(/^(?:import|export)\s+(?:type\s+)?\{([^}]*)\}\s*from\s*'(\.[^']+)'/gm)) {
    const path = join(dirname(file), from);
    const target = [`${path}.ts`, join(path, 'index.ts')].find((f) => existsSync(join(pkg, f)));
    if (target) for (const [local, name] of specifiers(list)) out.set(local, { file: target, name });
  }
  return out;
}

type Resolved = Pick<ApiAttribute, 'type' | 'values' | 'tsType'>;

/**
 * What a type name means in a module: read from its declaration there, or in the module it is imported from
 * (`Lang` of pm-code-block lives in src/highlight.ts). Read from the source so docs never drift from code.
 */
function declared(name: string, file: string, seen = new Set<string>()): Resolved | undefined {
  if (seen.has(`${file}:${name}`)) return undefined;
  seen.add(`${file}:${name}`);
  const src = source(file);
  const alias = new RegExp(`^(?:export\\s+)?type\\s+${name}\\s*=\\s*([^;]+);`, 'm').exec(src);
  if (alias) return resolveType(alias[1], file, `type ${name} (${file})`);
  if (new RegExp(`^(?:export\\s+)?(?:(?:abstract\\s+)?class|interface|type|enum)\\s+${name}\\b`, 'm').test(src)) return { type: 'json' };
  const from = imported(file).get(name);
  return from ? declared(from.name, from.file, seen) : undefined;
}

/** Split a type at a separator: `'a' | Foo<B | C> | (A | B)[]` has three members, since brackets, generics and strings keep theirs. */
function split(text: string, separator: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (ch === "'") i = text.indexOf("'", i + 1) < 0 ? text.length : text.indexOf("'", i + 1);
    else if ('([{<'.includes(ch)) depth++;
    // `=>` is an arrow, not the end of a generic.
    else if (')]}'.includes(ch) || (ch === '>' && text[i - 1] !== '=')) depth--;
    else if (ch === separator && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out.map((p) => p.trim()).filter(Boolean);
}

/** The strings of the constant list a `(typeof NAME)[number]` type names, declared in `file` as `const NAME = [...] as const`. */
function listed(type: string, file: string, where: string): string[] {
  const name = /\(typeof\s+(\w+)\)/.exec(type)?.[1] ?? '';
  const list = new RegExp(`^(?:export\\s+)?const\\s+${name}\\s*=\\s*\\[([^\\]]*)\\]\\s*as\\s+const`, 'm').exec(source(file));
  if (!list) throw new Error(`${where}: ${type} names no \`const ${name} = [...] as const\` in ${file}.`);
  return [...(list[1] ?? '').matchAll(/'([^']*)'/g)].map((m) => m[1] ?? '');
}

/** Object types of the platform (and Lit) that need no declaration in the package. */
const BUILT_IN = /^(Date|File|Blob|URL|RegExp|Map|Set|Node|Element|HTML\w*Element|TemplateResult)$/;
/** The platform's own, as the detail of an event names them. */
const PLATFORM = /^(?:Date|File|Blob|URL|Node|Element|EventTarget|HTML\w*Element)$/;

/** The manifest type of a TypeScript type as written in `file`. `where` names the attribute in error messages. */
function resolveType(text = 'string', file = BASE, where = text): Resolved {
  const parts = split(text, '|').filter((p) => p !== 'undefined' && p !== 'null');
  const values = new Set<string>();
  let kind: ApiAttribute['type'] = 'string';
  for (const p of parts) {
    if (/^'.*'$/.test(p)) values.add(p.slice(1, -1));
    else if (p === 'boolean') kind = 'boolean';
    else if (p === 'number') kind = 'number';
    // A field name of a type parameter (`keyof R & string`, the row key of a generic table): text in HTML, and in the
    // wrappers the element's own type, so a name that is not a field of the app's row type does not compile.
    else if (/^keyof\s+[A-Z]\w*(\s*&\s*string)?$/.test(p)) return { type: 'string', tsType: parts.join(' | ') };
    // The items of a constant list (`(typeof SIZES)[number]`, with `const SIZES = ['xs', …] as const`): its strings.
    else if (/^\(typeof\s+\w+\)\[number\]$/.test(p)) for (const v of listed(p, file, where)) values.add(v);
    // Arrays, records, object literals and generic types are set as properties (or JSON in the attribute).
    else if (/\[\]$|^\{|^\(|^[A-Z]\w*<.*>$/.test(p) || BUILT_IN.test(p)) return { type: 'json', tsType: parts.join(' | ') };
    else if (/^[A-Z]\w*$/.test(p)) {
      // A named type is a string union (an enum) or an object type. Guessing "object" for a name this build cannot
      // read once turned the `Lang` and `QrLevel` unions into JSON attributes, so an unknown name stops the build.
      const d = declared(p, file) ?? declared(p, BASE);
      if (!d) throw new Error(`${where}: type ${p} is not declared in ${file}, a module it imports or ${BASE}. Declare it as a string-literal union (type ${p} = 'a' | 'b') for an enum, or as an interface or object type for a JSON property.`);
      if (d.type === 'json') return { type: 'json', tsType: parts.join(' | ') };
      if (d.type === 'enum') for (const v of d.values ?? []) values.add(v);
      else if (d.type !== 'string') kind = d.type;
    }
  }
  // A numeric field can accept an HTML keyword too, such as step="any".
  // Its literals describe the extra cases, not every allowed value.
  if (kind === 'number' && values.size) return { type: kind, tsType: parts.join(' | ') };
  if (values.size) return { type: 'enum', values: [...values] };
  return { type: kind };
}

/** Properties a class offers without an attribute: `name: { attribute: false }` in its `static properties`, and public
 * accessors with a setter (`get values()` / `set values(v)`, a view of another property). */
function propertyOnly(className: string, file: string): Set<string> {
  const out = new Set<string>();
  const src = source(file);
  const start = src.search(new RegExp(`\\bclass ${className}\\b`));
  if (start < 0) return out;
  const next = src.slice(start + 1).search(/^(?:export\s+)?(?:abstract\s+)?class\s/m);
  const body = next < 0 ? src.slice(start) : src.slice(start, start + 1 + next);
  // A public get / set pair: settable from outside, so a wrapper offers it as a property.
  // One marked @deprecated in the comment just above its getter is left out: a wrapper should not offer it.
  const deprecated = new Set<string>();
  for (const [, name = ''] of body.matchAll(/^\s+set\s+(\w+)\s*\(/gm)) {
    const get = body.search(new RegExp(`^\\s+get\\s+${name}\\s*\\(`, 'm'));
    if (get < 0) continue;
    const doc = body.slice(0, get).match(/\/\*\*(?:(?!\*\/)[\s\S])*\*\/\s*$/)?.[0] ?? '';
    (/@deprecated/.test(doc) ? deprecated : out).add(name);
  }
  const at = body.search(/\bstatic\s+(?:override\s+)?properties\b/);
  const open = at < 0 ? -1 : body.indexOf('{', body.indexOf('=', at));
  if (open < 0) return out;
  let depth = 0;
  let end = open;
  for (let i = open; i < body.length; i++) {
    if (body[i] === '{') depth++;
    else if (body[i] === '}' && --depth === 0) { end = i; break; }
  }
  for (const [, name = '', options = ''] of body.slice(open + 1, end).matchAll(/(\w+)\s*:\s*\{([^{}]*)\}/g)) if (/\battribute\s*:\s*false\b/.test(options) && !deprecated.has(name)) out.add(name);
  return out;
}

/** Names of the type parameters of a class or an event map: `class PmTable<R extends Row = Row>` → ['R']. */
function typeParameters(className: string, file: string): string[] {
  const src = source(file);
  const start = new RegExp(`\\b(?:class|interface) ${className}<`).exec(src);
  if (!start) return [];
  const open = start.index + start[0].length;
  let depth = 1;
  let end = open;
  for (; end < src.length && depth > 0; end++) {
    if (src[end] === '<') depth++;
    else if (src[end] === '>' && src[end - 1] !== '=') depth--;
  }
  return split(src.slice(open, end - 1), ',').map((p) => p.split(/\s/)[0] ?? '');
}

/** State a parent element keeps on its children (`step.index = i` in pm-steps): written by the module on another element, so not for apps to set. */
const parentManaged = (name: string, file: string) => new RegExp(`(?<![\\w.#$])(?!this\\.)[\\w$]+\\.${name}\\s*=(?!=)`).test(source(file));

/** Element classes: a module exports them (and the interfaces merged into them), but they are not data types. */
const CLASSES = new Set<string>(cem.modules.flatMap((m) => (m.declarations ?? []).filter((d) => d.kind === 'class').map((d) => d.name)));

/** Types a module exports for its data: declared there (`export interface TourStep`) or passed on (`export type { Row } from …`). */
function exportedTypes(file: string): string[] {
  const src = source(file);
  const names = [...src.matchAll(/^export\s+(?:interface|type)\s+(\w+)/gm)].map((m) => m[1] ?? '');
  for (const [, onlyTypes, list = ''] of src.matchAll(/^export\s+(type\s+)?\{([^}]*)\}/gm)) {
    const typed = onlyTypes ? list : list.split(',').filter((s) => /^\s*type\s/.test(s)).join(',');
    names.push(...specifiers(typed).map(([name]) => name));
  }
  return [...new Set(names)].filter((n) => !CLASSES.has(n));
}
/** Exported types a type text names that the module itself only imports (`TableColumn` of pm-table, from src/table-core.ts). */
function importedTypes(text: string, file: string): string[] {
  return [...text.matchAll(/\b[A-Z]\w*\b/g)].map((m) => m[0]).filter((n) => {
    const from = imported(file).get(n);
    return !!from && from.name === n && exportedTypes(from.file).includes(n);
  });
}

const parsed = new Map<string, ts.SourceFile>();
function syntax(file: string) {
  let sf = parsed.get(file);
  if (!sf) parsed.set(file, (sf = ts.createSourceFile(file, source(file), ts.ScriptTarget.Latest, true)));
  return sf;
}

// The analyzer appends " | undefined" to optional fields even when already
// present. For a callback this can also change the return type in the docs.
function propertyType(file: string, owner: string, name: string): string | undefined {
  const sf = syntax(file);
  const decl = sf.statements.find((s): s is ts.ClassDeclaration => ts.isClassDeclaration(s) && s.name?.text === owner);
  for (const member of decl?.members ?? []) {
    if (!ts.isPropertyDeclaration(member) || !member.type || member.name.getText(sf) !== name) continue;
    const type = member.type;
    const text = type.getText(sf).replace(/\s+/g, ' ');
    if (!member.questionToken || (ts.isUnionTypeNode(type) && type.types.some((t) => t.kind === ts.SyntaxKind.UndefinedKeyword))) return text;
    return ts.isFunctionTypeNode(type) ? `(${text}) | undefined` : `${text} | undefined`;
  }
}

/** The type of an event's detail as written, and the file it is written in. */
interface Detail { text: string; file: string }
/**
 * The entries of an event map (`export interface PmInputEvents extends PmFormControlEvents { 'pm-clear': void }`):
 * event → the type of its detail. What the map extends is read first, so its own entries win.
 */
function eventMap(name: string, file: string): Map<string, Detail> | undefined {
  const sf = syntax(file);
  const decl = sf.statements.find((s): s is ts.InterfaceDeclaration => ts.isInterfaceDeclaration(s) && s.name.text === name);
  if (!decl) { const from = imported(file).get(name); return from ? eventMap(from.name, from.file) : undefined; }
  const out = new Map<string, Detail>();
  for (const clause of decl.heritageClauses ?? []) for (const t of clause.types) {
    const base = ts.isIdentifier(t.expression) && !t.typeArguments ? eventMap(t.expression.text, file) : undefined;
    if (!base) throw new Error(`${file}: ${name} extends ${t.getText(sf)}, which this build cannot read. An event map extends another event map by its name.`);
    for (const [event, detail] of base) out.set(event, detail);
  }
  for (const m of decl.members) {
    if (!ts.isPropertySignature(m) || !m.type || m.questionToken || !(ts.isStringLiteral(m.name) || ts.isIdentifier(m.name))) throw new Error(`${file}: every member of ${name} must be \`'pm-event': Detail\` (\`void\` when the event carries nothing), not \`${m.getText(sf)}\`.`);
    out.set(m.name.text, { text: m.type.getText(sf).replace(/\s+/g, ' '), file });
  }
  return out;
}

/** Every class the analyzer saw: its module and the class it extends. */
const classes = new Map<string, { file: string; superclass?: string | undefined }>(cem.modules.flatMap((m) =>
  (m.declarations ?? []).filter((d) => d.kind === 'class').map((d) => [d.name, { file: m.path, superclass: d.superclass?.name }] as const)));
// A base class the analyzer did not read would take its attributes, methods and form association with it, silently.
/** What is not ours to read (`NativeElement` is HTMLElement, or an empty class on a server). */
const PLATFORM_CLASSES = new Set(['LitElement', 'HTMLElement', 'NativeElement', 'Event', 'CustomEvent', 'Error', 'EventTarget']);
for (const [name, { file, superclass }] of classes) {
  if (superclass && !classes.has(superclass) && !PLATFORM_CLASSES.has(superclass)) throw new Error(`${file}: ${name} extends ${superclass}, which is in no file that "bun run manifest" reads. Add its file as a --globs there (package.json).`);
}
/** The event map of a class: `<ClassName>Events` in its module, or else the map of the class it extends (`PmDrawer` fires what `PmDialog` fires). */
function eventsOf(className: string): { name: string; file: string; map: Map<string, Detail> } | undefined {
  for (let name: string | undefined = className; name; name = classes.get(name)?.superclass) {
    const file = classes.get(name)?.file;
    const map = file ? eventMap(`${name}Events`, file) : undefined;
    if (file && map) return { name: `${name}Events`, file, map };
  }
  return undefined;
}

/**
 * What the package root exports: the name in its module → the name an app imports. The root may give one a clearer name
 * (`Controller` of pm-theme-switch is `ThemeSwitchController`).
 */
const rootNames = new Map([...source('src/index.ts').matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)].flatMap(([, list = '']) => specifiers(list).map(([exported, name]) => [name, exported] as const)));

/** Types of TypeScript itself, which every tool that reads types knows. */
const UTILITY = /^(?:Record|Partial|Required|Readonly|Pick|Omit|Array|Promise)$/;
/**
 * The type of an event for the standard file. A tool that types a handler from it (`CustomEvent<{ item: KanbanItem }>`)
 * knows none of our names: each has a reference that says where it is imported from. A name for a list of values is
 * written out, as in an attribute, and the row type of a generic element is the app's own: `any`.
 */
function eventType(detail: Detail | undefined, generic: string[]): TypeText {
  let text = 'CustomEvent<';
  let from = 0;
  const references: NonNullable<TypeText['references']> = [];
  const { text: written, file } = detail ?? { text: 'void', file: BASE };
  // Names of types: not a text between quotes, and not the name of a field.
  for (const { 0: name, index } of written.matchAll(/'[^']*'|\b[A-Z]\w*\b(?!\??\s*:)/g)) {
    if (name.startsWith("'") || UTILITY.test(name)) continue;
    text += written.slice(from, index);
    from = index + name.length;
    const values = generic.includes(name) || PLATFORM.test(name) ? undefined : declared(name, file)?.values;
    const known = PLATFORM.test(name) ? name : rootNames.get(name);
    const own = generic.includes(name) ? 'any' : values?.map((v) => `'${v}'`).join(' | ') ?? known;
    if (!own) throw new Error(`${file}: the detail of an event names ${name}, which src/index.ts does not export. Export it there as a type, or write the detail out.`);
    if (own === known) references.push({ name: own, package: PLATFORM.test(name) ? 'global:' : '@prismora/elements', start: text.length, end: text.length + own.length });
    text += own;
  }
  text += `${written.slice(from)}>`;
  return { text, ...(references.length ? { references } : {}) };
}

/** The events that a class asks with, its own and those of what it extends: `emit('pm-close', …, { cancelable: true })`. */
function questionsOf(className: string): Set<string> {
  const asks = new Set<string>();
  const look = (node: ts.Node): void => {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
      const [name] = node.arguments ?? [];
      const options = node.arguments?.at(-1);
      if (name && ts.isStringLiteral(name) && options && ts.isObjectLiteralExpression(options)
        && options.properties.some((p) => ts.isPropertyAssignment(p) && p.name.getText() === 'cancelable' && p.initializer.kind !== ts.SyntaxKind.FalseKeyword)) asks.add(name.text);
    }
    ts.forEachChild(node, look);
  };
  for (let name: string | undefined = className; name; name = classes.get(name)?.superclass) {
    const file = classes.get(name)?.file;
    const decl = file ? syntax(file).statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === name) : undefined;
    if (decl) look(decl);
  }
  return asks;
}

/**
 * Meaning of attributes shared by many components, used only when a component does not document its own.
 * Component-specific behaviour must be documented in the component's JSDoc (the docs test enforces a description).
 */
const SHARED_DOCS: Record<string, string> = {
  disabled: 'Not interactive (and not submitted, for form controls).',
  value: 'Current value.',
  name: 'Form field name: the value is submitted under it.',
  label: 'Accessible name (and visible label where the component shows one).',
  hint: 'Help text under the field, linked to it for screen readers.',
  required: 'The form cannot be submitted until this has a value.',
  readonly: 'Focusable and submitted, but not editable.',
  'hide-label': 'Hide the label visually; it stays the accessible name.',
  placeholder: 'Hint text shown while empty (not a replacement for `label`).',
  min: 'Lowest allowed value.',
  max: 'Highest allowed value.',
  step: 'Increment between allowed values.',
  heading: 'Title text.',
  description: 'Supporting text under the title.',
  open: 'Whether it is open. Set to open or close it; changes when the user opens or closes it.',
  orientation: 'Layout and arrow-key direction: horizontal or vertical.',
  variant: 'Visual style.',
  'empty-text': 'Text shown when there is nothing to list.',
  selected: 'Whether this item is selected.',
  multiple: 'Allow more than one value.',
  locale: 'BCP 47 locale for formatting (default: the page language).',
  href: 'Link target: renders a link instead of a button.',
  checked: 'Whether it is on (submitted with the form when on).',
  indeterminate: 'Mixed state (neither on nor off), e.g. a "select all" with some items selected.',
  autocomplete: 'Browser autofill hint (the HTML `autocomplete` token).',
  maxlength: 'Maximum number of characters.',
  minlength: 'Minimum number of characters.',
  'show-value': 'Show the current value next to the control.',
  'mobile-variant': 'Layout on phones when native mobile is on.',
  shape: 'Outline shape.',
  expanded: 'Whether its children are shown.',
  loading: 'Show a loading state (and mark the region busy for assistive tech).',
  striped: 'Shade alternate rows.',
  range: 'Select a start and end date instead of one date.',
  type: 'Native type of the underlying control.',
};

/** The same for parts: `@csspart name - …` in the element's own JSDoc wins. */
const SHARED_PARTS: Record<string, string> = {
  base: 'The outer box of the element.',
  field: 'The box around the label, the control and the text under it.',
  label: 'The label.',
  hint: 'The help text under the control.',
  error: 'The error message under the control.',
  control: 'The native control.',
  popup: 'The panel that opens.',
  trigger: 'The button that opens the panel.',
  value: 'The value.',
  heading: 'The heading.',
  title: 'The heading.',
  description: 'The description text.',
  body: 'The box around the content.',
  start: 'The box around the `start` slot.',
  end: 'The box around the `end` slot.',
  icon: 'The box around the icon.',
  actions: 'The row of buttons.',
  status: 'The status.',
  clear: 'The button that empties it.',
  scroll: 'The part that scrolls.',
  tooltip: 'The box with the values of the point under the pointer.',
  'scroll-button': 'The arrow at each end of a row that is too long.',
};

/** The shared text of an attribute. `size` names the sizes this component has, not the full scale. */
function shared(name: string, values?: string[]): string | undefined {
  if (name !== 'size' || !values?.length) return SHARED_DOCS[name] ?? (name === 'size' ? 'Size.' : undefined);
  return `Size: ${values.slice(0, -1).join(', ')}${values.length > 1 ? ' or ' : ''}${values[values.length - 1]}${values.includes('md') ? ' (md when not set)' : ''}.`;
}

/** The context attributes as `PmElement` declares them (base.ts): types and text for the light-DOM elements that take them. */
const pmElement = cem.modules.find((m) => modulePath(m.path) === BASE)?.declarations?.find((x) => x.name === 'PmElement');
const contextOfBase: ApiAttribute[] = (pmElement?.attributes ?? []).filter((a) => CONTEXT.has(a.name)).map((a) => {
  const text = a.description ?? (pmElement?.members ?? []).find((m) => m.name === (a.fieldName ?? a.name))?.description;
  return { name: a.name, property: a.fieldName ?? a.name, ...resolveType(a.type?.text, BASE, `PmElement ${a.name}`), ...(text ? { description: text } : {}), context: true };
});

/** The top-level declarations of a module that go by a name, and the text of the templates in them. */
const statementsOf = (name: string, file: string) => syntax(file).statements.filter((s) =>
  ((ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) && s.name?.text === name)
  || (ts.isVariableStatement(s) && s.declarationList.declarations.some((d) => d.name.getText() === name)));
const ELEMENTS = new Set(cem.modules.flatMap((m) => (m.declarations ?? []).filter((d) => d.tagName).map((d) => d.name)));

/** The words an expression writes out itself: both sides of a condition, and what stands around a `${…}`. */
const writtenWords = (node: ts.Node): string[] => ts.isConditionalExpression(node) ? [node.whenTrue, node.whenFalse].flatMap(writtenWords)
  : ts.isStringLiteralLike(node) ? node.text.split(/\s+/).filter(Boolean)
    : ts.isTemplateExpression(node) ? node.head.text.split(/\s+/).filter(Boolean) : [];

/**
 * The parts that something draws in its shadow root: those in its own templates, and those of what it extends and of
 * every helper it calls (`rowArrow()`, the messages under a field). Another element has parts of its own.
 */
function drawnParts(name: string, file: string, out = new Set<string>(), seen = new Set<string>()): Set<string> {
  if (seen.has(`${file}:${name}`)) return out;
  seen.add(`${file}:${name}`);
  const statements = statementsOf(name, file);
  if (!statements.length) {
    const from = imported(file).get(name);
    return from ? drawnParts(from.name, from.file, out, seen) : out;
  }
  const look = (node: ts.Node): void => {
    if (ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      for (const [, quoted, bare] of node.text.matchAll(/\spart=(?:"([^"]+)"|([\w-]+))/g)) for (const part of (quoted ?? bare ?? '').split(/\s+/)) if (part) out.add(part);
      // A name that is worked out: the words written in it (`which ? 'thumb-high' : 'thumb-low'`, `select ${key}`).
      if (/\spart=$/.test(node.text) && !ts.isNoSubstitutionTemplateLiteral(node)) {
        const spans = ts.isTemplateExpression(node.parent) ? node.parent.templateSpans
          : ts.isTemplateSpan(node.parent) && ts.isTemplateExpression(node.parent.parent) ? node.parent.parent.templateSpans : [];
        const value = spans[ts.isTemplateHead(node) ? 0 : spans.findIndex((span) => span.literal === node) + 1]?.expression;
        const words = value ? writtenWords(value) : [];
        if (!words.length) throw new Error(`${file}: ${name} draws a part whose name nobody can read. Write it in the template.`);
        for (const word of words) out.add(word);
      }
    } else if (ts.isTypeNode(node)) return;
    else if (ts.isHeritageClause(node)) { for (const type of node.types) if (ts.isIdentifier(type.expression)) drawnParts(type.expression.text, file, out, seen); return; }
    else if (ts.isIdentifier(node) && !ELEMENTS.has(node.text) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) drawnParts(node.text, file, out, seen);
    ts.forEachChild(node, look);
  };
  for (const statement of statements) look(statement);
  return out;
}

/** The elements a setting is for: those it names, and those whose class it names (`.pm-marquee-view` is of `pm-marquee`). */
const TAGS = cem.modules.flatMap((m) => (m.declarations ?? []).flatMap((d) => d.tagName ?? [])).sort((a, b) => b.length - a.length);
const readsInput = new Map<string, { about: ApiCssProperty; of: Set<string | undefined> }>(INPUTS.map((i) => [i.token, {
  about: { name: i.token, syntax: i.syntax, default: typeof i.default === 'string' ? i.default : i.default.join(' | '), description: i.about },
  of: new Set((i.for.match(/(?<![\w-])pm-[a-z-]+/g) ?? []).map((word) => TAGS.find((tag) => word === tag || word.startsWith(`${tag}-`)))),
}]));

/** The type of an attribute with its values written out: a name of ours (`Tone`) says nothing to another tool. */
const typeText = (a: ApiAttribute): string => a.tsType ?? (a.values?.length ? a.values.map((v) => `'${v}'`).join(' | ') : a.type);

const components: ApiComponent[] = [];
/** Parts that are drawn and not described, and the other way round. */
const partsDrift: string[] = [];
/** Property-only properties left out because the element's parent sets them (listed in the build output). */
const managed: string[] = [];
/** Elements whose `@fires` tags and event map name different events. */
const drift: string[] = [];
/** Public fields that are neither an attribute's nor in `static properties`, nor a pair of `get` and `set`. */
const unlisted: string[] = [];
for (const mod of cem.modules) {
  for (const d of mod.declarations ?? []) {
    if (!d.tagName) continue;
    const file = mod.path;
    // A type name is read where the member is declared: an inherited `size` is written in form-control.ts, not here.
    const home = (m: Declared) => (m.inheritedFrom ? modulePath(m.inheritedFrom.module) : file);
    const doc: string = d.description ?? '';
    // The analyzer leaves the tags out, so an `@` in its text is text (`ada@example.com`), and the examples are read here.
    const decl = syntax(file).statements.find((s) => ts.isClassDeclaration(s) && s.name?.text === d.name);
    const examples = (decl ? ts.getJSDocTags(decl) : []).filter((tag) => tag.tagName.text === 'example').map((tag) => ts.getTextOfJSDocComment(tag.comment)?.trim() ?? '');
    const description = doc.trim();
    const fields: Field[] = d.members ?? [];
    const attributes: ApiAttribute[] = (d.attributes ?? [])
      .filter((a) => !a.name.startsWith('_'))
      .map((a) => {
        const field = fields.find((m) => m.name === (a.fieldName ?? a.name));
        // An attribute that the class reads itself (`observedAttributes`) has the type of its property.
        const written = a.type?.text ?? field?.type?.text;
        if (!written) throw new Error(`<${d.tagName}> ${a.name} has no type: declare its property, or document it with \`@attr {type} ${a.name}\`.`);
        const type = resolveType(written, home(a), `${d.tagName} ${a.name}`);
        const text = a.description ?? field?.description ?? shared(a.name, type.values);
        if (type.type === 'string' && (COPY.has(a.name) || a.name.endsWith('-label'))) a.translatable = true;
        else delete a.translatable;
        return {
          name: a.name,
          ...(a.translatable ? { translatable: true as const } : {}),
          // An attribute documented with `@attr` has no field: its property is the attribute's name in camel case.
          property: a.fieldName ?? camelCase(a.name),
          ...type,
          ...(a.default ? { default: a.default.replace(/^'|'$/g, '') } : {}),
          ...(text ? { description: text } : {}),
          ...(CONTEXT.has(a.name) ? { context: true } : {}),
          // Read from how the source declares it (`mobile: INHERITED`, or `converter: inheritedBoolean`), not from a list of names.
          ...(new RegExp(`(?:\\b${a.fieldName ?? camelCase(a.name)}|['"]${a.name}['"]): (?:INHERITED\\b|\\{[^}]*converter: inheritedBoolean)`).test(source(home(a))) ? { inherited: true } : {}),
        };
      });
    // A light-DOM element given the theme attributes by `contextAttributes(PmX)` (light-element.ts) lists them as PmElement does.
    if (new RegExp(`^contextAttributes\\(${d.name}\\b`, 'm').test(source(file))) {
      for (const a of contextOfBase) if (!attributes.some((b) => b.name === a.name)) attributes.push(a);
    }
    // Properties with no attribute. The analyzer lists every public field, so each one is checked against the
    // class's `static properties`: a plain getter or an internal field is not something a wrapper should offer.
    const withAttribute = new Set(attributes.map((a) => a.property));
    const settable = fields.filter((m) => m.kind === 'field' && !m.static && !m.readonly && (!m.privacy || m.privacy === 'public') && !m.attribute && !/^[_#]/.test(m.name) && !withAttribute.has(m.name));
    const propertyFields = settable.filter((m) => propertyOnly(m.inheritedFrom?.name ?? d.name, home(m)).has(m.name));
    // An app can set these as well, and no wrapper, no table of the docs and no tool would know of them.
    unlisted.push(...settable.filter((m) => !propertyFields.includes(m) && !m.deprecated && !parentManaged(m.name, home(m))).map((m) => `<${d.tagName}> (${file}): ${m.name}`));
    const properties: ApiComponent['properties'] = [];
    for (const m of propertyFields) {
      if (parentManaged(m.name, home(m))) managed.push(`${d.tagName}.${m.name}`);
      else {
        const tsType = propertyType(home(m), m.inheritedFrom?.name ?? d.name, m.name) ?? m.type?.text;
        properties.push({ name: m.name, ...(tsType ? { tsType } : {}), ...(m.description ? { description: m.description } : {}) });
      }
    }
    // An event is written twice on purpose: `@fires` says what it means, the `Pm…Events` map types its detail. A name
    // in one and not in the other is how the two drift apart, so it stops the build.
    const typed = eventsOf(d.name);
    // `'pm-input': never` in a map says the element does not fire what its base class documents (a checkbox is
    // toggled, not typed in): the event is left out, so no wrapper offers a handler or binds a model to it.
    const never = new Set([...(typed?.map ?? [])].filter(([, detail]) => detail.text === 'never').map(([event]) => event));
    for (const event of never) typed?.map.delete(event);
    const fired: ApiMember[] = (d.events ?? []).filter((e) => e.name?.startsWith('pm-') && !never.has(e.name));
    const untyped = fired.filter((e) => !typed?.map.has(e.name)).map((e) => e.name);
    const undocumented = [...(typed?.map.keys() ?? [])].filter((event) => !fired.some((e) => e.name === event));
    if (untyped.length) drift.push(`<${d.tagName}> (${file}): ${untyped.map((e) => `@fires ${e}`).join(', ')} ${typed ? `not in ${typed.name}` : `but no ${d.name}Events interface`}. Add ${untyped.map((e) => `'${e}'`).join(', ')} with the type of its detail, or remove the tag.`);
    if (undocumented.length) drift.push(`<${d.tagName}> (${file}): ${typed?.name} has ${undocumented.map((e) => `'${e}'`).join(', ')} but ${d.name} has no ${undocumented.map((e) => `@fires ${e}`).join(', ')}. Document it in the class comment, or remove the entry.`);
    const asks = questionsOf(d.name);
    const events: ApiEvent[] = fired.map((e) => ({ name: e.name, description: e.description, detail: typed?.map.get(e.name)?.text, ...(asks.has(e.name) ? { cancelable: true as const } : {}) }));
    const drawn = drawnParts(d.name, file);
    const described = new Map((d.cssParts ?? []).map((p) => [p.name, p.description]));
    const parts: ApiMember[] = [...drawn].sort().map((name) => ({ name, description: described.get(name) ?? SHARED_PARTS[name] }));
    const silent = parts.filter((p) => !p.description).map((p) => `@csspart ${p.name}`);
    if (silent.length) partsDrift.push(`<${d.tagName}> (${file}) draws ${silent.join(', ')} without a description`);
    const gone = [...described.keys()].filter((name) => !drawn.has(name));
    if (gone.length) partsDrift.push(`<${d.tagName}> (${file}) describes ${gone.join(', ')} and draws no such part`);
    // The standard file says the same as components.json: editors, Storybook and frameworks read that one.
    // The analyzer takes the private state of an element for attributes as well.
    if (d.attributes) d.attributes = d.attributes.filter((a) => !a.name.startsWith('_'));
    for (const a of d.attributes ?? []) {
      const read = attributes.find((x) => x.name === a.name);
      if (!read) continue;
      a.type = { text: typeText(read) };
      if (read.description) a.description = read.description;
    }
    d.events = events.map(({ name, description }) => ({ name, type: eventType(typed?.map.get(name), typed ? typeParameters(typed.name, typed.file) : []), ...(description ? { description } : {}) }));
    d.cssParts = parts;
    const twice = (d.cssProperties ?? []).filter((p) => readsInput.has(p.name)).map((p) => p.name);
    if (twice.length) partsDrift.push(`<${d.tagName}> (${file}) describes ${twice.join(', ')} again: that is done in src/theme/inputs.ts`);
    const cssProperties = [...[...readsInput.values()].filter((i) => i.of.has(d.tagName)).map((i) => i.about), ...(d.cssProperties ?? [])];
    d.cssProperties = cssProperties;
    const generic = typeParameters(d.name, file);
    const dataTypes = [...attributes.filter((a) => a.type === 'json').map((a) => a.tsType ?? ''), ...propertyFields.map((m) => m.type?.text ?? '')];
    const ownClass = new RegExp(`^ownClass\\(${d.name}, '(pm-[\\w-]+)'\\);`, 'm').exec(source(file))?.[1];
    components.push({
      tag: d.tagName,
      className: d.name,
      ...(generic.length ? { typeParameters: generic } : {}),
      module: `@prismora/elements/${file.replace(/^src\/components\//, '').replace(/\.ts$/, '')}`,
      description,
      formAssociated: (d.members ?? []).some((m) => m.name === 'formAssociated' && m.static),
      ...(new RegExp(`^writesChildren\\(${d.name}\\);`, 'm').test(source(file)) ? { writesChildren: true as const } : {}),
      ...(ownClass ? { ownClass } : {}),
      attributes,
      properties,
      events,
      slots: (d.slots ?? []).map((s: { name: string; description?: string | undefined }) => ({ name: s.name, description: s.description })),
      parts,
      cssProperties,
      methods: (d.members ?? [])
        .filter((m: { kind: string; privacy?: string | undefined; name: string; static?: boolean | undefined }) => m.kind === 'method' && !m.privacy && !m.static && !m.name.startsWith('#') && !['render', 'connectedCallback', 'disconnectedCallback', 'attributeChangedCallback', 'formResetCallback', 'formStateRestoreCallback', 'formDisabledCallback'].includes(m.name))
        .map((m: { name: string }) => m.name),
      // An element that fires what its base class does (pm-switch, pm-drawer) lists the map it inherits.
      types: [...new Set([...exportedTypes(file), ...(events.length && typed && typed.file !== file ? [typed.name] : []), ...dataTypes.flatMap((t) => importedTypes(t, file))])],
      examples,
      ...(isKey(PLAIN_HTML, d.tagName) ? { plainHtml: PLAIN_HTML[d.tagName] } : {}),
    });
  }
}
components.sort((a, b) => a.tag.localeCompare(b.tag));
const unknown = Object.keys(PLAIN_HTML).filter((tag) => !components.some((c) => c.tag === tag));
if (unknown.length) throw new Error(`packages/elements/src/plain.ts names what is no element: ${unknown.join(', ')}.`);
if (unlisted.length) throw new Error(`An app can set what is in no manifest and in no wrapper. Make it a \`get\` and a \`set\`, or private (\`#name\`):\n  ${unlisted.join('\n  ')}`);
if (drift.length) throw new Error(`The events of ${drift.length === 1 ? 'an element' : 'some elements'} are not the same in the \`@fires\` tags and in the \`Pm…Events\` interface:\n  ${drift.join('\n  ')}`);

if (partsDrift.length) throw new Error(`The parts and custom properties of ${partsDrift.length === 1 ? 'an element' : 'some elements'} are not those written down. A part needs \`@csspart name - what it is\` in the JSDoc of the class:\n  ${partsDrift.join('\n  ')}`);
// `emit(name)` of a class that others extend is no event called "name".
for (const { declarations } of cem.modules) for (const d of declarations ?? []) if (!d.tagName && d.events) {
  const typed = eventsOf(d.name);
  d.events = d.events.filter((e) => e.name?.startsWith('pm-')).map((e) => (typed?.map.has(e.name) ? { ...e, type: eventType(typed.map.get(e.name), []) } : e));
  if (!d.events.length) delete d.events;
}

// Apps and the wrapper packages take data types from the package root, so a type missing there is a type nobody can import.
const unexported = components.flatMap((c) => c.types.filter((t) => !rootNames.has(t)).map((t) => `${t} (${c.module.replace('@prismora/elements/', '')})`));
if (unexported.length) throw new Error(`packages/elements/src/index.ts does not export these types of its elements: ${[...new Set(unexported)].join(', ')}. Add them as \`export type { … }\`.`);
for (const c of components) c.types = c.types.map((t) => rootNames.get(t) ?? t);

/*
 * What an element takes from a theme (`components` of a theme config): its class names itself (`static componentName =
 * 'button'`), and takes its design-context attributes and each prop in its `themed` list or read with
 * `defaultFor('…')`. The type of the config is written from this (component-defaults.ts, below), and the command line
 * and the MCP server name a prop that no element reads.
 */
for (const c of components) {
  const file = join('src/components', `${c.module.replace('@prismora/elements/', '')}.ts`);
  if (!existsSync(join(pkg, file))) continue;
  const all = source(file);
  // The element's own class body: a module may hold several elements (an accordion and its items).
  const start = all.search(new RegExp(`class ${c.className}\\b`));
  if (start < 0) continue;
  const next = all.slice(start + 1).search(/\n(?:export )?class /);
  const text = next < 0 ? all.slice(start) : all.slice(start, start + 1 + next);
  const name = /static (?:override )?componentName = '([a-z-]+)'/.exec(text)?.[1];
  if (!name) continue;
  // The props it reads from the theme: its `themed` list (mirrored to data-*), and any it reads itself.
  const themed = /static (?:override )?themed = \[([^\]]*)\]/.exec(text)?.[1] ?? '';
  const read = new Set([...text.matchAll(/defaultFor\('([a-zA-Z]+)'\)/g), ...themed.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1] ?? ''));
  const props = c.attributes.filter((a) => a.context || read.has(a.property)).map((a) => a.property);
  if (!props.length) continue;
  if (components.some((other) => other.themed?.name === name)) throw new Error(`Two elements take theme defaults as '${name}': give each its own componentName`);
  c.themed = { name, props };
}

writeFileSync(join(pkg, 'custom-elements.json'), `${JSON.stringify(cem, null, 2)}\n`);

const out: ApiManifest = {
  name: '@prismora/elements',
  moved: MOVED,
  contextAttributes: Object.fromEntries(
    CONTEXT_ATTRS.map((key) => {
      const t = key.charAt(0).toUpperCase() + key.slice(1);
      const values = declared(t, BASE)?.values;
      if (!values) throw new Error(`${BASE} no longer declares type ${t} as a string-literal union`);
      return [key, values];
    }),
  ),
  components,
};
writeFileSync(join(pkg, 'components.json'), `${JSON.stringify(out, null, 2)}\n`);

// Snippets need registration paths, attribute types and the few names that don't follow the spelling rule.
// Keep descriptions, events and full signatures in the manifest for tools that ask for them.
const registrations = Object.fromEntries(components.map((c) => [c.tag, c.module]));
const attributes = components.map((c) =>
  `  ${JSON.stringify(c.tag)}: ${JSON.stringify(Object.fromEntries(c.attributes.map((a) => [a.name, a.type])))},`);
const names = Object.fromEntries(components.flatMap((c) => c.attributes
  .filter((a) => a.property !== camelCase(a.name))
  .map((a) => [`${c.tag}|${a.name}`, a.property])));
writeFileSync(join(pkg, 'src/catalog-data.ts'), `// Generated by tools/manifest.ts. Do not edit.
import type { ApiAttributeType } from './manifest';

export const MODULES: Record<string, string> = ${JSON.stringify(registrations, null, 2)};
export const ATTR_TYPES: Record<string, Record<string, ApiAttributeType>> = {
${attributes.join('\n')}
};
export const PROPERTY_NAMES: Record<string, string> = ${JSON.stringify(names, null, 2)};
`);

// The theme's per-element defaults, typed from the elements themselves (`themed`, above). Values are the attribute's own
// values: a prop an element does not read from the theme, or a value it does not take, is a type error in the config.
const valueType = (a: ApiAttribute) => (a.values?.length ? a.values.map((v) => `'${v}'`).join(' | ') : a.type === 'number' ? 'number | string' : 'string');
const defaultsOf = components.flatMap(({ tag, themed, attributes }) => (themed
  ? [`  /** <${tag}> */\n  '${themed.name}'?: { ${attributes.filter((a) => themed.props.includes(a.property)).map((a) => `${a.property}?: ${valueType(a)} | undefined`).join('; ')} } | undefined;`]
  : []));
writeFileSync(join(pkg, 'src/theme/component-defaults.ts'), `// Generated by tools/manifest.ts from the elements' attributes and their \`defaultFor\` reads — do not edit.

/**
 * Default props per element in a theme config: \`{ button: { variant: 'soft' } }\`. Only what an element reads from
 * the theme. A type, not an interface, so a tool that offers every element's props by name can read it as a record.
 */
export type ComponentDefaults = {
${defaultsOf.join('\n')}
};
`);
console.log(`manifest: ${components.length} components → packages/elements/components.json`);
if (managed.length) console.log(`manifest: set by the parent element, so not offered as properties: ${managed.join(', ')}`);
