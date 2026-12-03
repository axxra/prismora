/**
 * Sample people of the team page. Replace `members` and `invitations` with what your API returns: the counts,
 * the seats and the filters are worked out from them, and the page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import type { TableColumn } from '../../table-core';

export type Role = 'Owner' | 'Admin' | 'Editor' | 'Viewer';
/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type Member = { id: string; name: string; email: string; role: Role; team: string; active: string; status: 'Active' | 'Away' | 'Suspended' };
export interface Invitation { id: string; email: string; role: Role; sent: string }

type Row = [name: string, role: Role, team: string, active: string, status?: Member['status']];
const rows: Row[] = [
  ['Ada Lovelace', 'Owner', 'Product', 'Now'],
  ['Grace Hopper', 'Admin', 'Engineering', 'Now'],
  ['Alan Turing', 'Admin', 'Engineering', '5 minutes ago'],
  ['Katherine Johnson', 'Editor', 'Data', '12 minutes ago'],
  ['Margaret Hamilton', 'Editor', 'Engineering', '1 hour ago'],
  ['Tim Berners-Lee', 'Editor', 'Design', '2 hours ago'],
  ['Hedy Lamarr', 'Editor', 'Operations', '3 hours ago', 'Away'],
  ['Linus Torvalds', 'Editor', 'Engineering', 'Yesterday'],
  ['Radia Perlman', 'Editor', 'Operations', 'Yesterday'],
  ['Barbara Liskov', 'Editor', 'Engineering', 'Yesterday', 'Away'],
  ['Dorothy Vaughan', 'Editor', 'Data', '2 days ago'],
  ['Annie Easley', 'Editor', 'Data', '2 days ago'],
  ['Donald Knuth', 'Viewer', 'Engineering', '3 days ago'],
  ['Edsger Dijkstra', 'Viewer', 'Engineering', '4 days ago'],
  ['Joan Clarke', 'Viewer', 'Product', 'Last week'],
  ['Mary Jackson', 'Viewer', 'Design', 'Last week', 'Away'],
  ['John Backus', 'Viewer', 'Sales', '3 weeks ago', 'Suspended'],
];
const address = (name: string) => `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@lumen.example`;

export const members: Member[] = rows.map(([name, role, team, active, status = 'Active'], i) => ({ id: `u${i + 1}`, name, email: address(name), role, team, active, status }));

export const invitations: Invitation[] = [
  { id: 'i1', email: 'jean.bartik@lumen.example', role: 'Editor', sent: 'Invited 2 days ago' },
  { id: 'i2', email: 'ken.thompson@lumen.example', role: 'Viewer', sent: 'Invited 5 days ago' },
];

/** Seats the plan includes. Members and open invitations each take one. */
export const SEATS = 20;

/** The roles people can be given (the owner is changed in Billing). */
export const roles: { value: Role; label: string; description: string }[] = [
  { value: 'Admin', label: 'Admin', description: 'Manages people, roles and billing' },
  { value: 'Editor', label: 'Editor', description: 'Creates and changes projects' },
  { value: 'Viewer', label: 'Viewer', description: 'Reads and comments' },
];

export const columns: DataTableColumn<Member>[] = [
  { key: 'name', label: 'Name', sortable: true, stack: 'title' },
  { key: 'email', label: 'Email' },
  { key: 'role', label: 'Role', type: 'badge', sortable: true, tones: { Owner: 'accent', Admin: 'info' } },
  { key: 'team', label: 'Team', sortable: true, stack: 'hide' },
  { key: 'active', label: 'Last active', stack: 'hide' },
  { key: 'status', label: 'Status', type: 'badge', tones: { Active: 'success', Away: 'warning', Suspended: 'danger' } },
];

/** What each role may do. */
export type Permission = { permission: string; owner: boolean; admin: boolean; editor: boolean; viewer: boolean };
export const permissions: Permission[] = [
  { permission: 'Read projects and comment', owner: true, admin: true, editor: true, viewer: true },
  { permission: 'Create and change projects', owner: true, admin: true, editor: true, viewer: false },
  { permission: 'Delete projects', owner: true, admin: true, editor: false, viewer: false },
  { permission: 'Invite and remove people', owner: true, admin: true, editor: false, viewer: false },
  { permission: 'Change roles', owner: true, admin: true, editor: false, viewer: false },
  { permission: 'See the audit log', owner: true, admin: true, editor: false, viewer: false },
  { permission: 'Change the plan and pay', owner: true, admin: false, editor: false, viewer: false },
  { permission: 'Delete the workspace', owner: true, admin: false, editor: false, viewer: false },
];
export const permissionColumns: TableColumn<Permission>[] = [
  { key: 'permission', label: 'Permission', stack: 'title' },
  { key: 'owner', label: 'Owner', type: 'boolean', align: 'center' },
  { key: 'admin', label: 'Admin', type: 'boolean', align: 'center' },
  { key: 'editor', label: 'Editor', type: 'boolean', align: 'center' },
  { key: 'viewer', label: 'Viewer', type: 'boolean', align: 'center' },
];

/** The three numbers above the list. */
export function counts(people: Member[], open: Invitation[]): { id: 'members' | 'pending' | 'free'; label: string; value: string; icon: string }[] {
  return [
    { id: 'members', label: 'Members', value: `${people.length}`, icon: 'users' },
    { id: 'pending', label: 'Open invitations', value: `${open.length}`, icon: 'mail' },
    { id: 'free', label: 'Seats left', value: `${Math.max(0, SEATS - people.length - open.length)}`, icon: 'user-plus' },
  ];
}

export const data = {
  members,
  invitations,
  inviteCount: invitations.length,
  seats: SEATS,
  seatsText: `${members.length + invitations.length} of ${SEATS} seats used`,
  counts: counts(members, invitations),
  columns,
  roles,
  roleFilter: [{ value: 'all', label: 'All roles' }, { value: 'Owner', label: 'Owner' }, ...roles.map(({ value, label }) => ({ value, label }))],
  permissions,
  permissionColumns,
};
export type TeamData = typeof data;
