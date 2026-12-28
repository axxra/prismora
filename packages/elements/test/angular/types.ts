/**
 * Type tests for @prismora/elements/angular (checked by `bun run typecheck:wrappers`, never run): what a form gives the
 * accessors, and the data types that come with them.
 */
import type { ControlValueAccessor, Validator } from '@angular/forms';
import { type EventDetail, PmCheckedAccessor, PmReadonly, PmValidator, PmValueAccessor, PRISMORA_FORMS, type TableColumn } from '../../src/angular';
import type { PmRating } from '@prismora/elements';

declare const value: PmValueAccessor;
declare const checked: PmCheckedAccessor;
declare const validator: PmValidator;
declare const readonly: PmReadonly;

export const accessors: ControlValueAccessor[] = [value, checked];
export const validators: Validator[] = [validator];

export function forms(): void {
  value.writeValue('Ada');
  value.writeValue(null);
  checked.writeValue(true);
  checked.writeValue(null);
  // @ts-expect-error a box is ticked or not
  checked.writeValue('yes');
  checked.registerOnChange((on) => { readonly.readonly = on; });
  // @ts-expect-error what a control holds is unknown here: the form's own type says it
  value.registerOnChange((v) => v.toUpperCase());
}

/** The list for `imports`, and the types an app names. */
export const imports: readonly (typeof PmValueAccessor | typeof PmCheckedAccessor | typeof PmValidator | typeof PmReadonly)[] = PRISMORA_FORMS;
export const changed = (e: CustomEvent<EventDetail<PmRating, 'pm-change'>>): string => e.detail.value.toFixed(1);
export const column: TableColumn = { key: 'total', label: 'Total', format: (v) => String(v) };
