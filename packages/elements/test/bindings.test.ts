/**
 * The template binding language: {{path}}, <template each="list" as="item"> and <template if="path">.
 * `expand` fills it in for plain HTML; `snippet` compiles it to each framework's own syntax and wires the
 * template's behaviour module into the framework's mount hook.
 */
import { describe, expect, test } from 'bun:test';
import { FRAMEWORKS, attrType, expand, moduleFor, pascalName, snippet } from '../src/catalog';
import { COMPONENTS } from '../src/manifest';
import { PATTERNS } from '../src/patterns';
import { PATTERN_SOURCES } from '../src/patterns/sources';
import { build, importable, registrations, rewriteImports } from '../../../tools/build-patterns';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eventProp } from '../src/utils/names';

const wrapper = (path: string) => readFileSync(join(import.meta.dir, '../src', path), 'utf8');

test('catalog lookups match every manifest entry and ignore inherited names', () => {
  for (const component of COMPONENTS) {
    expect(moduleFor(component.tag)).toBe(component.module);
    for (const attr of component.attributes) expect(attrType(component.tag, attr.name)).toBe(attr.type);
  }
  expect(moduleFor('constructor')).toBeUndefined();
  expect(attrType('__proto__', 'size')).toBeUndefined();
  expect(attrType('pm-button', 'toString')).toBeUndefined();
});

