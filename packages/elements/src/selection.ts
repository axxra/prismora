/** What is selected near an element that may stand in a shadow tree: of such a tree the document tells only where it hangs. */

/** A selection: the points it was made from and to. */
export interface Points { anchor: Node; anchorOffset: number; focus: Node; focusOffset: number }

/** The last offset there is in a node. */
export const lengthOf = (n: Node) => (n instanceof CharacterData ? n.length : n.childNodes.length);

/** The page answers for what is inside a shadow root only when it is given that root. */
function rootsAround(node: Node): { shadowRoots: ShadowRoot[] } {
  const root = node.getRootNode();
  return { shadowRoots: root instanceof ShadowRoot ? [root] : [] };
}

/** The selection, when it is inside this element. */
export function selectionIn(root: Node): Points | undefined {
  const selection = document.getSelection();
  // Safari keeps the old offset when the content of the node was replaced: it can lie behind the last one.
  const inside = (anchor: Node | null, anchorOffset: number, focus: Node | null, focusOffset: number): Points | undefined =>
    (anchor && focus && root.contains(anchor) && root.contains(focus) ? { anchor, anchorOffset: Math.min(anchorOffset, lengthOf(anchor)), focus, focusOffset: Math.min(focusOffset, lengthOf(focus)) } : undefined);
  const roots = rootsAround(root);
  const range = roots.shadowRoots.length ? selection?.getComposedRanges?.(roots)[0] : undefined;
  if (!selection || !range) return selection ? inside(selection.anchorNode, selection.anchorOffset, selection.focusNode, selection.focusOffset) : undefined;
  const { startContainer: start, startOffset, endContainer: end, endOffset } = range;
  return selection.direction === 'backward' ? inside(end, endOffset, start, startOffset) : inside(start, startOffset, end, endOffset);
}

/** What is selected in the tree this node stands in, from the first point to the last. */
export function rangeNear(node: Node): Range | undefined {
  const at = selectionIn(node.getRootNode());
  if (!at) return undefined;
  const range = document.createRange();
  range.setStart(at.anchor, at.anchorOffset);
  if (range.comparePoint(at.focus, at.focusOffset) < 0) range.setStart(at.focus, at.focusOffset);
  else range.setEnd(at.focus, at.focusOffset);
  return range;
}

/** The caret for a point of the window. */
export function pointUnder(root: Node, x: number, y: number): Points | undefined {
  const caret = (node: Node, offset: number): Points => ({ anchor: node, anchorOffset: offset, focus: node, focusOffset: offset });
  const at = document.caretPositionFromPoint?.(x, y, rootsAround(root));
  if (at) return caret(at.offsetNode, at.offset);
  const range = document.caretRangeFromPoint?.(x, y);
  return range ? caret(range.startContainer, range.startOffset) : undefined;
}
