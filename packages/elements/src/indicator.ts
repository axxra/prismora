/**
 * Place a row's moving indicator over its chosen item. The row gets `data-indicator` and the box of the item in
 * `--_ind-x`, `--_ind-y`, `--_ind-w` and `--_ind-h`; its stylesheet draws the indicator from them and slides it as they
 * change (the indicator word of the motion vocabulary). Without a chosen item, or before layout, the row has none
 * and each item shows its own mark.
 */
export function placeIndicator(row: HTMLElement | null | undefined, item: HTMLElement | null | undefined): void {
  if (!row) return;
  if (!item?.isConnected || !item.offsetWidth) { row.removeAttribute('data-indicator'); return; }
  const r = row.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  // Centre less half the layout size: right while the item is pressed (scaled about its centre) too.
  const w = item.offsetWidth;
  const h = item.offsetHeight;
  const x = i.left + i.width / 2 - w / 2 - r.left - row.clientLeft + row.scrollLeft;
  const y = i.top + i.height / 2 - h / 2 - r.top - row.clientTop + row.scrollTop;
  const s = row.style;
  s.setProperty('--_ind-x', `${Math.round(x * 100) / 100}px`);
  s.setProperty('--_ind-y', `${Math.round(y * 100) / 100}px`);
  s.setProperty('--_ind-w', `${w}px`);
  s.setProperty('--_ind-h', `${h}px`);
  row.setAttribute('data-indicator', '');
}
