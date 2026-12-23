/** The hydration pages' apps as a server sends them: React's server renderer, for tests/react-wrapper.test.ts. */
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Booleans, Forms } from './forms-app';
import { OptOuts } from './hydrate-app';

export const serverHtml = (): string => renderToString(createElement(OptOuts));
export const formsHtml = (): string => renderToString(createElement(Forms));
export const booleansHtml = (): string => renderToString(createElement(Booleans, { on: false }));
