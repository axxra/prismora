/**
 * Behaviour of the inbox: folders, search, the reading pane, star, read and unread, archive and delete with undo,
 * reply, compose, and checking for new mail (button, or pull down on a phone).
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, rows by `data-id`.
 * When you load mail from your server, replace `all` and the bodies of `move`, `send` and `check`.
 */
import type { PmToggle } from '../../components/toggle-group';
import type { PmTextarea } from '../../components/textarea';
import type { PmSwitch } from '../../components/switch';
import type { PmSegmented } from '../../components/segmented';
import type { PmPullRefresh } from '../../components/pull-refresh';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmCard } from '../../components/card';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAvatar } from '../../components/avatar';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type Folder, type InboxData, type Message, incoming } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, part, refs } from '../../utils/dom';
import { isRecord } from '../../utils/validate';

type Props = Record<string, unknown>;

/** Make an element: properties, then attributes (slot, class, data-*), then children. */
function make(tag: string, props: Props = {}, attrs: Record<string, string> = {}, children: (Node | string)[] = []): HTMLElement {
  const el = Object.assign(document.createElement(tag), props);
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.append(...children);
  return el;
}

export function setup(root: HTMLElement, data: InboxData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const list = ref<PmList>('list');
  const panes = ref('panes');
  const row = (id: string) => list.querySelector<HTMLElement & { selected: boolean }>(`[data-id="${id}"]`);

  let all: Message[] = data.messages.map((m) => ({ ...m }));
  const replies = new Map<string, string[]>();
  let folder: Folder | 'starred' = 'inbox';
  let query = '';
  let onlyUnread = false;
  let openId = data.open.id;
  let arrived = false;
  let serial = 0;

  const find = (id: string) => all.find((m) => m.id === id);
  const matches = (m: Message) =>
    (folder === 'starred' ? m.starred && m.folder !== 'trash' : m.folder === folder)
    && (!onlyUnread || !m.read)
    && (!query || `${m.from} ${m.subject} ${m.body.join(' ')}`.toLowerCase().includes(query));

  /* ---- The list and the counts follow the state ---- */
  const paint = () => {
    let shown = 0;
    for (const m of all) {
      const el = row(m.id);
      if (!el) continue;
      el.hidden = !matches(m);
      if (!el.hidden) shown++;
      el.selected = m.id === openId;
      part<HTMLElement>(el, '[data-new]').hidden = m.read;
      part<HTMLElement>(el, '[data-star]').hidden = !m.starred;
    }
    ref<PmEmptyState>('none').hidden = shown > 0;
    ref<PmPullRefresh>('pull').hidden = shown === 0;
    const unread = all.filter((m) => m.folder === 'inbox' && !m.read).length;
    ref('unread').textContent = unread ? `${unread} unread` : 'All read';
    ref<PmCard>('reader').hidden = !find(openId);
    ref<PmEmptyState>('no-reader').hidden = !!find(openId);
  };

  /* ---- The reading pane ---- */
  const read = (id: string) => {
    const m = find(id);
    openId = m ? id : '';
    if (m) {
      m.read = true;
      ref('subject').textContent = m.subject;
      ref<PmBadge>('label').textContent = m.label;
      ref('time').textContent = m.time;
      ref('from').textContent = m.folder === 'sent' ? `To ${m.from}` : m.from;
      ref('email').textContent = m.email;
      ref<PmAvatar>('avatar').name = m.from;
      ref<PmToggle>('star').pressed = m.starred;
      ref<PmTextarea>('reply').value = '';
      const sent = (replies.get(id) ?? []).flatMap((text) => [make('hr'), make('p', {}, {}, [make('strong', { textContent: `${data.me.name} replied` })]), make('p', { textContent: text })]);
      ref('body').replaceChildren(...m.body.map((line) => make('p', { textContent: line })), ...sent);
      ref('files').replaceChildren(...m.files.map((file) => make('pm-tag', { iconStart: 'paperclip', textContent: file })));
      ref('files').hidden = !m.files.length;
    }
    panes.dataset['view'] = m ? 'detail' : 'list';
    paint();
  };

  /** A new row at the top of the list, built like the rows of the page. */
  const add = (m: Message) => {
    all = [m, ...all];
    list.prepend(make('pm-list-item', { heading: m.from, description: m.subject, value: m.id, interactive: true }, { 'data-id': m.id }, [
      make('pm-avatar', { name: m.from, size: 'sm' }, { slot: 'start' }),
      make('span', {}, { slot: 'end', class: 'pm-stack pm-gap-1 pm-items-end' }, [
        make('span', { textContent: m.time }, { class: 'pm-text-xs pm-muted pm-nowrap' }),
        make('span', {}, { class: 'pm-cluster pm-gap-1' }, [
          make('pm-icon', { name: 'star', label: 'Starred', hidden: true }, { class: 'pm-text-warning', 'data-star': '' }),
          make('pm-badge', { tone: 'accent', textContent: 'New', hidden: m.read }, { 'data-new': '' }),
        ]),
      ]),
      make('pm-button', { size: 'sm', tone: 'success', iconStart: 'archive', textContent: 'Archive' }, { slot: 'swipe-start', 'data-action': 'archive' }),
      make('pm-button', { size: 'sm', tone: 'danger', iconStart: 'trash', textContent: 'Delete' }, { slot: 'swipe-end', 'data-action': 'delete' }),
    ]));
  };

  /* ---- Archive and delete: the message changes folder, and the toast can put it back ---- */
  const move = (m: Message, to: Folder) => {
    const from = m.folder;
    if (from === to) return;
    m.folder = to;
    // Side by side, the next message opens; one pane at a time, the list comes back.
    const wide = matchMedia('(width >= 48rem)').matches;
    if (m.id === openId) read((wide && all.find((next) => next.id !== m.id && matches(next))?.id) || '');
    else paint();
    toast({
      title: to === 'trash' ? 'Moved to Trash' : to === 'archive' ? 'Archived' : 'Moved',
      description: m.subject,
      action: { label: 'Undo', onClick: () => { m.folder = from; paint(); } },
      duration: 6000,
    });
  };
  const remove = async (m: Message) => {
    if (!(await confirm({ title: 'Delete this message for ever?', description: m.subject, confirmLabel: 'Delete', tone: 'danger' }))) return;
    all = all.filter((other) => other !== m);
    row(m.id)?.remove();
    if (m.id === openId) read('');
    else paint();
  };

  /* ---- New mail: one message arrives the first time ---- */
  const check = async () => {
    const button = ref<PmButton>('refresh');
    button.loading = true;
    await new Promise((done) => setTimeout(done, 700));
    if (off.signal.aborted) return;
    button.loading = false;
    if (arrived) { toast({ title: 'No new mail', tone: 'neutral' }); return; }
    arrived = true;
    add({ ...incoming });
    paint();
    toast({ title: 'New message', description: `${incoming.from}: ${incoming.subject}`, tone: 'info' });
  };
  ref<PmPullRefresh>('pull').addEventListener('pm-refresh', (e) => e.detail.waitUntil(check()), on);

  /* ---- Sending: a reply or a new message lands in Sent ---- */
  const send = (to: string, email: string, subject: string, text: string) => {
    add({ id: `sent-${++serial}`, from: to, email, subject, body: text.split('\n').filter(Boolean), time: 'Now', folder: 'sent', read: true, starred: false, label: 'Sent', files: [] });
    paint();
  };
  ref<HTMLFormElement>('reply-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const field = ref<PmTextarea>('reply');
    const text = field.value.trim();
    const m = find(openId);
    field.error = text ? '' : 'Write a reply first.';
    if (!text || !m) return;
    replies.set(m.id, [...(replies.get(m.id) ?? []), text]);
    send(m.from, m.email, `Re: ${m.subject.replace(/^Re: /, '')}`, text);
    read(m.id);
    toast({ title: 'Reply sent', description: `To ${m.from}`, tone: 'success' });
  }, on);

  const dialog = ref<PmDialog>('compose');
  const compose = () => {
    const to = ref<PmInput>('to');
    const subject = ref<PmInput>('new-subject');
    const body = ref<PmTextarea>('new-body');
    const address = to.value.trim();
    to.error = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address.';
    subject.error = subject.value.trim() ? '' : 'Add a subject.';
    body.error = body.value.trim() ? '' : 'Write a message.';
    if (to.error || subject.error || body.error) return;
    send(address.split('@')[0] ?? address, address, subject.value.trim(), body.value.trim());
    void dialog.close();
    toast({ title: 'Message sent', description: `To ${address}`, tone: 'success' });
  };
  ref<HTMLFormElement>('compose-form').addEventListener('submit', (e) => { e.preventDefault(); compose(); }, on);

  /* ---- Filters ---- */
  const folderSwitch = ref<PmSegmented>('folder');
  const search = ref<PmInput>('search');
  const unreadSwitch = ref<PmSwitch>('only-unread');
  folderSwitch.addEventListener('pm-change', () => { folder = data.folders.find((f) => f.id === folderSwitch.value)?.id ?? 'inbox'; paint(); }, on);
  search.addEventListener('pm-input', () => { query = search.value.trim().toLowerCase(); paint(); }, on);
  unreadSwitch.addEventListener('pm-change', () => { onlyUnread = unreadSwitch.checked; paint(); }, on);

  /* ---- Rows and buttons ---- */
  list.addEventListener('pm-select', (e) => { const value = e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['value'] === 'string' ? e.detail['value'] : undefined; if (value) read(value); }, on);
  ref<PmToggle>('star').addEventListener('pm-change', () => {
    const m = find(openId);
    if (m) { m.starred = ref<PmToggle>('star').pressed; paint(); }
  }, on);
  const actions: Record<string, (m?: Message) => void> = {
    archive: (m) => m && move(m, m.folder === 'archive' ? 'inbox' : 'archive'),
    delete: (m) => m && (m.folder === 'trash' ? void remove(m) : move(m, 'trash')),
    unread: (m) => { if (m) { m.read = false; read(''); } },
    back: () => { panes.dataset['view'] = 'list'; },
    refresh: () => void check(),
    compose: () => { ref<HTMLFormElement>('compose-form').reset(); void dialog.show(); },
    'cancel-compose': () => void dialog.close(),
    send: () => compose(),
    clear: () => {
      folder = 'inbox'; query = ''; onlyUnread = false;
      folderSwitch.value = 'inbox'; search.value = ''; unreadSwitch.checked = false;
      paint();
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (!button) return;
    const id = button.closest<HTMLElement>('[data-id]')?.dataset['id'] ?? openId;
    actions[button.dataset['action'] ?? '']?.(find(id));
  }, on);

  // Side by side, the first message is open at the start; one pane at a time, the page starts on the list.
  panes.dataset['view'] = 'list';
  if (!matchMedia('(width >= 48rem)').matches) openId = '';
  const first = find(openId);
  if (first) first.read = true;
  ref<PmToggle>('star').pressed = !!first?.starred;
  paint();

  return () => { off.abort(); stopShell(); };
}
