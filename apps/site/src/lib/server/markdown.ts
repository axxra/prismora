/**
 * Markdown files of the repository (CHANGELOG.md, CONTRIBUTING.md) as the HTML of a docs page. They use a small,
 * fixed part of Markdown (headings, paragraphs, lists with wrapped lines, fenced code, tables, `code`, **bold**,
 * [links](url)), so this is a few lines and not a dependency. Everything is escaped first: nothing in a file can
 * become markup other than what is produced here.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Lang } from '@prismora/elements/highlight';
import { REPO_URL } from '@prismora/elements/version';
import { slugify } from '#lib/headings.ts';
import { escapeHtml } from '#lib/md.ts';

/** One line of Markdown as HTML: `code`, **bold** and links (a file of the repository opens on GitHub). */
export function inline(text: string): string {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_all, label: string, href: string) => {
      // A link to this site (older entries name it without www) opens here.
      const local = href.replace(/^https:\/\/(www\.)?prismora\.design(?=\/|$)/, '') || '/';
      const url = /^(https:\/\/|\/|#)/.test(local) ? local : `${REPO_URL}/blob/main/${local}`;
      return `<a href="${url}">${label}</a>`;
    });
}

/** Paragraphs and lists as HTML, read line by line. */
export class Prose {
  #html: string[] = [];
  #paragraph: string[] = [];
  #item: string[] | undefined;
  #inList = false;

  #flush() {
    if (this.#item) this.#html.push(`<li>${inline(this.#item.join(' '))}</li>`);
    if (this.#paragraph.length) this.#html.push(`<p>${inline(this.#paragraph.join(' '))}</p>`);
    this.#item = undefined;
    this.#paragraph = [];
  }

  #end() {
    this.#flush();
    if (this.#inList) this.#html.push('</ul>');
    this.#inList = false;
  }

  /** A line of a list or of a paragraph. An empty line ends the item or the paragraph before it. */
  line(line: string) {
    if (line.startsWith('- ')) {
      this.#flush();
      if (!this.#inList) this.#html.push('<ul>');
      this.#inList = true;
      this.#item = [line.slice(2)];
    } else if (line.trim() === '') {
      if (this.#item) this.#flush();
      else this.#end();
    } else if (this.#item && /^\s+/.test(line)) {
      this.#item.push(line.trim());
    } else {
      // The next line of a paragraph goes on with it; after a list a new one begins.
      if (this.#inList) this.#end();
      this.#paragraph.push(line.trim());
    }
  }

  /** Markup that is no prose, such as a heading. */
  add(html: string) {
    this.#end();
    this.#html.push(html);
  }

  /** What was read since the last time. */
  take(): string {
    this.#end();
    const html = this.#html.join('\n');
    this.#html = [];
    return html;
  }
}

/**
 * A part of a page: markup, a code block (drawn by the site's code block, with Copy), or a table (drawn in a region that
 * scrolls sideways on a narrow screen, named by its columns).
 */
export type Block = { kind: 'html'; html: string } | { kind: 'code'; code: string; lang: Lang | undefined } | { kind: 'table'; html: string; label: string };

/** The language a fence names, as the highlighter knows it (none: the code block guesses). */
const LANGS: Record<string, Lang> = { sh: 'shell', bash: 'shell', shell: 'shell', html: 'markup', js: 'js', ts: 'js', css: 'css', json: 'json' };

/** The cells of a table row: split at `|` outside code spans, without the outer bars. */
function cells(row: string): string[] {
  const out: string[] = [];
  let cur = '';
  let code = false;
  for (const ch of row.trim().replace(/^\||\|$/g, '')) {
    if (ch === '`') code = !code;
    if (ch === '|' && !code) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

/** The blocks of a Markdown file, in order. Headings get the ids the page's table of contents links to. */
export function markdownBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  const prose = new Prose();
  let table: string[] = [];
  let fence: { lang: Lang | undefined; lines: string[] } | undefined;
  const used = new Set<string>();
  const endHtml = () => { const html = prose.take(); if (html) blocks.push({ kind: 'html', html }); };
  const endTable = () => {
    if (!table.length) return;
    const [head = '', , ...body] = table;
    const columns = cells(head);
    table = [];
    blocks.push({ kind: 'table', label: `Table: ${columns.map((c) => c.replace(/[`*]/g, '')).join(', ')}`, html: `<table class="pm-table"><thead><tr>${columns.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` });
  };

  for (const line of markdown.split('\n')) {
    if (fence) {
      if (line.startsWith('```')) { blocks.push({ kind: 'code', code: fence.lines.join('\n'), lang: fence.lang }); fence = undefined; } else fence.lines.push(line);
      continue;
    }
    if (line.startsWith('|')) {
      if (!table.length) endHtml();
      table.push(line);
      continue;
    }
    endTable();
    const open = /^```(\w*)/.exec(line);
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (open) {
      endHtml();
      fence = { lang: LANGS[open[1] ?? ''], lines: [] };
    } else if (heading) {
      const level = heading[1]?.length ?? 1;
      const text = heading[2] ?? '';
      if (level === 1) { prose.add(`<h1>${inline(text)}</h1>`); continue; }
      const base = slugify(text);
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      prose.add(`<h${level} id="${id}">${inline(text)}</h${level}>`);
    } else prose.line(line);
  }
  endTable();
  endHtml();
  return blocks;
}

/** Docs pages that are a file of the repository, drawn from it so the page and the file cannot differ. */
export const MARKDOWN_PAGES: Record<string, string> = { '/docs/contributing': 'CONTRIBUTING.md' };

/** The blocks of a docs page that is a file of the repository, read from the site's folder (where builds run). */
export function markdownPage(path: string): Block[] {
  const file = MARKDOWN_PAGES[path];
  if (!file) throw new Error(`${path} is not a page of MARKDOWN_PAGES`);
  return markdownBlocks(readFileSync(join(process.cwd(), '../..', file), 'utf8'));
}