test('Svelte snippet slots use the wrapper prop even when an attribute has the same name', () => {
  for (const { tag, slots } of COMPONENTS) {
    for (const { name } of slots) {
      if (!name) continue;
      const code = snippet(`<${tag}><span slot="${name}">Content</span></${tag}>`, 'svelte');
      const slot = code.match(/\{#snippet (\w+)\(\)\}/)?.[1];
      expect(slot, `${tag}.${name}`).toBeDefined();
      expect(wrapper(`svelte/${pascalName(tag)}.svelte`), `${tag}.${name}`).toContain(`${slot}?: Snippet`);
    }
  }
});

test('snippet-only imports leave demo markup out of browser bundles', async () => {
  const entry = join(import.meta.dir, 'snippet-only.ts');
  const result = await Bun.build({
    entrypoints: [entry],
    files: { [entry]: "export { snippet } from '../src/catalog';" },
    minify: true,
  });
  const js = await result.outputs[0]!.text();
  expect(js).toContain('snippet');
  expect(js).not.toContain('Scroll this box.');
});

test('the browser catalog leaves the full API manifest on the server', async () => {
  const build = await Bun.build({ entrypoints: [join(import.meta.dir, '../src/catalog.ts')], metafile: true });
  const inputs = Object.keys(build.metafile?.inputs ?? {});
  expect(inputs.some((path) => path.endsWith('catalog.ts'))).toBe(true);
  expect(inputs.some((path) => path.endsWith('components.json'))).toBe(false);
});

const source = `<main class="pm-app-content" data-state="ready">
  <h1 class="pm-page-title">Orders for {{user.name}}</h1>
  <pm-data-table label="Orders" page-size="10" rows="{{orders}}" columns="{{columns}}" selectable="{{canSelect}}" striped="{{striped}}">
    <template data-cell="id"><strong>{{id}}</strong></template>
  </pm-data-table>
  <template if="notice">
    <pm-alert tone="info" heading="{{notice.title}}">{{notice.text}}</pm-alert>
  </template>
  <template if="!orders">
    <p>No orders</p>
  </template>
  <ul class="pm-stack">
    <template each="people" as="p">
      <li class="pm-cluster"><pm-avatar name="{{p.name}}" size="sm"></pm-avatar><a href="/people/{{p.id}}">{{p.name}}</a><pm-badge tone="{{p.tone}}">{{p.role}}</pm-badge><pm-icon name="{{p.icon}}"></pm-icon></li>
    </template>
  </ul>
</main>`;
const data = {
  user: { name: 'Ada <admin>' }, canSelect: true, striped: false, notice: { title: 'Heads up', text: 'Payouts are late' },
  columns: [{ key: 'id', label: 'Order' }], orders: [{ id: '#1', note: "it's" }],
  people: [{ id: 1, name: 'Grace', role: 'Admin', tone: 'accent', icon: 'shield' }, { id: 2, name: 'Alan', role: 'Member', tone: 'neutral', icon: 'user' }],
};
const page = (fw: (typeof FRAMEWORKS)[number]) => snippet(source, fw, 'OrdersPage', { data, behavior: true, from: '../prismora/orders' });

describe('expand', () => {
  const html = expand(source, data);
  test('text is escaped, lists repeat, conditions keep or drop their content', () => {
    expect(html).toContain('Orders for Ada &lt;admin>');
    expect(html.match(/<li class="pm-cluster">/g)).toHaveLength(2);
    expect(html).toContain('<a href="/people/2">Alan</a>');
    expect(html).toContain('<pm-alert tone="info" heading="Heads up">Payouts are late</pm-alert>');
    expect(html).not.toContain('No orders');
    expect(html).not.toContain('<template each');
    expect(html).not.toContain('<template if');
  });
  test('objects become JSON attributes, true a bare attribute, false no attribute', () => {
    expect(html).toContain(`rows='[{"id":"#1","note":"it&#39;s"}]'`);
    expect(html).toContain(' selectable>');
    expect(html).not.toContain('striped');
  });
  test("an element's own <template> and its {{field}} placeholders are left alone", () => {
    expect(html).toMatch(/<template data-cell="id">\s*<strong>\{\{id\}\}<\/strong>\s*<\/template>/);
  });
  test('an unknown path is an error, not an empty string', () => {
    expect(() => expand('<p>{{missing.name}}</p>', data)).toThrow(/missing/);
    expect(() => expand('<pm-badge tone="{{user.tone}}">x</pm-badge>', data)).toThrow(/user\.tone/);
    expect(() => expand('<template each="nobody" as="x"><p>{{x}}</p></template>', data)).toThrow(/nobody/);
    // A condition may test something the data leaves out.
    expect(expand('<template if="banner"><p>Hi</p></template><p>Bye</p>', data)).toBe('<p>Bye</p>');
  });
});

describe('snippet with bindings', () => {
  test('React', () => {
    const c = page('react');
    expect(c).toStartWith("'use client';\nimport { useEffect, useRef } from 'react';");
    expect(c).toContain("import { data } from '../prismora/orders/data';");
    expect(c).toContain("import { setup } from '../prismora/orders/behavior';");
    expect(c).toContain('const { canSelect, columns, notice, orders, people, striped, user } = data;');
    expect(c).toContain('useEffect(() => setup(root.current!, data), []);');
    expect(c).toContain('<DataTable label="Orders" pageSize={10} rows={orders} columns={columns} selectable={canSelect} striped={striped}>');
    expect(c).toContain('{notice && (');
    expect(c).toContain('{!orders && (');
    expect(c).toContain('{people.map((p, i) => (');
    expect(c).toContain('<li key={i} className="pm-cluster">');
    expect(c).toContain('<a href={`/people/${p.id}`}>{p.name}</a>');
    // An icon whose export has the name of a data field is imported under another name.
    expect(c).toContain('import { shield, user as userIcon } from \'@prismora/icons\';');
    expect(c).toContain('registerIcons([shield, userIcon]);');
  });
  test('Vue', () => {
    const c = page('vue');
    expect(c).toContain('onMounted(() => { stop = setup(root.value!, data); });');
    expect(c).toContain('onBeforeUnmount(() => stop?.());');
    expect(c).toContain('<div ref="root" class="pm-contents">');
    expect(c).toContain(':rows="orders" :columns="columns" :selectable="canSelect"');
    expect(c).toContain('<template v-if="notice">');
    expect(c).toContain('<template v-for="(p, i) in people" :key="i">');
    expect(c).toContain('<a :href="`/people/${p.id}`">{{ p.name }}</a>');
  });
  test('Svelte', () => {
    const c = page('svelte');
    expect(c).toContain('let root = $state<HTMLElement>();');
    expect(c).toContain('$effect(() => (root ? setup(root, data) : undefined));');
    expect(c).toContain('<div bind:this={root} class="pm-contents">');
    expect(c).toContain('rows={orders} columns={columns} selectable={canSelect}');
    expect(c).toContain('{#if notice}');
    expect(c).toContain('{#each people as p}');
    expect(c).toContain('<a href="/people/{p.id}">{p.name}</a>');
  });
  test('Solid', () => {
    const c = page('solid');
    // Not onMount (Solid 1 only) nor onSettled (Solid 2 only): the ref starts it in both.
    expect(c).toContain("import { onCleanup } from 'solid-js';");
    expect(c).not.toMatch(/onMount|onSettled/);
    expect(c).toContain('const start = (root: HTMLDivElement) => queueMicrotask(() => { if (!gone) stop = setup(root, data); });');
    expect(c).toContain('onCleanup(() => { gone = true; stop?.(); });');
    expect(c).toContain('<div ref={start} class="pm-contents">');
    const item = snippet('<pm-button data-id="{{id}}" aria-label="Edit {{id}}">Edit</pm-button>', 'solid', 'Item', { data: { id: 'row-1' } });
    expect(item).toContain('attr:data-id={id}');
    expect(item).toContain('attr:aria-label={`Edit ${id}`}');
    expect(c).toContain('prop:rows={orders} prop:columns={columns}');
    expect(c).toContain('{people.map((p) => (');
  });
  test('Angular', () => {
    const c = page('angular');
    expect(c).toContain("host: { class: 'pm-contents' },");
    expect(c).toContain('readonly orders = data.orders;');
    expect(c).toContain('constructor() { afterNextRender(() => { this.stop = setup(this.host.nativeElement, data); }); }');
    expect(c).toContain('ngOnDestroy() { this.stop?.(); }');
    expect(c).toContain('[rows]="orders" [columns]="columns" [selectable]="canSelect"');
    expect(c).toContain('@if (notice) {');
    expect(c).toContain('@for (p of people; track $index) {');
    expect(c).toContain('{{ p.name }}');
  });
  test('HTML is the filled-in markup with a module script that starts the behaviour', () => {
    const c = page('html');
    expect(c).toContain("  import { setup } from '../prismora/orders/behavior';");
    expect(c).toContain('  setup(document.body, data);');
    expect(c).toContain('<a href="/people/1">Grace</a>');
    expect(c).not.toContain('{{user');
  });
  test('without data or behaviour the output is the plain conversion, unchanged', () => {
    const plain = '<pm-button variant="soft">Save</pm-button>';
    for (const fw of FRAMEWORKS) {
      expect(snippet(plain, fw, 'Demo', {})).toBe(snippet(plain, fw, 'Demo'));
      expect(snippet(plain, fw, 'Demo')).not.toContain('setup(');
    }
  });
});

describe('templates with data and behaviour', () => {
  const bound = PATTERNS.filter((p) => p.source);
  test('there is at least one, and html is its source filled with its data', () => {
    expect(bound.length).toBeGreaterThan(0);
    for (const p of bound) {
      expect(p.html).toBe(expand(p.source!, p.data!));
      expect(p.html).not.toMatch(/\{\{[a-z][\w.]*\}\}(?![^<]*<\/template>)/i);
    }
  });
  test('every framework page imports the data and starts the behaviour in its mount hook', () => {
    const hook = { html: 'setup(document.body, data);', react: 'useEffect(() => setup(root.current!, data), []);', vue: 'onMounted(() => { stop = setup(root.value!, data); });', svelte: '$effect(() => (root ? setup(root, data) : undefined));', solid: 'queueMicrotask(() => { if (!gone) stop = setup(root, data); });', angular: 'afterNextRender(() => { this.stop = setup(this.host.nativeElement, data); });' };
    for (const p of bound) {
      for (const fw of FRAMEWORKS) {
        const code = snippet(p.source!, fw, 'Page', { data: p.data, behavior: !!p.behavior });
        expect(code).toContain("from './data'");
        if (p.behavior) expect(code).toContain(hook[fw]);
      }
    }
  });
  test('the behaviour module is framework-neutral: no framework imports, no innerHTML', () => {
    for (const p of bound) {
      const code = PATTERN_SOURCES[p.id]?.behavior?.ts ?? '';
      if (p.behavior) expect(code).toContain('export function setup(');
      expect(code).not.toMatch(/from '(react|vue|svelte|solid-js|@angular)[/']/);
      expect(code).not.toMatch(/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML/);
      // What an app gets imports package names only, and the app shell's files from their own folder beside it.
      for (const f of Object.values(PATTERN_SOURCES[p.id] ?? {})) if (f) for (const text of [f.ts, f.js]) expect(text).not.toMatch(/from\s+['"]\.\.\/(?!app-shell\/)/);
      // Every template in the app shell starts the shell's behaviour, and only those do (a phone app has its own frame).
      expect(code.includes("from '../app-shell/behavior'"), p.id).toBe(p.html.includes('id="command-palette"'));
    }
  });
  test('the app shell\'s behaviour ships too, with package imports only', () => {
    const shell = PATTERN_SOURCES['app-shell'];
    expect(shell?.behavior?.ts).toContain('export function setup(root: HTMLElement, data: ShellData = sample)');
    for (const f of Object.values(shell ?? {})) if (f) for (const text of [f.ts, f.js]) expect(text).not.toMatch(/from\s+['"]\.\.\//);
  });
  test('support files may import what a `*` export covers, over one line or several', () => {
    expect(importable('utils/download')).toBe(true);
    expect(importable('utils')).toBe(true);
    expect(importable('toast')).toBe(true);
    // A star is one file name that exists, not a deeper path or a module the package does not have.
    expect(importable('utils/nothing-here')).toBe(false);
    expect(importable('utils/a/b')).toBe(false);
    expect(rewriteImports("import { downloadCsv, toCsv } from '../../utils/download';\n", 'x.ts')).toBe("import { downloadCsv, toCsv } from '@prismora/elements/utils/download';\n");
    expect(rewriteImports("import {\n  downloadCsv,\n  toCsv,\n} from '../../utils/download';\nimport { toast } from '../../toast';\n", 'x.ts'))
      .toBe("import {\n  downloadCsv,\n  toCsv,\n} from '@prismora/elements/utils/download';\nimport { toast } from '@prismora/elements/toast';\n");
    expect(() => rewriteImports("import { csvField } from '../../csv-field';\n", 'x.ts')).toThrow('not something an app can import');
  });
  test('patterns/sources.ts is up to date (bun run build:patterns)', () => {
    expect(readFileSync(join(import.meta.dir, '../src/patterns/sources.ts'), 'utf8')).toBe(build());
  });
});

test('React: boolean attributes of HTML elements are booleans, data attributes stay text', () => {
  const c = snippet('<p hidden data-pinned>Later</p><input type="checkbox" checked disabled><pm-button hidden>Go</pm-button>', 'react', 'Demo');
  expect(c).toContain('<p hidden data-pinned="">Later</p>');
  expect(c).toContain('<input type="checkbox" defaultChecked disabled />');
  expect(c).toContain('<Button hidden>Go</Button>');
});

test('a bound `hidden` on an element is the plain attribute in Solid, not one of the element\'s properties', () => {
  const out = snippet('<ul><template each="items" as="m"><li><pm-badge hidden="{{m.read}}">New</pm-badge></li></template></ul>', 'solid', 'Demo', { data: { items: [{ read: true }] } });
  expect(out).toContain('hidden={m.read}');
  expect(out).not.toContain('prop:hidden');
});

test('wrappers get the prop a tag really has: the property of the attribute, also on elements that are not built on Lit', () => {
  const src = '<pm-tabs><pm-tab count="2" count-label="{count} open">Open</pm-tab><pm-tab-panel><pm-button icon-start="plus">Add</pm-button></pm-tab-panel></pm-tabs>';
  const react = snippet(src, 'react', 'Demo');
  expect(react).toContain('countLabel="{count} open"');
  expect(react).toContain('iconStart="plus"');
  const svelte = snippet(src, 'svelte', 'Demo');
  expect(svelte).toContain('countLabel={"{count} open"}');
  expect(svelte).toContain('iconStart="plus"');
});

test('generated wrappers type data props by the element: JSON attributes, properties without an attribute, v-model', () => {
  const react = wrapper('react/components/Combobox.ts');
  const vue = wrapper('vue/components/Combobox.ts');
  // `options` of pm-combobox has no attribute (`attribute: false`): it is still a prop, set as a property.
  expect(react).toContain("options?: PmCombobox['options'];");
  expect(react).toContain("'options values loader mapOption', ");
  expect(vue).toContain("    options: PmCombobox['options'];\n");
  expect(vue).toContain('    options: null,\n');
  expect(vue).toContain("options: '.options', values: '.values', loader: '.loader', mapOption: '.mapOption' };");
  expect(vue).toContain('...handed(props, NAMES)');
  expect(wrapper('vue/components/AppBar.ts')).toContain("...handed(props, NAMES, ['mobile'])");
  expect(wrapper('react/components/Tour.ts')).toContain("steps?: NonNullable<PmTour['steps']>;");
  // v-model takes what `value` takes: the comma-joined string for pm-transfer (its list is `values`), a number for
  // pm-rating.
  expect(wrapper('vue/components/Transfer.ts')).toMatch(/    modelValue: string;\n[\s\S]*    modelValue: String,\n/);
  expect(wrapper('react/components/Transfer.ts')).toContain("values?: PmTransfer['values'];");
  expect(wrapper('vue/components/Rating.ts')).toMatch(/    modelValue: number;\n[\s\S]*    modelValue: Number,\n/);
  expect(wrapper('react/index.ts')).toMatch(/export type \{[^}]*\bTourStep\b[^}]*\} from '@prismora\/elements';/);
});

test('every event has a typed detail, and the generated wrappers read it from the element class', () => {
  const detailOf = (tag: string, event: string) => COMPONENTS.find((c) => c.tag === tag)?.events.find((e) => e.name === event)?.detail;
  // The manifest carries the type as the element's `Pm…Events` interface writes it; `void` when the event carries nothing.
  for (const c of COMPONENTS) for (const e of c.events) expect(e.detail?.trim(), `${c.tag} ${e.name}: detail type`).toBeTruthy();
  expect(detailOf('pm-input', 'pm-change')).toBe('{ value: string }');
  expect(detailOf('pm-input', 'pm-clear')).toBe('void');
  // An element that only fires what its base class fires has the base's types; one that adds to a detail has its own.
  expect(detailOf('pm-drawer', 'pm-close')).toBe('{ returnValue: string }');
  expect(detailOf('pm-switch', 'pm-change')).toBe('{ checked: boolean; value: string }');
  expect(detailOf('pm-data-table', 'pm-row-click')).toBe('{ row: R; key: string }');

  // No type text is copied into a wrapper: every handler names the element class and the event.
  const solid = wrapper('solid/index.ts');
  for (const c of COMPONENTS.filter((x) => x.events.length)) {
    const name = pascalName(c.tag);
    // A generic element (`PmTable<R>`) keeps its row type where the wrapper is generic too (React, Svelte, and what
    // Vue's `tableOf<R>()` returns), taken by its own fields so that an interface fits (`RowOf`); elsewhere it is any row.
    const of = (args: (p: string) => string) => `${c.className}${c.typeParameters ? `<${c.typeParameters.map(args).join(', ')}>` : ''}`;
    const [any, given, row] = [of(() => 'AnyRow'), of((p) => p), of((p) => `RowOf<${p}>`)];
    const [react, vue, svelte] = [wrapper(`react/components/${name}.ts`), wrapper(`vue/components/${name}.ts`), wrapper(`svelte/${name}.svelte`)];
    for (const e of c.events) {
      const typed = `(event: CustomEvent<EventDetail<${row}, '${e.name}'>>) =>`;
      const prop = eventProp(e.name);
      expect(react, `React ${name} ${e.name}`).toContain(`  ${prop}?: ${typed} void;`);
      expect(svelte, `Svelte ${name} ${e.name}`).toContain(`    ${prop}?: ${typed} void;`);
      expect(vue, `Vue ${name} ${e.name}`).toContain(`    '${e.name}': emitted<CustomEvent<EventDetail<${given}, '${e.name}'>>>,`);
      expect(solid, `Solid ${c.tag} ${e.name}`).toContain(`'on:${e.name}'?: (event: CustomEvent<EventDetail<${any}, '${e.name}'>>) => void;`);
    }
    for (const code of [react, vue, svelte]) expect(code, name).not.toMatch(/\((?:event|ev): CustomEvent\)/);
  }
  expect(solid).not.toContain('(event: CustomEvent) =>');
  // No row is `any` in the props and events of the React and Svelte wrappers: the tables are the generic elements.
  expect(COMPONENTS.filter((c) => c.typeParameters).map((c) => c.tag)).toEqual(['pm-data-table', 'pm-table']);
  for (const name of ['DataTable', 'Table']) for (const code of [wrapper(`react/components/${name}.ts`), wrapper(`svelte/${name}.svelte`)]) expect(code, name).not.toMatch(/(?:\?|event): .*AnyRow/);
  const table = wrapper('vue/components/Table.ts');
  expect(table).toContain('export const Table = /* @__PURE__ */ define<AnyRow>();');
  expect(table).toContain('export const tableOf = <R extends object = object>(): ReturnType<typeof define<RowOf<R>>> => Table;');
  // v-model is typed like the prop it writes.
  const input = wrapper('vue/components/Input.ts');
  expect(input).toContain("    'update:modelValue': emitted<string>,");
  expect(input).toContain("const entered = (field: EventTarget | null) => emit('update:modelValue', textIn(field));");
  expect(wrapper('vue/components/Rating.ts')).toContain("    'update:modelValue': emitted<number>,");
  // The event maps and `EventDetail` come with the data types.
  for (const fw of ['react', 'vue', 'svelte', 'solid', 'angular']) expect(wrapper(`${fw}/index.ts`), fw).toMatch(/export type \{[^}]*\bEventDetail\b[^}]*\bPmInputEvents\b[^}]*\} from '@prismora\/elements';/);
});

