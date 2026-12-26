/**
 * The page's side of the second part of tests/hostile-content.test.ts: what the readers of HTML and Markdown promise
 * for any content. fast-check makes it, and shortens the first that breaks a promise to the smallest that does.
 */
import * as fc from 'fast-check';
import { renderMarkdown } from '../../src/ai/index';
import { sanitizeBlocks, sanitizeLines } from '../../src/block-editor/content';
import { sanitizeRichText, savedForm } from '../../src/editor/content';
import { ADDRESSES, ATTRIBUTES, EVENTS, KEEPS, type Keeps, LOOSE, TAGS, oddities } from './hostile-parts';

const STYLES = [
  'display: none', 'visibility: hidden', 'font-size: 0', 'font-weight: bold', 'font-weight: 400', 'font-style: italic', 'font-style: normal', 'text-decoration: underline line-through',
  'vertical-align: super', 'text-align: center', 'mso-hide: all', 'background: url(javascript:hit(1))',
];
const KEPT = [...KEEPS.editor.tags, ...KEEPS.blocks.tags];
const attribute = fc.oneof(
  fc.constantFrom(...STYLES).map((style) => ` style="${style}"`),
  fc.tuple(fc.constantFrom('href', 'src', ...ATTRIBUTES, ...EVENTS), fc.constantFrom(...ADDRESSES, ...LOOSE, 'true', '3'), fc.constantFrom('"', "'", '')).map(([name, value, quote]) => ` ${name}=${quote}${value}${quote}`),
);
/** An address where one is read. */
const addressed = fc.tuple(fc.constantFrom('a href', 'img src', 'iframe src', 'video src'), fc.constantFrom(...ADDRESSES)).map(([where, url]) => `<${where}="${url}">x</${where.split(' ')[0]}>`);
const { html } = fc.letrec<{ html: string; element: string }>((tie) => ({
  html: fc.array(fc.oneof({ maxDepth: 5 }, fc.constantFrom('a', ' ', '\n', 'b c', ...LOOSE), addressed, tie('element'), tie('element')), { maxLength: 4 }).map((parts) => parts.join('')),
  element: fc.tuple(fc.oneof(fc.constantFrom(...KEPT), fc.constantFrom(...TAGS)), fc.array(attribute, { maxLength: 2 }), tie('html'), fc.integer({ min: 0, max: 9 }))
    .map(([tag, attributes, inside, end]) => `<${tag}${attributes.join('')}>${inside}${end ? `</${tag}>` : ''}`),
}));
const markdown = fc.array(fc.oneof(
  html, fc.constantFrom('\n', '\n\n', '# ', '- ', '> ', '`', '```\n', '**', '_', '|', '\n|-|\n', ' ', '\\'),
  fc.tuple(fc.constantFrom('', '!'), fc.constantFrom(...LOOSE, 'x'), fc.constantFrom(...ADDRESSES)).map(([image, label, url]) => `${image}[${label}](<${url}>)`),
), { maxLength: 8 }).map((parts) => parts.join(''));

const read = (source: string) => new DOMParser().parseFromString(source, 'text/html').body;
const only = (what: string[]) => { if (what.length) throw new Error(what.join('\n')); };
/** Clean content has nothing but what the editor keeps, and cleaning it changes nothing. */
const cleaner = (clean: (source: string) => string, keeps: Keeps) => fc.property(html, (source) => {
  const once = clean(source);
  only(oddities(read(once), { keeps }));
  const twice = clean(once);
  if (twice !== once) throw new Error(`once:  ${JSON.stringify(once)}\ntwice: ${JSON.stringify(twice)}`);
});

const PROMISES = {
  sanitizeRichText: cleaner(sanitizeRichText, KEEPS.editor),
  savedForm: cleaner(savedForm, KEEPS.editor),
  sanitizeBlocks: cleaner(sanitizeBlocks, KEEPS.blocks),
  sanitizeLines: cleaner(sanitizeLines, KEEPS.blocks),
  // The answer as a page that was saved: read as HTML once more it is still text.
  renderMarkdown: fc.property(markdown, (source) => {
    const box = document.createElement('div');
    box.append(renderMarkdown(source));
    only([...oddities(box), ...oddities(read(box.outerHTML))]);
  }),
};
/** What showed a fault once: it is tried before anything else. */
const FOUND: [string][] = [['<h1><div><h2>a'], ['<ul><ol>'], ['<pre><p><table>\n'], ['<p><select><p>']];
export type Reader = keyof typeof PROMISES;
declare global { interface Window { promise(reader: Reader, numRuns: number, seed?: number): Promise<string> } }

/** Nothing, or what breaks the promise, with the seed that finds it again. */
window.promise = (reader, numRuns, seed) => fc.assert(PROMISES[reader], { numRuns, examples: FOUND, ...(seed === undefined ? {} : { seed }) })
  .then(() => '', (error: unknown) => (error instanceof Error ? `${error.message}\n${String(error.cause)}` : String(error)));
