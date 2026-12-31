import { CATALOG, FRAMEWORKS, type Framework } from '@prismora/elements/catalog';
import { SIZES, VARIANTS } from '@prismora/elements/base';
import { MANIFEST } from '@prismora/elements/manifest';
import { PATTERNS } from '@prismora/elements/patterns';
import { STYLE_COLORS, STYLE_CONTROLS, STYLE_GROUPS } from '@prismora/elements/theme';
import { FONT_PAIRINGS } from '@prismora/elements/tokens';
import { COMPONENTS, TOP_LEVEL, WRAPPER_NAMES, listOf, pascalName, type ApiComponent } from './api';
import { DOC_NAV } from './docs';
import { DOCS, SITE as SITE_INFO } from './seo';
import { REPO_URL } from '@prismora/elements/version'

const SITE = SITE_INFO.url;

// The lists below are read from where they are defined, so the rules cannot name a value that does not exist (or miss one).
const valuesOf = (name: string): readonly string[] => {
  const values = MANIFEST.contextAttributes[name];
  if (!values) throw new Error(`No context attribute is called ${name}`);
  return values;
};
const SURFACE_NAMES = valuesOf('surface');
const context = (name: string) => `${name} (${valuesOf(name).join('|')})`;
const STYLE = [...STYLE_CONTROLS, ...STYLE_COLORS];
const styleKeys = STYLE_GROUPS.map((g) => `${g}: { ${STYLE.filter((c) => c.group === g).map((c) => c.key).join(', ')} }`).join(', ');
const styleTokens = STYLE_GROUPS.map((g) => STYLE.filter((c) => c.group === g).map((c) => c.token).join(', ')).join('; ');
/** The framework wrappers, subpaths of @prismora/elements: every framework but plain HTML has one. */
const WRAPPERS = FRAMEWORKS.filter((f) => f !== 'html');
/** The ones with a component per element, which registers its element when imported. Solid and Angular use the tags themselves. */
export const COMPONENT_WRAPPERS = ['react', 'vue', 'svelte'] as const satisfies readonly Framework[];
// The kinds `prismora init` knows and the MCP tools are lists of the CLI and the server, which a page cannot import:
// packages/mcp/test/drift.test.ts compares the text below with them.

