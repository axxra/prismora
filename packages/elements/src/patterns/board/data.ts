/**
 * Sample data for the project board. Replace `tasks` with rows from your API: the columns, counters, filters, list
 * view and detail pane are worked out from it, and the page and `behavior.ts` read nothing else.
 */
import type { KanbanColumn, KanbanItem } from '../../components/kanban';
import type { DataTableColumn } from '../../data-table/types';

export type Stage = 'backlog' | 'doing' | 'review' | 'done';
export type Priority = 'High' | 'Medium' | 'Low';

/** One task: a kanban card (`id`, `column`, `title`, `text`, `tags`, `assignee`, `meta`) plus what the detail pane shows. */
export type Task = KanbanItem & {
  column: Stage;
  assignee: string;
  priority: Priority;
  /** ISO date. */
  due: string;
  /** Size estimate in story points. */
  points: number;
  /** Steps of the task; `done` of them are ticked. */
  steps: string[];
  done: number;
};

export const columns: KanbanColumn[] = [
  { id: 'backlog', title: 'Backlog', tone: 'neutral' },
  { id: 'doing', title: 'In progress', tone: 'accent', limit: 4 },
  { id: 'review', title: 'In review', tone: 'warning' },
  { id: 'done', title: 'Done', tone: 'success' },
];

export const STAGE_LABEL: Record<Stage, string> = { backlog: 'Backlog', doing: 'In progress', review: 'In review', done: 'Done' };
/** The badge tone of each priority, on the cards and in the detail pane. */
export const PRIORITY_TONE: Record<Priority, 'danger' | 'warning' | 'neutral'> = { High: 'danger', Medium: 'warning', Low: 'neutral' };
const short = (iso: string) => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

/** A task with the card fields (`tags`, `meta`, `tone`) worked out from its own values. */
export function task(t: Omit<Task, 'tags' | 'meta' | 'tone'> & { label: string }): Task & { label: string } {
  return {
    ...t,
    tags: [t.label, ...(t.priority === 'Low' ? [] : [{ label: t.priority, tone: PRIORITY_TONE[t.priority] }])],
    meta: `${short(t.due)} · ${t.points} pt`,
    tone: t.priority === 'High' && t.column !== 'done' ? 'danger' : undefined,
  };
}

const T = (id: string, column: Stage, title: string, text: string, label: string, assignee: string, priority: Priority, due: string, points: number, steps: string[], done: number) =>
  task({ id, column, title, text, label, assignee, priority, due, points, steps, done });

export const tasks: (Task & { label: string })[] = [
  T('WEB-142', 'backlog', 'Pricing page copy', 'Three plans, yearly switch and the comparison table.', 'Content', 'Grace Hopper', 'Medium', '2026-12-14', 3, ['Draft the plan names', 'Write the comparison rows', 'Legal review'], 0),
  T('WEB-143', 'backlog', 'Social preview images', 'One image per template, made at build time.', 'Design', 'Katherine Johnson', 'Low', '2026-12-16', 2, ['Pick the layout', 'Generate at build'], 0),
  T('WEB-147', 'backlog', 'Cookie consent', 'Equal choices, nothing ticked in advance, stored with a version.', 'Compliance', 'Alan Turing', 'High', '2026-12-10', 3, ['List the categories', 'Wire the banner', 'Check with counsel'], 1),
  T('WEB-151', 'backlog', 'Redirects from the old site', '312 old addresses mapped to the new structure.', 'Engineering', 'Linus Torvalds', 'Medium', '2026-12-15', 5, ['Export old URLs', 'Map to new pages', 'Test the 301s'], 0),
  T('WEB-153', 'backlog', 'Customer stories', 'Three stories with numbers and a quote each.', 'Content', 'Grace Hopper', 'Low', '2026-12-18', 5, ['Interview Northwind', 'Interview Globex', 'Edit and approve'], 0),
  T('WEB-128', 'doing', 'Navigation and tab bar', 'Sidebar on desktop, rail on tablets, tab bar on phones.', 'Engineering', 'Ada Lovelace', 'High', '2026-12-08', 8, ['Sidebar and rail', 'Tab bar with More sheet', 'Keyboard and screen readers', 'Right-to-left'], 3),
  T('WEB-131', 'doing', 'Server-side search', 'Search across pages, docs and the changelog with typo tolerance.', 'Engineering', 'Linus Torvalds', 'Medium', '2026-12-09', 5, ['Index at build', 'Ranking', 'Result page'], 1),
  T('WEB-135', 'doing', 'Hero illustration', 'Light and dark versions that follow the brand colour.', 'Design', 'Katherine Johnson', 'Medium', '2026-12-09', 3, ['Sketches', 'Final art', 'Export as SVG'], 2),
  T('WEB-139', 'doing', 'Sign-up flow', 'Email, passkey and Google, with a verify step.', 'Engineering', 'Alan Turing', 'High', '2026-12-10', 8, ['Form and validation', 'Passkey', 'Verify email', 'Error states'], 2),
  T('WEB-121', 'review', 'Accessibility audit', 'Every page checked with a keyboard, a screen reader and axe.', 'Quality', 'Margaret Hamilton', 'High', '2026-12-07', 5, ['Automated checks', 'Keyboard pass', 'Screen reader pass'], 3),
  T('WEB-124', 'review', 'Performance budget', 'Largest paint under 1.8 s on a mid-range phone.', 'Quality', 'Margaret Hamilton', 'Medium', '2026-12-08', 3, ['Measure the baseline', 'Trim fonts and images', 'Add the CI check'], 2),
  T('WEB-126', 'review', 'Blog templates', 'Index, article and author pages.', 'Design', 'Katherine Johnson', 'Low', '2026-12-08', 3, ['Index', 'Article', 'Author'], 3),
  T('WEB-102', 'done', 'Design tokens', 'Colour, type, space and motion as one generated theme.', 'Design', 'Ada Lovelace', 'High', '2026-11-28', 8, ['Colour', 'Type', 'Space and motion'], 3),
  T('WEB-107', 'done', 'CDN and caching', 'Immutable assets, HTML revalidated on every visit.', 'Engineering', 'Linus Torvalds', 'Medium', '2026-11-30', 3, ['Cache rules', 'Purge on deploy'], 2),
  T('WEB-111', 'done', 'Analytics events', 'Twelve events, no personal data.', 'Engineering', 'Alan Turing', 'Low', '2026-12-01', 2, ['Event list', 'Send from the app'], 2),
  T('WEB-114', 'done', 'Content model', 'Pages, posts, authors and navigation in the CMS.', 'Content', 'Grace Hopper', 'Medium', '2026-12-02', 5, ['Types', 'Migration', 'Editor training'], 3),
  T('WEB-117', 'done', 'Error pages', '404, 500 and maintenance with a way back.', 'Design', 'Katherine Johnson', 'Low', '2026-12-03', 2, ['404', '500', 'Maintenance'], 3),
  T('WEB-119', 'done', 'Staging environment', 'A preview address for every pull request.', 'Engineering', 'Linus Torvalds', 'Medium', '2026-12-04', 3, ['Preview builds', 'Password protection'], 2),
];

