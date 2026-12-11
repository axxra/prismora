/**
 * Behaviour of the documentation page: the filter narrows the navigation (in the sidebar and in the phone's menu),
 * "On this page" marks the section being read, choosing an older version says so, copied examples are confirmed,
 * and "Was this page helpful?" takes a yes, or a no with a reason.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site the version switch loads that version's page, and feedback is a request to your server.
 */
import type { PmDrawer } from '../../components/drawer';
import { toast } from '../../toast';
import type { DocsData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: DocsData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;

  /* ---- Filter the navigation: items that match, groups that still have one ---- */
  const filter = (field: Field, nav: HTMLElement, none: HTMLElement) => {
    const words = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const group of nav.querySelectorAll<HTMLElement>('pm-nav-group')) {
      let inGroup = 0;
      for (const item of group.querySelectorAll<HTMLElement>('pm-nav-item')) {
        const label = `${item.getAttribute('label')} ${group.getAttribute('label')}`.toLowerCase();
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
  ref('menu-nav').addEventListener('click', (e) => { if ((e.target as Element).closest('pm-nav-item[href]')) void menu.close(); }, on);

  /* ---- On this page follows the scroll position ---- */
  const body = ref('body');
  const links = [...ref('toc').querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
  const headings = data.sections.map((section) => body.querySelector<HTMLElement>(`#${section.id}`));
  const follow = () => {
    // The section being read is the last heading above the upper third of the screen.
    let current = 0;
    headings.forEach((heading, i) => { if (heading && heading.getBoundingClientRect().top < innerHeight / 3) current = i; });
    links.forEach((link, i) => { if (i === current) link.setAttribute('aria-current', 'location'); else link.removeAttribute('aria-current'); });
  };
  // Capture, so it also follows a scrolling container the page may sit in.
  document.addEventListener('scroll', follow, { passive: true, capture: true, signal: off.signal });
  addEventListener('resize', follow, on);
  follow();

  /* ---- Version: an older one is announced above the page ---- */
  const version = ref<Field>('version');
  version.addEventListener('pm-change', () => {
    const latest = version.value === data.versions[0];
    ref('old-version').hidden = latest;
    ref('old-version-text').textContent = `You are reading the docs for version ${version.value}. Some of this page may not apply to the latest version.`;
    toast({ title: `Showing version ${version.value}`, id: 'docs-version' });
  }, on);

  /* ---- Copied examples ---- */
  body.addEventListener('pm-copy', () => toast({ title: 'Example copied', id: 'docs-copy' }), on);

  /* ---- Was this page helpful? ---- */
  const reason = ref<Field>('reason');
  const thanks = (text: string) => {
    ref('ask').hidden = true;
    ref('why').hidden = true;
    ref('thanks').hidden = false;
    ref('thanks').textContent = text;
  };
  const actions: Record<string, () => void> = {
    'old-latest': () => { version.value = data.versions[0]!; ref('old-version').hidden = true; },
    yes: () => thanks('Thank you. Glad it helped.'),
    no: () => { ref('ask').hidden = true; ref('why').hidden = false; reason.focus(); },
    'send-reason': () => {
      reason.error = reason.value.trim().length >= 5 ? '' : 'Tell us in a few words what was missing.';
      if (reason.error) { reason.focus(); return; }
      thanks('Thank you. We read every answer.');
    },
  };
  ref<HTMLFormElement>('why').addEventListener('submit', (e) => { e.preventDefault(); actions['send-reason']!(); }, on);
  reason.addEventListener('pm-input', () => { if (reason.error) reason.error = ''; }, on);
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) actions[button.dataset['action']!]?.();
  }, on);

  return () => off.abort();
}