test('React: a style value keeps its backslashes and quotes (`content: "\\2014"`)', () => {
  const css = String.raw`content: '\2014'; --label: 'it\'s'`;
  const out = snippet(`<p style="${css.replace(/"/g, '&quot;')}">x</p>`, 'react', 'Demo');
  const literal = /style=\{(\{.*\}) as CSSProperties\}/.exec(out)?.[1];
  expect(literal).toBeDefined();
  // The object literal, read as JavaScript, gives back exactly the CSS values.
  expect(new Function(`return ${literal}`)()).toEqual({ content: String.raw`'\2014'`, '--label': String.raw`'it\'s'` });
});

test('`from` with trailing slashes gives one slash before the module name', () => {
  const out = snippet('<p>{{title}}</p>', 'react', 'Demo', { data: { title: 'Hi' }, from: './lib///' });
  expect(out).toContain(`from './lib/data'`);
});

test('a snippet that uses no Prismora wrapper has no empty wrapper import', () => {
  for (const fw of ['react', 'vue', 'svelte'] as const) {
    for (const out of [snippet('<p>Plain</p>', fw, 'Demo'), snippet('<p>{{title}}</p>', fw, 'Demo', { data: { title: 'Hi' } })]) {
      expect(out).not.toMatch(/import \{\s*\}/);
    }
  }
});

