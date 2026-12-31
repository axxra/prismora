/**
 * Docs pages drawn from a file of the repository (CONTRIBUTING.md on /docs/contributing): every part of the file is
 * drawn, and nothing of its Markdown is left as text.
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MARKDOWN_PAGES, markdownBlocks, Prose } from '../src/lib/server/markdown';

for (const [path, file] of Object.entries(MARKDOWN_PAGES)) {
  test(`${path} is ${file}, with nothing of its Markdown left as text`, () => {
    const markdown = readFileSync(join(import.meta.dir, '../../..', file), 'utf8');
    const blocks = markdownBlocks(markdown);
    const html = blocks.map((b) => (b.kind === 'code' ? '' : b.html)).join('\n');
    const code = blocks.flatMap((b) => (b.kind === 'code' ? [b.code] : []));
    expect(html.match(/<h1>/g)?.length).toBe(1);
    // Every heading, fence and table of the file is drawn as one.
    expect(html.match(/<h[2-4] id="[a-z0-9-]+">/g)?.length).toBe(markdown.match(/^#{2,4} /gm)?.length);
    expect(code.length * 2).toBe(markdown.match(/^```/gm)?.length);
    expect(html.match(/<table/g)?.length ?? 0).toBe(markdown.match(/^\|[-| ]+\|$/gm)?.length ?? 0);
    // A table scrolls on its own on a phone, in a region named by its columns, instead of widening the page.
    expect(blocks.filter((b) => b.kind === 'table').every((b) => b.label.startsWith('Table: ') && !b.html.includes('<p>'))).toBe(true);
    // Outside code, no Markdown is left: bold marks, links, fences, table rows.
    const text = html.replace(/<code>[^<]*<\/code>/g, '');
    expect(text).not.toMatch(/\*\*|\]\(|```|^\|/m);
  });
}

test('the contributing page says what CI runs before a push', () => {
  const code = markdownBlocks(readFileSync(join(import.meta.dir, '../../../CONTRIBUTING.md'), 'utf8')).flatMap((b) => (b.kind === 'code' ? [b.code] : []));
  expect(code.join('\n')).toContain('bun run preflight');
});

test('a paragraph goes on over the lines of the file, and a list ends it', () => {
  const prose = new Prose();
  for (const line of ['One sentence', '(over two lines).', '', 'Next.', '- an item', '  that goes on', '- another', 'After the list', 'it goes on.']) prose.line(line);
  expect(prose.take()).toBe('<p>One sentence (over two lines).</p>\n<p>Next.</p>\n<ul>\n<li>an item that goes on</li>\n<li>another</li>\n</ul>\n<p>After the list it goes on.</p>');
});
