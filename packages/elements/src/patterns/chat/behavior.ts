/**
 * Behaviour of the chat page: the list is searched, a conversation is opened (its unread count clears), a message
 * you send goes from "Sent" to "Delivered" to "Read", the other side types and answers, and a conversation that is
 * not open counts the answer as unread.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, conversations by `data-id`.
 * In a real app, sending is a request to your server and replies arrive over your connection.
 */
import type { PmIndicator } from '../../components/indicator';
import type { PmToggle } from '../../components/toggle-group';
import type { PmList, PmListItem } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmChat, PmComposer } from '../../components/chat';
import type { PmAvatar } from '../../components/avatar';
import { toast } from '../../toast';
import type { ChatData, Message } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { isRecord } from '../../utils/validate';

export function setup(root: HTMLElement, data: ChatData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const list = ref<PmList>('list');
  const thread = ref<PmChat>('thread');
  const panes = ref('panes');
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (ms: number, run: () => void) => { const t = setTimeout(() => { timers.delete(t); run(); }, ms); timers.add(t); };
  const state = data.conversations.map((c) => ({ ...c, messages: [...c.messages], replies: [...c.replies], muted: false, draft: '' }));
  type Conversation = (typeof state)[number];
  const item = (id: string) => part<PmListItem>(list, `[data-id="${id}"]`);
  const composer = ref<PmComposer>('composer');
  let openId = '';

  const bubble = (m: Partial<Message> & { typing?: boolean }) => {
    const el = Object.assign(document.createElement('pm-chat-message'), { from: m.from, name: m.name, time: m.time, status: m.status, typing: m.typing ?? false, textContent: m.text ?? '' });
    return el;
  };
  const clock = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
  /** The row of a conversation: preview, time and unread count; the latest conversation moves to the top. */
  const preview = (c: Conversation, top = false) => {
    const el = item(c.id);
    const last = c.messages[c.messages.length - 1];
    if (last) el.description = last.from === 'me' ? `You: ${last.text}` : last.text;
    part(el, '[data-time]').textContent = c.time;
    part<PmIndicator>(el, 'pm-indicator').count = c.unread;
    if (top) list.prepend(el);
  };

  /* ---- Open a conversation ---- */
  const open = (id: string) => {
    const c = state.find((x) => x.id === id);
    if (!c) return;
    // What is not sent yet waits in its own conversation.
    const left = state.find((x) => x.id === openId);
    if (left) left.draft = composer.value;
    openId = id;
    c.unread = 0;
    preview(c);
    for (const el of list.querySelectorAll<HTMLElement & { selected: boolean }>('[data-id]')) el.selected = el.dataset['id'] === id;
    Object.assign(ref<PmAvatar>('who'), { name: c.name, status: c.status });
    ref('name').textContent = c.name;
    ref('about').textContent = c.about;
    ref<PmToggle>('mute').pressed = c.muted;
    Object.assign(composer, { label: `Message ${c.name}`, value: c.draft });
    thread.replaceChildren(...c.messages.map(bubble));
    panes.dataset['view'] = 'detail';
  };
  list.addEventListener('pm-select', (e) => { const value = e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['value'] === 'string' ? e.detail['value'] : undefined; if (value) keepFocus(() => open(value), () => ref('name')); }, on);

  /* ---- Search: by name or by a word in the messages ---- */
  const search = ref<PmInput>('search');
  search.addEventListener('pm-input', () => {
    const q = search.value.trim().toLowerCase();
    let shown = 0;
    for (const c of state) {
      const hit = !q || c.name.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q));
      item(c.id).hidden = !hit;
      if (hit) shown++;
    }
    ref<PmEmptyState>('none').hidden = shown > 0;
  }, on);

  /* ---- Send, and the answer that follows ---- */
  composer.addEventListener('pm-send', (e) => {
    const c = state.find((x) => x.id === openId);
    const text = e.detail.value.trim();
    if (!c || !text) return;
    const mine: Message = { from: 'me', name: 'You', time: clock(), text, status: 'Sent' };
    c.messages.push(mine);
    c.time = mine.time;
    const sent = bubble(mine);
    thread.append(sent);
    preview(c, true);
    const mark = (status: string) => { mine.status = status; sent.status = status; };
    later(600, () => mark('Delivered'));
    const answer = c.replies.shift();
    if (!answer) return;
    const who = c.messages.find((m) => m.from === 'them')?.name ?? c.name;
    let typing: HTMLElement | undefined;
    later(1100, () => { mark('Read'); if (openId === c.id) { typing = bubble({ from: 'them', name: who, typing: true }); thread.append(typing); } });
    later(2600, () => {
      typing?.remove();
      const reply: Message = { from: 'them', name: who, time: clock(), text: answer, status: '' };
      c.messages.push(reply);
      c.time = reply.time;
      if (openId === c.id && panes.dataset['view'] !== 'list') thread.append(bubble(reply));
      else { c.unread++; if (!c.muted) toast({ title: c.name, description: answer, id: `chat-${c.id}` }); }
      preview(c, true);
    });
  }, on);

  /* ---- Mute, and back to the list on a phone ---- */
  const mute = ref<PmToggle>('mute');
  mute.addEventListener('pm-change', () => {
    const c = state.find((x) => x.id === openId);
    if (!c) return;
    c.muted = mute.pressed;
    toast({ title: c.muted ? `${c.name} is muted` : `${c.name} is no longer muted`, id: 'mute' });
  }, on);
  root.addEventListener('click', (e) => {
    if (closestTarget(e, '[data-action="back"]')) keepFocus(() => { panes.dataset['view'] = 'list'; }, () => item(openId));
  }, on);

  // A wide screen starts with the first conversation open; a phone starts on the list.
  if (matchMedia('(width >= 48rem)').matches) customElements.whenDefined('pm-list-item').then(() => { if (!off.signal.aborted) open(data.open); });
  else openId = data.open;

  return () => { off.abort(); for (const t of timers) clearTimeout(t); stopShell(); };
}
