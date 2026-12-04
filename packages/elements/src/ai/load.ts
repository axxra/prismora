/**
 * Loads the elements an answer uses, each the first time an answer needs it, so a page pays only for what it shows.
 * The standalone bundle already holds every element and is built without this table (see tools/build-elements.ts).
 */
const LOAD: Record<string, () => Promise<unknown>> = {
  'pm-accordion': () => import('../components/accordion'), 'pm-alert': () => import('../components/alert'), 'pm-avatar': () => import('../components/avatar'),
  'pm-badge': () => import('../components/badge'), 'pm-button': () => import('../components/button'), 'pm-card': () => import('../components/card'),
  'pm-chart': () => import('../components/chart'), 'pm-checkbox': () => import('../components/checkbox'), 'pm-code-block': () => import('../components/code-block'),
  'pm-date-picker': () => import('../components/date-picker'), 'pm-description-list': () => import('../components/description-list'), 'pm-divider': () => import('../components/divider'),
  'pm-image': () => import('../components/image'), 'pm-input': () => import('../components/input'), 'pm-list': () => import('../components/list'),
  'pm-progress': () => import('../components/progress'), 'pm-radio-group': () => import('../components/radio-group'), 'pm-rating': () => import('../components/rating'),
  'pm-result': () => import('../components/result'), 'pm-select': () => import('../components/select'), 'pm-slider': () => import('../components/slider'),
  'pm-stat': () => import('../components/stat'), 'pm-status': () => import('../components/status'), 'pm-steps': () => import('../components/steps'),
  'pm-switch': () => import('../components/switch'), 'pm-table': () => import('../components/table'), 'pm-tabs': () => import('../components/tabs'),
  'pm-textarea': () => import('../components/textarea'), 'pm-timeline': () => import('../components/timeline'),
};
const asked = new Set<string>();
/** Load the element with this tag, unless it is defined or on its way. */
export const need = (tag: string): void => {
  if (asked.has(tag) || customElements.get(tag)) return;
  asked.add(tag);
  void LOAD[tag]?.().catch(() => asked.delete(tag));
};
