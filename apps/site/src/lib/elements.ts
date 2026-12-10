/**
 * Registers Prismora elements as pages show them. `@prismora/elements/define` registers every element, and every
 * page paid for all of them; this loads the modules of the tags a page has, also for markup that arrives later
 * (a demo, a template's new row, a page reached without a reload).
 */
// For each tag, the import of the module that registers it: written from the elements manifest (scripts/assets.ts).
import LOADERS from '#lib/generated/element-loaders.ts';

let everything: Promise<unknown> | undefined;
/** Every element: for a tag the manifest does not have, and for one whose module did not load. */
const defineAll = () => (everything ??= import('@prismora/elements/define'));

let icons: Promise<void> | undefined;
/**
 * Demos and templates name any icon (`icon-start="mail"`, `<pm-icon name="zap">`): each `<pm-icon>` fetches the
 * icon it names, on its own, the first time one asks. The site's own header draws its icons itself
 * (`#lib/site-icons.ts`) and needs none of it.
 */
const loadIconsByName = () =>
  (icons ??= Promise.all([import('@prismora/elements/icon'), import('@prismora/icons/lazy')]).then(([{ registerIconLoader }, { loadIcon }]) => registerIconLoader(loadIcon)));

/** Tags whose module has been asked for. */
const asked = new Set<string>();
/** Tags a page needs before it draws them (see {@link loadElements}). */
const wanted = new Set<string>();

/**
 * Load what the page shows now. Modules register their element when they are imported, each at its own moment;
 * the registrations are held until all of them are there and then made in one go, as `define` did, so a parent
 * never draws before the elements beside it exist.
 */
async function load(): Promise<void> {
  const waiting = [...document.querySelectorAll(':not(:defined)')].filter((el) => el.localName.startsWith('pm-'));
  const tags = [...new Set([...waiting.map((el) => el.localName), ...wanted])].filter((tag) => !asked.has(tag));
  wanted.clear();
  if (!tags.length) return;
  for (const tag of tags) asked.add(tag);
  const loads = new Set(tags.map((tag) => LOADERS[tag]).filter((module) => !!module));
  // Anything outside the site's own chrome (the header and the settings drawer, marked `data-site-chrome`) is a
  // component on show. `<pm-icon>` is drawn inside other elements (`icon-start`), where this cannot see it, so it
  // comes with the first of them.
  const shown = waiting.some((el) => !el.closest('[data-site-chrome]'));
  if (shown && LOADERS['pm-icon']) loads.add(LOADERS['pm-icon']);
  const named = shown ? loadIconsByName() : undefined;

  const held: Parameters<CustomElementRegistry['define']>[] = [];
  customElements.define = (...definition) => { held.push(definition); };
  try {
    await Promise.allSettled([...loads].map((module) => module()));
  } finally {
    // Back to the browser's own `define`, then everything that was held.
    delete (customElements as { define?: unknown }).define;
    for (const [tag, ...rest] of held) {
      try { if (!customElements.get(tag)) customElements.define(tag, ...rest); } catch (error) {
        // As text, so every browser's console (and the tests that read it) says which tag and why.
        console.error(`Could not define <${tag}>: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
      }
    }
  }
  // A tag the manifest does not have, or a module that did not load: register everything, as before.
  if (tags.some((tag) => !customElements.get(tag))) await defineAll().catch(() => { /* offline: the page stays as it was served */ });
  await named?.catch(() => { /* the icons did not load: elements work, named icons stay empty */ });
}

let running: Promise<void> | undefined;
let again = false;
/** One load at a time; markup that arrived meanwhile is looked at when it ends. */
function request(): Promise<void> {
  if (running) { again = true; return running; }
  // Callers do not wait on it (`void request()`): a load cut short (its frame or page going away, which Firefox reports
  // as a rejection with no reason) ends here, and a later request asks again for what is still missing.
  running = load().catch(() => {}).finally(() => {
    running = undefined;
    if (again) { again = false; void request(); }
  });
  return running;
}

/**
 * Every element, ahead of need. A visitor who moves on to a second page will see more of the elements, and a page
 * reached without a reload has no served markup that stands in while its elements load. Icons stay on demand: each
 * is a few hundred bytes, fetched when an element names it.
 */
export function registerAll(): void {
  void defineAll().catch(() => { /* offline: pages still load what they show */ });
  void loadIconsByName().catch(() => { /* named icons stay empty */ });
}

let watching = false;
/**
 * Register elements a page is about to draw, before it draws them: an element made once its definition exists is
 * built at once, where one made before and registered while it is being put in can be left plain by Safari.
 */
export function loadElements(...tags: string[]): Promise<void> {
  for (const tag of tags) if (!customElements.get(tag)) wanted.add(tag);
  void request();
  return Promise.all(tags.map((tag) => customElements.whenDefined(tag))).then(() => undefined);
}

/**
 * Register the elements in the page, and keep doing so as markup is added. The promise settles when the elements
 * that are in the page now are registered.
 */
export function registerElements(): Promise<void> {
  if (!watching) {
    watching = true;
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
