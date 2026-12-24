/**
 * Behaviour of the profile page: follow, message (a dialog with a checked field), a status that changes the avatar
 * and the tag, an edit dialog that updates the page, and an activity list that is filtered and extended.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, the texts
 * that show the person's details by `data-field`. In a real app saving and sending are requests to your server.
 */
import type { PmToggle } from '../../components/toggle-group';
import type { PmTimeline } from '../../components/timeline';
import type { PmTextarea } from '../../components/textarea';
import type { PmTag } from '../../components/tag';
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmAvatar } from '../../components/avatar';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import type { ProfileData } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';

export function setup(root: HTMLElement, data: ProfileData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const person = { ...data.person };
  let followers = person.followers;

  /* ---- Follow ---- */
  const follow = ref<PmToggle>('follow');
  follow.addEventListener('pm-change', () => {
    followers += follow.pressed ? 1 : -1;
    follow.textContent = follow.pressed ? 'Following' : 'Follow';
    ref('followers').textContent = `${followers} followers`;
  }, on);

  /* ---- Status: the avatar and the tag follow the select ---- */
  const status = ref<PmSelect>('status');
  status.addEventListener('pm-change', () => {
    const now = optionOf(data.statuses, status.value);
    ref<PmAvatar>('avatar').status = now.value;
    Object.assign(ref<PmTag>('status-tag'), { tone: now.tone, textContent: now.label });
  }, on);

  /* ---- Activity: filter by kind, and show the older entries ---- */
  const kind = ref<PmSegmented>('kind');
  let older = false;
  const showActivity = () => {
    const want = kind.value || 'all';
    ref<PmTimeline>('activity').querySelectorAll<HTMLElement>('[data-kind]').forEach((el, i) => {
      el.hidden = (!!data.activity[i]?.older && !older) || (want !== 'all' && el.dataset['kind'] !== want);
    });
    ref<PmButton>('older').hidden = older;
  };
  kind.addEventListener('pm-change', showActivity, on);

  /* ---- Edit profile ---- */
  const edit = ref<PmDialog>('edit-dialog');
  const fields = { name: ref<PmInput>('edit-name'), role: ref<PmInput>('edit-role'), location: ref<PmInput>('edit-location'), bio: ref<PmTextarea>('edit-bio') };
  const show = () => {
    for (const key of ['name', 'role', 'location', 'bio'] as const) for (const el of root.querySelectorAll(`[data-field="${key}"]`)) el.textContent = person[key];
    ref<PmAvatar>('avatar').name = person.name;
  };
  const save = () => {
    fields.name.error = fields.name.value.trim() ? '' : 'Enter a name.';
    fields.role.error = fields.role.value.trim() ? '' : 'Enter a role.';
    const wrong = [fields.name, fields.role].find((f) => f.error);
    if (wrong) { wrong.focus(); return; }
    for (const key of ['name', 'role', 'location', 'bio'] as const) person[key] = fields[key].value.trim();
    show();
    void edit.close();
    toast({ title: 'Profile saved', tone: 'success' });
  };
  ref<HTMLFormElement>('edit-form').addEventListener('submit', (e) => { e.preventDefault(); save(); }, on);

  /* ---- Message ---- */
  const message = ref<PmDialog>('message-dialog');
  const text = ref<PmTextarea>('message-text');
  let to = person.name;
  const send = () => {
    text.error = text.value.trim() ? '' : 'Write a message.';
    if (text.error) { text.focus(); return; }
    text.value = '';
    void message.close();
    toast({ title: `Message sent to ${to}`, tone: 'success' });
  };
  ref<HTMLFormElement>('message-form').addEventListener('submit', (e) => { e.preventDefault(); send(); }, on);

  const actions: Record<string, (button: HTMLElement) => void> = {
    older: () => { older = true; showActivity(); },
    edit: () => {
      for (const key of ['name', 'role', 'location', 'bio'] as const) Object.assign(fields[key], { value: person[key], error: '' });
      void edit.show();
    },
    'close-edit': () => void edit.close(),
    message: (button) => {
      const next = button.dataset['to'] ?? person.name;
      // What was written for one person is not offered for another.
      if (next !== to) Object.assign(text, { value: '', error: '' });
      to = next;
      ref('message-to').textContent = to;
      void message.show();
    },
    'close-message': () => void message.close(),
    send,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);
  root.addEventListener('pm-copy', () => toast({ title: 'Email address copied', id: 'copied' }), on);

  return () => { off.abort(); stopShell(); };
}
