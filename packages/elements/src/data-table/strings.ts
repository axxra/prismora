/** UI text; override any of it with the `strings` property (e.g. for translations). `{n}`-style placeholders are filled in. */
export const DATA_TABLE_STRINGS = {
  search: 'Search',
  empty: 'No results',
  selectAll: 'Select all rows on this page',
  selectRow: 'Select row',
  selected: '{n} selected',
  selectAllMatching: 'Select all {n}',
  clearSelection: 'Clear selection',
  columns: 'Columns',
  resetColumns: 'Reset columns',
  exportCsv: 'Export CSV',
  /** After an export that leaves out selected rows the table has no row for (with `manual`, pages it never showed). */
  exportMissing: '{n} selected not exported (not loaded)',
  sortFilter: 'Sort and filter',
  sortAsc: 'Sort ascending',
  sortDesc: 'Sort descending',
  clearSort: 'Clear sort',
  pinStart: 'Pin to start',
  pinEnd: 'Pin to end',
  unpin: 'Unpin',
  hide: 'Hide column',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  groupBy: 'Group by this column',
  ungroup: 'Remove grouping',
  columnActions: '{label} column actions',
  filter: 'Filter {label}',
  all: 'All',
  resize: 'Resize {label}',
  expand: 'Show details',
  total: 'Total',
  range: '{from}–{to} of {total}',
  pages: '{label} pages',
  loadError: "Couldn't load data.",
  retry: 'Retry',
} as const;
export type DataTableStrings = Record<keyof typeof DATA_TABLE_STRINGS, string>;

/** Fill `{name}` placeholders in a UI string. */
export const fillString = (s: string, v: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
