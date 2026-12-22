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
import type { BlogData } from './data';
import { closestTarget, refs } from '../../utils/dom';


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

  /* ---- Loading and error states: "Try again" shows the skeleton, then the posts ---- */
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reload = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; show(); }, 600);
  };

  /* ---- Subscribe ---- */
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    ref<PmResult>('done').description = `New posts go to ${address}, once a week at most.`;
    form.hidden = true;
    ref<PmResult>('done').hidden = false;
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  const actions: Record<string, () => void> = {
    clear: () => search.clear(),
    retry: reload,
    again: () => { form.reset(); email.value = ''; form.hidden = false; ref<PmResult>('done').hidden = true; email.focus(); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) actions[button.dataset['action'] ?? '']?.();
  }, on);

  show();
  return () => { clearTimeout(timer); off.abort(); };
}
