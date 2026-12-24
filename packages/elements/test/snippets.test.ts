/**
 * The code of each example and template says in every framework what its HTML says. The framework's own compiler reads
 * it, and the result has the same elements with the same text, and a space between two of them where the HTML has one.
 */
import {
  type AST, Element, HtmlParser, ImplicitReceiver, Interpolation, type Node, PrefixNot, PropertyRead, Text,
  TmplAstBoundText, TmplAstElement, TmplAstForLoopBlock, TmplAstIfBlock, type TmplAstNode, TmplAstText, parseTemplate,
} from '@angular/compiler';
import { afterEach, describe, expect, spyOn, test } from 'bun:test';
import { type ComponentType, Fragment, type ReactNode, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { compile as compileSvelte } from 'svelte/compiler';
import * as svelte from 'svelte/internal/server';
import { render as renderSvelte } from 'svelte/server';
import { compile as compileVue, createSSRApp, h } from 'vue';
import { parse as parseVue } from 'vue/compiler-sfc';
import { renderToString } from 'vue/server-renderer';
import { CATALOG, type Framework, expand, pascalName, snippet } from '../src/catalog';
import { dedent } from '../src/components/code-block';
import { COMPONENTS } from '../src/manifest';
import { PATTERNS } from '../src/patterns';
import { camelCase } from '../src/utils/names';

interface Tree { tag: string; attrs: Record<string, string>; kids: (Tree | string)[] }
type Data = Record<string, unknown>;

/** HTML as a tree with all of its spaces, read by a parser that is not the catalog's. */
function tree(html: string): Tree {
  const { rootNodes, errors } = new HtmlParser().parse(html, 'x.html', { tokenizeExpansionForms: false, tokenizeBlocks: false, tokenizeLet: false });
  expect(errors.map(String)).toEqual([]);
  const from = (nodes: Node[]): Tree['kids'] => nodes.flatMap((n) => (n instanceof Text ? n.value
    : n instanceof Element ? { tag: n.name.replace(/^:svg:/, ''), attrs: Object.fromEntries(n.attrs.map((a) => [a.name, a.value])), kids: from(n.children) } : []));
  return { tag: '', attrs: {}, kids: from(rootNodes) };
}

const LINES = /^(?:a|button|code|em|h\d|label|p|small|span|strong)$/;
const BLOCKS = /^(?:article|aside|blockquote|div|dl|figure|footer|form|header|hr|li|main|nav|ol|p|pre|section|table|template|ul)$/;
const apart = (kid: Tree | string | undefined) => kid === undefined || (typeof kid !== 'string' && (BLOCKS.test(kid.tag) || 'slot' in kid.attrs));

/** What a reader gets: elements, texts, and the spaces that show. The content of a named slot comes last, by its name. */
function says({ tag, attrs, kids }: Tree, preformatted = false): unknown[] {
  if (tag === 'pm-code-block' && kids.every((k) => typeof k === 'string')) return [tag, dedent(kids.join(''))];
  const whole = preformatted || tag === 'pre';
  const joined: Tree['kids'] = [];
  for (const kid of kids) {
    const last = joined.at(-1);
    if (typeof kid === 'string' && typeof last === 'string') joined[joined.length - 1] = last + kid;
    else joined.push(kid);
  }
  const line = whole || LINES.test(tag) || joined.some((k) => typeof k === 'string' && k.trim());
  /** The children stand apart by a gap, so a space between them shows nothing. */
  const stacked = /\bpm-(?:stack|cluster)\b/.test(attrs['class'] ?? '');
  const slots: Record<string, unknown[]> = {};
  const content = joined.flatMap((kid, i): unknown[] => {
    if (typeof kid !== 'string') {
      const name = kid.attrs['slot'];
      if (!name) return [says(kid, whole)];
      (slots[camelCase(name)] ??= []).push(...(kid.tag === 'svelte-slot' ? says(kid, whole).slice(1) : [says(kid, whole)]));
      return [];
    }
    if (whole) return [kid];
    let text = kid.replace(/\s+/g, ' ');
    if (stacked || apart(joined[i - 1])) text = text.trimStart();
    if (stacked || apart(joined[i + 1])) text = text.trimEnd();
    return line && text ? [text] : [];
  });
  return [tag, ...content, ...(Object.keys(slots).length ? [slots] : [])];
}
/** The page inside the element that a template's behaviour starts from. */
const page = (t: Tree) => { const [root] = t.kids.filter((k) => typeof k !== 'string'); return root && (!root.tag || root.attrs['class'] === 'pm-contents') ? { ...root, tag: '' } : t; };

const tags = new Map(COMPONENTS.map((c) => [pascalName(c.tag), c.tag]));
/** The names a snippet imports: its wrappers as `element` makes them, the sample data, and nothing for the rest. */
const imported = (element: (tag: string) => unknown, data: Data) => new Proxy<Data>({}, {
  get: (_, name) => (typeof name !== 'string' ? undefined : tags.has(name) ? element(tags.get(name) ?? '') : name === 'data' ? data : name === 'useRef' ? () => ({}) : () => undefined),
});
/** Runs a module of a snippet: its imports come from `names`, and it gives back what it exports as default. */
function run(code: string, names: Data, more: Data = {}): unknown {
  const body = code.replace(/^import\s*\{([^}]*)\}\s*from\s*["'][^"']+["'];?/gm, (_, list: string) => `const {${list.replace(/\sas\s/g, ': ')}} = $names;`)
    .replace(/^import\b[^;]*;?$/gm, '').replace('export default function', 'return function');
  return new Function('$names', ...Object.keys(more), body)(names, ...Object.values(more));
}
const jsx = (code: string, names: Data, factory: Data) => run(new Bun.Transpiler({
  loader: 'tsx', tsconfig: { compilerOptions: { jsx: 'react', jsxFactory: 'make', jsxFragmentFactory: 'Fragment' } },
}).transformSync(code), names, factory);

