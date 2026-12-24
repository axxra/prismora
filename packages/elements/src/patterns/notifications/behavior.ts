/**
 * Behaviour of the notification centre: the filter and the topics decide which rows show, rows are marked read or
 * unread and dismissed (with undo), "Mark all read" can be undone, and the unread count follows all of it.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, rows by `data-id`.
 * In a real app each change is a request to your server.
 */
import type { PmIndicator } from '../../components/indicator';
import type { PmSwitch } from '../../components/switch';
import type { PmSegmented } from '../../components/segmented';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAlert } from '../../components/alert';
import { toast } from '../../toast';
import type { NotificationsData } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';

export function setup(root: HTMLElement, data: NotificationsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const filter = ref<PmSegmented>('filter');
  const topics = ref<PmCheckboxGroup>('topics');
  const state = new Map(data.groups.flatMap((group) => group.items).map((item) => [item.id, { unread: item.unread, gone: false }]));
  const row = (id: string) => root.querySelector<HTMLElement>(`[data-id="${id}"]`);

  /* ---- Everything follows the state, the filter and the topics ---- */
  const paint = () => {
    const want = filter.value || 'all';
    const shown = new Set((topics.value ?? data.shown).split(',').filter(Boolean));
    let unread = 0;
    let visible = 0;
    for (const [id, item] of state) {
      const el = row(id);
      if (!el) continue;
      if (item.unread && !item.gone) unread++;
      el.hidden = item.gone || !shown.has(el.dataset['kind'] ?? '') || (want === 'unread' && !item.unread) || (want === 'read' && item.unread);
      if (!el.hidden) visible++;
      part<PmIndicator>(el, 'pm-indicator').dot = item.unread;
      const toggle = part<HTMLElement & { label: string; iconStart: string }>(el, '[data-action="toggle"]');
      Object.assign(toggle, item.unread ? { label: 'Mark as read', iconStart: 'mail-open' } : { label: 'Mark as unread', iconStart: 'mail' });
    }
    for (const section of root.querySelectorAll<HTMLElement>('[data-day]')) section.hidden = !section.querySelector('[data-id]:not([hidden])');
    ref<PmEmptyState>('none').hidden = visible > 0;
    ref<PmBadge>('unread').textContent = `${unread} unread`;
    ref<PmBadge>('unread').hidden = unread === 0;
    ref<PmButton>('read-all').disabled = unread === 0;
  };
  filter.addEventListener('pm-change', paint, on);
  topics.addEventListener('pm-change', paint, on);

  /* ---- Pause ---- */
  const pause = ref<PmSwitch>('pause');
  const showPause = () => { ref<PmAlert>('paused').hidden = !pause.checked; };
  pause.addEventListener('pm-change', showPause, on);

  const actions: Record<string, (id?: string) => void> = {
    toggle: (id) => { const item = state.get(id ?? ''); if (item) { item.unread = !item.unread; paint(); } },
    dismiss: (id) => {
      const item = state.get(id ?? '');
      if (!item) return;
      item.gone = true;
      paint();
      toast({ title: 'Notification dismissed', action: { label: 'Undo', onClick: () => { item.gone = false; paint(); } }, duration: 6000, id: `dismissed-${id}` });
    },
    'read-all': () => {
      const were = [...state.values()].filter((item) => item.unread && !item.gone);
      for (const item of were) item.unread = false;
      paint();
      toast({ title: `${were.length} marked as read`, action: { label: 'Undo', onClick: () => { for (const item of were) item.unread = true; paint(); } }, duration: 6000, id: 'read-all' });
    },
    'show-all': () => { filter.value = 'all'; topics.value = data.shown; paint(); },
    resume: () => { pause.checked = false; showPause(); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button.closest<HTMLElement>('[data-id]')?.dataset['id']));
  }, on);

  customElements.whenDefined('pm-checkbox-group').then(() => { if (!off.signal.aborted) paint(); });
  return () => { off.abort(); stopShell(); };
}
