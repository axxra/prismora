import type { JSX } from 'fyrqo';

/** Markup a component is handed to draw (Svelte's snippets, as functions returning JSX). */
export type Snippet<A extends unknown[] = []> = (...args: A) => JSX.Element;
