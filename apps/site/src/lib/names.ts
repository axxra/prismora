import type { CommandItem } from '@prismora/elements/command';
import { isRecord } from '@prismora/elements/utils/validate';
/** Other names of the site's pages, for its search. The components have theirs in the catalog (`aka`). */

/** Whether an entry of `/search.json` is one that the palette can show. */
export const isSearchItem = (v: unknown): v is CommandItem => isRecord(v) && typeof v.value === 'string' && typeof v.label === 'string';

/** The other names of an element, also written as one word, as many write them: "data grid" and "datagrid". */
export const spellings = (names: readonly string[] = []): string[] => [...new Set(names.flatMap((name) => [name, name.replace(/[\s-]+/g, '')]))];

/** Commands, packages and everyday words for a guide whose title does not say them. The components have theirs in the catalog. */
export const DOC_NAMES: Record<string, string[]> = {
  '/docs': ['install', 'installation', 'quick start'],
  '/docs/cli': ['doctor', '--imports', 'prismora init', 'theme build', 'add', 'update'],
  '/docs/theming': ['foundation-core', 'foundation.css', 'core.css', 'theme.css', 'defineTheme', 'ThemeController', 'dark theme', 'dark mode', 'light mode'],
  '/docs/color': ['color', 'palette', 'OKLCH', 'contrast'],
  '/docs/typography': ['font pairing', 'text size'],
  '/docs/surfaces': ['glass', 'neumorphic', 'shadows', 'borders'],
  '/docs/motion': ['animation', 'reduced motion'],
  '/docs/tokens': ['CSS variables', 'custom properties', 'design tokens', 'Figma'],
  '/docs/icons': ['icon set', 'brand icons', 'brand logos'],
  '/docs/mobile': ['phone', 'tablet', 'responsive', 'touch', 'bottom sheet'],
  '/docs/accessibility': ['a11y', 'ARIA', 'WCAG', 'screen reader', 'keyboard'],
  '/docs/localization': ['i18n', 'localisation', 'localization', 'translation', 'RTL', 'right to left', 'provideMessages'],
  '/docs/ssr': ['SSR', 'hydration', 'prerendering'],
  '/docs/ai': ['MCP', 'llms.txt', 'get_component', 'validate_markup'],
  '/docs/troubleshooting': ['CSP', 'content security policy', 'errors'],
  '/docs/upgrading': ['migration', 'breaking changes'],
  '/docs/versioning': ['semver', 'deprecated'],
  '/docs/contributing': ['license', 'report a bug'],
};
/** The same for the templates: what people call the screen. */
export const TEMPLATE_NAMES: Record<string, string[]> = {
  dashboard: ['admin panel'], customer: ['CRM'], board: ['project management'], team: ['user management', 'members'], files: ['drive'], 'audit-log': ['activity log'],
  'sign-in': ['login', 'log in'], 'sign-up': ['register', 'registration'], verify: ['one-time code', '2FA'], 'two-factor': ['2FA'], 'forgot-password': ['lost password'],
  storefront: ['e-commerce', 'online shop'], cart: ['basket'], checkout: ['payment'], landing: ['home page'], help: ['knowledge base'], survey: ['questionnaire'],
};