export const RULES = `## Rules for agents
- Use Prismora components (<pm-*> or @prismora/elements/<framework> wrappers) and tokens (--pm-*). Never hard-code colours, radii, shadows or durations.
- Attribute support and values vary by element. Read its entry or call get_component first. Common values include variant (${VARIANTS.join('|')}), ${context('tone')}, size (${SIZES.join('|')}),
  ${context('surface')}, ${context('radius')}, ${context('density')}, ${context('motion')}, ${context('elevation')}.
- Mobile: one markup for desktop, tablet and phone. Responsive by default; add mobile to <html> (or an area/component) for native app patterns on touch devices: tab bar and bottom sheets on phones, labelled rail on tablets, back button and collapsing title in <pm-app-bar>. Desktops are the same in both modes. mobile="false" opts out; autoNative() turns it on only when installed.
- ${Object.keys(MANIFEST.contextAttributes).join('/')} are contextual: set data-tone, data-surface… on a container and descendants inherit them.
- Style controls: shadows, borders and each surface's make-up are custom properties, not fixed values. Set them in the theme config
  (${styleKeys}) or as CSS on the root or on any
  element with data-surface: ${styleTokens}.
  --pm-light-angle: 0deg is light from above; depth, softness, strength and the like are 1 as designed. Use --pm-elevation-1…5 for your own shadows so they follow the same light. Full list: ${SITE}/docs/surfaces#controls
- Translate built-in labels with \`provideMessages(document, { fr })\`. Import \`provideMessages\` from \`@prismora/elements/utils/locale\` and the optional pack from \`@prismora/elements/utils/fr\` or \`@prismora/elements/utils/ar\`. Keep lang and dir current on the page or nearest scope. See ${SITE}/docs/localization for a plain HTML example, typed catalogs and the keyboard matrix.
- Only extract attributes marked translatable for the matching tag in @prismora/elements/custom-elements.json. Preserve field names, IDs, submitted values and URLs.
- Every form control needs label="…". Icon-only buttons need label="…".
- For the default theme, import '@prismora/elements/css/foundation.css' (tokens, theme, base). Then import only the elements you use:
  import '@prismora/elements/button'; import '@prismora/elements/combobox' (each registers its tag and brings its own CSS).
- For your own complete theme, load @prismora/elements/css/foundation-core.css once, then the CSS from prismora theme build, including surfaces. Use @prismora/elements/css/core.css instead for all component classes. Keep foundation.css for partial overrides. The smallest base is css/base.css for elements and css/base-classes.css for a page of classes alone (add layout.css and typography.css where used). \`npx @prismora/cli theme build --no-switches\` leaves out the rules for data-surface, data-font and the like. Register the needed elements separately.
- Elements bring their own styles. The foundation has the layout and text classes (pm-stack, pm-grid, pm-lead). A component's class (pm-card, pm-site-header) needs its sheet: import '@prismora/elements/css/components/<name>.css'. Code from prismora add, get_component and scaffold_page imports the sheets of its classes (\`styles\` lists them; in Angular add them to src/styles.css). \`npx @prismora/cli doctor\` names a class without a sheet and the import to add.
  Wrappers (@prismora/elements/${COMPONENT_WRAPPERS.join('|')}) register their element automatically. '@prismora/elements/define' registers everything (prototypes only).
- Run \`npx @prismora/cli doctor --imports --offline --json\`. In imports.byRoute inspect each route’s uses for the creating file and line, registration owners and confidence. Check reasons and blockedBy in imports.findings and test a cold load before adding an import. The audit follows local imports, package and TS aliases and skips symbolic links.
- In Fyrqo, use one registration owner per tag. With elements configured, run fyrqo sync and pass numeric JSX values such as max={100}, min-chars={2} and debounce={150}. For extraction use i18n.manifests with @prismora/elements/custom-elements.json and list application text props in i18n.attributes. See ${SITE}/docs/frameworks#fyrqo-typed-elements and ${SITE}/docs/ssr#fyrqo.
- For Lit SSR import { SSR, shadowRenderer } from @prismora/elements/ssr. Pass shadowRenderer(LitElementRenderer, tags) in elementRenderers. Pick route tags from SSR.shadow and register only those modules. Keep SSR.light as HTML and provide initial text or a native fallback for SSR.client. In the browser import '@prismora/elements/hydrate' before Lit and before any element: without it the elements drop the server's markup and draw their own. See ${SITE}/docs/ssr#declarative-shadow-dom.
- For migration tooling, MANIFEST.moved from @prismora/elements/manifest maps old package names and subpaths to current imports.
- For Figma, import both release token files into one variables collection or build from your theme. See ${SITE}/docs/tokens#figma.
- Keep essential actions native until upgrade. For a chart, render the summary from its data as text inside the tag. See ${SITE}/docs/ssr#fallback.
- Icons: import { check, trash } from '@prismora/icons' and icon(check), or registerIcons([check]) from '@prismora/elements/icon' then <pm-icon name="check">.
- Pick the specific component instead of building one: combobox (searchable select, multi tags), date-picker/calendar, number-input, pin-input (OTP),
  rating, segmented, file-upload, data-table, tree, command (⌘K palette), pagination, breadcrumb, steps, carousel, tag, stat, timeline, empty-state.
- Typography: data-font="${Object.keys(FONT_PAIRINGS).join('|')}" on any element switches font pairings; load fonts with import '@prismora/fonts/pairing-<id>'.
  Long-form text: class="pm-prose". Text utilities: pm-text-xs…5xl, pm-heading, pm-lead, pm-eyebrow, pm-font-mono, pm-truncate, pm-line-clamp, pm-tabular.
- Theme: data-mode="light|dark" and data-theme="<name>" on any element (class="pm-surface-page" paints its background). Generate themes with @prismora/elements/theme defineTheme({ seed }).
- For a default pm-theme-switch in a server-rendered header, render themeSwitchFallback() from @prismora/elements/theme as the element's inner HTML. Load the segmented stylesheet with the foundation. noFlashScript restores the saved mode before first paint.
- CSS-only alternative (zero JS): class="pm-button" data-variant="soft" data-tone="danger", class="pm-input", class="pm-card"…
- Setup: \`npx @prismora/cli init --yes --framework <fyrqo|next|react-router|tanstack-start|react|preact|nuxt|vue|sveltekit|svelte|solid-start|solid|qwik|astro|angular|lit|html> --json\` wires CSS, theme and the no-flash script.
- Whole screens: start from a template (\`npx @prismora/cli add <template> --write\` or the MCP tool scaffold_page), then replace the sample data. If scaffold_page returns a next call, repeat it with part="files" to fetch the modules. Templates with working controls come as a page plus \`prismora/<template>/data.ts\` (sample data) and \`behavior.ts\` (framework-neutral \`setup(root, data)\` that wires the controls). The app layout alone: \`npx @prismora/cli add app-shell --write\`.
- Layout: pm-stack, pm-cluster, pm-grid (--pm-grid-min), pm-split (sidebar), pm-switcher, pm-scroll-x (horizontal lanes), pm-container, pm-center; page actions: pm-action-bar (pinned above the tab bar on native phones); brand lockup: pm-brand.
- App shell: <pm-app> with aside.pm-app-side (pm-brand, pm-nav, .pm-app-side-footer), div.pm-app-main (<pm-app-bar>, main.pm-app-content) and optional aside.pm-app-detail. It picks sidebar, icon rail, labelled rail, drawer, tab bar or top row from the screen size and the mobile mode (layout, collapsible, persist, tablet-nav, mobile-nav, max-tabs; showDetail(), toggleNav()).`;

