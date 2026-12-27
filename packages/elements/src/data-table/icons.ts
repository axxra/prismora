/** Inline icons used by `<pm-data-table>` (no icon registry needed). */
import { lineIcon, solidIcon } from '../named-icon';
import { SEARCH } from '../shapes';

export const ICON = {
  dots: solidIcon('M13.6 5a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.6 12a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0zM13.6 19a1.6 1.6 0 1 1-3.2 0 1.6 1.6 0 0 1 3.2 0z'),
  search: lineIcon(SEARCH),
  columns: lineIcon('M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 4v16M15 4v16'),
  download: lineIcon('M12 4v11M7 10l5 5 5-5M5 20h14'),
  filter: lineIcon('M3 6h18M7 12h10M10 18h4'),
  pin: lineIcon('M12 17v4M8 3h8l-1 6 3 3v2H6v-2l3-3z'),
};
