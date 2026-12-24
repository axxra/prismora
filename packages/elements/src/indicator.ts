/** The item each row's indicator was last placed at. */
const placed = new WeakMap<HTMLElement, HTMLElement>();
/** Rows that hand the mark back to the chosen item once the indicator has arrived. */
const handing = new WeakSet<HTMLElement>();

/**
 * Place a row's moving indicator over its chosen item. The row gets the box of the item in `--_ind-x`, `--_ind-y`,
 * `--_ind-w` and `--_ind-h`; its stylesheet draws the indicator from them (with `data-indicator`) and slides it as they
 * change (the indicator word of the motion vocabulary). The indicator is there only while the choice moves: before,
 * after, without a chosen item, where nothing moves, or before layout, each item shows its own mark, so the row looks as
 * it was served, before any script ran, in every engine (an indicator placed by a script can stand a pixel off the
 * item's own box). `now` keeps it from the first placement on, for a row whose items have no mark of their own once it
 * is defined.
 *
 * It only looks where the item is, and gives back what writes that to the row (see `beforePaint`).
 */
export function placeIndicator(row: HTMLElement | null | undefined, item: HTMLElement | null | undefined, now = false): VoidFunction | undefined {
  if (!row) return;
  if (!item?.isConnected || !item.offsetWidth) return () => { row.removeAttribute('data-indicator'); placed.delete(row); };
  const r = row.getBoundingClientRect();
  const i = item.getBoundingClientRect();
  // Its size unscaled, in fractions of a pixel (offsetWidth rounds: a 32.7 px segment is 33), and so its place: right
  // while the item is pressed (scaled about its centre) too.
  const k = parseFloat(getComputedStyle(item).scale) || 1;
  const w = i.width / k;
  const h = i.height / k;
  const x = i.left + i.width / 2 - w / 2 - r.left - row.clientLeft + row.scrollLeft;
  const y = i.top + i.height / 2 - h / 2 - r.top - row.clientTop + row.scrollTop;
  const px = (n: number) => `${Math.round(n * 100) / 100}px`;
  const place: [string, string][] = [['--_ind-x', px(x)], ['--_ind-y', px(y)], ['--_ind-w', px(w)], ['--_ind-h', px(h)]];
  return () => {
    const was = placed.get(row);
    placed.set(row, item);
    if (now) row.setAttribute('data-indicator', '');
    else if (!row.hasAttribute('data-indicator') && was && was !== item && was.isConnected) {
      // The choice moved: the indicator appears where the item's own mark was (the box written last time), then slides,
      // and gives the mark back to the item when it arrives. Where it would not move, the marks change at once.
      row.setAttribute('data-indicator', '');
      const cs = getComputedStyle(row, '::before');
      const durations = cs.transitionDuration.split(',');
      const slide = cs.transitionProperty.split(',').findIndex((p) => p.trim() === 'translate');
      if (!(parseFloat(durations[slide % durations.length] ?? '') > 0)) row.removeAttribute('data-indicator');
      else if (!handing.has(row)) {
        handing.add(row);
        row.addEventListener('transitionend', (e) => {
          if (e.target === row && e.pseudoElement === '::before' && e.propertyName === 'translate') row.removeAttribute('data-indicator');
        });
      }
    }
    // Written only when it moved: a resize that leaves it where it is changes nothing.
    for (const [name, value] of place) if (row.style.getPropertyValue(name) !== value) row.style.setProperty(name, value);
  };
}
