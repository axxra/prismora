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
export interface Release { id: string; title: string; version: string; date?: string; html: string; sections: { id: string; text: string }[] }

/** One entry per "## " section: the version (and date), and its body as HTML. */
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
  const text = markdown.replace(/^[ \t]*<!--[\s\S]*?-->[ \t]*\n/gm, '').replace(/<!--[\s\S]*?-->/g, '');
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
