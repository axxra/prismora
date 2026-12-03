import { shared } from './shared';

// One counter per page: ids such as tip-3 are referenced across the document, so copies must not reuse them.
const counter = shared('id', () => ({ n: 0 }));
/** Stable-per-instance unique id for ARIA wiring inside a shadow root. */
export const nextId = (prefix = 'pm') => `${prefix}-${++counter.n}`;
