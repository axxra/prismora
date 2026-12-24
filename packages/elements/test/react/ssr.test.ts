/**
 * What @prismora/elements/react writes into server-rendered HTML. A page is drawn from that HTML before any script
 * runs, and an element that is already registered reads only its attributes there: a prop that says "off" has to be in
 * them. `mobile` is inherited (absent means "as the ancestors say") and `columnMenu` is on unless switched off, so for
 * both `false` is something to say; for an ordinary boolean it is the same as leaving it out.
 */
import { expect, test } from 'bun:test';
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