/** What was given to each wrapper of the last React snippet, in the order of the page. */
let given: [string, Data][] = [];
function react(code: string, data: Data): Tree {
  given = [];
  const wrapper = (tag: string) => ({ children, ...props }: { children?: ReactNode }) => { given.push([tag, props]); return createElement(tag, props, children); };
  return tree(renderToStaticMarkup(createElement(jsx(code, imported(wrapper, data), { make: createElement, Fragment }) as ComponentType)));
}

function solid(code: string, data: Data): Tree {
  const make = (tag: string, attrs: Data | null, ...kids: unknown[]): Tree => ({
    tag, attrs: Object.fromEntries(Object.entries(attrs ?? {}).map(([k, v]) => [k, String(v)])),
    kids: kids.flat(9).flatMap((k): Tree['kids'] => (k == null || typeof k === 'boolean' ? [] : typeof k === 'object' ? [k as Tree] : [String(k)])),
  });
  return { tag: '', attrs: {}, kids: [(jsx(code, imported((tag) => tag, data), { make, Fragment: '' }) as () => Tree)()] };
}

async function vue(code: string, data: Data): Promise<Tree> {
  const { descriptor, errors } = parseVue(code);
  expect(errors).toEqual([]);
  const wrapper = (tag: string) => (props: Data, { slots }: { slots: { default?: () => unknown } }) => h(tag, props, slots.default?.() as []);
  const components = Object.fromEntries([...tags].map(([name, tag]) => [name, wrapper(tag)]));
  return tree(await renderToString(createSSRApp({ components, setup: () => ({ ...data }), render: compileVue(descriptor.template?.content ?? '') })));
}

function svelteTree(code: string, data: Data): Tree {
  const { js, warnings } = compileSvelte(code, { generate: 'server', runes: true, filename: 'Page.svelte' });
  // A warning stands in the log of every app that copies the page. An area that scrolls, or that a context menu belongs
  // to, is a stop of the Tab key on purpose.
  const seen = warnings.filter((w) => w.code !== 'a11y_no_noninteractive_tabindex');
  if (seen.length) throw new Error(seen.map((w) => w.message).join('\n'));
  type Out = { push(text: string): void };
  // A named slot is a snippet in Svelte: what it draws stands here in an element of its own.
  const wrapper = (tag: string) => (out: Out, props: Record<string, unknown>) => {
    out.push(typeof props['slot'] === 'string' ? `<${tag} slot="${props['slot']}">` : `<${tag}>`);
    for (const [name, draw] of [['children', props['children']] as const, ...Object.entries(props).filter(([k]) => k !== 'children')]) {
      if (typeof draw !== 'function') continue;
      if (name !== 'children') out.push(`<svelte-slot slot="${name.replace(/Slot$/, '')}">`);
      draw(out);
      if (name !== 'children') out.push('</svelte-slot>');
    }
    out.push(`</${tag}>`);
  };
  const Page = run(js.code.replace(/^import \* as \$ .*$/m, ''), imported(wrapper, data), { $: svelte });
  return tree(renderSvelte(Page as Parameters<typeof renderSvelte>[0], { props: {} }).body);
}

