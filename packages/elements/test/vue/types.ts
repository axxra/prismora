/**
 * Type tests for @prismora/elements/vue (checked by `bun run typecheck:wrappers`, never run). `Table` and `DataTable`
 * take any row, as before. `tableOf<Order>()` and `dataTableOf<Order>()` are the same components typed for one row:
 * the rows, the columns' callbacks and the events speak of it, so a field that is not in it does not compile.
 */
import { h } from 'vue';
import { DataTable, Table, dataTableOf, tableOf, type DataTableColumn, type TableColumn } from '../../src/vue';

type Order = { id: string; total: number };
interface Invoice { id: string; total: number }
const orders: Order[] = [{ id: 'a', total: 12 }];
const invoices: Invoice[] = [];
const money = (n: number) => n.toFixed(2);
const columns: DataTableColumn<Order>[] = [{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }];
const plain: TableColumn<Order>[] = [{ key: 'id', label: 'Order' }];

const Orders = dataTableOf<Order>();
const OrderList = tableOf<Order>();
const Invoices = dataTableOf<Invoice>();

export const typedRows = [
  h(Orders, { rows: orders, columns, 'onPm-row-click': (e) => money(e.detail.row.total), 'onPm-selection-change': (e) => e.detail.rows.map((row) => row.id) }),
  h(Orders, { rows: orders, columns: [{ key: 'total', label: 'Total', format: (_value, row) => money(row.total), render: (row) => row.id }] }),
  h(OrderList, { rows: orders, columns: plain, 'onPm-row-click': (e) => money(e.detail.row.total) }),
  // A row type written as an interface is taken too.
  h(Invoices, { rows: invoices, 'onPm-row-click': (e) => money(e.detail.row.total) }),
];

export const misspelled = [
  // @ts-expect-error Property 'totla' does not exist on type 'Order'
  h(Orders, { rows: orders, columns: [{ key: 'total', label: 'Total', format: (_value, row) => money(row.totla) }] }),
  // @ts-expect-error Property 'totla' does not exist on type 'Order'
  h(Orders, { rows: orders, 'onPm-row-click': (e) => money(e.detail.row.totla) }),
  // @ts-expect-error Property 'totla' does not exist on type 'Order'
  h(OrderList, { rows: orders, 'onPm-row-click': (e) => money(e.detail.row.totla) }),
  // @ts-expect-error rows of another type than the one given
  h(Orders, { rows: invoices.map((i) => ({ name: i.id })) }),
];

/** The components themselves are as they were: any row, and columns typed for a row of the app still fit. */
export const untyped = [
  h(DataTable, { rows: orders, columns }),
  h(Table, { rows: invoices, columns: plain }),
  // What runs is the one component.
  Orders satisfies object, OrderList satisfies object,
];
