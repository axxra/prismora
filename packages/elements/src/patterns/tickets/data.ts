/**
 * Sample support tickets. Replace `tickets` and `threads` with what your help desk returns and `loadTickets` with the
 * request that brings the tickets again: the counts and filters are worked out from them, and the page and `behavior.ts`
 * read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';

export type TicketStatus = 'Open' | 'Pending' | 'Solved' | 'Closed';
export type Priority = 'Low' | 'Normal' | 'High' | 'Urgent';

/** One ticket. A type alias, not an interface: table rows must be assignable to a plain record. */
export type Ticket = {
  id: string;
  subject: string;
  customer: string;
  email: string;
  status: TicketStatus;
  priority: Priority;
  /** A name from `agents`, or "Unassigned". */
  assignee: string;
  /** ISO date and time of the last message. */
  updated: string;
};

/** One message of a ticket's conversation: from the customer (`them`) or the team (`me`). */
export interface Message { from: 'me' | 'them'; name: string; time: string; text: string }

export const agents = ['Ada Lovelace', 'Alan Turing', 'Grace Hopper'];
export const ME = 'Ada Lovelace';

export const tickets: Ticket[] = [
  { id: '#1048', subject: 'Charged twice for one invoice', customer: 'Katherine Johnson', email: 'katherine@northwind.example', status: 'Open', priority: 'Urgent', assignee: 'Unassigned', updated: '2026-12-09T09:41' },
  { id: '#1047', subject: 'Export to CSV leaves out the tax column', customer: 'Linus Torvalds', email: 'linus@fabrikam.example', status: 'Open', priority: 'High', assignee: 'Alan Turing', updated: '2026-12-09T08:15' },
  { id: '#1046', subject: 'How do I add a second admin?', customer: 'Margaret Hamilton', email: 'margaret@contoso.example', status: 'Pending', priority: 'Normal', assignee: 'Ada Lovelace', updated: '2026-12-08T17:02' },
  { id: '#1045', subject: 'Single sign-on with Okta fails after the update', customer: 'Tim Berners-Lee', email: 'tim@adatum.example', status: 'Open', priority: 'High', assignee: 'Grace Hopper', updated: '2026-12-08T14:30' },
  { id: '#1044', subject: 'Feature request: dark mode in the mobile app', customer: 'Hedy Lamarr', email: 'hedy@tailspin.example', status: 'Pending', priority: 'Low', assignee: 'Unassigned', updated: '2026-12-08T10:12' },
  { id: '#1043', subject: 'Webhook retries arrive out of order', customer: 'Dennis Ritchie', email: 'dennis@litware.example', status: 'Open', priority: 'Normal', assignee: 'Unassigned', updated: '2026-12-07T16:48' },
  { id: '#1042', subject: 'Change the billing email address', customer: 'Barbara Liskov', email: 'barbara@northwind.example', status: 'Solved', priority: 'Low', assignee: 'Ada Lovelace', updated: '2026-12-06T11:20' },
  { id: '#1041', subject: 'Orders page is slow with 10,000 rows', customer: 'Donald Knuth', email: 'donald@contoso.example', status: 'Solved', priority: 'Normal', assignee: 'Alan Turing', updated: '2026-12-05T09:03' },
  { id: '#1040', subject: 'Refund for a cancelled subscription', customer: 'Radia Perlman', email: 'radia@fabrikam.example', status: 'Closed', priority: 'Normal', assignee: 'Grace Hopper', updated: '2026-12-03T15:37' },
];

/** The tickets again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadTickets(): Promise<Ticket[]> {
  return new Promise((resolve) => setTimeout(() => resolve(tickets), 700));
}

/** The conversation of each ticket, oldest first. Tickets without one get a single message from the customer. */
export const threads: Record<string, Message[]> = {
  '#1048': [
    { from: 'them', name: 'Katherine Johnson', time: '9:12', text: 'Hi, our card was charged twice for invoice INV-4860. Can you refund one of the payments?' },
    { from: 'me', name: 'Alan Turing', time: '9:30', text: 'Sorry about that, Katherine. I can see two payments of $1,200.00. I am checking with our payment provider now.' },
    { from: 'them', name: 'Katherine Johnson', time: '9:41', text: 'Thanks. Our finance team closes the month on Friday, so a refund before then would help a lot.' },
  ],
  '#1046': [
    { from: 'them', name: 'Margaret Hamilton', time: 'Tue', text: 'How do I give a colleague admin rights? I only see Editor and Viewer.' },
    { from: 'me', name: 'Ada Lovelace', time: 'Tue', text: 'Admin is part of the Business plan. On your plan the workspace has one owner, who can hand it over in Billing. Would that work?' },
  ],
};

export const threadOf = (t: Ticket): Message[] => threads[t.id] ?? [{ from: 'them', name: t.customer, time: 'Earlier', text: t.subject }];

const TONES_STATUS = { Open: 'info', Pending: 'warning', Solved: 'success', Closed: 'neutral' } as const;
const TONES_PRIORITY = { Low: 'neutral', Normal: 'neutral', High: 'warning', Urgent: 'danger' } as const;

const columns: DataTableColumn<Ticket>[] = [
  { key: 'id', label: 'Ticket', sortable: true, stack: 'hide' },
  { key: 'subject', label: 'Subject', sortable: true, stack: 'title', wrap: true },
  { key: 'customer', label: 'Customer', sortable: true },
  { key: 'status', label: 'Status', type: 'badge', sortable: true, tones: TONES_STATUS },
  { key: 'priority', label: 'Priority', type: 'badge', sortable: true, tones: TONES_PRIORITY },
  { key: 'assignee', label: 'Assignee', sortable: true, stack: 'hide' },
  { key: 'updated', label: 'Updated', type: 'datetime', sortable: true, stack: 'hide', formatOptions: { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } },
];

const opts = (list: readonly string[], all: string) => [{ value: 'all', label: all }, ...list.map((v) => ({ value: v, label: v }))];
const count = (list: Ticket[], status: TicketStatus) => `${list.filter((t) => t.status === status).length}`;

/** The numbers above the list: open and pending are counted in it, the other two are samples from your help desk. */
export const stats = (list: Ticket[]) => [
  { id: 'open', label: 'Open', value: count(list, 'Open'), icon: 'inbox', note: 'waiting for the team' },
  { id: 'pending', label: 'Pending', value: count(list, 'Pending'), icon: 'clock', note: 'waiting for the customer' },
  { id: 'response', label: 'First reply', value: '1 h 12 min', icon: 'message-circle', note: 'median, last 7 days' },
  { id: 'csat', label: 'Satisfaction', value: '94%', icon: 'smile', note: 'of rated tickets' },
];

export const data = {
  tickets,
  columns,
  me: ME,
  statusOptions: opts(['Open', 'Pending', 'Solved', 'Closed'], 'Any status'),
  priorityOptions: opts(['Urgent', 'High', 'Normal', 'Low'], 'Any priority'),
  /** For the detail pane's selects. */
  statuses: ['Open', 'Pending', 'Solved', 'Closed'].map((v) => ({ value: v, label: v })),
  priorities: ['Urgent', 'High', 'Normal', 'Low'].map((v) => ({ value: v, label: v })),
  assignees: ['Unassigned', ...agents].map((v) => ({ value: v, label: v })),
  stats: stats(tickets),
  /** Line above the table; the page updates it as filters change. */
  summary: `${tickets.length} tickets`,
};

export type TicketsData = typeof data;
