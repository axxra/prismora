/**
 * Behaviour of the documentation page: the filter narrows the navigation (in the sidebar and in the phone's menu),
 * "On this page" marks the section being read, choosing an older version says so, copied examples are confirmed,
 * and "Was this page helpful?" takes a yes, or a no with a reason.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site the version switch loads that version's page, and feedback is a request to your server.
 */
import type { PmNavGroup, PmNavItem } from '../../components/nav';
import type { PmTextarea } from '../../components/textarea';
import type { PmSelect } from '../../components/select';
import type { PmAlert } from '../../components/alert';
import type { PmDrawer } from '../../components/drawer';
import { toast } from '../../toast';
import { closestTarget, followHeadings, keepFocus, refs } from '../../utils/dom';
import type { DocsData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: DocsData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);

  /* ---- Filter the navigation: items that match, groups that still have one ---- */
  const filter = (field: Field, nav: HTMLElement, none: HTMLElement) => {
    const words = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const group of nav.querySelectorAll<PmNavGroup>('pm-nav-group')) {
      let inGroup = 0;
      for (const item of group.querySelectorAll<PmNavItem>('pm-nav-item')) {
        const label = `${item.label ?? ''} ${group.label ?? ''}`.toLowerCase();
        item.hidden = !words.every((w) => label.includes(w));
        if (!item.hidden) inGroup++;
      }
      group.hidden = inGroup === 0;
      shown += inGroup;
    }
    none.hidden = shown > 0;
  };
  for (const [field, nav, none] of [['filter', 'nav', 'none'], ['menu-filter', 'menu-nav', 'menu-none']] as const) {
    const input = ref<Field>(field);
    const run = () => filter(input, ref(nav), ref(none));
    input.addEventListener('pm-input', run, on);
    input.addEventListener('pm-clear', run, on);
  }
  // A page chosen in the phone's menu closes it.
  const menu = ref<PmDrawer>('menu');
  ref('menu-nav').addEventListener('click', (e) => { if (closestTarget<PmNavItem>(e, 'pm-nav-item')?.href) void menu.close(); }, on);

  /* ---- On this page follows the scroll position: the section scrolled up to where its link lands ---- */
  const body = ref('body');
  const stopFollowing = followHeadings(ref('toc'));

  /* ---- Version: an older one is announced above the page ---- */
  const version = ref<PmSelect>('version');
  version.addEventListener('pm-change', () => {
    const latest = version.value === data.versions[0];
    ref<PmAlert>('old-version').hidden = latest;
    ref('old-version-text').textContent = `You are reading the docs for version ${version.value}. Some of this page may not apply to the latest version.`;
    toast({ title: `Showing version ${version.value}`, id: 'docs-version' });
  }, on);

  /* ---- Copied examples ---- */
  body.addEventListener('pm-copy', () => toast({ title: 'Example copied', id: 'docs-copy' }), on);

  /* ---- Was this page helpful? ---- */
  const reason = ref<PmTextarea>('reason');
  const thanks = (text: string) => keepFocus(() => {
    ref('ask').hidden = true;
    ref('why').hidden = true;
    ref('thanks').hidden = false;
    ref('thanks').textContent = text;
  }, () => ref('thanks'));
  const actions: Record<string, () => void> = {
    'old-latest': () => { version.value = data.versions[0] ?? version.value; ref<PmAlert>('old-version').hidden = true; },
    yes: () => thanks('Thank you. Glad it helped.'),
    no: () => { ref('ask').hidden = true; ref('why').hidden = false; reason.focus(); },
    'send-reason': () => {
      reason.error = reason.value.trim().length >= 5 ? '' : 'Tell us in a few words what was missing.';
      if (reason.error) { reason.focus(); return; }
      thanks('Thank you. We read every answer.');
    },
  };
  ref<HTMLFormElement>('why').addEventListener('submit', (e) => { e.preventDefault(); actions['send-reason']?.(); }, on);
  reason.addEventListener('pm-input', () => { if (reason.error) reason.error = ''; }, on);
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => { stopFollowing(); off.abort(); };
}
