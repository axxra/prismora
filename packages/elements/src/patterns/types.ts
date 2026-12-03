/** A page template: canonical HTML that any framework can use (convert it with `snippet()` from `../catalog`). */
export interface Pattern {
  /** URL-safe id (`/examples/<id>`, `prismora add <id>`, MCP `scaffold_page`). */
  id: string;
  title: string;
  category: PatternCategory;
  /** One sentence: what the screen is for and what it shows. */
  description: string;
  /**
   * Markup. Constraints for the converter: double-quoted attributes (single quotes only around JSON), no comments,
   * no inline scripts, no ids except where an element must point at another (`for`, `commandfor`, `popovertarget`).
   * One `<h1>`, one `<main>`, and it must work from 320 px phones to wide desktops.
   */
  html: string;
  /** Uses the app shell with native mobile patterns (tab bar, sheets) on phones. */
  app?: boolean;
}

export const PATTERN_CATEGORIES = ['Application', 'Account', 'Commerce', 'Marketing', 'Flows'] as const;
export type PatternCategory = (typeof PATTERN_CATEGORIES)[number];
