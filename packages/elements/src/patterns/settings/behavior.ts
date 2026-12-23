/**
 * Behaviour of the settings page: the profile form (checks, unsaved changes, save and discard), preferences and
 * notifications that save as they change, the password form, two-step verification, passkeys, sessions, the data
 * download and the guarded delete.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Each block stands alone: when a part moves into your own state, delete its block here.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSwitch } from '../../components/switch';
import type { PmList, PmListItem } from '../../components/list';
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmTextarea } from '../../components/textarea';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmAvatar } from '../../components/avatar';
import type { PmAlert } from '../../components/alert';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadJson } from '../../utils/download';
import { type SettingsData, preview, save, taken } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

/** The profile's fields, in the order of the form. */
const PROFILE = ['name', 'username', 'email', 'bio'] as const;
const PREFERENCES = ['language', 'zone', 'hour'] as const;

export function setup(root: HTMLElement, data: SettingsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const saved = (title = 'Saved') => toast({ title, tone: 'success', id: 'settings-saved', duration: 2500 });
  /**
   * A part of the page that is saved as it is changed, the whole part each time. The last answer decides: when the
   * newest change was refused, the page says so and `show` puts back what was `kept`.
   */
  const keeper = <T>(kept: T, show: (values: T) => void) => {
    let sent = 0;
    let stored = 0;
    let waiting = 0;
    return async (values: T, title = 'Saved') => {
      const mine = ++sent;
      waiting++;
      const answer = await request(() => save(values), { signal: off.signal });
      if (off.signal.aborted) return;
      waiting--;
      if (answer.ok && mine > stored) { kept = values; stored = mine; }
      if (waiting) return;
      if (stored === sent) { saved(title); return; }
      show(kept);
      toast({ title: 'That was not saved', description: 'Check your connection and try again.', tone: 'danger', id: 'settings-saved' });
    };
  };

  /* ---- Profile: checked on save, with unsaved changes shown ---- */
  const { language, zone, hour, ...profile } = data.profile;
  let stored = profile;
  const field = refs(root, 'data-field');
  const fields = { name: field<PmInput>('name'), username: field<PmInput>('username'), email: field<PmInput>('email'), bio: field<PmTextarea>('bio') };
  const changed = () => PROFILE.some((key) => fields[key].value !== stored[key]);
  const showProfile = () => {
    ref('shown-name').textContent = stored.name;
    ref('shown-address').textContent = `lumen.example/${stored.username}`;
    ref<PmAvatar>('avatar').name = stored.name;
  };
  const dirty = () => {
    const is = changed();
    keepFocus(() => {
      ref<PmButton>('save').disabled = !is;
      ref<PmButton>('discard').disabled = !is;
    }, () => ref('profile-status'));
    ref('profile-status').textContent = is ? 'Unsaved changes' : 'No changes';
  };
  const check = () => {
    const user = fields.username.value.trim();
    fields.name.error = fields.name.value.trim() ? '' : 'Enter your name.';
    fields.username.error = !/^[a-z0-9-]{2,24}$/.test(user) ? 'Use 2 to 24 small letters, digits or hyphens.' : taken.includes(user) ? `"${user}" is taken. Try another.` : '';
    fields.email.error = isEmailAddress(fields.email.value.trim()) ? '' : 'Enter a full email address.';
    const wrong = [fields.name, fields.username, fields.email].find((field) => field.error);
    wrong?.focus();
    return !wrong;
  };
  for (const field of Object.values(fields)) field.addEventListener('pm-input', () => { if (field.error) field.error = ''; dirty(); }, on);
  ref<HTMLFormElement>('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!changed() || !check()) return;
    const typed = { name: fields.name.value, username: fields.username.value, email: fields.email.value, bio: fields.bio.value };
    const next = { ...typed, name: typed.name.trim(), username: typed.username.trim(), email: typed.email.trim() };
    const kept = await request(() => save(next), { button: ref<PmButton>('save'), failed: ref('profile-failed'), signal: off.signal });
    if (!kept.ok) return;
    stored = kept.value;
    // What was typed since then stays, as a change that is not saved yet.
    for (const key of PROFILE) if (fields[key].value === typed[key]) fields[key].value = stored[key];
    // A password manager reads there whose password is changed.
    ref<HTMLInputElement>('account').value = stored.email;
    showProfile();
    dirty();
    saved('Profile saved');
  }, on);

  /* ---- Preferences: saved as they change; the preview shows the result ---- */
  const pref = refs(root, 'data-pref');
  const prefs = { language: pref<PmSelect>('language'), zone: pref<PmSelect>('zone'), hour: pref<PmSegmented>('hour') };
  // Before a field is defined, its value is not there yet.
  const preferences = () => ({ language: prefs.language.value || language, zone: prefs.zone.value || zone, hour: prefs.hour.value || hour });
  const showPreview = () => { const now = preferences(); ref('preview').textContent = preview(now.language, now.zone, now.hour); };
  const keepPreferences = keeper({ language, zone, hour }, (kept) => { for (const key of PREFERENCES) prefs[key].value = kept[key]; showPreview(); });
  for (const key of PREFERENCES) prefs[key].addEventListener('pm-change', () => { showPreview(); void keepPreferences(preferences(), 'Preferences saved'); }, on);
  void customElements.whenDefined('pm-select').then(() => { if (!off.signal.aborted) showPreview(); });

  /* ---- Notifications: every switch saves; "pause" turns the whole list off without losing the choices ---- */
  const switches = all<PmSwitch>('[data-event]');
  const pause = ref<PmSwitch>('pause');
  const showEvents = () => {
    const active = switches.filter((s) => s.checked).length;
    ref('events-status').textContent = pause.checked ? 'Paused. Your choices are kept.' : `${active} of ${switches.length} on. Changes are saved at once.`;
  };
  const showPause = () => {
    for (const s of switches) s.disabled = pause.checked;
    showEvents();
  };
  const nameOf = (s: PmSwitch) => `${s.dataset['event']}.${s.dataset['channel']}`;
  const choices = (): Record<string, boolean> => ({ paused: pause.checked, ...Object.fromEntries(switches.map((s) => [nameOf(s), s.checked])) });
  const keepEvents = keeper<Record<string, boolean>>(Object.fromEntries(data.events.flatMap((e) => [[`${e.id}.email`, e.email], [`${e.id}.push`, e.push]])), (kept) => {
    pause.checked = !!kept['paused'];
    for (const s of switches) s.checked = !!kept[nameOf(s)];
    showPause();
  });
  for (const s of switches) s.addEventListener('pm-change', () => { showEvents(); void keepEvents(choices()); }, on);
  pause.addEventListener('pm-change', () => { showPause(); void keepEvents(choices(), pause.checked ? 'Notifications paused' : 'Notifications on again'); }, on);
  // The count needs the switches' own state, which exists once the element is defined.
  void customElements.whenDefined('pm-switch').then(() => { if (!off.signal.aborted) showEvents(); });

  /* ---- Password ---- */
  ref<HTMLFormElement>('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const current = ref<PmInput>('current');
    const next = ref<PmInput>('new');
    const repeat = ref<PmInput>('repeat');
    current.error = current.value ? '' : 'Enter your current password.';
    next.error = next.value.length < 12 ? 'Use at least 12 characters.' : next.value === current.value ? 'Choose a password you have not used here.' : '';
    repeat.error = repeat.value === next.value ? '' : 'The two passwords are not the same.';
    const wrong = [current, next, repeat].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const button = ref<PmButton>('change');
    const changed = await request(() => save({ current: current.value, next: next.value }), { button, failed: ref('password-failed'), signal: off.signal });
    if (!changed.ok) return;
    // Focus leaves the fields before they are emptied, so none of them is marked as left empty.
    button.focus();
    ref<HTMLFormElement>('password-form').reset();
    ref('password-status').textContent = 'Changed just now';
    saved('Password changed');
  }, on);

  /* ---- Two-step verification: turning it off asks first ---- */
  const twoStep = ref<PmSwitch>('two-step');
  const showTwoStep = () => {
    const note = ref<PmAlert>('two-step-note');
    Object.assign(note, twoStep.checked
      ? { tone: 'success', icon: 'shield-check', heading: 'Two-step verification is on' }
      : { tone: 'warning', icon: 'alert-triangle', heading: 'Two-step verification is off' });
  };
  const keepTwoStep = keeper({ twoStep: true }, (kept) => { twoStep.checked = kept.twoStep; showTwoStep(); });
  twoStep.addEventListener('pm-change', async () => {
    const now = twoStep.checked;
    if (!now && !(await confirm({ title: 'Turn off two-step verification?', description: 'Your account is then protected by your password alone.', confirmLabel: 'Turn off', tone: 'danger' }))) { twoStep.checked = true; return; }
    if (off.signal.aborted) return;
    showTwoStep();
    void keepTwoStep({ twoStep: now }, now ? 'Two-step verification is on' : 'Two-step verification is off');
  }, on);

  /* ---- Passkeys and sessions: rows are removed; the buttons follow what is left ---- */
  const others = () => all('[data-ref="sessions"] [data-id]').filter((row) => row.querySelector('[data-action="sign-out"]:not([hidden])'));
  const showSessions = () => { ref<PmButton>('sign-out-others').disabled = others().length === 0; };
  let keys = data.passkeys.length;

  /* ---- Delete: the name must be typed ---- */
  const dialog = ref<PmDialog>('delete-dialog');
  const typed = ref<PmInput>('delete-name');
  typed.addEventListener('pm-input', () => { ref<PmButton>('confirm-delete').disabled = typed.value.trim() !== data.workspace; }, on);
  const remove = async () => {
    if (typed.value.trim() !== data.workspace) return;
    await dialog.close();
    typed.value = '';
    ref<PmButton>('confirm-delete').disabled = true;
    keepFocus(() => { ref<PmAlert>('deleting').hidden = false; ref<PmButton>('delete').hidden = true; }, () => ref('deleting'));
    toast({ title: 'The workspace will be deleted in 30 days', tone: 'warning' });
  };
  ref<HTMLFormElement>('delete-form').addEventListener('submit', (e) => { e.preventDefault(); void remove(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    discard: () => {
      for (const key of PROFILE) Object.assign(fields[key], { value: stored[key], error: '' });
      dirty();
    },
    'remove-passkey': async (button) => {
      const item = button.closest<PmListItem>('[data-id]');
      if (!item) return;
      if (!(await confirm({ title: `Remove the passkey of ${item.heading}?`, description: 'That device then signs in with your password.', confirmLabel: 'Remove', tone: 'danger' }))) return;
      item.remove();
      saved('Passkey removed');
    },
    'add-passkey': () => {
      const item = Object.assign(document.createElement('pm-list-item'), { iconStart: 'fingerprint', heading: `This device ${++keys}`, description: 'Added just now' });
      item.dataset['id'] = `k${keys}`;
      const button = Object.assign(document.createElement('pm-button'), { size: 'sm', variant: 'ghost', tone: 'neutral', textContent: 'Remove' });
      button.slot = 'end';
      button.dataset['action'] = 'remove-passkey';
      item.append(button);
      ref<PmList>('passkeys').append(item);
      // Ask your server for a challenge, then call navigator.credentials.create({ publicKey }) with it.
      saved('Passkey added');
    },
    'sign-out': (button) => {
      const item = button.closest<PmListItem>('[data-id]');
      if (!item) return;
      item.remove();
      showSessions();
      saved(`Signed out of ${item.heading}`);
    },
    'sign-out-others': async () => {
      const rows = others();
      if (!(await confirm({ title: `Sign out of ${rows.length} other ${rows.length === 1 ? 'device' : 'devices'}?`, description: 'They have to sign in again.', confirmLabel: 'Sign out', tone: 'danger' }))) return;
      for (const item of rows) item.remove();
      showSessions();
      saved('Signed out everywhere else');
    },
    export: () => {
      downloadJson('my-data.json', { profile: { ...stored, ...preferences() }, notifications: choices() });
    },
    delete: () => void dialog.show(),
    'cancel-delete': () => void dialog.close(),
    'confirm-delete': remove,
    keep: () => {
      ref<PmAlert>('deleting').hidden = true;
      ref<PmButton>('delete').hidden = false;
      saved('The workspace is kept');
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  return () => { off.abort(); stopShell(); };
}
