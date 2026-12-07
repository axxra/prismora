/**
 * How a component's demo is laid out in a gallery card: the live preview of the components page and the
 * screenshots of tools/build-thumbs.ts. Most demos sit in a column the width of a form or a card, on a stage just wide
 * enough that nothing switches to its phone layout; components that are a whole region of a page (a table, a board,
 * the app shell) get a wider stage. The card scales the stage down to its own width.
 */
export const COLUMN_VIEW = { width: 800, height: 500 };
export const WIDE_VIEW = { width: 1024, height: 640 };
/** The column a demo sits in on the default stage. */
export const COLUMN = '34rem';
export const WIDE = new Set(['pm-app', 'pm-data-table', 'pm-table', 'pm-scheduler', 'pm-kanban', 'pm-chart', 'pm-carousel', 'pm-transfer']);
/** Wide-stage demos that read better narrower than the whole stage: a short table keeps its columns but not all that air. */
export const WIDE_COLUMN: Record<string, string> = { 'pm-table': '42rem' };
/** Demos that show the component several times, too tall together for one card: the first one is shown. */
export const FIRST_ONLY = new Set(['pm-result']);

/** The two pages of plain CSS classes have no demo in the catalog: these stand for them. */
const box = (text: string, more = '') => `<div class="pm-card" data-size="sm" style="${more}">${text}</div>`;
export const FOUNDATION_DEMOS = [
  { name: 'typography', demo: '<div class="pm-stack" style="--pm-gap: var(--pm-space-2); inline-size: 26rem"><span class="pm-eyebrow">Eyebrow</span><p class="pm-display" style="margin: 0">Display</p><p class="pm-heading" style="margin: 0">Heading for a section</p><p class="pm-lead" style="margin: 0">Lead text opens a page in a sentence or two.</p><p class="pm-caption" style="margin: 0">Caption · 12 March</p></div>' },
  { name: 'utilities', demo: `<div class="pm-stack" style="--pm-gap: var(--pm-space-3); inline-size: 28rem"><div class="pm-grid" style="--pm-grid-min: 6rem">${box('1')}${box('2')}${box('3')}</div><div class="pm-split" style="--pm-side: 9rem">${box('Sidebar', 'min-block-size: 7rem')}${box('Main content')}</div><div class="pm-cluster">${box('Wraps')}${box('when')}${box('full')}</div></div>` },
] as const;

/** The stage of a component's demo in its card: its size in CSS pixels and the column the demo sits in. */
export function stageOf(tag: string): { width: number; height: number; column?: string; firstOnly: boolean } {
  const wide = WIDE.has(tag);
  const view = wide ? WIDE_VIEW : COLUMN_VIEW;
  return { ...view, column: wide && !WIDE_COLUMN[tag] ? undefined : (WIDE_COLUMN[tag] ?? COLUMN), firstOnly: FIRST_ONLY.has(tag) };
}
