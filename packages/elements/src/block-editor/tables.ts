/** Rows and columns of a table whose cells can be joined: such a cell stands at every place it covers. */

type Cell = HTMLTableCellElement;

/** The most columns a joined cell covers, as in a browser. The numbers of others may ask for a thousand times a thousand places. */
const WIDEST = 1000;

/** The cells by row and column. A cell always has a place of its own; what it covers beyond the widest table is left out. */
export function gridOf(table: HTMLTableElement): Cell[][] {
  const grid: Cell[][] = Array.from(table.rows, () => []);
  Array.from(table.rows).forEach((row, r) => {
    let c = 0;
    for (const cell of row.cells) {
      while (grid[r]?.[c]) c++;
      const wide = Math.max(1, Math.min(cell.colSpan, WIDEST - c));
      for (const covered of grid.slice(r, r + cell.rowSpan)) for (let i = 0; i < wide; i++) covered[c + i] = cell;
      c += wide;
    }
  });
  return grid;
}

const isHeader = (row: HTMLTableRowElement | undefined) => !!row && [...row.cells].every((cell) => cell.tagName === 'TH');
const emptyCell = (tag: 'td' | 'th') => { const cell = document.createElement(tag); cell.append(document.createElement('br')); return cell; };
const grow = (cell: Cell, by: 'rowSpan' | 'colSpan', n: number) => { if (cell[by] + n > 1) cell[by] += n; else cell.removeAttribute(by); };

/** A new row under the one a cell ends in. A cell joined across that edge grows with it. */
export function addRow(table: HTMLTableElement, cell: Cell): HTMLTableRowElement {
  const grid = gridOf(table);
  const at = Math.min(grid.findIndex((row) => row.includes(cell)) + cell.rowSpan, grid.length) - 1;
  const row = document.createElement('tr');
  const across = new Set<Cell>();
  grid[at]?.forEach((above, c) => { if (grid[at + 1]?.[c] === above) across.add(above); else row.append(emptyCell('td')); });
  for (const joined of across) grow(joined, 'rowSpan', 1);
  const above = table.rows[at];
  // Under the last row of the head begins the body.
  if (above?.parentElement === table.tHead && !above?.nextElementSibling) (table.tBodies[0] ?? table.createTBody()).prepend(row);
  else above?.after(row);
  return row;
}

/** Take the row of a cell out, unless it is the only one. A joined cell that goes on below moves into the next row. */
export function removeRow(table: HTMLTableElement, cell: Cell): void {
  const grid = gridOf(table);
  const at = grid.findIndex((row) => row.includes(cell));
  const row = table.rows[at];
  const next = table.rows[at + 1];
  if (!row || grid.length < 2) return;
  for (const joined of new Set(grid[at])) {
    if (joined.rowSpan < 2) continue;
    grow(joined, 'rowSpan', -1);
    const column = (c: Cell) => grid[at + 1]?.indexOf(c) ?? 0;
    if (joined.parentElement === row) next?.insertBefore(joined, [...next.cells].find((other) => column(other) > column(joined)) ?? null);
  }
  row.remove();
}

/** A new column after the one a cell ends in. A cell joined across that edge grows with it. */
export function addColumn(table: HTMLTableElement, cell: Cell): void {
  const grid = gridOf(table);
  const at = Math.max(...grid.map((row) => row.lastIndexOf(cell)));
  const across = new Set<Cell>();
  grid.forEach((row, r) => {
    const left = row[at];
    if (left && row[at + 1] === left) { across.add(left); return; }
    const tr = table.rows[r];
    const made = emptyCell(isHeader(tr) ? 'th' : 'td');
    // The last cell of this row that begins before the new one (a cell from the row above can stand between them).
    const before = [...(tr?.cells ?? [])].filter((c) => row.indexOf(c) <= at).at(-1);
    if (before) before.after(made); else tr?.prepend(made);
  });
  for (const joined of across) grow(joined, 'colSpan', 1);
}

/** Take the column a cell begins in out, unless it is the only one. */
export function removeColumn(table: HTMLTableElement, cell: Cell): void {
  const grid = gridOf(table);
  const at = grid.find((row) => row.includes(cell))?.indexOf(cell) ?? 0;
  if (Math.max(...grid.map((row) => row.length)) < 2) return;
  for (const c of new Set(grid.map((row) => row[at]))) if (c && c.colSpan > 1) grow(c, 'colSpan', -1); else c?.remove();
}

export const hasHeader = (table: HTMLTableElement): boolean => isHeader(table.rows[0]);
/** Make the first row a header row, or a plain one again. */
export function toggleHeader(table: HTMLTableElement): void {
  const tag = hasHeader(table) ? 'td' : 'th';
  for (const cell of [...(table.rows[0]?.cells ?? [])]) {
    const made = document.createElement(tag);
    for (const { name, value } of cell.attributes) made.setAttribute(name, value);
    made.append(...cell.childNodes);
    cell.replaceWith(made);
  }
}
