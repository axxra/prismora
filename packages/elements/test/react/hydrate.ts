/**
 * Hydration page for tests/react-wrapper.test.ts. The elements are registered first, so they are upgraded from the
 * server's HTML alone, before React runs: what they read then is what the server wrote.
 */
import '@prismora/elements';
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { OptOuts } from './hydrate-app';

const errors: string[] = [];
(window as unknown as { hydrate: () => void; recoverable: string[] }).recoverable = errors;
(window as unknown as { hydrate: () => void }).hydrate = () => {
  hydrateRoot(document.getElementById('root')!, createElement(OptOuts), { onRecoverableError: (e) => errors.push(String(e)) });
};
