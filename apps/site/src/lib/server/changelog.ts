/**
 * CHANGELOG.md as HTML for /docs/changelog. The changelog uses a small, fixed part of Markdown (headings, lists
 * with wrapped lines, paragraphs, `code`, **bold**, [links](url)), so this is a few lines and not a dependency.
 * Everything is escaped first: nothing in the file can become markup other than what is produced here.
 */
import { slugify as slug } from '#lib/headings.ts';
import { Prose, inline } from '#lib/server/markdown.ts';

/** One release: `id` is its anchor, `version` the title without the date, `sections` its "### " headings (area). */
export interface Release { id: string; title: string; version: string; date?: string | undefined; html: string; sections: { id: string; text: string }[] }

/**
 * The text without its HTML comments: a line holding only a comment goes entirely, an unclosed `<!--` drops the rest.
 * A loop, not a regex, repeated until no `<!--` is left.
 */
export function withoutComments(markdown: string): string {
  let out = '';
  let rest = markdown;
  for (let start = rest.indexOf('<!--'); start !== -1; start = rest.indexOf('<!--')) {
    const end = rest.indexOf('-->', start + 4);
    let before = rest.slice(0, start);
    let after = end === -1 ? '' : rest.slice(end + 3);
    // A comment alone on its line takes the line with it.
    const lineStart = before.lastIndexOf('\n') + 1;
    if (/^[ \t]*$/.test(before.slice(lineStart)) && /^[ \t]*(\n|$)/.test(after)) {
      before = before.slice(0, lineStart);
      after = after.replace(/^[ \t]*\n?/, '');
    }
    out += before;
    rest = after;
  }
  // Removing a comment can join the text around it into a new `<!--` (`<!<!---->-- x`): strip again until none is left.
  // Each pass removes at least the four characters of a `<!--`, so this ends.
  const result = out + rest;
  return result.includes('<!--') ? withoutComments(result) : result;
}

/** One entry per "## " section: the version (and date), and its body as HTML. */
export function releases(markdown: string): Release[] {
  const out: Release[] = [];
  const prose = new Prose();
  const close = () => { const html = prose.take(); const last = out.at(-1); if (last) last.html = html; };

  // HTML comments are notes for maintainers (`<!-- docs: none, … -->`, see tools/feature-docs.ts), not for readers.
  const text = withoutComments(markdown);
  for (const line of text.split('\n')) {
    const heading = /^(#{2,4}) (.+)$/.exec(line);
    if (heading) {
      const [, marks = '', text = ''] = heading;
      if (marks.length === 2) {
        close();
        const [, version = text, date] = /^(.+?)(?: \((.+)\))?$/.exec(text) ?? [];
        out.push({ id: `v${slug(text)}`, title: text, version, date, html: '', sections: [] });
      } else {
        const release = out.at(-1);
        if (marks.length === 3 && release) {
          // Areas get anchors (release id first, so a link to one opens its release) for the on-this-page list.
          let id = `${release.id}-${slug(text)}`;
          for (let n = 2; release.sections.some((x) => x.id === id); n++) id = `${release.id}-${slug(text)}-${n}`;
          release.sections.push({ id, text });
          prose.add(`<h3 id="${id}">${inline(text)}</h3>`);
        } else prose.add(`<h${marks.length}>${inline(text)}</h${marks.length}>`);
      }
    } else if (out.length) prose.line(line); // The introduction above the first release is written on the page itself.
  }
  close();
  return out;
}
