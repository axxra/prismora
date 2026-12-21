import { CATALOG } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import { ICON_NAMES } from '@prismora/icons/all';
import { COMPONENTS, pascalName } from '#lib/api.ts';
import { DOC_NAV } from '#lib/docs.ts';
import { pageHeadings } from '#lib/headings.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A docs page's source, read when the site is built (from the site's folder, where builds run). */
const docSource = (href: string) => {
  const file = join(process.cwd(), 'src/routes', href, '+page.tsx');
  return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
};

// Common command and package names are searched literally, even when the guide has a friendlier title.
const aliases: Record<string, string[]> = {
  cli: ['doctor', '--imports', 'prismora init', 'theme build', 'add', 'update'],
  theming: ['foundation-core', 'foundation.css', 'core.css', 'theme.css', 'defineTheme', 'ThemeController'],
  localization: ['i18n', 'localisation', 'provideMessages'],
  ai: ['mcp', 'llms.txt', 'get_component', 'validate_markup'],
};

/** Site search index (fetched when the ⌘K palette first opens): components, templates, docs pages and sections, icons. */
export const GET = () => {
  const items: { value: string; label: string; group: string; href: string; keywords?: string[] }[] = [];
  for (const e of CATALOG) {
    const c = COMPONENTS.find((x) => x.tag === e.tag);
    const page = (e.childOf ?? e.tag).slice(3);
    items.push({ value: `c:${e.tag}`, label: `${pascalName(e.tag)}`, group: 'Components', href: `/components/${page}`, keywords: [e.tag, e.category, ...(c?.description.split(/[^a-zA-Z]+/).filter((w) => w.length > 3).slice(0, 12) ?? [])] });
  }
  items.push({ value: 'c:typography', label: 'Typography', group: 'Components', href: '/components/typography', keywords: ['text', 'heading', 'display', 'prose', 'font', 'truncate', 'eyebrow', 'lead', 'caption'] });
  items.push({ value: 'c:utilities', label: 'Layout and utilities', group: 'Components', href: '/components/utilities', keywords: ['stack', 'cluster', 'grid', 'split', 'switcher', 'aspect', 'ratio', 'scroll', 'marquee', 'fab', 'details', 'container'] });
  for (const p of PATTERNS) items.push({ value: `t:${p.id}`, label: `${p.title}`, group: 'Templates', href: `/examples/${p.id}`, keywords: [p.category, 'template', ...p.description.split(/[^a-zA-Z]+/).filter((w) => w.length > 3)] });
  for (const page of DOC_NAV.flatMap((g) => g.items)) {
    const slug = page.href.split('/').at(-1) ?? '';
    const keywords = [slug, ...(aliases[slug] ?? [])];
    items.push({ value: `d:${page.href}`, label: page.label, group: 'Docs', href: page.href, keywords });
    const src = docSource(page.href);
    for (const h of src ? pageHeadings(src) : []) items.push({ value: `d:${page.href}#${h.id}`, label: `${page.label} › ${h.text}`, group: 'Docs', href: `${page.href}#${h.id}` });
  }
  items.push({ value: 'p:generator', label: 'Theme generator', group: 'Pages', href: '/generator', keywords: ['colour', 'color', 'palette', 'export', 'tailwind', 'figma'] });
  items.push({ value: 'p:templates', label: 'All templates', group: 'Pages', href: '/examples' }, { value: 'p:components', label: 'All components', group: 'Pages', href: '/components' });
  for (const name of ICON_NAMES) items.push({ value: `i:${name}`, label: name, group: 'Icons', href: `/docs/icons?q=${name}`, keywords: ['icon'] });
  return new Response(JSON.stringify(items), { headers: { 'content-type': 'application/json' } });
};
