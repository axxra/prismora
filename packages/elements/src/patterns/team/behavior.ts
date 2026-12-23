/**
 * Behaviour of the team page: search and the role filter, the member dialog (role, suspend, remove), invitations
 * (send, send again, withdraw) checked against the seats left, and the counts that follow all of it.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When people come from your server, replace `people` and `open` and the bodies of the actions.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmStat } from '../../components/stat';
import type { PmTextarea } from '../../components/textarea';
import type { PmTab } from '../../components/tabs';
import type { PmSwitch } from '../../components/switch';
import type { PmSelect } from '../../components/select';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmList, PmListItem } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmAvatar } from '../../components/avatar';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type Invitation, type Member, type TeamData, counts } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';

export function setup(root: HTMLElement, data: TeamData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const table = ref<PmDataTable<Member>>('table');
  const invites = ref<PmList>('invites');
  let people: Member[] = data.members.map((m) => ({ ...m }));
  let open: Invitation[] = data.invitations.map((i) => ({ ...i }));
  let serial = open.length;

  /* ---- The table, the counts and the seats follow the people and the invitations ---- */
  const paint = () => {
    const query = ref<PmInput>('search').value.trim().toLowerCase();
    const role = ref<PmSelect>('role-filter').value || 'all';
    table.rows = people.filter((m) => (role === 'all' || m.role === role) && (!query || `${m.name} ${m.email} ${m.team}`.toLowerCase().includes(query)));
    for (const count of counts(people, open)) {
      const stat = root.querySelector<PmStat>(`[data-count="${count.id}"] pm-stat`);
      if (stat) stat.value = count.value;
    }
    ref('seats').textContent = `${people.length + open.length} of ${data.seats} seats used`;
    ref<PmTab>('invites-tab').count = open.length;
    invites.hidden = open.length === 0;
    ref<PmEmptyState>('no-invites').hidden = open.length > 0;
  };
  ref<PmInput>('search').addEventListener('pm-input', () => { table.page = 1; paint(); }, on);
  ref<PmSelect>('role-filter').addEventListener('pm-change', () => { table.page = 1; paint(); }, on);

  /* ---- Member dialog: a row opens it; the owner's role cannot be changed here ---- */
  const memberDialog = ref<PmDialog>('member-dialog');
  let current: Member | undefined;
  table.addEventListener('pm-row-click', (e) => {
    current = people.find((m) => m.id === e.detail.row.id);
    if (!current) return;
    const owner = current.role === 'Owner';
    ref('member-name').textContent = current.name;
    ref('member-email').textContent = current.email;
    ref<PmAvatar>('member-avatar').name = current.name;
    Object.assign(ref<PmSelect>('member-role'), { value: owner ? '' : current.role, disabled: owner, hint: owner ? 'The owner is changed in Billing.' : '' });
    Object.assign(ref<PmSwitch>('member-suspended'), { checked: current.status === 'Suspended', disabled: owner });
    ref<PmButton>('remove-member').hidden = owner;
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
    const field = ref<PmTextarea>('emails');
    const chosen = ref<PmRadioGroup>('invite-role').value;
    const role = data.roles.find((r) => r.value === chosen)?.value ?? 'Editor';
    const list = [...new Set(field.value.split(/[\s,;]+/).map((a) => a.trim().toLowerCase()).filter(Boolean))];
    const bad = list.find((a) => !isEmailAddress(a));
    const known = list.find((a) => people.some((m) => m.email === a) || open.some((i) => i.email === a));
    const free = data.seats - people.length - open.length;
    field.error = !list.length ? 'Enter at least one email address.'
      : bad ? `"${bad}" is not a full email address.`
      : known ? `${known} is already a member or invited.`
      : list.length > free ? (free ? `Only ${free} ${free === 1 ? 'seat is' : 'seats are'} left. Remove ${list.length - free} or add seats in Billing.` : 'No seats are left. Add seats in Billing.')
      : '';
    if (field.error) { field.focus(); return; }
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
      ref<PmTextarea>('emails').error = '';
      void inviteDialog.show();
    },
    'cancel-invite': () => void inviteDialog.close(),
    'send-invite': send,
    resend: (button) => {
      const item = button.closest<PmListItem>('[data-id]');
      const invite = open.find((i) => i.id === item?.dataset['id']);
      if (!item || !invite) return;
      invite.sent = 'Invited just now';
      item.description = `${invite.sent} as ${invite.role}`;
      toast({ title: 'Invitation sent again', description: invite.email, tone: 'success' });
    },
    revoke: (button) => {
      const item = button.closest<HTMLElement>('[data-id]');
      const invite = open.find((i) => i.id === item?.dataset['id']);
      if (!item || !invite) return;
      open = open.filter((i) => i !== invite);
      item.remove();
      paint();
      toast({ title: 'Invitation withdrawn', description: invite.email });
    },
    'cancel-member': () => void memberDialog.close(),
    'save-member': async () => {
      const member = current;
      if (!member) return;
      const picked = ref<PmSelect>('member-role').value;
      const role = data.roles.find((r) => r.value === picked)?.value;
      const suspended = ref<PmSwitch>('member-suspended').checked;
      if (member.role !== 'Owner') {
        if (role) member.role = role;
        member.status = suspended ? 'Suspended' : member.status === 'Suspended' ? 'Active' : member.status;
      }
      people = [...people];
      // The dialog gives the focus back to the member's row, which the filter may take away only then.
      await memberDialog.close();
      keepFocus(paint);
      toast({ title: `${member.name} updated`, description: `${member.role}${suspended ? ', suspended' : ''}`, tone: 'success' });
    },
    'remove-member': async () => {
      const member = current;
      if (!member || !(await confirm({ title: `Remove ${member.name} from the team?`, description: 'They lose access at once. Their work stays.', confirmLabel: 'Remove', tone: 'danger' }))) return;
      people = people.filter((m) => m !== member);
      // The dialog gives the focus back to the member's row, which goes only then.
      await memberDialog.close();
      keepFocus(paint);
      toast({ title: `${member.name} removed`, description: 'One seat is free again.' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  return () => { off.abort(); stopShell(); };
}
