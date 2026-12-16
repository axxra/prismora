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
  let html: string[] = [];
  let paragraph: string[] = [];
  let item: string[] | undefined;
  let inList = false;
  let table: string[] = [];
  let fence: { lang: Lang | undefined; lines: string[] } | undefined;
  const used = new Set<string>();
  const flush = () => {
    if (item) { html.push(`<li>${inline(item.join(' '))}</li>`); item = undefined; }
    if (paragraph.length) { html.push(`<p>${inline(paragraph.join(' '))}</p>`); paragraph = []; }
    if (table.length) {
      const [head = '', , ...body] = table;
      const columns = cells(head);
      table = [];
      endHtml();
      blocks.push({ kind: 'table', label: `Table: ${columns.map((c) => c.replace(/[`*]/g, '')).join(', ')}`, html: `<table class="pm-table"><thead><tr>${columns.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${body.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` });
    }
  };
  const endList = () => { flush(); if (inList) { html.push('</ul>'); inList = false; } };
  const endHtml = () => { endList(); if (html.length) blocks.push({ kind: 'html', html: html.join('\n') }); html = []; };

  for (const line of markdown.split('\n')) {
    if (fence) {
      if (line.startsWith('```')) { blocks.push({ kind: 'code', code: fence.lines.join('\n'), lang: fence.lang }); fence = undefined; } else fence.lines.push(line);
      continue;
    }
    const open = /^```(\w*)/.exec(line);
    const heading = /^(#{1,4}) (.+)$/.exec(line);
    if (open) {
      endHtml();
      fence = { lang: LANGS[open[1] ?? ''], lines: [] };
    } else if (heading) {
      endList();
      const level = heading[1]?.length ?? 1;
      const text = heading[2] ?? '';
      if (level === 1) { html.push(`<h1>${inline(text)}</h1>`); continue; }
      const base = slugify(text);
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      html.push(`<h${level} id="${id}">${inline(text)}</h${level}>`);
    } else if (line.startsWith('|')) {
      if (!table.length) endList();
      table.push(line);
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
