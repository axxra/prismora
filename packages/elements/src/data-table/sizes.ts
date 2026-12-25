import { fitShortOverflow } from '../scrolling';

const boxOf = (el: Element | Range | null | undefined) => el?.getBoundingClientRect() ?? { width: 0, height: 0 };
/** Where each of these parts begins, one after the other, and where the last one ends. */
const places = (sizes: number[]) => sizes.reduce<number[]>((at, size) => [...at, (at.at(-1) ?? 0) + size], [0]);

/**
 * Reads the sizes in a table and gives back what to write: where its frozen columns (`start` and `end`, by key) and
 * its pinned rows stand.
 *
 * Whole pixels, rounded down: while a scroll runs the compositor places each sticky part on its own, and a fractional
 * offset (121.33px) rounds away from the header, opening a 1px line the rows show through. Rounded down, neighbours
 * overlap by under a pixel instead.
 */
export function readSizes(table: HTMLTableElement, start: string[], end: string[]) {
  const columns = ([['--ps', start], ['--pe', end]] as const).map(([name, keys]) =>
    ({ name, at: places(keys.map((key) => boxOf(table.querySelector(`thead th[data-col="${CSS.escape(key)}"]`)).width)) }));
  const resizers = [...table.querySelectorAll('thead th[data-col] > .pm-dt-resizer')].map((el) => ({ el, width: Math.round(boxOf(el.parentElement).width) }));
  const pinned = [...table.querySelectorAll<HTMLElement>('tbody.pm-dt-pinned > tr')];
  const tops = places([boxOf(table.tHead).height, ...pinned.map((tr) => boxOf(tr).height)]);
  // The header and the pinned rows, which stay in view over the others.
  const stuck = [...table.querySelectorAll<HTMLElement>('thead > tr'), ...pinned].map((tr) => ({ tr, height: boxOf(tr).height }));
  const rounded = stuck.some(({ tr }) => tr.style.blockSize);
  const area = table.parentElement;
  const fit = fitShortOverflow(area);
  return {
    place(): void {
      for (const { name, at } of columns) {
        at.slice(0, -1).forEach((x, i) => table.style.setProperty(name + i, `${Math.floor(x)}px`));
        for (let i = at.length - 1; table.style.getPropertyValue(name + i); i++) table.style.removeProperty(name + i);
      }
      for (const { el, width } of resizers) el.setAttribute('aria-valuenow', String(width));
      pinned.forEach((tr, i) => tr.style.setProperty('--_pin-top', `${Math.floor(tops[i + 1] ?? 0)}px`));
      fit?.();
      if (!area) return;
      // A cell brought into view by the keyboard stops clear of what stays over the rows, instead of under it.
      area.style.scrollPaddingBlockStart = `${Math.round(tops.at(-1) ?? 0)}px`;
      area.style.scrollPaddingInlineStart = `${Math.round(columns[0]?.at.at(-1) ?? 0)}px`;
      area.style.scrollPaddingInlineEnd = `${Math.round(columns[1]?.at.at(-1) ?? 0)}px`;
    },
    /**
     * Gives the header and the pinned rows whole-pixel heights. Text makes them fractional (76.33px), and while a scroll
     * runs the GPU draws the sticky header at a fractional offset: two opaque cells then each cover part of the pixel
     * row they share, and the rows beneath show through that seam as a 1px line. The next reading finds the heights
     * whole and there is nothing to do, so it settles.
     */
    even: rounded || stuck.some(({ height }) => height % 1) ? () => {
      if (rounded) {
        // What a row was rounded to says nothing of its content now (another density, an added column).
        for (const { tr } of stuck) tr.style.removeProperty('block-size');
        for (const row of stuck) row.height = boxOf(row.tr).height;
      }
      for (const { tr, height } of stuck) if (height % 1) tr.style.blockSize = `${Math.ceil(height)}px`; else if (!tr.getAttribute('style')) tr.removeAttribute('style');
    } : undefined,
  };
}

/** How wide a column is in a table that takes all the room it wants. `at`: its place, from the end (the last one is -1). */
export function fitWidth(table: HTMLTableElement, head: HTMLElement, at: number): number {
  // A cell over several columns wants something of each, and cards have no columns: the whole table is laid out for it.
  const whole = table.querySelector('[colspan]') || getComputedStyle(head).display !== 'table-cell';
  // Else each cell of the column says how wide it wants to be by itself, and nothing else moves. Of those with text alone
  // the longest is enough: the width of a text on one line is known as it stands, cut off or not. To lay out every cell
  // takes as long as the whole table.
  const text = document.createRange();
  let longest = head;
  let most = 0;
  const cells = whole ? [head] : [...table.rows].flatMap((row) => [...row.cells].at(at) ?? []).filter((cell) => {
    if (cell.hasAttribute('data-merged')) return false;
    text.selectNodeContents(cell);
    const { width, height } = boxOf(text);
    if (cell.childElementCount || cell.className || height > (text.getClientRects()[0]?.height ?? 0)) return true;
    if (width > most) { most = width; longest = cell; }
    return false;
  });
  if (!whole) cells.push(longest);
  const sized = whole ? [table, head, [...table.querySelectorAll('col')].at(at) ?? head] : cells;
  const were = sized.map((el) => el.style.cssText);
  for (const el of sized) el.style.cssText = whole ? el === table ? 'inline-size:max-content' : '' : 'display:block;inline-size:max-content';
  const width = Math.ceil(cells.reduce((widest, cell) => Math.max(widest, boxOf(cell).width), 0));
  sized.forEach((el, i) => { el.style.cssText = were[i] ?? ''; });
  return width;
}
