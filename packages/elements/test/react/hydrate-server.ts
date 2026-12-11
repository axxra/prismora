/** The hydration page's app as a server sends it: React's server renderer, for tests/react-wrapper.test.ts. */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { OptOuts } from './hydrate-app';

export const serverHtml = (): string => renderToString(createElement(OptOuts));
