/** UI text; override any of it with the `strings` property (e.g. for translations). `{n}`-style placeholders are filled in. */
export const DATA_TABLE_STRINGS = {
  search: 'Search',
  /** For a table without rows; without one it is "No results" after a search or a filter and "Nothing here" otherwise. */
  empty: 'No results',
  /** What a screen reader is told after a search or a filter. */
  found: 'Results: {count}',
  selectAll: 'Select all rows on this page',
  /** Followed by the text of the row's first column, as `expand`. */
  selectRow: 'Select row',
  selected: '{n} selected',
  /** After the count: selected rows on another page, or hidden by a search. */
  notShown: '{n} not shown',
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
  wider: 'Make wider',
  narrower: 'Make narrower',
  fitWidth: 'Fit to content',
  groupBy: 'Group by this column',
  ungroup: 'Remove grouping',
  columnActions: '{label} column actions',
  filter: 'Filter {label}',
  all: 'All',
  resize: 'Resize {label}',
  expand: 'Show details',
  total: 'Total',
  /** Instead of `total`, when the rows are one page of a server's and it sent no `aggregates`. */
  pageTotal: 'Total of this page',
  range: '{from}–{to} of {total}',
  pages: '{label} pages',
  loadError: "Couldn't load data.",
  retry: 'Retry',
} as const;
export type DataTableStrings = Record<keyof typeof DATA_TABLE_STRINGS, string>;

/** Fill `{name}` placeholders in a UI string. */
export const fillString = (s: string, v: Record<string, unknown>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));