test('template snippets register both icon modules and avoid data field collisions', () => {
  const html = '<pm-icon name="github"></pm-icon><pm-button icon-start="check"></pm-button><pm-icon name="1password"></pm-icon>';
  for (const fw of FRAMEWORKS) {
    for (const bound of [false, true]) {
      const code = snippet(html, fw, 'Example', bound ? { data: { github: 'name', githubIcon: 'other' } } : {});
      const local = bound ? 'githubIconIcon' : 'github';
      expect(code).toContain("import { check } from '@prismora/icons';");
      expect(code).toContain(`import { _1password, ${bound ? 'github as ' : ''}${local} } from '@prismora/icons/brands';`);
      expect(code).toContain(`registerIcons([_1password, check, ${local}]);`);
    }
  }
});

test('the classes a behaviour adds are read where a class stands, not where an event or a selector has the same name', () => {
  const found = registrations(`
    const card = make('pm-card', {}, 'pm-art pm-stack', [make('li', { class: open ? 'pm-badge' : '' })]);
    card.className = \`pm-alert \${tone}\`;
    row.classList.toggle('pm-status', on);
    row.setAttribute('class', 'pm-tag');
    row.addEventListener('pm-select', () => row.matches('.pm-dialog'));
  `, '');
  expect(found).toEqual({ tags: ['pm-card'], icons: [], classes: ['pm-alert', 'pm-art', 'pm-badge', 'pm-status', 'pm-tag'] });
});
