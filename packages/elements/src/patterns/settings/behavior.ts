/**
 * Behaviour of the settings page: the profile form (checks, unsaved changes, save and discard), preferences and
 * notifications that save as they change, the password form, two-step verification, passkeys, sessions, the data
 * download and the guarded delete.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Each block stands alone: when a part moves into your own state, delete its block here.
 */
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type Profile, type SettingsData, preview, save, taken } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Field = HTMLElement & { value: string; error?: string; focus(): void };
type Button = HTMLElement & { disabled: boolean; loading: boolean };
type Switch = HTMLElement & { checked: boolean; disabled: boolean };

export function setup(root: HTMLElement, data: SettingsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)];
  const saved = (title = 'Saved') => toast({ title, tone: 'success', id: 'settings-saved', duration: 2500 });

  /* ---- Profile: checked on save, with unsaved changes shown ---- */
  let stored: Profile = { ...data.profile };
  const fields = Object.fromEntries(all<Field>('[data-field]').map((el) => [el.dataset['field']!, el])) as Record<'name' | 'username' | 'email' | 'bio', Field>;
  const changed = () => (Object.keys(fields) as (keyof typeof fields)[]).some((key) => fields[key].value !== stored[key]);
  const showProfile = () => {
    ref('shown-name').textContent = stored.name;
    ref('shown-address').textContent = `lumen.app/${stored.username}`;
    (ref('avatar') as HTMLElement & { name: string }).name = stored.name;
  };
  const dirty = () => {
    const is = changed();
    ref<Button>('save').disabled = !is;
    ref<Button>('discard').disabled = !is;
    ref('profile-status').textContent = is ? 'Unsaved changes' : 'No changes';
  };
  const check = () => {
    const user = fields.username.value.trim();
    fields.name.error = fields.name.value.trim() ? '' : 'Enter your name.';
    fields.username.error = !/^[a-z0-9-]{2,24}$/.test(user) ? 'Use 2 to 24 small letters, digits or hyphens.' : taken.includes(user) ? `"${user}" is taken. Try another.` : '';
    fields.email.error = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email.value.trim()) ? '' : 'Enter a full email address.';
    const wrong = [fields.name, fields.username, fields.email].find((field) => field.error);
    wrong?.focus();
    return !wrong;
  };
  for (const field of Object.values(fields)) field.addEventListener('pm-input', () => { if (field.error) field.error = ''; dirty(); }, on);
  ref<HTMLFormElement>('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!changed() || !check()) return;
    const button = ref<Button>('save');
    button.loading = true;
    const next = await save({ ...stored, name: fields.name.value.trim(), username: fields.username.value.trim(), email: fields.email.value.trim(), bio: fields.bio.value });
    if (off.signal.aborted) return;
    button.loading = false;
    stored = next;
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) fields[key].value = stored[key];
    showProfile();
    dirty();
    saved('Profile saved');
  }, on);

  /* ---- Preferences: saved as they change; the preview shows the result ---- */
  const prefs = Object.fromEntries(all<Field>('[data-pref]').map((el) => [el.dataset['pref']!, el])) as Record<'language' | 'zone' | 'hour', Field>;
  const showPreview = () => {
    ref('preview').textContent = preview(prefs.language.value || stored.language, prefs.zone.value || stored.zone, prefs.hour.value || stored.hour);
  };
  for (const [key, field] of Object.entries(prefs)) {
    field.addEventListener('pm-change', () => {
      stored = { ...stored, [key]: field.value };
      showPreview();
      void save(stored).then(() => { if (!off.signal.aborted) saved('Preferences saved'); });
    }, on);
  }
  void customElements.whenDefined('pm-select').then(() => { if (!off.signal.aborted) showPreview(); });

  /* ---- Notifications: every switch saves; "pause" turns the whole list off without losing the choices ---- */
  const switches = all<Switch>('[data-event]');
  const pause = ref<Switch>('pause');
  const showEvents = () => {
    const active = switches.filter((s) => s.checked).length;
    ref('events-status').textContent = pause.checked ? 'Paused. Your choices are kept.' : `${active} of ${switches.length} on. Changes are saved at once.`;
  };
  for (const s of switches) s.addEventListener('pm-change', () => { showEvents(); saved(); }, on);
  pause.addEventListener('pm-change', () => {
    for (const s of switches) s.disabled = pause.checked;
    showEvents();
    saved(pause.checked ? 'Notifications paused' : 'Notifications on again');
  }, on);
  // The count needs the switches' own state, which exists once the element is defined.
  void customElements.whenDefined('pm-switch').then(() => { if (!off.signal.aborted) showEvents(); });

  /* ---- Password ---- */
  ref<HTMLFormElement>('password-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const current = ref<Field>('current');
    const next = ref<Field>('new');
    const repeat = ref<Field>('repeat');
    current.error = current.value ? '' : 'Enter your current password.';
    next.error = next.value.length < 12 ? 'Use at least 12 characters.' : next.value === current.value ? 'Choose a password you have not used here.' : '';
    repeat.error = repeat.value === next.value ? '' : 'The two passwords are not the same.';
    const wrong = [current, next, repeat].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const button = ref<Button>('change');
    button.loading = true;
    await save(null);
    if (off.signal.aborted) return;
    button.loading = false;
    // Focus leaves the fields before they are emptied, so none of them is marked as left empty.
    button.focus();
    ref<HTMLFormElement>('password-form').reset();
    ref('password-status').textContent = 'Changed just now';
    saved('Password changed');
  }, on);

  /* ---- Two-step verification: turning it off asks first ---- */
  const twoStep = ref<Switch>('two-step');
  const showTwoStep = () => {
    const note = ref<HTMLElement & { tone: string; heading: string; icon: string }>('two-step-note');
    Object.assign(note, twoStep.checked
      ? { tone: 'success', icon: 'shield-check', heading: 'Two-step verification is on' }
      : { tone: 'warning', icon: 'alert-triangle', heading: 'Two-step verification is off' });
  };
  twoStep.addEventListener('pm-change', async () => {
    if (!twoStep.checked && !(await confirm({ title: 'Turn off two-step verification?', description: 'Your account is then protected by your password alone.', confirmLabel: 'Turn off', tone: 'danger' }))) twoStep.checked = true;
    showTwoStep();
    saved(twoStep.checked ? 'Two-step verification is on' : 'Two-step verification is off');
  }, on);

  /* ---- Passkeys and sessions: rows are removed; the buttons follow what is left ---- */
  const others = () => all('[data-ref="sessions"] [data-id]').filter((row) => row.querySelector('[data-action="sign-out"]:not([hidden])'));
  const showSessions = () => { ref<Button>('sign-out-others').disabled = others().length === 0; };
  let keys = data.passkeys.length;

  /* ---- Delete: the name must be typed ---- */
  const dialog = ref<PmDialog>('delete-dialog');
  const typed = ref<Field>('delete-name');
  typed.addEventListener('pm-input', () => { ref<Button>('confirm-delete').disabled = typed.value.trim() !== data.workspace; }, on);
  const remove = () => {
    if (typed.value.trim() !== data.workspace) return;
    void dialog.close();
    typed.value = '';
    ref<Button>('confirm-delete').disabled = true;
    ref('deleting').hidden = false;
    ref('delete').hidden = true;
    toast({ title: 'The workspace will be deleted in 30 days', tone: 'warning' });
  };
  ref<HTMLFormElement>('delete-form').addEventListener('submit', (e) => { e.preventDefault(); remove(); }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    discard: () => {
      for (const key of Object.keys(fields) as (keyof typeof fields)[]) Object.assign(fields[key], { value: stored[key], error: '' });
      dirty();
    },
    'remove-passkey': async (button) => {
      const item = button.closest<HTMLElement & { heading: string }>('[data-id]')!;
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
      ref('passkeys').append(item);
      // Ask your server for a challenge, then call navigator.credentials.create({ publicKey }) with it.
      saved('Passkey added');
    },
    'sign-out': (button) => {
      const item = button.closest<HTMLElement & { heading: string }>('[data-id]')!;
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
      const choices = Object.fromEntries(switches.map((s) => [`${s.dataset['event']}.${s.dataset['channel']}`, s.checked]));
      const file = new Blob([JSON.stringify({ profile: stored, notifications: choices }, null, 2)], { type: 'application/json' });
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: 'my-data.json' });
      link.click();
      // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
      // URL revoked before then fails the download with an InvalidStateError.
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    },
    delete: () => void dialog.show(),
    'cancel-delete': () => void dialog.close(),
    'confirm-delete': remove,
    keep: () => {
      ref('deleting').hidden = true;
      ref('delete').hidden = false;
      saved('The workspace is kept');
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) void actions[button.dataset['action']!]?.(button);
  }, on);

  return () => { off.abort(); stopShell(); };
}
