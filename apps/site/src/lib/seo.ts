/**
 * Search and social metadata for every page, in one place: titles, descriptions, canonical URLs, preview images,
 * breadcrumbs and structured data. The layout renders it, the sitemap and the preview-image endpoint enumerate it,
 * and tests/seo.test.ts checks the built HTML against it.
 */
import { PATTERNS, patternById } from '@prismora/elements/patterns';
import { FRAMEWORK_NAMES, TOP_LEVEL, WRAPPER_NAMES, component, listOf, pascalName, splitDoc } from './api';
import { DOC_NAV } from './docs';
import { SITE, type PageMeta } from './seo-page';
import { clip } from './md';

export * from './seo-page';

/** Every docs page. `DOC_NAV` (docs.ts) lists the same paths for the sidebar; packages/mcp/test/drift.test.ts compares them and the route folders. */
export const DOCS: Record<string, { title: string; description: string; code?: string }> = {
  '/docs': { title: 'Getting started', code: 'npx @prismora/cli init', description: 'Set up Prismora in any project with one interactive command, or by hand: CSS, components, framework wrappers, your theme and the no-flash script.' },
  '/docs/frameworks': { title: 'Framework setup', code: WRAPPER_NAMES.join(' · '), description: 'Use Prismora with React, Next.js, Vue, Nuxt, SvelteKit, Solid, Angular, Astro or plain HTML, with a reference app for each one.' },
  '/docs/theming': { title: 'Theming and colour modes', code: 'defineTheme({ seed })', description: 'Build themes from one seed colour: light, dark and custom modes with light-dark(), nested themes, and runtime switching without a flash.' },
  '/docs/color': { title: 'Colour engine', code: '@prismora/elements/color', description: 'OKLCH colour scales that stay even across hues, mapped into the sRGB gamut and checked against WCAG contrast for every text and border pair.' },
  '/docs/typography': { title: 'Typography and fonts', code: 'data-font="editorial"', description: 'A fluid type scale, self-hosted open-licence fonts, one-attribute font pairings, readable prose styles and text utilities, all as tokens.' },
  '/docs/surfaces': { title: 'Surfaces: flat, glass, gradient, neumorphic', code: 'data-surface="glass"', description: 'Switch every component between flat, outline, gradient, glass and neumorphic surfaces with one attribute, accessible fallbacks included.' },
  '/docs/transitions': { title: 'Transitions', code: 'transition="slide-up"', description: 'Choose how each dialog, drawer, popover, menu, tooltip, toast, accordion and banner opens and closes, tune it per instance, and follow it with lifecycle events.' },
  '/docs/motion': { title: 'Motion', code: 'data-motion="reduced"', description: 'Motion tokens, spring easings, entry and exit animations and scroll reveals that respect reduced-motion preferences and keep the final state.' },
  '/docs/tokens': { title: 'Design tokens', code: '--pm-color-accent-solid', description: 'Four tiers of CSS custom properties: primitives, semantic, UI and component tokens, also exported as DTCG JSON, TypeScript and Tailwind.' },
  '/docs/icons': { title: 'Icons', code: '@prismora/icons', description: 'Over 1,100 tree-shakable stroke icons in 23 categories, plus brand marks. They inherit text colour and work by name on buttons, inputs and lists.' },
  '/docs/mobile': { title: 'Mobile and native app layouts', code: '<pm-app mobile>', description: 'One markup for desktops, tablets and phones: responsive by default, or a tab bar, rail, back button and bottom sheets like a native app with one attribute.' },
  '/docs/localization': { title: 'Component languages and RTL', code: 'provideMessages()', description: 'Translate built-in text and accessible names, set language and direction, search multilingual options and keep controls mounted when the language changes.' },
  '/docs/accessibility': { title: 'Accessibility', code: 'WCAG 2.2 AA', description: 'How Prismora meets WCAG 2.2 AA: contrast-checked colours, keyboard support, focus rings, touch target sizes, screen reader labels and forced colours.' },
  '/docs/troubleshooting': { title: 'Troubleshooting and FAQ', code: 'npx @prismora/cli doctor', description: 'Fixes for common problems: missing styles or icons, SSR and hydration, Vue, Angular, Svelte and Solid quirks, forms, dark mode, CSP and testing.' },
  '/docs/ai-responses': { title: 'AI responses as components', code: '<pm-ai-response>', description: 'Let the model in your product answer with stats, tables, charts and forms instead of plain text: a typed catalogue, a prompt and a renderer safe for streaming.' },
  '/docs/cli': { title: 'CLI reference', code: 'npx @prismora/cli init', description: 'Set up Prismora, generate themes, add templates and check an installation. Commands and options for Node and Bun.' },
  '/docs/ai': { title: 'AI, MCP server and CLI', code: 'npx -y @prismora/mcp', description: 'Build UI with coding agents: an MCP server, a CLI, llms.txt and machine-readable manifests so generated markup is valid on the first try.' },
  '/docs/ssr': { title: 'Server rendering', code: 'pm-dialog:not(:defined)', description: 'How Prismora behaves in Next.js, Nuxt, SvelteKit, SolidStart and Astro: safe imports on the server, a still first paint, the theme without a flash.' },
  '/docs/cdn': { title: 'CDN and script tags', code: '<script type="module" src="…">', description: 'Use Prismora without a build step: one stylesheet and one script from jsDelivr or unpkg, with icons, your theme, integrity hashes and a CSP.' },
  '/docs/browser-support': { title: 'Browser support', code: 'Chrome 123 · Firefox 128 · Safari 17.5', description: 'The browser versions Prismora supports, the platform features that set them, and what improves when a browser has newer features.' },
  '/docs/changelog': { title: 'Changelog', code: 'CHANGELOG.md', description: 'What was added, changed and fixed in every Prismora release, with migration notes for anything that needs a change in your project.' },
  '/docs/upgrading': { title: 'Upgrade guide', code: 'npx @prismora/cli update', description: 'Move to a new Prismora version with one command, and the short list of things each version asks you to check in your project.' },
  '/docs/versioning': { title: 'Versioning and stability', code: 'VERSION', description: 'One version for every package, what counts as public API, how deprecations work, and what the 1.0 release will promise.' },
  '/docs/contributing': { title: 'Contributing', code: 'bun run dev', description: 'Report a bug, propose an element or send a pull request: where each goes, how to set up the repository and when a change is ready.' },
};

