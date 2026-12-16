/**
 * Behaviour of the about page: the department switch narrows the team, says how many people are shown, and shows an
 * empty state with a way to the open roles when a department has nobody yet. The figures count up and the menu
 * opens by themselves.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 */
import type { PmSegmented } from '../../components/segmented';
import type { PmEmptyState } from '../../components/empty-state';
import type { AboutData } from './data';
import { closestTarget, refs } from '../../utils/dom';


export function setup(root: HTMLElement, data: AboutData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const department = ref<PmSegmented>('department');

  const show = () => {
    const want = department.value || 'all';
    let shown = 0;
    for (const card of root.querySelectorAll<HTMLElement>('[data-ref="team"] [data-department]')) {
      card.hidden = want !== 'all' && card.dataset['department'] !== want;
      if (!card.hidden) shown++;
    }
    const label = data.departments.find((d) => d.value === want)?.label ?? want;
    ref('team-count').textContent = want === 'all' ? `${shown} people` : `${shown} ${shown === 1 ? 'person' : 'people'} in ${label}`;
    ref('team').hidden = shown === 0;
    const empty = ref<PmEmptyState>('no-team');
    empty.heading = `Nobody in ${label} yet`;
    empty.hidden = shown > 0;
  };
  department.addEventListener('pm-change', show, on);
  root.addEventListener('click', (e) => {
    if (!closestTarget(e, '[data-action="everyone"]')) return;
    department.value = 'all';
    show();
    department.focus();
  }, on);

  return () => off.abort();
}
