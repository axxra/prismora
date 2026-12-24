import { css, unsafeCSS } from 'lit';

/** What stands in a line of text. */
const WORDS = 'a,abbr,b,bdi,bdo,br,cite,code,data,del,dfn,em,i,ins,kbd,mark,q,s,samp,small,span,strong,sub,sup,time,u,var,wbr,pm-badge,pm-format-number,pm-icon,pm-kbd,pm-status';

/** Text with a link or a bold word beside it is a sentence. In a column each of its pieces would be a line of its own: the
 * slot that holds one is a box there (`data-text`). */
export function isSentence(host: Element): boolean {
  const nodes = [...host.childNodes].filter((node) => node instanceof Element ? !node.slot : node.nodeType === 3 && !!node.textContent?.trim());
  const text = (node?: Node) => node?.nodeType === 3;
  return nodes.some((node, i) => node instanceof Element && node.matches(WORDS) && (text(nodes[i - 1]) || text(nodes[i + 1])));
}

/** That box, in which what is no word (a list, a field, a button) keeps the gap it has in the column. */
export const sentence = css`slot[data-text] { display: block; }
  slot[data-text]::slotted(:not(${unsafeCSS(WORDS)}, :first-child)) { margin-block-start: var(--pm-space-4); }
  slot[data-text]::slotted(:not(${unsafeCSS(WORDS)}, :last-child)) { margin-block-end: var(--pm-space-4); }`;
