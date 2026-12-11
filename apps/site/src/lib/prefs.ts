import type { ThemeState } from '@prismora/elements/theme';

/** The choices a state holds, as text: the ones that are set, in a fixed order (a style control by its name). */
const choices = (state: ThemeState): string => {
  const { tune, ...rest } = state;
  const set = (entries: [string, unknown][]) => entries.filter(([, value]) => value !== null && value !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return JSON.stringify([set(Object.entries(rest)), set(Object.entries(tune ?? {}))]);
};

/**
 * Whether two sets of saved display choices are the same. A choice that is not there is one that is null: the site
 * starts from `{ mode: 'system', theme: null }` and a `ThemeController` names every choice.
 */
export function samePrefs(a: ThemeState, b: ThemeState): boolean {
  return choices(a) === choices(b);
}
