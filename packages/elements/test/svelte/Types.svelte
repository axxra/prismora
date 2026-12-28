<!--
  Type tests for @prismora/elements/svelte (checked by `bun run typecheck:wrappers`, never rendered). The tables are
  generic in their row: the rows, the columns' callbacks and the events speak of one row type, so a field that is not
  in it does not compile. Each `@ts-expect-error` is a mistake that used to pass: the row was `any`.
-->
<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type { PmDialog, PmInput } from '@prismora/elements';
  import { Button, Checkbox, Combobox, DataTable, Dialog, Input, Rating, Table, type DataTableColumn } from '../../src/svelte';

  type Order = { id: string; total: number };
  interface Invoice { id: string; total: number }
  const orders: Order[] = [{ id: 'a', total: 12 }];
  const invoices: Invoice[] = [];
  const money = (n: number) => n.toFixed(2);
  const columns: DataTableColumn<Order>[] = [{ key: 'total', label: 'Total', format: (_value, row) => money(row.total) }];
  let dialog = $state<PmDialog>();
  let field = $state<PmInput>();
  let name = $state('Ada');
  let stars = $state(3);
  let news = $state(false);
  // What the markup below may not have.
  // @ts-expect-error '"huge"' is no size
  export const size: ComponentProps<typeof Button> = { size: 'huge' };
  // @ts-expect-error a number is no text
  export const placeholder: ComponentProps<typeof Input> = { placeholder: 5 };
  // @ts-expect-error a rating holds a number
  export const value: ComponentProps<typeof Rating> = { value: '3' };
  export const ref = (other: PmDialog): ComponentProps<typeof Input> => ({
    // @ts-expect-error the ref of another element
    ref: other,
  });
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

<!-- Props: the words an element knows, the type a value has, and the data an element takes as an object. -->
<Button variant="outline" size="lg" loading iconStart="plus" class="wide" aria-label="Add">Add</Button>
<Combobox options={[{ value: 'a', label: 'A' }]} values={['a']} minChars={2} />

<!-- Events, and what a variable is bound to. -->
<Input bind:value={name} onPmInput={(e) => e.detail.value.trim()} />
<Rating bind:value={stars} onPmChange={(e) => e.detail.value.toFixed(1)} />
<Checkbox bind:checked={news} onPmChange={(e) => e.detail.checked === false} />
<Rating
  onPmChange={(e) => {
    // @ts-expect-error the value of a rating is a number
    e.detail.value.toUpperCase();
  }}
/>

<!-- Slots are snippets, and the ref is the element with its own methods. -->
<Dialog bind:ref={dialog} heading="Delete" onPmClose={(e) => e.detail.returnValue.length}>
  {#snippet footer()}<Button onclick={() => dialog?.close()}>Close</Button>{/snippet}
</Dialog>
<Input bind:ref={field} onPmChange={() => field?.value.trim()} />
