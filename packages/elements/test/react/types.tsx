/**
 * Type tests for @prismora/elements/react (checked by `bun run typecheck:wrappers`, never run). The tables are
 * generic in their row: the rows, the columns' callbacks, the events and the ref speak of one row type, so a field
 * that is not in it does not compile. Each `@ts-expect-error` is a mistake that used to pass: the row was `any`.
 */
import { createElement, memo, useRef } from 'react';
import type { PmDataTable, PmDialog, PmInput, PmTable, Row } from '@prismora/elements';
import { Button, Checkbox, Combobox, DataTable, Dialog, Input, Rating, Table, type DataTableColumn, type DataTableProps, type TableColumn, type TableProps } from '../../src/react';

type Order = { id: string; total: number };
const orders: Order[] = [{ id: 'a', total: 12 }];
const money = (n: number) => n.toFixed(2);

/** The row type comes from `rows`: nothing to write. */
export const Inferred = () => (
  <>
    <DataTable
      rows={orders}
      columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.total), render: (row) => row.id }]}
      onPmRowClick={(e) => money(e.detail.row.total)}
      onPmSelectionChange={(e) => e.detail.rows.map((row) => row.id)}
    />
    <Table rows={orders} columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }]} onPmRowClick={(e) => money(e.detail.row.total)} />
  </>
);

/** A field that is not in the row: in a formatter, a renderer and a row event. */
export const Misspelled = () => (
  <>
    <DataTable
      rows={orders}
      columns={[
        // @ts-expect-error Property 'totla' does not exist on type 'Order'
        { key: 'total', label: 'Total', format: (_value, row) => money(row.totla) },
        // @ts-expect-error Property 'idd' does not exist on type 'Order'
        { key: 'id', label: 'Order', render: (row) => row.idd },
      ]}
      // @ts-expect-error Property 'totla' does not exist on type 'Order'
      onPmRowClick={(e) => money(e.detail.row.totla)}
    />
    <Table
      rows={orders}
      // @ts-expect-error Property 'totla' does not exist on type 'Order'
      columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.totla) }]}
      // @ts-expect-error Property 'totla' does not exist on type 'Order'
      onPmRowClick={(e) => money(e.detail.row.totla)}
    />
  </>
);

/** The row type given: columns written apart, the props type, and the ref. */
const columns: DataTableColumn<Order>[] = [{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }];
const plain: TableColumn<Order>[] = [{ key: 'id', label: 'Order' }];
const props: DataTableProps<Order> = { rows: orders, columns, onPmCellEdit: (e) => e.detail.row.id };
// @ts-expect-error Property 'totla' does not exist on type 'Order'
const wrong: TableProps<Order> = { rows: orders, onPmRowClick: (e) => e.detail.row.totla };
export const Given = () => {
  const table = useRef<PmDataTable<Order>>(null);
  const light = useRef<PmTable<Order>>(null);
  const firstTotal = () => table.current?.rows[0]?.total.toFixed(2);
  return (
    <>
      <DataTable<Order> ref={table} {...props} onPmLoad={(e) => e.detail.rows.map((row) => row.total)} />
      <DataTable<Order> rows={orders} columns={columns} onClick={firstTotal} />
      <Table<Order> ref={light} rows={orders} columns={plain} {...wrong} />
      {/* @ts-expect-error rows of another type than the one given */}
      <DataTable<Order> rows={[{ name: 'Ada' }]} />
    </>
  );
};

/** A row type written as an interface: it has no index signature, and is taken all the same. */
interface Invoice { id: string; total: number; paid?: boolean }
const invoices: Invoice[] = [];
export const Interfaces = () => {
  const table = useRef<PmDataTable<{ [K in keyof Invoice]: Invoice[K] }>>(null);
  return (
    <>
      <DataTable ref={table} rows={invoices} columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }]} onPmRowClick={(e) => e.detail.row.paid === true} />
      <Table<Invoice> rows={invoices} onPmRowClick={(e) => money(e.detail.row.total)} />
      {/* @ts-expect-error Property 'totla' does not exist */}
      <DataTable rows={invoices} columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.totla) }]} />
      {/* @ts-expect-error Property 'totla' does not exist */}
      <Table rows={invoices} onPmRowClick={(e) => money(e.detail.row.totla)} />
    </>
  );
};

/** Handed on by something that cannot carry the row type, the wrapper is a table of plain records, as with no rows. */
const Memo = memo(DataTable);
export const handedOn = [
  createElement(DataTable, { label: 'Orders', rows: [{ id: 'a' }] }),
  createElement(Table, { rows: [{ id: 'a' }], onPmRowClick: (e) => String(e.detail.row.id) }),
  <Memo rows={[{ id: 'a' }]} columns={[{ key: 'id', label: 'Order', format: (_value, row) => String(row.id) }]} />,
  // The row type given: the instantiated wrapper.
  createElement(DataTable<Order>, { rows: orders, onPmRowClick: (e) => money(e.detail.row.total) }),
];

/** Without rows or a row type it is a plain record: any key, values of unknown type. */
export const Untyped = () => (
  <>
    <DataTable label="Orders" columns={[{ key: 'total', label: 'Total', format: (value, row) => `${String(value)} ${String(row.anything)}` }]} />
    <Table rows={[{ id: 'a', total: 1 }, { id: 'b', total: 2 }]} columns={[{ key: 'id', label: 'Order' }]} />
    {/* @ts-expect-error a value of a plain record is unknown: it has no toFixed */}
    <Table columns={[{ key: 'total', label: 'Total', format: (_value, row) => row.total.toFixed(2) }]} />
  </>
);

