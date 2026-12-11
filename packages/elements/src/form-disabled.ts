/**
 * Form-associated elements are told by the browser when they are disabled: by their own `disabled` attribute or by a
 * disabled `<fieldset>` around them (`formDisabledCallback`). That answer is kept apart from the `disabled` property,
 * which is the author's: copied there, a fieldset that was turned off would leave the element with a `disabled`
 * attribute of its own, and turning the fieldset on again would bring neither the element nor its value back.
 *
 * An element keeps the answer in a field and draws from `disabled || thatField`. This is the redraw that goes with it.
 */
export function drawFormDisabled(el: { isUpdatePending: boolean; updateComplete: Promise<unknown>; requestUpdate(): void }): void {
  el.requestUpdate();
  // The answer can come in the middle of a draw: the element writes its `disabled` attribute after it has worked out
  // what to draw. That draw is of the old answer, and a request made during it is not a new one: draw once more.
  if (el.isUpdatePending) void el.updateComplete.then(() => el.requestUpdate());
}
