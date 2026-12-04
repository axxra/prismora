import { CATALOG } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import { COMPONENTS, TOP_LEVEL, pascalName, type ApiComponent } from './api';
import { DOC_NAV } from './docs';

const SITE = 'https://prismora.design';

export const RULES = `## Rules for agents
- Use Prismora components (<pm-*> or @prismora/<framework> wrappers) and tokens (--pm-*). Never hard-code colours, radii, shadows or durations.
- Shared attributes: variant (solid|soft|outline|ghost|link), tone (accent|secondary|neutral|success|warning|danger|info), size (xs|sm|md|lg|xl),
  surface (flat|outline|gradient|glass|neumorphic), radius (none|sharp|rounded|soft|pill), density (compact|comfortable|spacious), motion (none|reduced|full).
- Mobile: one markup for desktop, tablet and phone. Responsive by default; add mobile to <html> (or an area/component) for native app patterns on touch devices: tab bar and bottom sheets on phones, labelled rail on tablets, back button and collapsing title in <pm-app-bar>. Desktops are the same in both modes. mobile="false" opts out; autoNative() turns it on only when installed.
- tone/surface/radius/density/motion are contextual: set data-tone, data-surface… on a container and descendants inherit them.
- Style controls: shadows, borders and each surface's make-up are custom properties, not fixed values. Set them in the theme config
  (shadow: { angle, depth, softness, strength, color }, border: { width }, glass, gradient, neumorphic) or as CSS on the root or on any
  element with data-surface: --pm-light-angle (0deg = light from above), --pm-shadow-depth, --pm-shadow-softness, --pm-shadow-strength (1 = as designed),
  --pm-shadow-ink, --pm-border-width, --pm-glass-blur/-opacity/-saturation/-sheen/-edge/-tint, --pm-gradient-angle/-strength/-sheen/-from/-to,
  --pm-neu-highlight/-curve/-light. Use --pm-elevation-1…5 for your own shadows so they follow the same light. Full list: ${SITE}/docs/surfaces#controls
- Every form control needs label="…". Icon-only buttons need label="…".
- Load the foundation once: import '@prismora/css/foundation.css' (tokens, theme, base). Then import only the elements you use:
  import '@prismora/elements/button'; import '@prismora/elements/combobox' (each registers its tag and brings its own CSS).
  Wrappers (@prismora/react|vue|svelte) register their element automatically. '@prismora/elements/define' registers everything (prototypes only).
- Icons: import { check, trash } from '@prismora/icons' and icon(check), or registerIcons([check]) from '@prismora/elements/icon' then <pm-icon name="check">.
- Pick the specific component instead of building one: combobox (searchable select, multi tags), date-picker/calendar, number-input, pin-input (OTP),
  rating, segmented, file-upload, data-table, tree, command (⌘K palette), pagination, breadcrumb, steps, carousel, tag, stat, timeline, empty-state.
- Typography: data-font="system|inter|figtree|jakarta|manrope|grotesk|friendly|editorial" on any element switches font pairings; load fonts with import '@prismora/fonts/pairing-<id>'.
  Long-form text: class="pm-prose". Text utilities: pm-text-xs…5xl, pm-heading, pm-lead, pm-eyebrow, pm-font-mono, pm-truncate, pm-line-clamp, pm-tabular.
- Theme: data-mode="light|dark" and data-theme="<name>" on any element. Generate themes with @prismora/theme defineTheme({ seed }).
- CSS-only alternative (zero JS): class="pm-button" data-variant="soft" data-tone="danger", class="pm-input", class="pm-card"…
- Setup: \`npx @prismora/cli init --yes --framework <next|react-router|tanstack-start|react|preact|nuxt|vue|sveltekit|svelte|solid-start|solid|qwik|astro|angular|lit|html> --json\` wires CSS, theme and the no-flash script.
- Whole screens: start from a template (\`npx @prismora/cli add <template> --write\` or the MCP tool scaffold_page), then replace the sample data. Templates with working controls come as a page plus \`prismora/<template>/data.ts\` (sample data) and \`behavior.ts\` (framework-neutral \`setup(root, data)\` that wires the controls). The app layout alone: \`npx @prismora/cli add app-shell --write\`.
- Layout: pm-stack, pm-cluster, pm-grid (--pm-grid-min), pm-split (sidebar), pm-switcher, pm-scroll-x (horizontal lanes), pm-container, pm-center; page actions: pm-action-bar (pinned above the tab bar on native phones); brand lockup: pm-brand.
- App shell: <pm-app> with aside.pm-app-side (pm-brand, pm-nav, .pm-app-side-footer), div.pm-app-main (<pm-app-bar>, main.pm-app-content) and optional aside.pm-app-detail. It picks sidebar, icon rail, labelled rail, drawer, tab bar or top row from the screen size and the mobile mode (layout, collapsible, persist, tablet-nav, mobile-nav, max-tabs; showDetail(), toggleNav()).`;

