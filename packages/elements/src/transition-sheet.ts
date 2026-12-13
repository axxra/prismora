import { type CSSResult, unsafeCSS } from '@lit/reactive-element/css-tag.js';

/**
 * Sheets of transitions, in their place in an element's styles but not part of the first render, where nothing
 * moves: each place starts empty and is filled when the page is idle, or when something first opens or closes, in
 * every root that adopted it at once and in its place in the cascade (before the sheets that give a role its values).
 */
const fills: (() => Promise<void>)[] = [];
function later(get: () => Promise<{ default: CSSResult }>): CSSResult {
  const place = unsafeCSS('');
  fills.push(() => get().then((m) => { place.styleSheet?.replaceSync(m.default.cssText); }));
  return place;
}
/** styles/transition: the choices of `transition` and every role's times. */
export const transitionSheet = /* @__PURE__ */ later(() => import('./styles/transition'));
/** styles/transition-region: how a region (an accordion item, a collapsible) moves when it is not expanded. */
export const regionSheet = /* @__PURE__ */ later(() => import('./styles/transition-region'));

let filling: Promise<unknown> | undefined;
/** Fill the transition sheets (once). */
export function loadTransitionSheet(): Promise<unknown> {
  return (filling ??= Promise.all(fills.map((fill) => fill())));
}
if (typeof window !== 'undefined') {
  const idle = () => void loadTransitionSheet();
  if ('requestIdleCallback' in window) requestIdleCallback(idle);
  else setTimeout(idle);
}
