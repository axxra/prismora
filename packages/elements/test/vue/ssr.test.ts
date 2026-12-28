/**
 * What @prismora/elements/vue writes into server-rendered HTML. A page is drawn from that HTML before any script runs, and
 * `pm-app` lays itself out from its attributes in CSS: a prop that goes out as `mobileNav="bar"` is the attribute
 * `mobilenav` to the browser, which nothing reads.
 */
import { expect, test } from 'bun:test';
import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
import { App, Button, DataTable, DatePicker, Input } from '../../src/vue';

const render = (node: () => ReturnType<typeof h>) => renderToString(createSSRApp({ render: node }));

test('text and numbers go out under the attribute the element reads', async () => {
  const html = await render(() => h('div', [
    h(App, { layout: 'top', mobileNav: 'drawer', tabletNav: 'rail', maxTabs: 4 }),
    h(Input, { label: 'Search', iconStart: 'search', minlength: 2 }),
    h(Button, { iconEnd: 'arrow-right' }, () => 'Next'),
  ]));
  expect(html).toContain('mobile-nav="drawer"');
  expect(html).toContain('tablet-nav="rail"');
  expect(html).toContain('max-tabs="4"');
  expect(html).toContain('icon-start="search"');
  expect(html).toContain('icon-end="arrow-right"');
  expect(html).toContain('layout="top"');
  expect(html).not.toMatch(/mobileNav|tabletNav|maxTabs|iconStart|iconEnd/);
});

test('a boolean with a name of two words goes out as the attribute the element reads', async () => {
  const html = await render(() => h('div', [h(Input, { label: 'Search', hideLabel: true, showCount: false }), h(DataTable, { columnMenu: false })]));
  expect(html).toMatch(/hide-label(=""|[ >])/);
  expect(html).not.toMatch(/hidelabel|hideLabel|show-count|showcount/i);
  // On unless switched off: `false` is written out.
  expect(html).toContain('column-menu="false"');
});

test('`false` is left out for an ordinary boolean and written for an inherited one', async () => {
  const html = await render(() => h('div', [h(App, { mobile: false, collapsed: false }), h(DatePicker, { label: 'Day', mobile: false, disabled: false })]));
  expect(html.match(/mobile="false"/g)?.length).toBe(2);
  expect(html).not.toContain('collapsed');
  expect(html).not.toContain('disabled');
});

test('v-model is carried by an event the element fires', async () => {
  // A date is chosen, not typed: the picker fires `pm-change` and never `pm-input`.
  const { MANIFEST } = await import('@prismora/elements/manifest');
  for (const tag of ['pm-date-picker', 'pm-time-picker', 'pm-combobox', 'pm-radio-group', 'pm-checkbox-group', 'pm-checkbox', 'pm-switch']) {
    expect(MANIFEST.components.find((c) => c.tag === tag)!.events.map((e) => e.name), tag).not.toContain('pm-input');
  }
  const source = await Bun.file(new URL('../../src/vue/components/DatePicker.ts', import.meta.url)).text();
  expect(source).toMatch(/p\['onPm-change'\] = .*emit\('update:modelValue', ev\.currentTarget\.value\)/);
});
