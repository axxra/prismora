/**
 * Behaviour of the 404 page: it shows the address that was not found, searches the site's pages as you type (the
 * main pages show when the field is empty), goes back, and reports the broken link once.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site, reporting is a request to your server with the address and the page the visitor came from.
 */
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import type { NotFoundData } from './data';
import { closestTarget, refs } from '../../utils/dom';

export function setup(root: HTMLElement, data: NotFoundData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);

  ref('path').textContent = location.pathname;
  ref('path-row').hidden = false;

  /* ---- Search: the main pages when empty, every page that matches otherwise ---- */
  const search = ref<PmInput>('search');
  const rows = [...ref<PmList>('pages').querySelectorAll<HTMLElement>('pm-list-item')];
  const show = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    rows.forEach((row, i) => {
      const page = data.pages[i];
      if (!page) return;
      const text = `${page.title} ${page.text}`.toLowerCase();
      row.hidden = words.length ? !words.every((word) => text.includes(word)) : page.extra;
      if (!row.hidden) shown++;
    });
    ref('none').hidden = shown > 0;
  };
  search.addEventListener('pm-input', show, on);
  ref<HTMLFormElement>('form').addEventListener('submit', (e) => { e.preventDefault(); show(); }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'back') history.back();
    if (action === 'report') {
      Object.assign(ref<PmButton>('report'), { disabled: true, textContent: 'Reported. Thank you.' });
      toast({ title: 'Broken link reported', description: `We will fix the link to ${location.pathname}.`, tone: 'success' });
    }
  }, on);

  return () => off.abort();
}
