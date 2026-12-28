/** The site's search: what a person types, in the words other libraries use, and the page that answers it. */
import { commandScore } from '@prismora/elements/command';
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isSearchItem } from '../src/lib/names';
import { searchIndex } from '../src/lib/server/search-index';

const ROUTES = join(import.meta.dir, '../src/routes');
const INDEX = searchIndex(ROUTES);
/** The addresses of the results, as the palette orders them. */
const results = (query: string) => INDEX.map((item, i) => ({ href: item.href ?? '', score: commandScore(item, query), i }))
  .filter((r) => r.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).map((r) => r.href);

const ANSWERS: Record<string, string> = {
  'date picker': '/components/date-picker', modal: '/components/dialog', popup: '/components/popover', dropdown: '/components/select', 'dropdown menu': '/components/menu',
  autocomplete: '/components/combobox', 'multi select': '/components/combobox', 'tag input': '/components/combobox', snackbar: '/components/toaster', toast: '/components/toaster',
  wysiwyg: '/components/editor', 'infinite scroll': '/components/virtual-list', 'color picker': '/components/color-picker', 'colour picker': '/components/color-picker',
  otp: '/components/pin-input', stepper: '/components/steps', 'hamburger menu': '/components/app-bar', navbar: '/components/app-bar', sidebar: '/components/nav',
  'data grid': '/components/data-table', datagrid: '/components/data-table', treeview: '/components/tree', hovercard: '/components/popover', offcanvas: '/components/drawer', 'split button': '/components/button-group', cropper: '/components/file-upload', 'sort table': '/components/table', 'sortable table': '/components/data-table', 'required field': '/components/input',
  'star rating': '/components/rating', 'chat bubble': '/components/chat', 'side panel': '/components/drawer', 'bottom sheet': '/components/drawer', tabs: '/components/tabs',
  'search box': '/components/command', 'loading button': '/components/button', 'image gallery': '/components/carousel', lightbox: '/components/zoom', 'form validation': '/components/form',
  'toggle switch': '/components/switch', chip: '/components/tag', 'progress bar': '/components/progress', 'drag and drop': '/components/sortable', 'file upload': '/components/file-upload',
  login: '/examples/sign-in', 'log in': '/examples/sign-in', 'pricing page': '/examples/pricing', 'admin panel': '/examples/dashboard', '404 page': '/examples/not-found',
  'css variables': '/docs/tokens', 'dark theme': '/docs/theming', 'dark mode': '/docs/theming', rtl: '/docs/localization', 'right to left': '/docs/localization',
  csp: '/docs/troubleshooting', license: '/docs/contributing', install: '/docs', ssr: '/docs/ssr', nuxt: '/docs/frameworks', angular: '/docs/frameworks',
  'brand logos': '/docs/icons', 'calendar icon': '/docs/icons?q=calendar',
};

describe('site search', () => {
  test('the palette takes every entry of the index', () => {
    const items: unknown = JSON.parse(JSON.stringify(INDEX));
    expect(Array.isArray(items) && items.filter((item) => !isSearchItem(item))).toEqual([]);
  });

  test.each(Object.entries(ANSWERS))('"%s" finds %s among the first three', (query, page) => {
    const [first, second, third] = results(query);
    expect([first, second, third].map((href) => href?.split('#')[0])).toContain(page);
  });

  test('every entry leads to a page of the site, and a component is found by its own name first', () => {
    for (const { href = '' } of INDEX) expect(existsSync(join(ROUTES, href.replace(/[?#].*/, '').replace(/^\/components\/(?!utilities|typography).+/, '/components/[tag]').replace(/^\/examples\/.+/, '/examples/[id]'))), href).toBe(true);
    for (const item of INDEX.filter((i) => i.group === 'Components')) expect(results(item.label)[0], item.label).toBe(item.href ?? '');
  });

  test('letters that only happen to be there in order are no answer', () => {
    for (const query of ['snlg', 'xyzzy', 'zebra crossing', 'multi snackbar']) expect(results(query)).toEqual([]);
  });
});