export function llmsIndex(): string {
  const docs = DOC_NAV.flatMap((g) => g.items.map((i) => `- [${i.label}](${SITE}${i.href}.md): ${DOCS[i.href]?.description ?? ''}`)).join('\n');
  const comps = TOP_LEVEL.map((e) => {
    const c = COMPONENTS.find((x) => x.tag === e.tag);
    if (!c) throw new Error(`The catalog has ${e.tag}, the manifest does not`);
    return `- [${pascalName(e.tag)} <${e.tag}>](${SITE}/components/${e.tag.slice(3)}): ${c.description.split('\n')[0]}${e.aka ? ` Also called: ${e.aka.join(', ')}.` : ''}`;
  }).join('\n');
  return `# Prismora

> Framework-agnostic design system: OKLCH theme generation from one seed colour, ${SURFACE_NAMES.length} surface styles (${SURFACE_NAMES.join(', ')}), motion tokens, and accessible web components with typed wrappers for ${listOf(WRAPPER_NAMES)}.

${RULES}

## Docs
${docs}
- [Theme generator](${SITE}/generator): build a theme in the browser; share links import via \`prismora theme import <url>\`.

## Components
${comps}
- [Layout and utilities](${SITE}/components/utilities)
- [Typography](${SITE}/components/typography)

## Templates
${PATTERNS.map((p) => `- [${p.title}](${SITE}/examples/${p.id}) (\`${p.id}\`, ${p.category}): ${p.description}`).join('\n')}

## Optional
- [Everything in one file: the full API of every component, then all guides](${SITE}/llms-full.txt)
- [Reference app per framework](${REPO_URL}/tree/main/examples)
- Theme tools generate_theme and import_theme_url return a short summary and write command. Set includeCss=true only when inline stylesheet text is needed.
- MCP server: \`npx -y @prismora/mcp\` (tools: list_components, get_component, search_tokens, generate_theme, import_theme_url, validate_markup, scaffold_page, scaffold_app_shell, ai_ui_kit, validate_ai_ui)
- AI answers as components: \`<pm-ai-response>\` draws a model's Markdown and typed components (cards, tables, charts, forms); \`uiPrompt()\` from \`@prismora/elements/ai\` is the system prompt for the model. Set compact: true to shorten it and pass the same types and actions to validation. Guide: ${SITE}/docs/ai-responses
`;
}

