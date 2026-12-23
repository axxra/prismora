/**
 * Behaviour of the grouped settings screen: switches are saved with undo, push notifications off turns off the
 * switches that need them, a choice row opens a sheet of options and shows the one picked, the storage sheet
 * clears the cache, search narrows every group, and signing out asks first.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, rows by
 * `data-row`, switches by `data-setting`. In a real app each change is a request to your server.
 */
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmMeter } from '../../components/meter';
import type { PmList, PmListItem } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { type GroupedSettingsData, allRows, storageText } from './data';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';

type Switch = HTMLElement & { checked: boolean; disabled: boolean };

/** Switches that only mean something while push notifications are on. */
const NEEDS_PUSH = ['sound', 'quiet'];

export function setup(root: HTMLElement, data: GroupedSettingsData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const setting = (id: string) => part<Switch>(root, `[data-setting="${id}"]`);
  const headingOf = (id: string) => allRows(data.groups).find((r) => r.id === id)?.heading ?? id;

  /* ---- Switches: saved at once, with undo; push off turns off what depends on it ---- */
  // Read from the data at the start: the switches may not be defined yet when this runs.
  let push = allRows(data.groups).find((r) => r.id === 'push')?.on ?? true;
  const follow = () => {
    for (const id of NEEDS_PUSH) setting(id).disabled = !push;
  };
  root.addEventListener('pm-change', (e) => {
    const sw = closestTarget<Switch>(e, '[data-setting]');
    if (!sw) return;
    const now = sw.checked;
    if (sw.dataset['setting'] === 'push') push = now;
    follow();
    toast({
      id: 'setting',
      title: `${headingOf(sw.dataset['setting'] ?? '')} ${now ? 'on' : 'off'}`,
      action: { label: 'Undo', onClick: () => { sw.checked = !now; if (sw.dataset['setting'] === 'push') push = !now; follow(); } },
    });
  }, on);

  /* ---- Choices: a sheet of options; the row shows the one picked ---- */
  const sheet = ref<PmDialog>('choice');
  const group = ref<PmRadioGroup>('options');
  let open = '';
  const choose = (id: string) => {
    const choice = data.choices[id];
    if (!choice) return;
    open = id;
    sheet.setAttribute('heading', choice.title);
    group.setAttribute('label', choice.title);
    group.replaceChildren(...choice.options.map((option) => Object.assign(document.createElement('pm-radio'), { value: option, textContent: option })));
    group.value = root.querySelector(`[data-value="${id}"]`)?.textContent ?? '';
    void sheet.show();
  };
  const take = () => {
    void sheet.close();
    toast({ id: 'setting', title: `${data.choices[open]?.title}: ${group.value}`, tone: 'success' });
  };
  // A press takes a choice. The arrow keys go on from one to the next, and Enter takes the one they are at.
  let walks = false;
  group.addEventListener('pointerdown', () => { walks = false; }, on);
  group.addEventListener('keydown', (e) => { walks = e.key.startsWith('Arrow'); if (e.key === 'Enter') take(); }, on);
  group.addEventListener('pm-change', () => {
    const value = root.querySelector(`[data-value="${open}"]`);
    if (value) value.textContent = group.value;
    if (!walks) take();
  }, on);

  /* ---- Storage: the cache can be cleared ---- */
  let cache = data.storage.cache;
  const paintStorage = () => {
    const used = cache + data.storage.downloads;
    const meter = ref<PmMeter>('meter');
    meter.value = Math.round((used / data.storage.limit) * 100);
    meter.valueText = `${storageText(used)} of ${storageText(data.storage.limit)}`;
    ref('cache').textContent = storageText(cache);
    const value = root.querySelector('[data-value="storage"]');
    if (value) value.textContent = storageText(used);
    ref<PmButton>('clear-cache').disabled = cache === 0;
  };

  /* ---- Search narrows every group; a group with nothing left is hidden ---- */
  const search = ref<PmInput>('search');
  const narrow = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of root.querySelectorAll<HTMLElement>('[data-group]')) {
      let left = 0;
      for (const row of section.querySelectorAll<PmListItem>('[data-row]')) {
        const text = `${row.heading ?? ''} ${row.textContent} ${section.dataset['title']}`.toLowerCase();
        row.hidden = !words.every((w) => text.includes(w));
        if (!row.hidden) left++;
      }
      section.hidden = left === 0;
      shown += left;
    }
    ref<PmList>('profile').hidden = words.length > 0;
    ref<PmList>('account').hidden = words.length > 0;
    ref<PmEmptyState>('none').hidden = shown > 0;
  };
  search.addEventListener('pm-input', narrow, on);
  search.addEventListener('pm-clear', narrow, on);

  const confirm = ref<PmDialog>('sign-out');
  const actions: Record<string, (button: HTMLElement) => void> = {
    choose: (button) => {
      if (button.dataset['id'] === 'storage') { paintStorage(); void ref<PmDialog>('storage').show(); } else choose(button.dataset['id'] ?? '');
    },
    'clear-cache': () => {
      const freed = cache;
      cache = 0;
      paintStorage();
      toast({ title: `${storageText(freed)} cleared`, tone: 'success' });
    },
    'close-storage': () => void ref<PmDialog>('storage').close(),
    'sign-out': () => void confirm.show(),
    'cancel-sign-out': () => void confirm.close(),
    'confirm-sign-out': () => { void confirm.close(); toast({ title: 'Signed out', description: 'In your app this goes to the sign-in screen.' }); },
    'clear-search': () => { search.value = ''; narrow(); search.focus(); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  follow();
  paintStorage();
  return () => off.abort();
}
