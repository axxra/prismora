/**
 * Behaviour of the help centre: typing searches every article, a topic opens its articles, "All topics" goes back,
 * and each question records whether it helped.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * With many articles, replace the filter in `show` with a request to your search service.
 */
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { HelpData } from './data';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';

export function setup(root: HTMLElement, data: HelpData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const search = ref<PmInput>('search');
  const rows = [...ref<PmList>('articles').querySelectorAll<HTMLElement & { heading: string }>('[data-category]')];
  let category = '';

  /** The topics, or the articles of one topic, or the articles that match the search. */
  const show = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const listing = words.length > 0 || category !== '';
    ref('categories').hidden = listing;
    ref('results').hidden = !listing;
    if (!listing) return;
    let shown = 0;
    rows.forEach((row, i) => {
      const article = data.articles[i];
      if (!article) return;
      const text = article.title.toLowerCase();
      row.hidden = words.length ? !words.every((word) => text.includes(word)) : article.category !== category;
      if (!row.hidden) shown++;
    });
    const topic = data.categories.find((c) => c.id === category)?.title;
    ref('results-title').textContent = words.length ? `${shown} ${shown === 1 ? 'article' : 'articles'} for “${search.value.trim()}”` : (topic ?? 'Articles');
    ref<PmList>('articles').hidden = shown === 0;
    ref<PmEmptyState>('none').hidden = shown > 0;
  };
  search.addEventListener('pm-input', () => { category = ''; show(); }, on);
  ref<HTMLFormElement>('search-form').addEventListener('submit', (e) => { e.preventDefault(); show(); }, on);

  const actions: Record<string, (button: HTMLElement) => void> = {
    category: (button) => {
      category = button.dataset['category'] ?? '';
      search.value = '';
      show();
      // The list replaces the topics: move focus to its heading so a screen reader says where it is.
      Object.assign(ref('results-title'), { tabIndex: -1 }).focus();
    },
    all: () => { category = ''; search.value = ''; show(); },
    helpful: (button) => {
      const row = button.parentElement;
      if (!row) return;
      const yes = button.dataset['answer'] === 'yes';
      part(row, '[data-thanks]').textContent = yes ? 'Thanks for telling us.' : 'Sorry about that. We will improve this answer. Support is below if you need a person.';
      for (const other of row.querySelectorAll<HTMLElement>('[data-action="helpful"]')) other.hidden = true;
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  return () => off.abort();
}
