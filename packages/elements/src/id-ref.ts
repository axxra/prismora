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

/** The control that opens `target` with `popovertarget`: as the browser does, only one in the same tree counts. */
export function invokerOf(target: Element): HTMLElement | null {
  return target.id ? treeOf(target).querySelector<HTMLElement>(`[popovertarget="${CSS.escape(target.id)}"]`) : null;
}
