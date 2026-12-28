/**
 * An id reference (`for="who"`, `popovertarget="menu"`) names an element in the tree it is written in: the document,
 * or the shadow root of the component that holds both. `document.getElementById` only sees the document, so from
 * inside a shadow root it finds nothing, or another component's element that happens to share the id.
 */
type Tree = Document | ShadowRoot;
const treeOf = (from: Element): Tree => {
  const root = from.getRootNode();
  return root instanceof ShadowRoot ? root : document;
};

/** The element `id` names for `from`: in its own tree first, then in the document (a trigger that is outside the shadow root). */
export function byId(from: Element, id: string | null | undefined): HTMLElement | null {
  if (!id) return null;
  return treeOf(from).getElementById(id) ?? document.getElementById(id);
}

/** The trees somebody watches for ids. */
const watched = new WeakMap<Tree, Set<VoidFunction>>();
/**
 * Calls `look` when something came into the tree `from` is in, left it, or got another id: what an id names can come
 * after the element that names it, and be replaced (a framework that draws a button anew). Gives back what ends it.
 */
export function watchIds(from: Element, look: VoidFunction): VoidFunction {
  const tree = treeOf(from);
  let looks = watched.get(tree);
  if (!looks) {
    const all = looks = new Set();
    watched.set(tree, all);
    const changes = new MutationObserver(() => {
      if (!all.size) { changes.disconnect(); watched.delete(tree); }
      for (const each of [...all]) each();
    });
    changes.observe(tree, { childList: true, subtree: true, attributeFilter: ['id'] });
  }
  const mine = looks.add(look);
  return () => { mine.delete(look); };
}

/**
 * The control that opens `target` with `popovertarget`: as the browser does, only one in the same tree counts. Of
 * several (one menu for the rows of a table) it is the first that `fits`, else the one in use: with the focus, or under
 * the mouse (Safari gives a pressed button no focus).
 */
export function invokerOf(target: Element, fits?: (el: HTMLElement) => boolean): HTMLElement | null {
  const all = target.id ? [...treeOf(target).querySelectorAll<HTMLElement>(`[popovertarget="${CSS.escape(target.id)}"]`)] : [];
  const used = (how: string) => all.find((el) => el.matches(how));
  return (fits ? all.find(fits) : used(':focus-within') ?? used(':hover') ?? all[0]) ?? null;
}

/** The id of the part of this page a link goes to (`#a%20b`, or the page's own address with that: `a b`); none for a link elsewhere. */
export function sectionOf(link: Element): string {
  const [address = '', id = ''] = (link.getAttribute('href') ?? '').split('#');
  if (address && link instanceof HTMLAnchorElement && (link.pathname !== location.pathname || link.host !== location.host)) return '';
  try { return decodeURIComponent(id); } catch { return id; }
}

/** The element an event came from, or its nearest ancestor that matches `selector`: what a delegated listener acts on. */
export function closestTarget<K extends keyof HTMLElementTagNameMap>(e: Event, selector: K): HTMLElementTagNameMap[K] | null;
export function closestTarget<T extends Element = HTMLElement>(e: Event, selector: string): T | null;
export function closestTarget(e: Event, selector: string): Element | null {
  return e.target instanceof Element ? e.target.closest(selector) : null;
}

/** Whether `at` is in `el`: the target of an event, or the place the focus goes to (none when it leaves the page). */
export const holds = (el: Node, at: EventTarget | null): boolean => at instanceof Node && el.contains(at);

/** The command of an invoker button (`command="--open"`). */
export const commandOf = (e: Event): unknown => Reflect.get(e, 'command');
