/**
 * Type tests for @prismora/elements/solid (checked by `bun run typecheck:wrappers`, never run): the tags in JSX. Each
 * `@ts-expect-error` is a mistake that the typings catch.
 */
import type { PmDialog, PmInput, TableColumn } from '@prismora/elements';
import type {} from '../../src/solid';

type Order = { id: string; total: number };
const orders: Order[] = [{ id: 'a', total: 12 }];
const columns: TableColumn<Order>[] = [{ key: 'total', label: 'Total', format: (_value, row) => row.total.toFixed(2) }];

/** Props: attributes as text, properties as they are, and columns written for any row. */
export const Props = () => (
  <>
    <pm-button variant="outline" size="lg" icon-start="plus" loading class="wide" aria-label="Add">Add</pm-button>
    <pm-rating max="5" prop:value={3} />
    <pm-combobox prop:options={[{ value: 'a', label: 'A' }]} min-chars={2} />
    <pm-table prop:rows={orders} prop:columns={columns} />
    {/* @ts-expect-error '"huge"' is no size */}
    <pm-button size="huge">Add</pm-button>
    {/* @ts-expect-error a number of stars is no text */}
    <pm-rating prop:value="3" />
    {/* @ts-expect-error an option has a value */}
    <pm-combobox prop:options={[{ label: 'A' }]} />
    {/* @ts-expect-error there is no such element */}
    <pm-buton>Add</pm-buton>
  </>
);

/** Events: each handler gets the detail of its element's own event. */
export const Events = () => (
  <>
    <pm-input onPm-input={(e) => e.detail.value.trim()} on:pm-change={(e) => e.detail.value.length} />
    <pm-rating onPm-change={(e) => e.detail.value.toFixed(1)} />
    {/* @ts-expect-error the value of a rating is a number */}
    <pm-rating onPm-change={(e) => e.detail.value.toUpperCase()} />
    {/* @ts-expect-error a checkbox has `checked` and `value`, no `values` */}
    <pm-checkbox onPm-change={(e) => e.detail.values} />
  </>
);

/** Slots are children with a `slot`, and a ref is the element with its own methods. */
export const SlotsAndRefs = () => {
  let dialog: PmDialog | undefined;
  let field: PmInput | undefined;
  return (
    <>
      <pm-dialog ref={(el) => { dialog = el; }} heading="Delete"><pm-button slot="footer" onClick={() => dialog?.close()}>Close</pm-button></pm-dialog>
      <pm-input ref={field} onPm-change={() => field?.value.trim()} />
      {/* @ts-expect-error the ref of another element */}
      <pm-input ref={dialog} />
    </>
  );
};
