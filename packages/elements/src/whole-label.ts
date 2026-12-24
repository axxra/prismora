import { css } from 'lit';

/**
 * An element that is its label (a badge, a status, a small button). The label counts with all its words in what holds the
 * element, so a row or a table does not squeeze it to its letters; it breaks where the element is as wide as that.
 */
export const wholeLabel = css`:host { display: inline-flex; flex-shrink: 0; max-inline-size: 100%; vertical-align: middle; }
  [part~='base'] { inline-size: max-content; max-inline-size: 100%; white-space: normal; overflow-wrap: anywhere; }`;
