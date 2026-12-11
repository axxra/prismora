/**
 * The app of tests/react-wrapper.test.ts's hydration page: rendered to HTML by the test (React's server renderer) and
 * hydrated in the browser from the same module. Props that say "off": `mobile={false}` is inherited (absent means
 * "as the ancestors say") and `columnMenu={false}` is on unless switched off.
 */
import { createElement } from 'react';
import { DataTable, Dialog, Menu } from '@prismora/elements/react';

const columns = [{ key: 'name', label: 'Customer' }];
const rows = [{ id: 'bea', name: 'Bea' }];

export const OptOuts = () =>
  createElement('section', { mobile: '' },
    createElement(Menu, { id: 'menu', mobile: false }),
    createElement(Dialog, { id: 'dialog', label: 'Details', mobile: false }),
    createElement(DataTable, { id: 'table', label: 'Customers', columnMenu: false, sortable: false, columns, rows }));
