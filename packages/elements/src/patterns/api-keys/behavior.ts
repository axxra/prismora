/**
 * Behaviour of the API keys page: creating a key and showing it once, the key's details, revoking it, and the
 * empty state when the last one is gone.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 * In a real app the key is made by your server, which returns the secret once and keeps only a hash of it.
 */
import type { PmSelect } from '../../components/select';
import type { PmInput } from '../../components/input';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAlert } from '../../components/alert';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type ApiKey, type ApiKeysData, SCOPES, createKey, day } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

const TONES: Record<ApiKey['status'], string> = { Active: 'success', 'Expires soon': 'warning', Expired: 'danger' };

export function setup(root: HTMLElement, data: ApiKeysData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const table = ref<PmDataTable<ApiKey>>('table');
  const region = ref('region');
  let keys: ApiKey[] = [...data.keys];
  let open: ApiKey | undefined;

  /* ---- The list, its summary line and the empty state ---- */
  const paint = () => {
    table.rows = keys;
    const working = keys.filter((k) => k.status !== 'Expired').length;
    ref('summary').textContent = `${keys.length} ${keys.length === 1 ? 'key' : 'keys'}, ${working} working`;
    if (region.dataset['state'] !== 'loading') region.dataset['state'] = keys.length ? 'ready' : 'empty';
  };

  /* ---- Create: the form is checked, the key is added and its secret shown once ---- */
  const newDialog = ref<PmDialog>('new-dialog');
  const name = ref<PmInput>('new-name');
  const scopes = ref<PmCheckboxGroup>('new-scopes');
  const expiry = ref<PmSelect>('new-expiry');
  const startNew = () => {
    // A key that is on its way or that was not created is still there, as it was asked for.
    if (!ref<PmButton>('create').loading && ref('failed').hidden) { name.value = ''; name.error = ''; scopes.value = 'read'; scopes.error = ''; expiry.value = '90'; }
    void newDialog.show();
  };
  const create = async () => {
    const label = name.value.trim();
    const picked = scopes.value.split(',').flatMap((v) => SCOPES.find((s) => s.value === v)?.value ?? []);
    name.error = !label ? 'Give the key a name.' : keys.some((k) => k.name.toLowerCase() === label.toLowerCase()) ? 'A key with this name exists. Choose another.' : '';
    scopes.error = picked.length ? '' : 'Choose at least one permission.';
    if (name.error || scopes.error) { (name.error ? name : scopes).focus(); return; }
    const made = await request(() => createKey({ name: label, scopes: picked, days: Number(expiry.value) }), { button: ref<PmButton>('create'), failed: ref('failed'), signal: off.signal });
    // The dialog can be closed before the answer comes: the page says then that it failed, and leads back to what was typed.
    if ('error' in made && !newDialog.open) {
      const onClick = () => { part(root, '[data-action="new"]').focus(); void newDialog.show(); };
      toast({ title: 'The key was not created', tone: 'danger', action: { label: 'Open', onClick } });
    }
    if (!made.ok) return;
    keys = [made.value.key, ...keys];
    paint();
    // First the dialog gives the focus back, then the new key takes it.
    await newDialog.close();
    // The whole key is in the page only until "I have stored it": after that, only its prefix is anywhere.
    ref<PmInput>('secret').value = made.value.secret;
    ref<PmCopyButton>('copy').value = made.value.secret;
    ref<PmAlert>('reveal').hidden = false;
    ref<PmInput>('secret').focus();
  };
  const forget = () => {
    ref<PmInput>('secret').value = '';
    ref<PmCopyButton>('copy').value = '';
    ref<PmAlert>('reveal').hidden = true;
  };
  ref('new-form').addEventListener('submit', (e) => { e.preventDefault(); void create(); }, on);

  /* ---- Details and revoking ---- */
  const keyDialog = ref<PmDialog>('key-dialog');
  table.addEventListener('pm-row-click', (e) => {
    const k = e.detail.row;
    open = k;
    keyDialog.setAttribute('heading', k.name);
    ref('key-prefix').textContent = `${k.prefix}…`;
    ref('key-scopes').textContent = k.scopes;
    ref('key-created').textContent = day(k.created);
    ref('key-used').textContent = day(k.lastUsed);
    ref('key-expires').textContent = k.expires;
    ref<PmBadge>('key-status').textContent = k.status;
    ref<PmBadge>('key-status').setAttribute('tone', TONES[k.status]);
    void keyDialog.show();
  }, on);
  const revoke = async () => {
    const k = open;
    if (!k) return;
    const ok = await confirm({ title: `Revoke “${k.name}”?`, description: 'Requests that use this key fail at once. This cannot be undone.', confirmLabel: 'Revoke key', tone: 'danger' });
    if (!ok) return;
    keys = keys.filter((x) => x.id !== k.id);
    open = undefined;
    // The dialog gives the focus back to the key's row, which goes only then.
    await keyDialog.close();
    keepFocus(paint);
    toast({ title: 'Key revoked', description: `${k.name} (${k.prefix}…) no longer works.` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    new: startNew,
    'cancel-new': () => { ref('failed').hidden = true; void newDialog.close(); },
    create,
    saved: forget,
    'close-key': () => void keyDialog.close(),
    revoke,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); forget(); stopShell(); };
}
