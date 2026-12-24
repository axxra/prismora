/** What ⌘K searches: components, templates, docs pages with their sections, and icons, with the names people use for them. */
import { CATALOG } from '@prismora/elements/catalog';
import type { CommandItem } from '@prismora/elements/command';
import { PATTERNS } from '@prismora/elements/patterns';
import { ICON_NAMES } from '@prismora/icons/all';
import { component, pascalName } from '#lib/api.ts';
import { DOC_NAV } from '#lib/docs.ts';
import { pageHeadings } from '#lib/headings.ts';
import { DOC_NAMES, TEMPLATE_NAMES, spellings } from '#lib/names.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The index, from the pages in `routes` (the site's `src/routes`). */
export function searchIndex(routes: string): CommandItem[] {
  const items: CommandItem[] = CATALOG.map((e) => {
    const api = component(e.tag);
    return {
      value: `c:${e.tag}`, label: pascalName(e.tag), group: 'Components', href: `/components/${(e.childOf ?? e.tag).slice(3)}`,
      keywords: [e.tag.slice(3).replaceAll('-', ' '), e.tag, ...spellings(e.aka), e.category, api?.attributes.map((a) => a.name).join(' ') ?? '', api?.description.split('\n')[0] ?? ''],
    };
  });
  items.push({ value: 'c:typography', label: 'Typography', group: 'Components', href: '/components/typography', keywords: ['text', 'heading', 'display', 'prose', 'font', 'truncate', 'eyebrow', 'lead', 'caption'] });
  items.push({ value: 'c:utilities', label: 'Layout and utilities', group: 'Components', href: '/components/utilities', keywords: ['stack', 'cluster', 'grid', 'split', 'switcher', 'aspect', 'ratio', 'scroll', 'marquee', 'fab', 'details', 'container'] });
  for (const p of PATTERNS) items.push({ value: `t:${p.id}`, label: p.title, group: 'Templates', href: `/examples/${p.id}`, keywords: [...(TEMPLATE_NAMES[p.id] ?? []), p.category, 'template', 'page', ...(p.tags ?? []), p.description] });
  for (const page of DOC_NAV.flatMap((g) => g.items)) {
    items.push({ value: `d:${page.href}`, label: page.label, group: 'Docs', href: page.href, keywords: [page.href.split('/').at(-1) ?? '', ...(DOC_NAMES[page.href] ?? [])] });
    const file = join(routes, page.href, '+page.tsx');
    for (const h of existsSync(file) ? pageHeadings(readFileSync(file, 'utf8')) : []) items.push({ value: `d:${page.href}#${h.id}`, label: `${page.label} › ${h.text}`, group: 'Docs', href: `${page.href}#${h.id}` });
  }
  items.push({ value: 'p:generator', label: 'Theme generator', group: 'Pages', href: '/generator', keywords: ['colour', 'color', 'palette', 'export', 'tailwind', 'figma'] });
  items.push({ value: 'p:templates', label: 'All templates', group: 'Pages', href: '/examples' }, { value: 'p:components', label: 'All components', group: 'Pages', href: '/components' });
  for (const name of ICON_NAMES) items.push({ value: `i:${name}`, label: name, group: 'Icons', href: `/docs/icons?q=${name}`, keywords: ['icon'] });
  return items;
}