export function llmsIndex(): string {
  const docs = DOC_NAV.flatMap((g) => g.items.map((i) => `- [${i.label}](${SITE}${i.href})`)).join('\n');
  const comps = TOP_LEVEL.map((e) => {
    const c = COMPONENTS.find((x) => x.tag === e.tag)!;
    return `- [${pascalName(e.tag)} <${e.tag}>](${SITE}/components/${e.tag.slice(3)}): ${c.description.split('\n')[0]}`;
  }).join('\n');
  return `# Prismora

> Framework-agnostic design system: OKLCH theme generation from one seed colour, five surface styles (flat, outline, gradient, glass, neumorphic), motion tokens, and accessible web components with typed wrappers for React, Vue, Svelte, Solid and Angular.

${RULES}

## Docs
${docs}
- [Theme generator](${SITE}/generator): build a theme in the browser; share links import via \`prismora theme import <url>\`.

## Components
${comps}

## Templates
${PATTERNS.map((p) => `- [${p.title}](${SITE}/examples/${p.id}) (\`${p.id}\`, ${p.category}): ${p.description}`).join('\n')}

## Optional
- [Full API for every component](${SITE}/llms-full.txt)
- [Reference app per framework](https://github.com/axxra/prismora/tree/main/examples)
- MCP server: \`npx -y @prismora/mcp\` (tools: list_components, get_component, search_tokens, generate_theme, import_theme_url, validate_markup, scaffold_page, scaffold_app_shell, ai_ui_kit, validate_ai_ui)
- AI answers as components: \`<pm-ai-response>\` draws a model's Markdown and typed components (cards, tables, charts, forms); \`uiPrompt()\` from \`@prismora/elements/ai\` is the system prompt for the model. Guide: ${SITE}/docs/ai-responses
`;
}

function componentBlock(c: ApiComponent): string {
  const entry = CATALOG.find((e) => e.tag === c.tag);
  const own = c.attributes.filter((a) => !a.context);
  const attrs = own.map((a) => {
    const t = a.type === 'enum' ? a.values!.join(' | ') : a.type === 'json' ? `${a.tsType ?? 'object'} (property or JSON)` : a.type;
    return `  - ${a.name}${a.property !== a.name ? ` (prop ${a.property})` : ''}: ${t}${a.default ? ` = ${a.default}` : ''}${a.description ? ` — ${a.description}` : ''}`;
  });
  const lines = [`### <${c.tag}> (${pascalName(c.tag)})${entry?.childOf ? ` — child of <${entry.childOf}>` : ''}`, c.description];
  if (c.formAssociated) lines.push('Form-associated: participates in <form> submit/reset/validation.');
  if (attrs.length) lines.push('Attributes:', ...attrs);
  if (c.attributes.some((a) => a.context)) lines.push('Also: contextual tone, surface, radius, density, motion' + (c.attributes.some((a) => a.name === 'elevation') ? ', elevation (0–5)' : '') + '.');
  if (c.events.length) lines.push(`Events: ${c.events.map((e) => `${e.name}${e.description ? ` (${e.description})` : ''}`).join('; ')}`);
  if (c.slots.length) lines.push(`Slots: ${c.slots.map((s) => `${s.name || 'default'}${s.description ? ` (${s.description})` : ''}`).join('; ')}`);
  if (c.parts.length) lines.push(`Parts: ${c.parts.map((p) => p.name).join(', ')}`);
  if (c.methods.length) lines.push(`Methods: ${c.methods.map((m) => `${m}()`).join(', ')}`);
  if (entry && !entry.childOf) lines.push('Example:', '```html', entry.demo, '```');
  return lines.join('\n');
}

export function llmsFull(): string {
  return `# Prismora — full component reference

${RULES}

## Install
\`\`\`sh
bun add @prismora/css @prismora/elements   # + @prismora/react | vue | svelte | solid | angular
\`\`\`

## Framework conventions
- React: import { Button } from '@prismora/react'; events as camelCase props: pm-change → onPmChange, pm-input → onPmInput.
- Vue: import { Input } from '@prismora/vue'; v-model on form controls; events @pm-change. Configure isCustomElement: t => t.startsWith('pm-').
- Svelte 5: import { Input } from '@prismora/svelte'; bind:value / bind:checked; events onPmChange; named slots are snippets: {#snippet footer()}…{/snippet}.
- Solid: raw tags; prop:value, onPm-change. import type {} from '@prismora/solid' for JSX typings; import '@prismora/elements/<name>' per element.
- Toast: import { toast } from '@prismora/elements/toast' (or any wrapper package); toast({ title, description?, tone?, duration? }).

## Components
${COMPONENTS.map(componentBlock).join('\n\n')}
`;
}
