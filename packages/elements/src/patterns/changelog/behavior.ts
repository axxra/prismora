/**
 * Behaviour of the changelog: the kind filter and the search decide which changes show (a release with none is
 * hidden), older releases are shown on request or when a link jumps to one, and the subscribe form is checked.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site subscribing is a request to your server.
 */
import { prefersReducedMotion } from '../../utils/dom';
import type { ChangelogData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: ChangelogData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const kind = ref<Field>('kind');
  const search = ref<Field>('search');
  let older = false;

  const show = () => {
    const want = kind.value || 'all';
    const q = search.value.trim().toLowerCase();
    const filtering = want !== 'all' || q !== '';
    let shown = 0;
    data.releases.forEach((release) => {
      const article = root.querySelector<HTMLElement>(`[data-version="${release.version}"]`);
      if (!article) return;
      let changes = 0;
      article.querySelectorAll<HTMLElement>('[data-kind]').forEach((row, i) => {
        const change = release.changes[i]!;
        row.hidden = (want !== 'all' && change.kind !== want) || (q !== '' && !`${change.text} ${release.title}`.toLowerCase().includes(q));
        if (!row.hidden) changes++;
      });
      // A filter looks through every release; without one, the older ones wait for the button.
      article.hidden = changes === 0 || (release.older && !older && !filtering);
      if (!article.hidden) shown++;
    });
    ref('none').hidden = shown > 0;
    ref('older-row').hidden = older || filtering;
  };
  kind.addEventListener('pm-change', show, on);
  search.addEventListener('pm-input', show, on);

  /* ---- Subscribe ---- */
  const email = ref<Field>('email');
  const form = ref<HTMLFormElement>('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    ref('subscribed-text').textContent = `Release notes go to ${address}.`;
    form.hidden = true;
    ref('subscribed').hidden = false;
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  root.addEventListener('click', (e) => {
    const target = e.target as Element;
    const action = target.closest<HTMLElement>('[data-action]')?.dataset['action'];
    if (action === 'older') { older = true; show(); }
    if (action === 'clear') { kind.value = 'all'; search.value = ''; show(); }
    if (action === 'unsubscribe') { ref('subscribed').hidden = true; form.hidden = false; email.focus(); }
    // A link to a release that is not shown yet shows the older releases first.
    const jump = target.closest<HTMLElement>('[data-jump]');
    if (jump) {
      e.preventDefault();
      older = true;
      kind.value = 'all';
      search.value = '';
      show();
      const heading = root.querySelector<HTMLElement>(`[data-version="${jump.dataset['jump']}"]`);
      heading?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    }
  }, on);

  return () => off.abort();
}
