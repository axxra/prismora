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
  (icons ??= import('@prismora/elements/icon').then(({ registerIconLoader }) =>
    registerIconLoader(async (name) => (await import('@prismora/icons/lazy')).loadIcon(name))));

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

/** Upgrade a deferred control on its first activation, preserving the triggering action.
 * The element may belong to a page that was left while the module loaded. */
export async function activate<E extends Element>(el: E | null | undefined, run: (el: E) => void): Promise<void> {
  if (!el || (!customElements.get(el.localName) && !await ensure(el.localName)) || !el.isConnected) return;
  if (el.hasAttribute('data-defer-elements')) {
    el.removeAttribute('data-defer-elements');
    void request([el]);
  }
  run(el);
}

const desktopControls = '[data-site-chrome] .site-wide-only';
let wide: MediaQueryList | undefined;

/** The CSS breakpoint for the header's version menu and theme switch. */
export const wideHeader = () => (wide ??= matchMedia('(width >= 60rem)'));

async function request(roots: Iterable<Document | Element>): Promise<void> {
  const tags = new Set<string>();
  let named = false;
  const collect = (el: Element) => {
    const tag = el.localName;
    if (!LOADERS[tag] || el.closest('[data-defer-elements]')) return;
    if (!wideHeader().matches && el.closest(desktopControls)) return;
    tags.add(tag);
    if (!el.closest('[data-site-chrome]')) named = true;
  };
  for (const root of roots) {
    if (root instanceof Element) {
      if (!root.isConnected) continue;
      if (root.matches(':not(:defined)')) collect(root);
    }
    for (const el of root.querySelectorAll(':not(:defined)')) collect(el);
  }
  if (!tags.size) return;
  // Some named icons only exist inside a shadow root.
  if (named) {
    tags.add('pm-icon');
    void loadIconsByName().catch(() => { icons = undefined; });
  }
  // A few at a time, each in a task of its own: asking for a module and the files it needs takes a slow phone some
  // milliseconds, and the page can answer in between.
  const wanted = [...tags];
  const asked: Promise<boolean>[] = [];
  while (wanted.length) {
    if (asked.length) await new Promise((next) => { setTimeout(next); });
    asked.push(loadElements(...wanted.splice(0, 3)));
  }
  await Promise.all(asked);
}

let watching = false;
/**
 * Register the elements in the page, and keep doing so as markup is added. The promise settles when the elements
 * that are in the page now are registered.
 */
export function registerElements(root: Document | Element = document): Promise<void> {
  if (!watching) {
    watching = true;
    // A narrow first visit can become a desktop visit without navigating.
    wideHeader().addEventListener('change', ({ matches }) => {
      if (matches) void request(document.querySelectorAll(desktopControls));
    });
    window.addEventListener('online', () => {
      void request([document]);
      if (!icons && document.querySelector('pm-icon, [icon-start], [icon-end]')) {
        void loadIconsByName().catch(() => { icons = undefined; });
      }
    });
    // Only what was added is looked at here: pages add nodes all the time (a search, a chart, a ticking demo).
    new MutationObserver((records) => {
      const roots = new Set<Element>();
      for (const record of records) {
        for (const node of record.addedNodes) if (node instanceof Element) roots.add(node);
      }
      if (roots.size) void request(roots);
    })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
  return request([root]);
}

/**
 * A Prismora button's press (pm-button, pm-fab), as behaviour for the element: `ref={attach(press(fn))}`. The
 * button inside answers the keyboard and the click comes out of it.
 */
export const press = (fn: () => void) => (el: Element) => {
  el.addEventListener('click', fn);
  return () => el.removeEventListener('click', fn);
};
