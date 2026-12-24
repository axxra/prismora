/**
 * What @prismora/elements/react writes into server-rendered HTML. A page is drawn from that HTML before any script
 * runs, and an element that is already registered reads only its attributes there: a prop that says "off" has to be in
 * them. `mobile` is inherited (absent means "as the ancestors say") and `columnMenu` is on unless switched off, so for
 * both `false` is something to say; for an ordinary boolean it is the same as leaving it out.
 */
import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Button, DataTable, Dialog, Input, Menu } from '../../src/react';

test('`false` is written for an inherited boolean and for one that is on unless switched off', () => {
  const html = renderToString(createElement('div', null,
    createElement(Menu, { mobile: false }),
    createElement(Dialog, { heading: 'Details', mobile: false }),
    createElement(DataTable, { label: 'Orders', columnMenu: false })));
  // Not <pm-menu class="pm-menu"></pm-menu> and <pm-data-table label="Orders"></pm-data-table>.
  expect(html.match(/mobile="false"/g)?.length).toBe(2);
  expect(html).toContain('column-menu="false"');
  expect(html).not.toMatch(/columnMenu|columnmenu/);
});

test('`true` and a prop left out are as they were, and an ordinary `false` is still left out', () => {
  const html = renderToString(createElement('div', null,
    createElement(Menu, { mobile: true }),
    createElement(Menu, null),
    createElement(DataTable, { label: 'Orders', columnMenu: true, selectable: false }),
    createElement(Button, { disabled: false, loading: false }, 'Save'),
    createElement(Input, { label: 'Name', hideLabel: false, required: false })));
  expect(html).toContain('<pm-menu mobile="" class="pm-menu"></pm-menu><pm-menu class="pm-menu"></pm-menu>');
  expect(html).toContain('column-menu=""');
  expect(html).not.toContain('="false"');
  expect(html).not.toMatch(/disabled|loading|selectable|hide-label|required/);
});

test('a state of ARIA and the page\'s own data are written as on an element of React: "true" and "false"', () => {
  for (const state of [true, false, undefined]) {
    const states = { 'aria-current': state, 'aria-hidden': state, 'data-seen': state };
    const [, own] = /^<button(.*)><\/button>$/.exec(renderToString(createElement('button', states))) ?? [];
    expect(renderToString(createElement(Button, states))).toBe(`<pm-button${own}></pm-button>`);
    expect(own).toBe(state === undefined ? '' : ` aria-current="${state}" aria-hidden="${state}" data-seen="${state}"`);
  }
});

for (const host of ['workerd', 'worker', 'edge-light']) {
  test(`a server without a document draws the tags of the wrappers, and carries no element (${host})`, async () => {
    const page = join(import.meta.dir, 'page-of-a-worker.js');
    const { outputs } = await Bun.build({
      entrypoints: [page], target: 'browser', conditions: [host, 'browser'], define: { 'process.env.NODE_ENV': '"production"' },
      files: { [page]: `
        import { createElement } from 'react';
        import { renderToString } from 'react-dom/server.edge';
        import { createSSRApp, h } from 'vue';
        import { renderToString as renderVue } from 'vue/server-renderer';
        import { Button, Chart, Input } from '@prismora/elements/react';
        import { Button as VueButton, Input as VueInput } from '@prismora/elements/vue';
        console.log(renderToString(createElement('p', null, createElement(Button, { variant: 'soft' }, 'Save'), createElement(Input, { label: 'Name' }), createElement(Chart, { type: 'bar' }))));
        console.log(await renderVue(createSSRApp(() => h('p', [h(VueButton, { variant: 'soft' }, () => 'Save'), h(VueInput, { label: 'Name' })]))));
      ` },
    });
    const run = Bun.spawnSync([process.execPath, 'run', '-'], { stdin: await new Response(outputs[0]).bytes(), stdout: 'pipe', stderr: 'pipe' });
    expect(run.stderr.toString()).toBe('');
    expect(run.stdout.toString()).toBe([
      '<p><pm-button variant="soft">Save</pm-button><pm-input label="Name"></pm-input><pm-chart type="bar"></pm-chart></p>',
      '<p><pm-button variant="soft">Save</pm-button><pm-input label="Name"></pm-input></p>', '',
    ].join('\n'));
  });
}
