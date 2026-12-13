import { expand } from '../catalog';

/** States a data-driven template can show besides its normal one. */
export type PatternState = 'loading' | 'empty' | 'error';

/**
 * Makes a template's controls work: called once with the page's root element and its data when the page is in the
 * document, and returns a function that removes everything it added. It only uses the DOM and the elements' own
 * properties, methods and events, so the same module runs in every framework and in plain HTML.
 */
export type PatternSetup<D = Record<string, unknown>> = (root: HTMLElement, data: D) => () => void;

/** A page template: canonical HTML that any framework can use (convert it with `snippet()` from `../catalog`). */
export interface Pattern {
  /** URL-safe id (`/examples/<id>`, `prismora add <id>`, MCP `scaffold_page`). */
  id: string;
  title: string;
  category: PatternCategory;
  /** One sentence: what the screen is for and what it shows. */
  description: string;
  /** Words the gallery filters by (`table`, `kanban`, `chart`, `form`…). */
  tags?: string[];
  /**
   * Markup. Constraints for the converter: double-quoted attributes (single quotes only around JSON), no comments,
   * no inline scripts, no ids except where an element must point at another (`for`, `commandfor`, `popovertarget`).
   * One `<h1>`, one `<main>`, and it must work from 320 px phones to wide desktops.
   * For a template with `source`, this is the source with the sample data filled in.
   */
  html: string;
  /** Uses the app shell with native mobile patterns (tab bar, sheets) on phones. */
  app?: boolean;
  /**
   * Markup with bindings instead of sample values: `{{path}}` in text and attributes, `<template each="list" as="item">`
   * and `<template if="path">`. `snippet(source, framework, name, { data })` writes them in the framework's own syntax.
   */
  source?: string;
  /** Sample data the source renders from (`data.ts` in the template's folder). */
  data?: Record<string, unknown>;
  /** Makes the controls work (`behavior.ts` in the template's folder). */
  behavior?: PatternSetup<never> | undefined;
  /** Other states the page can show: set `data-state` on the region that has `data-show` parts. */
  states?: PatternState[];
}

/** A data-driven template: `html` is worked out from `source` and `data`. */
export function definePattern<D extends Record<string, unknown>>(p: Omit<Pattern, 'html' | 'data' | 'behavior' | 'source'> & { source: string; data: D; behavior?: PatternSetup<D> }): Pattern {
  return { ...p, behavior: p.behavior as PatternSetup<never> | undefined, html: expand(p.source, p.data) };
}

export const PATTERN_CATEGORIES = ['Application', 'Account', 'Commerce', 'Marketing', 'Flows', 'Phone'] as const;
export type PatternCategory = (typeof PATTERN_CATEGORIES)[number];
