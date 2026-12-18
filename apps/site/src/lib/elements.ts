/**
 * Registers Prismora elements as pages show them. `@prismora/elements/define` registers every element, and every
 * page paid for all of them; this loads the modules of the tags a page has, also for markup that arrives later
 * (a demo, a template's new row, a page reached without a reload).
 */
// For each tag, the import of the module that registers it: written from the elements manifest (scripts/assets.ts).
import LOADERS from '#lib/generated/element-loaders.ts';

let icons: Promise<void> | undefined;
/**
 * Demos and templates name any icon (`icon-start="mail"`, `<pm-icon name="zap">`): each `<pm-icon>` fetches the
 * group containing its icon on demand. The site's own header draws its icons itself
 * (`#lib/site-icons.ts`) and needs none of it.
 */
const loadIconsByName = () =>
  (icons ??= Promise.all([import('@prismora/elements/icon'), import('@prismora/icons/lazy')]).then(([{ registerIconLoader }, { loadIcon }]) => registerIconLoader(loadIcon)));

// A definition belongs to its own module. Never intercept unrelated custom element registrations.
const pending = new Map<string, Promise<boolean>>();
function ensure(tag: string): Promise<boolean> {
  if (customElements.get(tag)) return Promise.resolve(true);
  const load = LOADERS[tag];
  if (!load || !tag.startsWith('pm-')) return Promise.resolve(false);
  const active = pending.get(tag);
  if (active) return active;
  const task = load().then(() => !!customElements.get(tag), () => false).finally(() => pending.delete(tag));
  pending.set(tag, task);
  return task;
}

/** Settle even when a module is unavailable. A subsequent request can try again. */
export async function loadElements(...tags: string[]): Promise<boolean> {
  return (await Promise.all(tags.map(ensure))).every(Boolean);
}

async function request(): Promise<void> {
  const tags = new Set<string>();
  let named = false;
  for (const el of document.querySelectorAll(':not(:defined)')) {
    const tag = el.localName;
    if (!LOADERS[tag] || el.closest('[data-defer-elements]')) continue;
    tags.add(tag);
    if (!el.closest('[data-site-chrome]')) named = true;
  }
  // Some named icons only exist inside a shadow root.
  if (named) {
    tags.add('pm-icon');
    void loadIconsByName().catch(() => { icons = undefined; });
  }
  await loadElements(...tags);
}

let watching = false;
/**
 * Register the elements in the page, and keep doing so as markup is added. The promise settles when the elements
 * that are in the page now are registered.
 */
export function registerElements(): Promise<void> {
  if (!watching) {
    watching = true;
    window.addEventListener('online', () => {
      void request();
      if (!icons && document.querySelector('pm-icon, [icon-start], [icon-end]')) {
        void loadIconsByName().catch(() => { icons = undefined; });
      }
    });
    // Only what was added is looked at here: pages add nodes all the time (a search, a chart, a ticking demo).
    const waits = (node: Node) => node instanceof Element && (node.matches(':not(:defined)') || !!node.querySelector(':not(:defined)'));
    new MutationObserver((records) => { if (records.some((record) => [...record.addedNodes].some(waits))) void request(); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  return request();
}

/**
 * A Prismora button's press (pm-button, pm-fab), as behaviour for the element: `ref={attach(press(fn))}`. The
 * button inside answers the keyboard and the click comes out of it.
 */
export const press = (fn: () => void) => (el: Element) => {
  el.addEventListener('click', fn);
  return () => el.removeEventListener('click', fn);
};