const people = [...new Set(tasks.map((t) => t.assignee))].sort();
const labels = [...new Set(tasks.map((t) => t.label))].sort();

/** A row of the list view. A type alias, not an interface: table rows must be assignable to a plain record. */
export type TaskRow = { id: string; title: string; stage: string; assignee: string; priority: Priority; due: string; points: number; label: string };

export const listColumns: DataTableColumn<TaskRow>[] = [
  { key: 'id', label: 'Task', width: '6.5rem', sortable: true },
  { key: 'title', label: 'Title', sortable: true, stack: 'title' },
  { key: 'stage', label: 'Stage', type: 'badge', sortable: true, tones: { Backlog: 'neutral', 'In progress': 'accent', 'In review': 'warning', Done: 'success' } },
  { key: 'assignee', label: 'Owner', sortable: true },
  { key: 'priority', label: 'Priority', type: 'badge', sortable: true, tones: { High: 'danger', Medium: 'warning', Low: 'neutral' } },
  { key: 'due', label: 'Due', type: 'date', sortable: true },
  { key: 'points', label: 'Points', type: 'number', align: 'end', sortable: true, stack: 'hide' },
];

/** Rows of the list view: the tasks with the stage as words. */
export const rows = (list: (Task & { label: string })[]): TaskRow[] =>
  list.map((t) => ({ id: t.id, title: t.title, stage: STAGE_LABEL[t.column], assignee: t.assignee, priority: t.priority, due: t.due, points: t.points, label: t.label }));

const finished = tasks.filter((t) => t.column === 'done');

export const data = {
  columns,
  tasks,
  rows: rows(tasks),
  listColumns,
  team: people,
  owners: [{ value: 'all', label: 'Everyone' }, ...people.map((p) => ({ value: p, label: p }))],
  people: people.map((p) => ({ value: p, label: p })),
  labels: [{ value: 'all', label: 'All labels' }, ...labels.map((l) => ({ value: l, label: l }))],
  labelOptions: labels.map((l) => ({ value: l, label: l })),
  stages: columns.map((c) => ({ value: c.id, label: c.title })),
  priorities: ['High', 'Medium', 'Low'],
  /** Line above the board; the page updates it as filters change. */
  summary: `${tasks.length} tasks`,
  progress: Math.round((finished.length / tasks.length) * 100),
  progressText: `${finished.length} of ${tasks.length} tasks done · ${finished.reduce((n, t) => n + t.points, 0)} of ${tasks.reduce((n, t) => n + t.points, 0)} points`,
};
export type BoardData = typeof data;
