/**
 * Sample data for the Audit log page. Replace `entries` with events from your API (newest first) and `loadEntries` with
 * the request that brings them again: the filters, the counts and the detail pane are worked out from them, and the page
 * and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';

export const AREAS = ['Sign-in', 'Members', 'Billing', 'Settings', 'API'] as const;
export type AuditArea = (typeof AREAS)[number];
export type AuditResult = 'Success' | 'Failed';

/** One recorded event. A type alias, not an interface: table rows must be assignable to a plain record. */
export type AuditEntry = {
  id: string;
  /** ISO date and time in UTC (`2026-12-09T16:42:00Z`). */
  time: string;
  actor: string;
  email: string;
  /** Machine name of what happened, e.g. `member.invited`. */
  action: string;
  area: AuditArea;
  /** What it happened to. */
  target: string;
  ip: string;
  location: string;
  result: AuditResult;
};

type Kind = [action: string, area: AuditArea, target: (i: number) => string];
const KINDS: [Kind, ...Kind[]] = [
  ['user.signed_in', 'Sign-in', () => 'Web app'],
  ['member.invited', 'Members', (i) => `invitee${i}@example.com`],
  ['api_key.created', 'API', (i) => `Deploy key ${i}`],
  ['user.signed_in', 'Sign-in', () => 'Mobile app'],
  ['settings.updated', 'Settings', () => 'Workspace name'],
  ['invoice.paid', 'Billing', (i) => `INV-${[2059, 2057, 2048, 2031, 2019, 2018][Math.floor(i / 12) % 6]}`],
  ['member.role_changed', 'Members', () => 'Editor to Admin'],
  ['user.sign_in_failed', 'Sign-in', () => 'Web app'],
  ['api_key.revoked', 'API', (i) => `CI key ${i}`],
  ['settings.sso_enabled', 'Settings', () => 'Okta'],
  ['plan.changed', 'Billing', () => 'Pro to Business'],
  ['member.removed', 'Members', (i) => `former${i}@example.com`],
];
type Person = [name: string, ip: string, location: string];
const PEOPLE: [Person, ...Person[]] = [
  ['Grace Hopper', '203.0.113.24', 'New York, US'], ['Alan Turing', '198.51.100.7', 'London, GB'], ['Margaret Hamilton', '192.0.2.81', 'Boston, US'],
  ['Linus Torvalds', '203.0.113.90', 'Helsinki, FI'], ['Hedy Lamarr', '198.51.100.45', 'Vienna, AT'],
];

/** An entry of a list, from the start again after the last one. */
const nth = <T,>(list: readonly [T, ...T[]], i: number): T => list[i % list.length] ?? list[0];

/** The same entries every time, newest first, about every 97 minutes from a fixed moment. */
function sample(count: number): AuditEntry[] {
  const last = Date.UTC(2026, 11, 9, 16, 42);
  return Array.from({ length: count }, (_, i) => {
    const [action, area, target] = nth(KINDS, i * 5);
    const [actor, ip, location] = nth(PEOPLE, i * 3);
    const failed = action === 'user.sign_in_failed';
    return {
      id: `evt_${(9400 - i).toString(36)}`,
      time: new Date(last - i * 97 * 60_000).toISOString().replace('.000', ''),
      actor, email: `${actor.toLowerCase().replace(/ .*/, '')}@lumen.example`, action, area, target: target(i + 1),
      ip, location, result: failed ? 'Failed' : 'Success',
    };
  });
}

export const entries: AuditEntry[] = sample(64);

/** The events again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadEntries(): Promise<AuditEntry[]> {
  return new Promise((resolve) => setTimeout(() => resolve(entries), 700));
}

const columns: DataTableColumn<AuditEntry>[] = [
  { key: 'time', label: 'Time', type: 'datetime', sortable: true, wrap: true, formatOptions: { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' } },
  { key: 'actor', label: 'Who', sortable: true, stack: 'title' },
  { key: 'action', label: 'Action', sortable: true },
  { key: 'target', label: 'Target', stack: 'hide' },
  { key: 'area', label: 'Area', sortable: true, stack: 'hide' },
  { key: 'result', label: 'Result', type: 'badge', sortable: true, tones: { Success: 'success', Failed: 'danger' } },
  { key: 'ip', label: 'IP address', stack: 'hide', hidden: true },
];

const distinct = <T,>(list: T[]) => [...new Set(list)].sort();

export const data = {
  entries,
  columns,
  /** Line above the table; the page updates it as filters change. */
  summary: `${entries.length} events`,
  actors: [{ value: 'all', label: 'Anyone' }, ...distinct(entries.map((e) => e.actor)).map((a) => ({ value: a, label: a }))],
  areas: [{ value: 'all', label: 'Any area' }, ...AREAS.map((a) => ({ value: a, label: a }))],
  /** How many days events are kept on this plan, for the line under the title. */
  retention: 90,
};

export type AuditLogData = typeof data;