const DOC_GROUP = new Map(DOC_NAV.flatMap((g) => g.items.map((i) => [i.href, g.group] as const)));

/** A search result's description: plain text on one line, at most 160 characters (159 once it has to be cut). */
const describe = (text: string) => {
  const t = text.replace(/\s+/g, ' ').replace(/`/g, '').trim();
  return t.length <= 160 ? t : clip(t, 159);
};

function componentMeta(slug: string): PageMeta | undefined {
  const tag = `pm-${slug}`;
  const api = component(tag);
  const entry = TOP_LEVEL.find((e) => e.tag === tag);
  if (!api || !entry) return undefined;
  const name = pascalName(tag);
  const summary = splitDoc(api.description).summary;
  return {
    path: `/components/${slug}`,
    title: `${name} component`,
    heading: name,
    code: `<${tag}>`,
    description: describe(`${summary} Accessible, themeable, for ${listOf([...WRAPPER_NAMES, 'HTML'])}.`),
    kind: 'component',
    section: `Component · ${entry.category}`,
    crumbs: [{ name: 'Components', path: '/components' }],
  };
}

function exampleMeta(id: string, preview = false): PageMeta | undefined {
  const p = patternById(id);
  if (!p) return undefined;
  const meta: PageMeta = {
    path: `/examples/${id}`,
    title: `${p.title} template`,
    heading: p.title,
    code: FRAMEWORK_NAMES.join(' · '),
    description: describe(p.description),
    kind: 'example',
    section: `Template · ${p.category}`,
    crumbs: [{ name: 'Templates', path: '/examples' }],
  };
  return preview ? { ...meta, path: `${meta.path}/preview`, title: `${p.title} (preview)`, noindex: true, canonical: meta.path } : meta;
}

const STATIC: PageMeta[] = [
  {
    path: '/', title: 'Prismora: one seed, every theme', heading: 'One seed, every theme', kind: 'home', section: 'Design system',
    code: 'npx @prismora/cli init', description: SITE.description, crumbs: [],
    cardText: `Accessible themes from one colour, web components and five surfaces for ${listOf([...WRAPPER_NAMES, 'HTML'])}.`,
  },
  {
    path: '/components', title: `${TOP_LEVEL.length} accessible web components`, heading: `${TOP_LEVEL.length} components, one API`, kind: 'components',
    section: 'Components', code: '<pm-button> <pm-data-table> <pm-dialog>',
    description: `Buttons, forms, data tables, dialogs, navigation and more: ${TOP_LEVEL.length} accessible, themeable web components with a live playground and code for every framework.`,
    crumbs: [],
  },
  {
    path: '/examples', title: 'Templates: dashboards, auth, checkout and more', heading: 'Templates for real screens', kind: 'examples', section: 'Templates',
    code: `${PATTERNS.length} templates · copy as HTML, React, Vue, Svelte`,
    description: `${PATTERNS.length} responsive page templates (dashboard, orders, inbox, sign-in, checkout, landing and more) with phone previews and code for every framework.`,
    crumbs: [],
  },
  {
    path: '/brand', title: 'Brand: the Prismora logo, wordmark and colours', heading: 'The Prismora brand', kind: 'brand', section: 'Project',
    code: 'SVG · PNG · colours',
    description: 'The Prismora mark, wordmark, app icon and brand colours, with downloads and usage guidelines.',
    crumbs: [],
  },
  {
    path: '/generator', title: 'Theme generator: accessible themes from one colour', heading: 'Theme generator', kind: 'generator', section: 'Tool',
    code: 'CSS · Tailwind · DTCG · Figma',
    description: 'Generate accessible light, dark and custom themes from one colour in your browser. Check contrast and export CSS, Tailwind, tokens or Figma variables.',
    crumbs: [],
  },
  {
    path: '/components/typography', title: 'Typography: headings, text styles and prose', heading: 'Typography', kind: 'component',
    section: 'Component · Foundations', code: 'class="pm-display" · pm-heading · pm-prose',
    description: 'Display and heading styles, lead, eyebrow and caption text, a fluid size scale, weights, truncation, balanced wrapping and long-form prose, as CSS classes.',
    crumbs: [{ name: 'Components', path: '/components' }],
  },
  {
    path: '/components/utilities', title: 'Layout and utility classes', heading: 'Layout and utilities', kind: 'component',
    section: 'Component · Foundations', code: 'pm-stack · pm-cluster · pm-grid · pm-split',
    description: 'CSS classes for stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas, choice cards and other page helpers, with no media queries.',
    crumbs: [{ name: 'Components', path: '/components' }],
  },
  ...Object.entries(DOCS).map(([path, d]): PageMeta => ({
    path, title: d.title, description: d.description, code: d.code, kind: 'docs',
    section: `Docs · ${DOC_GROUP.get(path) ?? 'Guides'}`,
    crumbs: path === '/docs' ? [] : [{ name: 'Docs', path: '/docs' }],
  })),
];

/** Every page that should be indexed, in sitemap order. */
export function indexablePages(): PageMeta[] {
  const pages = [
    ...STATIC,
    ...TOP_LEVEL.map((e) => componentMeta(e.tag.replace(/^pm-/, ''))),
    ...PATTERNS.map((p) => exampleMeta(p.id)),
  ];
  return pages.filter((page) => page !== undefined);
}

/** Metadata for a path (no trailing slash; "/" for home). */
export function metaFor(path: string): PageMeta | undefined {
  const p = path.length > 1 ? path.replace(/\/$/, '') : path;
  const found = STATIC.find((m) => m.path === p);
  if (found) return found;
  const [, area, name = '', preview] = p.match(/^\/(components|examples)\/([a-z-]+)(\/preview)?$/) ?? [];
  if (area === 'components') {
    const meta = componentMeta(name);
    // The demo alone (for device previews and full screen) is not a page of its own for search engines.
    return meta && preview ? { ...meta, path: `${meta.path}/preview`, title: `${meta.heading ?? meta.title} (preview)`, noindex: true, canonical: meta.path } : meta;
  }
  if (area === 'examples') return exampleMeta(name, !!preview);
  return undefined;
}
