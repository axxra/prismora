/**
 * The template binding language: {{path}}, <template each="list" as="item"> and <template if="path">.
 * `expand` fills it in for plain HTML; `snippet` compiles it to each framework's own syntax and wires the
 * template's behaviour module into the framework's mount hook.
 */
import { describe, expect, test } from 'bun:test';
import { FRAMEWORKS, expand, snippet } from '../src/catalog';
import { PATTERNS } from '../src/patterns';
import { PATTERN_SOURCES } from '../src/patterns/sources';
import { build } from '../../../tools/build-patterns';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
      // What an app gets imports package names only.
      for (const f of Object.values(PATTERN_SOURCES[p.id] ?? {})) for (const text of [f.ts, f.js]) expect(text).not.toMatch(/from\s+['"]\.\.\//);
    }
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

test('wrappers get the prop a tag really has: an attribute without a property keeps its name', () => {
  const src = '<pm-tabs><pm-tab count="2" count-label="{count} open">Open</pm-tab><pm-tab-panel><pm-button icon-start="plus">Add</pm-button></pm-tab-panel></pm-tabs>';
  const react = snippet(src, 'react', 'Demo');
  expect(react).toContain('count-label="{count} open"');
  expect(react).toContain('iconStart="plus"');
  const svelte = snippet(src, 'svelte', 'Demo');
  expect(svelte).toContain('count-label={"{count} open"}');
  expect(svelte).toContain('iconStart="plus"');
});
