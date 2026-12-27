/**
 * What @prismora/elements/svelte writes into server-rendered HTML (SvelteKit renders every page on the server first).
 * `pm-app` lays itself out from its attributes in CSS before any script runs, so a prop must go out as the
 * attribute the element reads: `mobile-nav`, not `mobileNav` (which the browser reads as `mobilenav`).
 */
import { afterAll, expect, test } from 'bun:test';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compile } from 'svelte/compiler';
import { render } from 'svelte/server';
import { split } from '../../src/svelte/props';

// Compiled next to this file, so `svelte` and `@prismora/elements` resolve as they do for the package.
const out = join(import.meta.dir, '.compiled');
mkdirSync(out, { recursive: true });
afterAll(() => rmSync(out, { recursive: true, force: true }));

async function component(name: string) {
  const source = readFileSync(join(import.meta.dir, '../../src/svelte', `${name}.svelte`), 'utf8');
  const { js } = compile(source, { generate: 'server', filename: `${name}.svelte` });
  const file = join(out, `${name}.js`);
  // The wrappers' shared helper stays where it is.
  writeFileSync(file, js.code.replace("'./props'", "'../../../src/svelte/props.ts'"));
  return (await import(file)).default;
}
const html = async (name: string, props: Record<string, unknown>) => render(await component(name), { props }).body;

test('text and numbers go out under the attribute the element reads', async () => {
  const app = await html('App', { layout: 'top', mobileNav: 'drawer', tabletNav: 'rail', maxTabs: 4 });
  expect(app).toContain('mobile-nav="drawer"');
  expect(app).toContain('tablet-nav="rail"');
  expect(app).toContain('max-tabs="4"');
  expect(app).toContain('layout="top"');
  expect(app).not.toMatch(/mobileNav|tabletNav|maxTabs/);
  expect(await html('Input', { label: 'Search', iconStart: 'search' })).toContain('icon-start="search"');
});

test('a boolean with a name of two words goes out as the attribute the element reads', async () => {
  const on = await html('Input', { label: 'Search', hideLabel: true, showCount: false });
  expect(on).toMatch(/hide-label(=""|[ >])/);
  expect(on).not.toMatch(/hidelabel|hideLabel|show-count|showcount/i);
  // On unless switched off: `false` is written out.
  expect(await html('DataTable', { columnMenu: false })).toContain('column-menu="false"');
});

test('a list is not in the HTML: the element gets it in the browser', async () => {
  const table = await html('DataTable', { label: 'People', rows: [{ name: 'Ada' }], columns: [{ key: 'name', label: 'Name' }], pageSizes: [5, 10], class: ['wide', { odd: true }] });
  expect(table).toContain('<pm-data-table label="People" class="wide odd">');
});

test('an attachment goes to the element, beside props with a name of two words', () => {
  const attachment = Symbol('@attach');
  const attach = () => {};
  expect(split({ label: 'Search', hideLabel: true, [attachment]: attach }, { hideLabel: 'hide-label' })).toEqual({ attrs: { label: 'Search', 'hide-label': '', [attachment]: attach }, props: {} });
});

test('an inherited boolean says "off" in the HTML', async () => {
  expect(await html('App', { mobile: false })).toContain('mobile="false"');
});

test('bind:value follows an event the element fires', () => {
  // A date is chosen, not typed: the picker fires `pm-change` and never `pm-input`.
  for (const name of ['DatePicker', 'TimePicker', 'Combobox', 'RadioGroup', 'CheckboxGroup']) {
    const source = readFileSync(join(import.meta.dir, '../../src/svelte', `${name}.svelte`), 'utf8');
    // The handler lives in the script (the published markup is plain JS): `onpm-change={handlePmChange}`.
    expect(source, name).toMatch(/const handlePmChange = \(e: CustomEvent<EventDetail<\w+, 'pm-change'>>\) => \{ if \(!ownEvent\(e\)\) return; value = element\?\.value;/);
    expect(source, name).toContain('onpm-change={handlePmChange}');
    expect(source, name).not.toMatch(/onpm-input|handlePmInput/);
  }
});