/**
 * The field that identifies a row is a field of the row (GPT audit B11): a misspelt key compiled, the server-rendered
 * table carried `row-key="orderID"`, and every row was then selected by its position. A dynamic key (read from a
 * setting, a field of rows typed at run time) stays possible, said in the type: `Row` for the row, or the row type
 * joined with it (`Order & Row`), takes any field name.
 */
type Placed = { orderId: string; total: number };
const placed: Placed[] = [{ orderId: 'o-1', total: 12 }];
const keyFromSettings: string = 'orderId';
export const RowKeys = () => (
  <>
    <DataTable rows={placed} rowKey="orderId" />
    <DataTable<Placed> rows={placed} rowKey="orderId" />
    {/* @ts-expect-error 'orderID' is not a field of the row */}
    <DataTable rows={placed} rowKey="orderID" />
    {/* @ts-expect-error 'orderID' is not a field of the row */}
    <DataTable<Placed> rows={placed} rowKey="orderID" />
    {/* @ts-expect-error a string from anywhere is not a field of a known row */}
    <DataTable<Placed> rows={placed} rowKey={keyFromSettings} />
    {/* The dynamic escape, written in the type: the row joined with a plain record. */}
    <DataTable<Placed & Row> rows={placed} rowKey={keyFromSettings} />
    {/* No row type: any field name, as before. */}
    <DataTable label="Orders" rowKey={keyFromSettings} />
  </>
);
const placedProps: DataTableProps<Placed> = { rows: placed, rowKey: 'orderId' };
// @ts-expect-error 'orderID' is not a field of the row
const misspeltProps: DataTableProps<Placed> = { rows: placed, rowKey: 'orderID' };
export const rowKeyProps = [placedProps, misspeltProps];
/** The element itself: its `rowKey` is a field of its row type. */
export const elementKey = (table: PmDataTable<Placed>, dynamic: PmDataTable<Row>) => {
  table.rowKey = 'orderId';
  // @ts-expect-error 'orderID' is not a field of the row
  table.rowKey = 'orderID';
  dynamic.rowKey = keyFromSettings;
};

/** What a field starts with. An element that holds no value has no start either. */
export const Starts = () => (
  <>
    <Input label="Name" defaultValue="Ada" />
    <Checkbox defaultChecked>News</Checkbox>
    {/* @ts-expect-error Type 'number' is not assignable to type 'string' */}
    <Input label="Name" defaultValue={5} />
    {/* @ts-expect-error Property 'defaultValue' does not exist on ButtonProps */}
    <Button defaultValue="x">Save</Button>
    {/* @ts-expect-error Property 'defaultChecked' does not exist on InputProps */}
    <Input label="Name" defaultChecked />
  </>
);

/** Props: the words an element knows, the type a value has, and the data an element takes as an object. */
export const Props = () => (
  <>
    <Button variant="outline" size="lg" loading iconStart="plus" className="wide" aria-label="Add">Add</Button>
    <Combobox options={[{ value: 'a', label: 'A' }]} values={['a']} minChars={2} />
    {/* @ts-expect-error '"huge"' is no size */}
    <Button size="huge">Add</Button>
    {/* @ts-expect-error a number is no text */}
    <Input placeholder={5} />
    {/* @ts-expect-error an option has a value */}
    <Combobox options={[{ label: 'A' }]} />
    {/* @ts-expect-error a button has no such prop */}
    <Button lodaing>Add</Button>
  </>
);

/** Events: each handler gets the detail of its element's own event, and an element has no handler for another's. */
export const Events = () => (
  <>
    <Input onPmInput={(e) => e.detail.value.toUpperCase()} onPmChange={(e) => e.detail.value.length} />
    <Rating value={3} onPmChange={(e) => e.detail.value.toFixed(1)} />
    <Checkbox onPmChange={(e) => e.detail.checked === e.detail.value.startsWith('on')} />
    <Dialog onPmClose={(e) => e.detail.returnValue.length} />
    {/* @ts-expect-error the value of a rating is a number */}
    <Rating onPmChange={(e) => e.detail.value.toUpperCase()} />
    {/* @ts-expect-error a checkbox has `checked` and `value`, no `values` */}
    <Checkbox onPmChange={(e) => e.detail.values} />
    {/* @ts-expect-error a button has no pm-change */}
    <Button onPmChange={() => {}}>Add</Button>
  </>
);

/** Slots are children with a `slot`, and a ref is the element with its own methods. */
export const SlotsAndRefs = () => {
  const dialog = useRef<PmDialog>(null);
  const field = useRef<PmInput>(null);
  return (
    <>
      <Dialog ref={dialog} heading="Delete"><Button slot="footer" onClick={() => dialog.current?.close()}>Close</Button></Dialog>
      <Input ref={field} onPmChange={() => field.current?.value.trim()} />
      <Input ref={(el) => { if (el) el.value = 'Ada'; }} />
      {/* @ts-expect-error the ref of another element */}
      <Input ref={dialog} />
    </>
  );
};
