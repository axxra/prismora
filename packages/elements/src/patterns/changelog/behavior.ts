/**
 * Behaviour of the changelog: the kind filter and the search decide which changes show (a release with none is
 * hidden), older releases are shown on request or when a link jumps to one, and the subscribe form is checked.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site subscribing is a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import { closestTarget, keepFocus, prefersReducedMotion, refs } from '../../utils/dom';
import { request } from '../../utils/request';
import { type ChangelogData, subscribe } from './data';

export function setup(root: HTMLElement, data: ChangelogData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const kind = ref<PmSegmented>('kind');
  const search = ref<PmInput>('search');
  const articleOf = (version = '') => root.querySelector<HTMLElement>(`[data-version="${version}"]`);
  let older = false;

  const show = () => {
    const want = kind.value || 'all';
    const q = search.value.trim().toLowerCase();
    const filtering = want !== 'all' || q !== '';
    let shown = 0;
    data.releases.forEach((release) => {
      const article = articleOf(release.version);
      if (!article) return;
      let changes = 0;
      article.querySelectorAll<HTMLElement>('[data-kind]').forEach((row, i) => {
        const change = release.changes[i];
        if (!change) return;
        row.hidden = (want !== 'all' && change.kind !== want) || (q !== '' && !`${change.text} ${release.title}`.toLowerCase().includes(q));
        if (!row.hidden) changes++;
      });
      // A filter looks through every release; without one, the older ones wait for the button.
      article.hidden = changes === 0 || (release.older && !older && !filtering);
      if (!article.hidden) shown++;
    });
    ref<PmEmptyState>('none').hidden = shown > 0;
    ref('older-row').hidden = older || filtering;
  };
  kind.addEventListener('pm-change', show, on);
  search.addEventListener('pm-input', show, on);

  /* ---- Subscribe ---- */
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  const subscribed = ref<PmAlert>('subscribed');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    const sent = await request(() => subscribe(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    ref('subscribed-text').textContent = `Release notes go to ${address}.`;
    keepFocus(() => { form.hidden = true; subscribed.hidden = false; }, () => subscribed);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget(e, '[data-action]')?.dataset['action'];
    const all = () => { kind.value = 'all'; search.value = ''; show(); };
    // The button gives way to the releases it brought: the first of them has the focus then.
    if (action === 'older') keepFocus(() => { older = true; show(); }, () => articleOf(data.releases.find((release) => release.older)?.version));
    if (action === 'clear') keepFocus(all, () => search);
    if (action === 'unsubscribe') { subscribed.hidden = true; form.hidden = false; email.focus(); }
    // A link to a release that is not shown yet shows the older releases first.
    const jump = closestTarget(e, '[data-jump]');
    const release = jump && articleOf(jump.dataset['jump']);
    if (release) {
      e.preventDefault();
      older = true;
      all();
      release.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      release.tabIndex = -1;
      release.focus({ preventScroll: true });
    }
  }, on);

  return () => off.abort();
}
