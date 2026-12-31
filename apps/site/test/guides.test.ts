/** The guides as Markdown (scripts/guides.ts): what each part of a page becomes, and what stays out. */
import { expect, test } from 'bun:test';
import { guideMarkdown, GUIDES } from '../scripts/guides';
import { DOCS } from '../src/lib/seo';

const guide = (html: string) => guideMarkdown(`<main><nav>Menu</nav><article><h1>Title</h1>${html}</article></main>`, '/docs/theming').slice('# Title\n\n'.length);

test('every guide of the menu has its description, for the list of the assistants', () => {
  expect(GUIDES.length).toBeGreaterThan(20);
  expect(GUIDES.filter((page) => !DOCS[page]?.description)).toEqual([]);
});

test('text: emphasis, code, and links with their whole address', () => {
  expect(guide('<p>A <strong>bold</strong>  word, <code>a`b</code>, <a href="#part">here</a>, <a href="/generator"><code>there</code></a>, pm-* and a \\ too.</p>'))
    .toBe('A **bold** word, `` a`b ``, [here](https://www.prismora.design/docs/theming#part), [`there`](https://www.prismora.design/generator), pm-\\* and a \\\\ too.\n');
});

test('lists, one in the other, and text beside blocks', () => {
  expect(guide('<ul><li>One<ul><li>Inner</li></ul></li><li><p>Two</p><p>more</p></li></ul>')).toBe('- One\n  - Inner\n- Two\n  more\n');
  expect(guide('<ol><li>First</li><li>Second</li></ol>')).toBe('1. First\n2. Second\n');
  expect(guide('<span class="pm-contents"><h2>Part</h2><p>In a span.</p></span>')).toBe('## Part\n\nIn a span.\n');
});

test('tables, also with a bar in a cell or without a head', () => {
  expect(guide('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td><code>x | y</code></td><td>two</td></tr></tbody></table>'))
    .toBe('| A | B |\n| --- | --- |\n| `x \\| y` | two |\n');
  expect(guide('<table><tbody><tr><td>one</td><td>two</td></tr></tbody></table>')).toBe('|  |  |\n| --- | --- |\n| one | two |\n');
});

test('code keeps its text as it is, with a fence that is longer than those in it', () => {
  expect(guide('<pm-code-block>const a  =  1\nexport { a }</pm-code-block>')).toBe('```ts\nconst a  =  1\nexport { a }\n```\n');
  expect(guide('<pm-code-block lang="text">```ui\n{}\n```</pm-code-block>')).toBe('````\n```ui\n{}\n```\n````\n');
});

test('what a page only shows stays out, and so does a heading over nothing else', () => {
  expect(guide('<h2>Shown</h2><h3>Light</h3><div data-demo><span>accent</span></div><h2>Said</h2><p>Text <button>Copy</button></p><pm-dialog>x</pm-dialog>')).toBe('## Said\n\nText\n');
});

test('a page without a title is a fault of the build', () => {
  expect(() => guideMarkdown('<article><p>Text</p></article>', '/docs/x')).toThrow('does not begin with its title');
});
