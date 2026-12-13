/**
 * CHANGELOG.md as HTML for /docs/changelog. The changelog uses a small, fixed part of Markdown (headings, lists
 * with wrapped lines, paragraphs, `code`, **bold**, [links](url)), so this is a few lines and not a dependency.
 * Everything is escaped first: nothing in the file can become markup other than what is produced here.
 */
import { escapeHtml } from '#lib/md.ts';
import { slugify as slug } from '#lib/headings.ts';

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
      // A link to this site (older entries name it without www) opens here.
      const local = href.replace(/^https:\/\/(www\.)?prismora\.design(?=\/|$)/, '') || '/';
      const url = /^(https:\/\/|\/|#)/.test(local) ? local : `https://github.com/axxra/prismora/blob/main/${local}`;
      return `<a href="${url}">${label}</a>`;
    });
}

/** One release: `id` is its anchor, `version` the title without the date, `sections` its "### " headings (area). */
export interface Release { id: string; title: string; version: string; date?: string | undefined; html: string; sections: { id: string; text: string }[] }

/** One entry per "## " section: the version (and date), and its body as HTML. */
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

export function releases(markdown: string): Release[] {
  const out: Release[] = [];
  let html: string[] = [];
  let item: string[] | undefined;
  let paragraph: string[] = [];
  let inList = false;
  const flush = () => {
    if (item) { html.push(`<li>${inline(item.join(' '))}</li>`); item = undefined; }
    if (paragraph.length) { html.push(`<p>${inline(paragraph.join(' '))}</p>`); paragraph = []; }
  };
  const endList = () => { flush(); if (inList) { html.push('</ul>'); inList = false; } };
  const close = () => { endList(); const last = out.at(-1); if (last) last.html = html.join('\n'); html = []; };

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
        endList();
        const release = out.at(-1);
        if (marks.length === 3 && release) {
          // Areas get anchors (release id first, so a link to one opens its release) for the on-this-page list.
          let id = `${release.id}-${slug(text)}`;
          for (let n = 2; release.sections.some((x) => x.id === id); n++) id = `${release.id}-${slug(text)}-${n}`;
          release.sections.push({ id, text });
          html.push(`<h3 id="${id}">${inline(text)}</h3>`);
        } else html.push(`<h${marks.length}>${inline(text)}</h${marks.length}>`);
      }
    } else if (!out.length) {
      // The introduction above the first release is written on the page itself.
    } else if (line.startsWith('- ')) {
      flush();
      if (!inList) { html.push('<ul>'); inList = true; }
      item = [line.slice(2)];
    } else if (line.trim() === '') {
      if (!item) endList();
      else flush();
    } else if (item && /^\s+/.test(line)) {
      item.push(line.trim());
    } else {
      endList();
      paragraph.push(line.trim());
    }
  }
  close();
  return out;
}
