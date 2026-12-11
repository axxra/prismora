<!--
  Type tests for @prismora/elements/svelte (checked by `bun run typecheck:wrappers`, never rendered). The tables are
  generic in their row: the rows, the columns' callbacks and the events speak of one row type, so a field that is not
  in it does not compile. Each `@ts-expect-error` is a mistake that used to pass: the row was `any`.
-->
<script lang="ts">
  import { DataTable, Table, type DataTableColumn } from '../../src/svelte';

  type Order = { id: string; total: number };
  interface Invoice { id: string; total: number }
  const orders: Order[] = [{ id: 'a', total: 12 }];
  const invoices: Invoice[] = [];
  const money = (n: number) => n.toFixed(2);
  const columns: DataTableColumn<Order>[] = [{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }];
</script>

<!-- The row type comes from `rows`. -->
<DataTable rows={orders} {columns} onPmRowClick={(e) => money(e.detail.row.total)} />
<DataTable rows={orders} columns={[{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }]} />
<Table rows={orders} columns={[{ key: 'id', label: 'Order', format: (_value, row) => row.id }]} onPmRowClick={(e) => money(e.detail.row.total)} />
<!-- A row type written as an interface is taken too. -->
<DataTable rows={invoices} onPmRowClick={(e) => money(e.detail.row.total)} />
<!-- No rows: a plain record. -->
<Table columns={[{ key: 'total', label: 'Total', format: (value, row) => `${String(value)} ${String(row.anything)}` }]} />

<!-- A field that is not in the row: in a formatter and in a row event. -->
<DataTable
  rows={orders}
  columns={[{
    key: 'total', label: 'Total',
    // @ts-expect-error Property 'totla' does not exist on type 'Order'
    format: (_value, row) => money(row.totla),
  }]}
  onPmRowClick={(e) => {
    // @ts-expect-error Property 'totla' does not exist on type 'Order'
    money(e.detail.row.totla);
  }}
/>
<Table
  rows={invoices}
  onPmRowClick={(e) => {
    // @ts-expect-error Property 'totla' does not exist on type 'Invoice'
    money(e.detail.row.totla);
  }}
/>
