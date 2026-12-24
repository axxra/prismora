/**
 * Behaviour of the blog index: the category switch and the filter bar's search narrow the posts, the pages follow what is left,
 * an empty result offers to clear the filters, "Try again" leaves the error state, and the subscribe form is checked.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real site the filters would ask your CMS for the posts, and subscribing is a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmResult } from '../../components/result';
import type { PmPagination } from '../../components/pagination';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import { type BlogData, reload, subscribe } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: BlogData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  const category = ref<PmSegmented>('category');
  const search = ref<HTMLElement & { value?: string; active: number; clear(): void }>('search');
  const pager = ref<PmPagination>('pages');
  let page = 1;

  /* ---- Filters, search and pages ---- */
  const matches = () => {
    // Read before the filter bar is defined, its value is not there yet.
    const words = (search.value ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
    const want = category.value || 'all';
    return data.posts.filter((p) => (want === 'all' || p.category === want)
      && words.every((w) => `${p.title} ${p.excerpt} ${p.author} ${p.category}`.toLowerCase().includes(w)));
  };
  const show = () => {
    const found = matches();
    const pages = Math.max(1, Math.ceil(found.length / data.pageSize));
    page = Math.min(page, pages);
    const onPage = new Set(found.slice((page - 1) * data.pageSize, page * data.pageSize).map((p) => p.slug));
    for (const card of root.querySelectorAll<HTMLElement>('[data-slug]')) card.hidden = !onPage.has(card.dataset['slug'] ?? '');
    pager.pages = pages;
    pager.page = page;
    pager.hidden = pages < 2;
    const filtered = found.length !== data.posts.length;
    ref('summary').textContent = filtered ? `${found.length} of ${data.posts.length} posts` : `${data.posts.length} posts`;
    search.active = category.value && category.value !== 'all' ? 1 : 0;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = found.length ? 'ready' : 'empty';
  };
  const restart = () => { page = 1; show(); };
  category.addEventListener('pm-change', restart, on);
  search.addEventListener('pm-search', restart, on);
  // "Clear all" of the filter bar empties the search itself; the category is ours to reset.
  search.addEventListener('pm-clear', () => { category.value = 'all'; restart(); }, on);
  pager.addEventListener('pm-change', (e) => {
    page = e.detail.page;
    show();
    ref('posts-title').scrollIntoView({ block: 'start' });
  }, on);

  const retry = async () => { if ((await request(reload, { region, signal: off.signal })).ok) show(); };

  /* ---- Subscribe ---- */
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  const done = ref<PmResult>('done');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    const sent = await request(() => subscribe(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    done.description = `New posts go to ${address}, once a week at most.`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  const actions: Record<string, () => void> = {
    clear: () => search.clear(),
    retry: () => void retry(),
    again: () => { form.reset(); email.value = ''; form.hidden = false; done.hidden = true; email.focus(); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  show();
  return () => off.abort();
}
