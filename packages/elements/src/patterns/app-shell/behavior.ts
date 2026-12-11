/**
 * Behaviour of the app shell: the workspace switcher (in the sidebar, and in the bar beside a phone's tab bar) and
 * the command palette (⌘K / Ctrl+K, or the search field in the bar). Pages and recent items in the palette open by
 * themselves; its actions and workspaces run here. Every application template starts this from its own
 * `behavior.ts`, so the shell works the same on every page.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, workspaces by `data-workspace`.
 */
import type { PmCommand } from '../../components/command';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { copyText, hotkeyLabel } from '../../utils/dom';
import { type ShellData, data as sample } from './data';

export function setup(root: HTMLElement, data: ShellData = sample): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const refs = <T extends HTMLElement = HTMLElement>(name: string) => [...root.querySelectorAll<T>(`[data-ref="${name}"]`)];
  const palette = refs<PmCommand>('palette')[0];
  let current = data.current;

  /* ---- The shortcut as this keyboard writes it: ⌘K on Apple devices, Ctrl+K elsewhere ---- */
  for (const key of refs('shortcut')) key.textContent = hotkeyLabel(palette?.shortcut || 'mod+k');

  /* ---- Workspaces: the buttons, the menu and the palette all follow the one picked ---- */
  const pick = (id: string) => {
    const workspace = data.workspaces.find((w) => w.id === id);
    if (!workspace || id === current) return;
    current = id;
    for (const button of refs('workspace')) button.querySelector('pm-avatar')?.setAttribute('name', workspace.name);
    for (const name of refs('workspace-name')) name.textContent = workspace.name;
    for (const item of root.querySelectorAll<HTMLElement>('[role="menuitemradio"][data-workspace]')) item.setAttribute('aria-checked', String(item.dataset['workspace'] === id));
    for (const item of root.querySelectorAll<HTMLElement>('pm-command-item[data-workspace]')) item.toggleAttribute('disabled', item.dataset['workspace'] === id);
    const people = `${workspace.members} ${workspace.members === 1 ? 'member' : 'members'}`;
    toast({ title: `Switched to ${workspace.name}`, description: `${workspace.plan} plan, ${people}.`, tone: 'success' });
  };
  for (const menu of refs('workspace-menu')) {
    menu.addEventListener('pm-select', (e) => {
      const id = (e as CustomEvent<{ item: HTMLElement }>).detail.item.dataset['workspace'];
      if (id) pick(id);
    }, on);
  }

  /* ---- Palette actions: they run once the palette has closed, so focus goes where the action puts it ---- */
  const actions: Record<string, () => void> = {
    'copy-link': () => {
      void copyText(location.href).then((ok) => toast(ok ? { title: 'Link copied', tone: 'success' } : { title: 'The link could not be copied', description: location.href, tone: 'danger' }));
    },
    display: () => root.querySelector<PmDialog>('#display-settings')?.show(),
  };
  palette?.addEventListener('pm-select', (e) => {
    const { value } = (e as CustomEvent<{ value: string }>).detail;
    const workspace = /^workspace:(.+)$/.exec(value)?.[1];
    const run = workspace ? () => pick(workspace) : actions[value];
    if (run) palette.addEventListener('pm-close', run, { once: true, signal: off.signal });
  }, on);

  return () => off.abort();
}
