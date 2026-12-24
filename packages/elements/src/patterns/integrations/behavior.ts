/**
 * Behaviour of the Integrations page: search and filters, connecting an app with the permissions it asks for, its
 * settings drawer, and disconnecting it after a confirmation.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 * In a real app "Connect" sends the person to the other app's OAuth page and back.
 */
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmSwitch } from '../../components/switch';
import type { PmDialog } from '../../components/dialog';
import type { PmDrawer } from '../../components/drawer';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import type { Integration, IntegrationsData } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';

export function setup(root: HTMLElement, data: IntegrationsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const apps: Integration[] = data.integrations.map((a) => ({ ...a }));
  const byId = (id: string | undefined) => apps.find((a) => a.id === id);
  const card = (id: string) => part<HTMLElement>(root, `[data-integration="${id}"]`);
  const filters = ref<PmFilterBar>('filters');
  const category = ref<PmSelect>('category');
  const show = ref<PmSegmented>('show');
  let query = '';
  let current: Integration | undefined;

  /* ---- Search and filters hide the cards that do not match ---- */
  const apply = () => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const cat = category.value || 'all';
    const status = show.value || 'all';
    let shown = 0;
    for (const a of apps) {
      const match = (cat === 'all' || a.category === cat) && (status === 'all' || (status === 'connected') === a.connected)
        && words.every((w) => `${a.name} ${a.category} ${a.description}`.toLowerCase().includes(w));
      card(a.id).hidden = !match;
      if (match) shown++;
    }
    ref<PmEmptyState>('none').hidden = shown > 0;
    ref('grid').hidden = shown === 0;
    filters.active = Number(cat !== 'all') + Number(status !== 'all');
  };
  filters.addEventListener('pm-search', (e) => { query = e.detail.value; apply(); }, on);
  filters.addEventListener('pm-clear', () => { query = ''; category.value = 'all'; show.value = 'all'; apply(); }, on);
  category.addEventListener('pm-change', apply, on);
  show.addEventListener('pm-change', apply, on);
  const clear = () => { query = ''; filters.value = ''; category.value = 'all'; show.value = 'all'; apply(); };

  /* ---- A card shows whether its app is connected, and to which account ---- */
  const paint = (a: Integration) => {
    const c = card(a.id);
    part<HTMLElement>(c, '[data-connected]').hidden = !a.connected;
    const account = part<HTMLElement>(c, '[data-account]');
    account.hidden = !a.connected;
    account.textContent = a.account;
    part<HTMLElement>(c, '[data-action="connect"]').hidden = a.connected;
    part<HTMLElement>(c, '[data-action="configure"]').hidden = !a.connected;
    const n = apps.filter((x) => x.connected).length;
    ref('summary').textContent = `${n} of ${apps.length} connected`;
    apply();
  };

  /* ---- Connect: the account and the permissions the app asks for ---- */
  const connectDialog = ref<PmDialog>('connect-dialog');
  const account = ref<PmInput>('connect-account');
  const permissions = ref<PmCheckboxGroup>('connect-permissions');
  /** The app the form was filled in for: opened again for it, the form is as it was left. */
  let asked: Integration | undefined;
  const startConnect = (a: Integration) => {
    current = a;
    if (asked !== a) {
      asked = a;
      connectDialog.setAttribute('heading', `Connect ${a.name}`);
      ref('connect-text').textContent = a.description;
      account.value = ''; account.error = ''; permissions.error = '';
      permissions.replaceChildren(...a.permissions.map((p) => Object.assign(document.createElement('pm-choice'), { value: p.value, textContent: p.label })));
      permissions.value = a.permissions.map((p) => p.value).join(',');
    }
    void connectDialog.show();
  };
  const connect = async () => {
    const a = current;
    if (!a) return;
    account.error = account.value.trim() ? '' : `Enter the ${a.name} account to connect.`;
    permissions.error = permissions.value ? '' : 'Allow at least one thing, or cancel.';
    if (account.error || permissions.error) { (account.error ? account : permissions).focus(); return; }
    a.connected = true;
    asked = undefined;
    a.available = false;
    a.account = account.value.trim();
    // The dialog gives the focus back to the button that opened it, which gives way to another one after that.
    await connectDialog.close();
    keepFocus(() => paint(a));
    toast({ title: `${a.name} connected`, description: `To ${a.account}.`, tone: 'success' });
  };
  ref('connect-form').addEventListener('submit', (e) => { e.preventDefault(); void connect(); }, on);

  /* ---- Settings drawer and disconnecting ---- */
  const drawer = ref<PmDrawer>('config');
  const enabled = ref<PmSwitch>('config-enabled');
  const channel = ref<PmSelect>('config-channel');
  const sends = ref<PmCheckboxGroup>('config-events');
  const chosen = () => ({ enabled: enabled.checked, channel: channel.value, events: sends.value });
  /** Each app's own settings, once they were saved; before that the ones the page came with. */
  const settings = new Map<string, ReturnType<typeof chosen>>();
  let start: ReturnType<typeof chosen> | undefined;
  const configure = (a: Integration) => {
    current = a;
    start ??= chosen();
    const now = settings.get(a.id) ?? start;
    enabled.checked = now.enabled;
    channel.value = now.channel;
    sends.value = now.events;
    // Only an app for messages has channels.
    channel.hidden = a.category !== 'Communication';
    drawer.setAttribute('heading', `${a.name} settings`);
    ref('config-account').textContent = a.account;
    ref('config-category').textContent = a.category;
    drawer.show();
  };
  const disconnect = async () => {
    const a = current;
    if (!a) return;
    const ok = await confirm({ title: `Disconnect ${a.name}?`, description: `Lumen stops sending to ${a.account}. You can connect it again at any time.`, confirmLabel: 'Disconnect', tone: 'danger' });
    if (!ok) return;
    a.connected = false;
    a.available = true;
    a.account = '';
    settings.delete(a.id);
    await drawer.hide();
    keepFocus(() => paint(a));
    toast({ title: `${a.name} disconnected` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    connect: (b) => { const a = byId(b.dataset['id']); if (a) startConnect(a); },
    configure: (b) => { const a = byId(b.dataset['id']); if (a) configure(a); },
    'cancel-connect': () => void connectDialog.close(),
    'confirm-connect': connect,
    disconnect,
    'save-config': () => {
      if (!current) return;
      settings.set(current.id, chosen());
      void drawer.hide();
      toast({ title: 'Settings saved', description: current.name, tone: 'success' });
    },
    clear,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run(button));
  }, on);

  return () => { off.abort(); stopShell(); };
}
