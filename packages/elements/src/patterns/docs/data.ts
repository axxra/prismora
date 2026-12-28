/**
 * Sample page of the documentation template. Replace `nav` with your docs' table of contents, `doc` and `sections`
 * with the page your CMS or Markdown files return, and `versions` with the versions you publish: "On this page" is
 * built from `sections`, and the page and `behavior.ts` read nothing else.
 */

export interface NavItem { label: string; href: string; icon: string; current: boolean }
export interface DocSection {
  id: string;
  title: string;
  paragraphs: { text: string }[];
  /** A code example under the text. */
  code?: { label: string; language: 'js' | 'css' | 'shell' | 'markup'; code: string };
  /** A callout under the text. */
  note?: { tone: 'info' | 'warning' | 'success'; heading: string; text: string };
  /** A table of tokens under the text. */
  rows?: { token: string; role: string; example: string }[];
}

const item = (label: string, href: string, icon: string, current = false): NavItem => ({ label, href, icon, current });
const text = (...paragraphs: string[]) => paragraphs.map((p) => ({ text: p }));

export const nav = [
  { label: 'Getting started', items: [
    item('Introduction', '/docs/introduction', 'book-open'),
    item('Installation', '/docs/installation', 'download'),
    item('Quick start', '/docs/quick-start', 'zap'),
  ] },
  { label: 'Guides', items: [
    item('Theming', '/docs', 'palette', true),
    item('Dark mode', '/docs/dark-mode', 'moon'),
    item('Forms', '/docs/forms', 'edit'),
    item('Server data', '/docs/server-data', 'database'),
  ] },
  { label: 'Reference', items: [
    item('Components', '/docs/components', 'layout'),
    item('Tokens', '/docs/tokens', 'layers'),
    item('Command line', '/docs/cli', 'terminal'),
  ] },
];

export const doc = {
  section: 'Guides',
  title: 'Theming',
  lead: 'One seed colour makes the whole palette: accents, neutrals, states and both colour modes. Change it in one place and every screen follows.',
  updated: '3 December 2026',
  minutes: '5 min read',
  edit: 'https://git.lumen.example/docs/edit/main/guides/theming.md',
  previous: { label: 'Quick start', href: '/docs/quick-start' },
  next: { label: 'Dark mode', href: '/docs/dark-mode' },
};

export const sections: DocSection[] = [
  { id: 'seed', title: 'Start from one colour', paragraphs: text(
    'A theme starts from a seed colour. Lumen works out ten steps of it, a neutral grey with a hint of the same hue, and colours for success, warning and danger that sit well beside it.',
    'Every step is checked for contrast, so text stays readable on every background the theme makes.',
  ), code: { label: 'theme.ts', language: 'js', code: "import { defineTheme } from '@lumen/theme';\n\nexport default defineTheme({\n  seed: '#7c5cff',\n  radius: 'rounded',\n});" } },
  { id: 'tokens', title: 'Use tokens, not colours', paragraphs: text(
    'Components never name a colour. They read tokens that say what a colour is for, so a new seed changes them all at once.',
  ), rows: [
    { token: '--lumen-accent', role: 'Buttons, links, the selected item', example: 'Save, a current tab' },
    { token: '--lumen-surface', role: 'Cards, panels and dialogs', example: 'The card around a form' },
    { token: '--lumen-border', role: 'Lines between parts', example: 'Table rows, field outlines' },
    { token: '--lumen-danger', role: 'Destructive actions and errors', example: 'Delete, a failed payment' },
  ] },
  { id: 'dark-mode', title: 'Dark mode comes with it', paragraphs: text(
    'The dark palette is made from the same seed, not by inverting the light one. Lumen follows the system setting until a person picks a mode, then remembers it.',
  ), note: { tone: 'info', heading: 'No flash on load', text: 'Add the small script from the installation guide to the head of the page, and the saved mode applies before the first paint.' } },
  { id: 'per-section', title: 'A different theme for one section', paragraphs: text(
    'Set a theme on any element and everything inside it uses that theme: a marketing band in the brand colour, or a danger zone in red.',
  ), code: { label: 'settings.html', language: 'markup', code: '<section data-theme="danger">\n  <h2>Delete the workspace</h2>\n  <button class="lumen-button">Delete</button>\n</section>' },
  note: { tone: 'warning', heading: 'Check the contrast', text: 'A seed that is very light or very dark leaves little room for readable text. The command line warns you when a pair falls under 4.5 to 1.' } },
  { id: 'export', title: 'Export the theme', paragraphs: text(
    'The same theme can be written as CSS variables, a Tailwind preset or design tokens for your design tool.',
  ), code: { label: 'Terminal', language: 'shell', code: 'npx lumen theme export --format tailwind' } },
];

const latest = '2.4 (latest)';
export const versions = [latest, '2.3', '1.x'];

export const data = {
  nav,
  doc,
  sections,
  versions,
  version: latest,
};
export type DocsData = typeof data;
