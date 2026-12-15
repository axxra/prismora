/** The item each row's indicator was last placed at. */
const placed = new WeakMap<HTMLElement, HTMLElement>();

/**
 * Place a row's moving indicator over its chosen item. The row gets the box of the item in `--_ind-x`, `--_ind-y`,
 * `--_ind-w` and `--_ind-h`, and `data-indicator` from the first time the choice moves; its stylesheet draws the
 * indicator from them and slides it as they change (the indicator word of the motion vocabulary). Until then, without a
 * chosen item, or before layout, the row has none and each item shows its own mark: the page looks as it was served,
 * before any script ran, in every engine (an indicator placed by a script can stand a pixel off the item's own box).
 * `now` shows it from the first placement, for a row whose items have no mark of their own once it is defined.
 */
export function placeIndicator(row: HTMLElement | null | undefined, item: HTMLElement | null | undefined, now = false): void {
  if (!row) return;
  if (!item?.isConnected || !item.offsetWidth) { row.removeAttribute('data-indicator'); placed.delete(row); return; }
  const was = placed.get(row);
  placed.set(row, item);
  // The choice moved: the indicator appears where the item's own mark was (the box written last time), then slides.
  if (now) row.setAttribute('data-indicator', '');
  else if (!row.hasAttribute('data-indicator') && was && was !== item && was.isConnected) {
    row.setAttribute('data-indicator', '');
    getComputedStyle(row, '::before').getPropertyValue('translate');
  }
  const r = row.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  // Its size unscaled, in fractions of a pixel (offsetWidth rounds: a 32.7 px segment is 33), and so its place: right
  // while the item is pressed (scaled about its centre) too.
  const k = parseFloat(getComputedStyle(item).scale) || 1;
  const w = i.width / k;
  const h = i.height / k;
  const x = i.left + i.width / 2 - w / 2 - r.left - row.clientLeft + row.scrollLeft;
  const y = i.top + i.height / 2 - h / 2 - r.top - row.clientTop + row.scrollTop;
  const s = row.style;
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  const place: [string, string][] = [['--_ind-x', px(x)], ['--_ind-y', px(y)], ['--_ind-w', px(w)], ['--_ind-h', px(h)]];
  // Written only when it moved: a resize that leaves it where it is changes nothing.
  for (const [k, v] of place) if (s.getPropertyValue(k) !== v) s.setProperty(k, v);
}