function componentBlock(c: ApiComponent): string {
  const entry = CATALOG.find((e) => e.tag === c.tag);
  const own = c.attributes.filter((a) => !a.context);
  const attrs = own.map((a) => {
    const t = a.type === 'enum' ? (a.values ?? []).join(' | ') : a.type === 'json' ? `${a.tsType ?? 'object'} (property or JSON)` : a.type;
    return `  - ${a.name}${a.property !== a.name ? ` (prop ${a.property})` : ''}: ${t}${a.translatable ? ' (translatable)' : ''}${a.default ? ` = ${a.default}` : ''}${a.description ? ` — ${a.description}` : ''}`;
  });
  const lines = [`### <${c.tag}> (${pascalName(c.tag)})${entry?.childOf ? ` — child of <${entry.childOf}>` : ''}`, c.description];
  if (c.formAssociated) lines.push('Form-associated: participates in <form> submit/reset/validation.');
  if (attrs.length) lines.push('Attributes:', ...attrs);
  if (c.attributes.some((a) => a.context)) lines.push(`Also: contextual ${Object.keys(MANIFEST.contextAttributes).join(', ')}` + (c.attributes.some((a) => a.name === 'elevation') ? ', elevation (0–5)' : '') + '.');
  if (c.properties.length) lines.push('Properties:', ...c.properties.map((prop) => `  - ${prop.name}${prop.tsType ? ` (\`${prop.tsType}\`)` : ''}${prop.description ? ` — ${prop.description}` : ''}`));
  if (c.events.length) lines.push(`Events: ${c.events.map((e) => `${e.name}${e.detail && e.detail !== 'void' ? ` detail ${e.detail}` : ''}${e.description ? ` (${e.description})` : ''}`).join('; ')}`);
  if (c.slots.length) lines.push(`Slots: ${c.slots.map((s) => `${s.name || 'default'}${s.description ? ` (${s.description})` : ''}`).join('; ')}`);
  if (c.parts.length) lines.push(`Parts: ${c.parts.map((p) => p.name).join(', ')}`);
  if (c.cssProperties.length) lines.push('CSS custom properties:', ...c.cssProperties.map((p) => `  - ${p.name}${p.default ? ` = ${p.default}` : ''}${p.description ? ` — ${p.description}` : ''}`));
  if (c.methods.length) lines.push(`Methods: ${c.methods.map((m) => `${m}()`).join(', ')}`);
  if (entry && !entry.childOf) lines.push('Example:', '```html', entry.demo, '```');
  if (c.plainHtml) lines.push(`Without JavaScript (only the element has ${c.plainHtml.adds}):`, '```html', c.plainHtml.html, '```');
  return lines.join('\n');
}

export function llmsFull(): string {
  return `# Prismora — full component reference

${RULES}

## Install
\`\`\`sh
bun add @prismora/elements   # one package; framework wrappers are subpaths: @prismora/elements/${WRAPPERS.join(' | ')}
\`\`\`

## Framework conventions
- React: import { Button } from '@prismora/elements/react'; events as camelCase props: pm-change → onPmChange, pm-input → onPmInput.
- Vue: import { Input } from '@prismora/elements/vue'; v-model on form controls; events @pm-change. Configure isCustomElement: t => t.startsWith('pm-').
- Svelte 5: import { Input } from '@prismora/elements/svelte'; bind:value / bind:checked; events onPmChange; named slots are snippets: {#snippet footer()}…{/snippet}.
- Solid: raw tags; prop:value, onPm-change. import type {} from '@prismora/elements/solid' for JSX typings; import '@prismora/elements/<name>' per element.
- Angular: raw tags with schemas: [CUSTOM_ELEMENTS_SCHEMA]; [prop]="value", [attr.icon-start]="name", events (pm-change)="…". imports: [FormsModule, ...PRISMORA_FORMS] from '@prismora/elements/angular' for [(ngModel)] and formControl; import '@prismora/elements/<name>' per element.
- Toast: import { toast } from '@prismora/elements/toast' (or any framework wrapper: @prismora/elements/react, …); toast({ title, description?, tone?, duration? }).

## Components
${COMPONENTS.map(componentBlock).join('\n\n')}
`;
}
