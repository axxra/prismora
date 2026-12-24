/** Public types of `<pm-data-table>`: column definitions, saved view state and render items. */
import type { Row, SortState, TableColumn } from '../table-core';

export interface DataTableColumn<R extends Row = Row> extends TableColumn<R> {
  /**
   * Filter control in the header's filter row. `number` accepts `>10`, `<=5`, `10..20`, `!=0`, with numbers as the cells
   * show them (`>1,000.50`, `20%..30%`, `$1,200`, `>1 MB`, in the page's language). In `filters`, `state` and the query of
   * a server they are plain numbers: `>1000.50`, `0.2..0.3`, `1200`, `>1000000`.
   */
  filter?: 'text' | 'select' | 'number' | false | undefined;
  /** Choices for `filter: 'select'` and the cell editor (default: the column's distinct values). */
  options?: (string | { value: string; label: string })[];
  /** Custom filter test. */
  filterFn?: ((row: R, query: string) => boolean) | undefined;
  /** Freeze the column at the start or end edge while scrolling sideways. */
  pin?: 'start' | 'end' | undefined;
  /** Start hidden (users can show it from the Columns menu). */
  hidden?: boolean | undefined;
  /** Allow hiding from the Columns menu (default true). */
  hideable?: boolean | undefined;
  /** Drag the header edge to resize (default true). */
  resizable?: boolean | undefined;
  /** Minimum width in px when resizing (default 56). */
  minWidth?: number | undefined;
  /** Header group: consecutive columns with the same group share a merged header cell. */
  group?: string | undefined;
  /** Merge consecutive cells with the same value vertically (rowspan). Pass a function to decide which belong together. */
  merge?: (boolean | ((a: R, b: R) => boolean)) | undefined;
  /** Merge this cell across the next N-1 columns for a row (colspan). */
  colSpan?: ((row: R) => number) | undefined;
  /**
   * Footer summary over all filtered rows; in a group header, over the group's rows. With server pages the table has one
   * page of them, and says "Total of this page"; the footer shows what the server sends as `aggregates` instead. A
   * function gets the rows here and may return any total it knows.
   */
  aggregate?: ('sum' | 'avg' | 'min' | 'max' | 'count' | ((rows: R[]) => unknown)) | undefined;
  /** Inline editing (double-click, Enter or F2). Commits fire a cancelable `pm-cell-edit`. */
  editable?: (boolean | ((row: R) => boolean)) | undefined;
  /**
   * Value written by `toCsv()` (default: the raw value). A `Date` is written as the day or the time its cell shows:
   * `2026-12-02` in a `date` column, `14:30:00` in a `time` column, else `2026-12-02 14:30:00`.
   */
  exportValue?: ((row: R) => unknown) | undefined;
}

/** Everything a user can change; save it (or set `persist`) to restore their view. */
export interface DataTableState {
  sorts: SortState[];
  filters: Record<string, string>;
  filter: string;
  hidden: string[];
  pins: Record<string, 'start' | 'end' | null>;
  widths: Record<string, number>;
  /** Every column, in the order they stand. One that is missing here is shown or hidden by its definition. */
  order: string[];
  /** Key of the column the rows are grouped by; empty without groups. */
  groupBy?: string | undefined;
  pageSize: number;
}

/** A row to render, or a group header (with its rows) when `group-by` is set. */
export type DataTableItem<R> = { type: 'group'; value: string; first: R; count: number; rows: R[] } | { type: 'row'; row: R };

/** What a server needs to return one page: sent to `loader`, or turned into `src` URL parameters. */
export interface DataTableQuery {
  /** 1-based page. */
  page: number;
  /** Rows per page (0 = no paging). */
  pageSize: number;
  /** Global search text. */
  filter: string;
  /** Per-column filter text by column key. */
  filters: Record<string, string>;
  /** Sort levels, most important first. */
  sorts: SortState[];
}

/**
 * A page of rows, with the total row count on the server (for paging) and the totals of all those rows for the footer, by
 * column key (`{ amount: 1200 }`; a column with `aggregate` that has none stays empty). A bare array means "these are
 * all the rows".
 */
export type DataTableResult<R> = R[] | { rows: R[]; total?: number | undefined; aggregates?: Record<string, unknown> | undefined };
