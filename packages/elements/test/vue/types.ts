/**
 * Type tests for @prismora/elements/vue (checked by `bun run typecheck:wrappers`, never run). `Table` and `DataTable`
 * take any row, as before. `tableOf<Order>()` and `dataTableOf<Order>()` are the same components typed for one row:
 * the rows, the columns' callbacks and the events speak of it, so a field that is not in it does not compile.
 */
import { h, ref } from 'vue';
import type { PmInput } from '@prismora/elements';
import { Button, Checkbox, Combobox, DataTable, Dialog, Input, NumberInput, Rating, Table, dataTableOf, tableOf, type DataTableColumn, type TableColumn } from '../../src/vue';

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

/** Props: the words an element knows, the type a value has, and the data an element takes as an object. */
export const props = [
  h(Button, { variant: 'outline', size: 'lg', loading: true, iconStart: 'plus', class: 'wide', 'aria-label': 'Add' }, () => 'Add'),
  h(Combobox, { options: [{ value: 'a', label: 'A' }], values: ['a'], minChars: 2 }),
  h(NumberInput, { step: 'any', min: 1 }),
  // @ts-expect-error '"huge"' is no size
  h(Button, { size: 'huge' }),
  // @ts-expect-error a number is no text
  h(Input, { placeholder: 5 }),
  // @ts-expect-error an option has a value
  h(Combobox, { options: [{ label: 'A' }] }),
  // @ts-expect-error a step is a number or "any"
  h(NumberInput, { step: 'some' }),
];

/** Events: each handler gets the detail of its element's own event, and `v-model` the type of what the field holds. */
export const events = [
  h(Input, { modelValue: 'Ada', 'onUpdate:modelValue': (value) => value.toUpperCase(), 'onPm-input': (e) => e.detail.value.trim() }),
  h(Rating, { modelValue: 3, 'onUpdate:modelValue': (value) => value.toFixed(1), 'onPm-change': (e) => e.detail.value.toFixed(1) }),
  h(Checkbox, { modelValue: true, 'onUpdate:modelValue': (value) => value === false, 'onPm-change': (e) => e.detail.checked === false }),
  h(Dialog, { 'onPm-close': (e) => e.detail.returnValue.length }),
  // @ts-expect-error the value of a rating is a number
  h(Rating, { 'onUpdate:modelValue': (value) => value.toUpperCase() }),
  // @ts-expect-error the value of a rating is a number
  h(Rating, { 'onPm-change': (e) => e.detail.value.toUpperCase() }),
  // @ts-expect-error a rating holds a number
  h(Rating, { modelValue: '3' }),
];

/** Slots are elements with a `slot` in the default slot. The element is what a wrapper draws: `$el`. */
const input = ref<InstanceType<typeof Input>>();
export const slots = [
  h(Dialog, { open: true, heading: 'Delete' }, { default: () => ['Sure?', h(Button, { slot: 'footer' }, () => 'Close')] }),
  h(Input, { ref: input }),
];
export const element = (): PmInput | undefined => input.value?.$el;