function angular(code: string, data: Data): Tree {
  const template: string = new Function(`return \`${/template: `([\s\S]*?)[^\\]`,\n/.exec(code)?.[0].slice('template: `'.length, -3)}\``)();
  const { nodes, errors } = parseTemplate(template, 'x.html', { preserveWhitespaces: false });
  expect((errors ?? []).map(String)).toEqual([]);
  const value = (ast: AST, scope: Data): unknown => (ast instanceof PropertyRead ? (ast.receiver instanceof ImplicitReceiver ? scope : value(ast.receiver, scope) as Data)[ast.name]
    : ast instanceof PrefixNot ? !value(ast.expression, scope) : expect.unreachable(`an expression of ${ast.constructor.name}`));
  const source = (e: AST) => ('ast' in e ? e.ast as AST : e);
  const from = (list: TmplAstNode[], scope: Data): Tree['kids'] => list.flatMap((n): Tree['kids'] => {
    if (n instanceof TmplAstText) return [n.value];
    if (n instanceof TmplAstBoundText) {
      const text = source(n.value);
      return text instanceof Interpolation ? [text.strings.map((s, i) => s + (text.expressions[i] ? String(value(text.expressions[i], scope)) : '')).join('')] : [];
    }
    if (n instanceof TmplAstElement) return [{ tag: n.name.replace(/^:svg:/, ''), attrs: Object.fromEntries(n.attributes.map((a) => [a.name, a.value])), kids: from(n.children, scope) }];
    if (n instanceof TmplAstForLoopBlock) return (value(source(n.expression), scope) as unknown[]).flatMap((item) => from(n.children, { ...scope, [n.item.name]: item }));
    if (n instanceof TmplAstIfBlock) return n.branches.flatMap((b) => (!b.expression || value(source(b.expression), scope) ? from(b.children, scope) : []));
    return expect.unreachable(`a node of ${n.constructor.name}`);
  });
  return { tag: '', attrs: {}, kids: from(nodes, data) };
}

const read: Record<Framework, (code: string, data: Data) => Tree | Promise<Tree>> = {
  html: (code) => tree(code.startsWith('<script') ? code.slice(code.indexOf('</script>') + '</script>'.length) : code), react, solid, vue, svelte: svelteTree, angular,
};

/** The elements of a tree in the order of the page. */
const all = (t: Tree): Tree[] => t.kids.flatMap((k) => (typeof k === 'string' ? [] : [k, ...all(k)]));
/** The value of an attribute as the wrappers type it: a property of the kind that the manifest names. */
function typed(tag: string, name: string, value: string): [string, unknown] {
  const api = COMPONENTS.find((c) => c.tag === tag)?.attributes.find((a) => a.name === name);
  switch (api?.type) {
    case 'boolean': return [api.property, value !== 'false'];
    case 'number': return [api.property, Number(value)];
    case 'json': return [api.property, /^\s*[[{]/.test(value) ? JSON.parse(value) : value.split(/[|,]/).map((v) => (v.trim() && !Number.isNaN(Number(v)) ? Number(v) : v.trim()))];
    default: return [api?.property ?? (name === 'class' ? 'className' : name), name === 'hidden' ? true : value];
  }
}

test('React gives each wrapper the properties that the attributes stand for', () => {
  for (const { tag, demo } of CATALOG) {
    if (!demo) continue;
    react(snippet(demo, 'react'), {});
    const wanted = all(tree(demo)).filter((e) => e.tag.startsWith('pm-')).map((e) => [e.tag, Object.fromEntries(Object.entries(e.attrs).filter(([k]) => k !== 'style').map(([k, v]) => typed(e.tag, k, v)))]);
    expect({ tag, props: given.map(([el, { style, ...props }]) => [el, props]) }).toEqual({ tag, props: wanted });
  }
});

const complaints = spyOn(console, 'error');
afterEach(() => { complaints.mockClear(); });

describe.each(Object.entries(read))('%s', (name, reader) => {
  const framework = name as Framework;
  test('every example', async () => {
    for (const { tag, demo } of CATALOG) if (demo) expect({ tag, says: says(page(await reader(snippet(demo, framework), {}))) }).toEqual({ tag, says: says(tree(demo)) });
    expect(complaints.mock.calls).toEqual([]);
  });
  test('every template', async () => {
    for (const { id, html, source, data = {} } of PATTERNS) {
      const code = source ? snippet(source, framework, 'Page', { data, behavior: true }) : snippet(html, framework);
      expect({ id, says: says(page(await reader(code, data))) }).toEqual({ id, says: says(tree(source ? expand(source, data) : html)) });
    }
    expect(complaints.mock.calls).toEqual([]);
  });
});
