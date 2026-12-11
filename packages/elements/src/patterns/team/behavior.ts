/**
 * Behaviour of the team page: search and the role filter, the member dialog (role, suspend, remove), invitations
 * (send, send again, withdraw) checked against the seats left, and the counts that follow all of it.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When people come from your server, replace `people` and `open` and the bodies of the actions.
 */
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type Invitation, type Member, type Role, type TeamData, counts } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Valued = HTMLElement & { value: string; error?: string; disabled?: boolean };

export function setup(root: HTMLElement, data: TeamData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const table = ref<PmDataTable>('table');
  const invites = ref('invites');
  let people: Member[] = data.members.map((m) => ({ ...m }));
  let open: Invitation[] = data.invitations.map((i) => ({ ...i }));
  let serial = open.length;

  /* ---- The table, the counts and the seats follow the people and the invitations ---- */
  const paint = () => {
    const query = (ref('search') as Valued).value.trim().toLowerCase();
    const role = (ref('role-filter') as Valued).value || 'all';
    table.rows = people.filter((m) => (role === 'all' || m.role === role) && (!query || `${m.name} ${m.email} ${m.team}`.toLowerCase().includes(query)));
    for (const count of counts(people, open)) {
      const stat = root.querySelector(`[data-count="${count.id}"] pm-stat`) as (HTMLElement & { value: string }) | null;
      if (stat) stat.value = count.value;
    }
    ref('seats').textContent = `${people.length + open.length} of ${data.seats} seats used`;
    (ref('invites-tab') as HTMLElement & { count: number }).count = open.length;
    invites.hidden = open.length === 0;
    ref('no-invites').hidden = open.length > 0;
  };
  ref('search').addEventListener('pm-input', () => { table.page = 1; paint(); }, on);
  ref('role-filter').addEventListener('pm-change', () => { table.page = 1; paint(); }, on);

  /* ---- Member dialog: a row opens it; the owner's role cannot be changed here ---- */
  const memberDialog = ref<PmDialog>('member-dialog');
  let current: Member | undefined;
  table.addEventListener('pm-row-click', (e) => {
    current = people.find((m) => m.id === (e as CustomEvent<{ row: Member }>).detail.row.id);
    if (!current) return;
    const owner = current.role === 'Owner';
    ref('member-name').textContent = current.name;
    ref('member-email').textContent = current.email;
    (ref('member-avatar') as HTMLElement & { name: string }).name = current.name;
    Object.assign(ref('member-role'), { value: owner ? '' : current.role, disabled: owner, hint: owner ? 'The owner is changed in Billing.' : '' });
    Object.assign(ref('member-suspended'), { checked: current.status === 'Suspended', disabled: owner });
    ref('remove-member').hidden = owner;
    void memberDialog.show();
  }, on);

  /* ---- Invitations ---- */
  const inviteDialog = ref<PmDialog>('invite-dialog');
  const row = (invite: Invitation) => {
    const item = Object.assign(document.createElement('pm-list-item'), { iconStart: 'mail', heading: invite.email, description: `${invite.sent} as ${invite.role}` });
    item.dataset['id'] = invite.id;
    for (const [action, label, tone] of [['resend', 'Send again', 'neutral'], ['revoke', 'Withdraw', 'danger']] as const) {
      const button = Object.assign(document.createElement('pm-button'), { size: 'sm', variant: 'ghost', tone, textContent: label });
      button.slot = 'end';
      button.dataset['action'] = action;
      item.append(button);
    }
    return item;
  };
  const send = () => {
    const field = ref('emails') as Valued;
    const role = ((ref('invite-role') as Valued).value || 'Editor') as Role;
    const list = [...new Set(field.value.split(/[\s,;]+/).map((a) => a.trim().toLowerCase()).filter(Boolean))];
    const bad = list.find((a) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a));
    const known = list.find((a) => people.some((m) => m.email === a) || open.some((i) => i.email === a));
    const free = data.seats - people.length - open.length;
    field.error = !list.length ? 'Enter at least one email address.'
      : bad ? `"${bad}" is not a full email address.`
      : known ? `${known} is already a member or invited.`
      : list.length > free ? (free ? `Only ${free} ${free === 1 ? 'seat is' : 'seats are'} left. Remove ${list.length - free} or add seats in Billing.` : 'No seats are left. Add seats in Billing.')
      : '';
    if (field.error) return;
    for (const email of list) {
      const invite: Invitation = { id: `i${++serial}`, email, role, sent: 'Invited just now' };
      open = [invite, ...open];
      invites.prepend(row(invite));
    }
    void inviteDialog.close();
    paint();
    toast({ title: list.length === 1 ? 'Invitation sent' : `${list.length} invitations sent`, description: list.join(', '), tone: 'success' });
  };
  ref<HTMLFormElement>('invite-form').addEventListener('submit', (e) => { e.preventDefault(); send(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    invite: () => {
      ref<HTMLFormElement>('invite-form').reset();
      (ref('emails') as Valued).error = '';
      void inviteDialog.show();
    },
    'cancel-invite': () => void inviteDialog.close(),
    'send-invite': send,
    resend: (button) => {
      const item = button.closest<HTMLElement & { description: string }>('[data-id]')!;
      const invite = open.find((i) => i.id === item.dataset['id']);
      if (!invite) return;
      invite.sent = 'Invited just now';
      item.description = `${invite.sent} as ${invite.role}`;
      toast({ title: 'Invitation sent again', description: invite.email, tone: 'success' });
    },
    revoke: (button) => {
      const item = button.closest<HTMLElement>('[data-id]')!;
      const invite = open.find((i) => i.id === item.dataset['id']);
      if (!invite) return;
      open = open.filter((i) => i !== invite);
      item.remove();
      paint();
      toast({ title: 'Invitation withdrawn', description: invite.email });
    },
    'cancel-member': () => void memberDialog.close(),
    'save-member': () => {
      if (!current) return;
      const role = (ref('member-role') as Valued).value as Role;
      const suspended = (ref('member-suspended') as HTMLElement & { checked: boolean }).checked;
      if (current.role !== 'Owner') {
        if (role) current.role = role;
        current.status = suspended ? 'Suspended' : current.status === 'Suspended' ? 'Active' : current.status;
      }
      people = [...people];
      void memberDialog.close();
      paint();
      toast({ title: `${current.name} updated`, description: `${current.role}${suspended ? ', suspended' : ''}`, tone: 'success' });
    },
    'remove-member': async () => {
      const member = current;
      if (!member || !(await confirm({ title: `Remove ${member.name} from the team?`, description: 'They lose access at once. Their work stays.', confirmLabel: 'Remove', tone: 'danger' }))) return;
      people = people.filter((m) => m !== member);
      void memberDialog.close();
      paint();
      toast({ title: `${member.name} removed`, description: 'One seat is free again.' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) void actions[button.dataset['action']!]?.(button);
  }, on);

  return () => { off.abort(); stopShell(); };
}
