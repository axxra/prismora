import { shared } from './shared';

/** What is used of `window.trustedTypes`. A policy gives text back in an object the browser knows; the DOM's types say `string`. */
interface Policy { createHTML(text: string): string }
interface Policies { createPolicy(name: string, rules: Policy): Policy }

/**
 * Text the browser is to read as HTML: only what an editor's sanitizer has cleaned, or what is parsed into a document
 * of its own, where nothing runs. A page with Trusted Types (`require-trusted-types-for 'script'`) takes such text
 * only from the policies it names. This one is `prismora`: made when an editor first needs it, and once for the page
 * (a second policy of that name is refused).
 */
export const trustedHtml = (text: string): string => shared('trusted-html', (): Policy => {
  const rules: Policy = { createHTML: (html) => html };
  const types: Policies | undefined = Reflect.get(globalThis, 'trustedTypes');
  try {
    return types?.createPolicy('prismora', rules) ?? rules;
  } catch (reason) {
    console.error('Prismora: the text editors need the Trusted Types policy "prismora", and the Content-Security-Policy of this page does not name it. Add it: trusted-types lit-html prismora', reason);
    return rules;
  }
}).createHTML(text);
