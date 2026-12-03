/**
 * Normalizes custom-elements.json (CEM analyzer output) into `components.json`:
 * a compact, framework-neutral, AI-friendly API description used by wrapper codegen,
 * the docs site, llms.txt and the MCP server.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ApiAttribute, ApiComponent, ApiManifest } from '../packages/elements/src/manifest';
export type { ApiAttribute, ApiComponent };

const pkg = join(import.meta.dir, '../packages/elements');
const cem = JSON.parse(readFileSync(join(pkg, 'custom-elements.json'), 'utf8'));
// The analyzer lists modules in the order the file system returns them, which differs between runs and machines.
// Sorting by path keeps custom-elements.json stable: a diff then means the API changed (packages/elements/test/api.test.ts).
cem.modules.sort((a: { path: string }, b: { path: string }) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
writeFileSync(join(pkg, 'custom-elements.json'), `${JSON.stringify(cem, null, 2)}\n`);

/** String-literal union aliases (`type Tone = 'accent' | …`) in a source file, read so docs never drift from code. */
function literalAliases(file: string): Record<string, string[]> {
  const src = readFileSync(join(pkg, file), 'utf8');
  const out: Record<string, string[]> = {};
  for (const m of src.matchAll(/^(?:export )?type (\w+) = ((?:\s*\|?\s*'[^']*')+);/gm)) {
    out[m[1]!] = [...m[2]!.matchAll(/'([^']*)'/g)].map((v) => v[1]!);
  }
  return out;
}
/** Aliases shared by every component (src/base.ts). */
const ALIASES = literalAliases('src/base.ts');
const CONTEXT = new Set(['tone', 'surface', 'radius', 'density', 'motion', 'elevation']);

function resolveType(text = 'string', aliases: Record<string, string[]> = ALIASES): Pick<ApiAttribute, 'type' | 'values' | 'tsType'> {
  const parts = text.split('|').map((p) => p.trim()).filter((p) => p && p !== 'undefined' && p !== 'null');
  const values = new Set<string>();
  let kind: ApiAttribute['type'] = 'string';
  for (const p of parts) {
    if (aliases[p]) aliases[p].forEach((v) => values.add(v));
    else if (/^'.*'$/.test(p)) values.add(p.slice(1, -1));
    else if (p === 'boolean') kind = 'boolean';
    else if (p === 'number') kind = 'number';
    // Arrays, records, object literals and named object types are set as properties (or JSON in the attribute).
    else if (/\[\]$|^Array<|^Record<|^\{|^[A-Z]\w*(<.*>)?$/.test(p)) return { type: 'json', tsType: parts.join(' | ') };
  }
  if (values.size) return { type: 'enum', values: [...values] };
  return { type: kind };
}

/**
 * Meaning of attributes shared by many components, used only when a component does not document its own.
 * Component-specific behaviour must be documented in the component's JSDoc (the docs test enforces a description).
 */
const SHARED_DOCS: Record<string, string> = {
  size: 'Size: xs, sm, md (default), lg or xl.',
  disabled: 'Not interactive (and not submitted, for form controls).',
  value: 'Current value.',
  name: 'Form field name: the value is submitted under it.',
  label: 'Accessible name (and visible label where the component shows one).',
  hint: 'Help text under the field, linked to it for screen readers.',
  required: 'The form cannot be submitted until this has a value.',
  readonly: 'Focusable and submitted, but not editable.',
  'hide-label': 'Hide the label visually; it stays the accessible name.',
  placeholder: 'Hint text shown while empty (not a replacement for `label`).',
  min: 'Lowest allowed value.',
  max: 'Highest allowed value.',
  step: 'Increment between allowed values.',
  heading: 'Title text.',
  description: 'Supporting text under the title.',
  open: 'Whether it is open. Set to open or close it; changes when the user opens or closes it.',
  orientation: 'Layout and arrow-key direction: horizontal or vertical.',
  variant: 'Visual style.',
  'empty-text': 'Text shown when there is nothing to list.',
  selected: 'Whether this item is selected.',
  multiple: 'Allow more than one value.',
  locale: 'BCP 47 locale for formatting (default: the page language).',
  href: 'Link target: renders a link instead of a button.',
  checked: 'Whether it is on (submitted with the form when on).',
  indeterminate: 'Mixed state (neither on nor off), e.g. a "select all" with some items selected.',
  autocomplete: 'Browser autofill hint (the HTML `autocomplete` token).',
  maxlength: 'Maximum number of characters.',
  minlength: 'Minimum number of characters.',
  'show-value': 'Show the current value next to the control.',
  'mobile-variant': 'Layout on phones when native mobile is on.',
  shape: 'Outline shape.',
  expanded: 'Whether its children are shown.',
  loading: 'Show a loading state (and mark the region busy for assistive tech).',
  striped: 'Shade alternate rows.',
  range: 'Select a start and end date instead of one date.',
  type: 'Native type of the underlying control.',
};

const components: ApiComponent[] = [];
for (const mod of cem.modules) {
  for (const d of mod.declarations ?? []) {
    if (!d.tagName) continue;
    const aliases = { ...ALIASES, ...literalAliases(mod.path as string) };
    const doc: string = d.description ?? '';
    const examples = [...doc.matchAll(/@example\s+([\s\S]*?)(?=\n\s*@|\s*$)/g)].map((m) => (m[1] ?? '').trim());
    const description = doc.replace(/@example[\s\S]*/g, '').trim();
    const attributes: ApiAttribute[] = (d.attributes ?? [])
      .filter((a: { name: string }) => !a.name.startsWith('_'))
      .map((a: { name: string; fieldName?: string; type?: { text: string }; default?: string; description?: string }) => {
        const field = (d.members ?? []).find((m: { name: string }) => m.name === (a.fieldName ?? a.name));
        return {
          name: a.name,
          property: a.fieldName ?? a.name,
          ...resolveType(a.type?.text, aliases),
          ...(a.default ? { default: a.default.replace(/^'|'$/g, '') } : {}),
          ...((a.description ?? field?.description ?? SHARED_DOCS[a.name]) ? { description: a.description ?? field?.description ?? SHARED_DOCS[a.name] } : {}),
          ...(CONTEXT.has(a.name) ? { context: true } : {}),
        };
      });
    components.push({
      tag: d.tagName,
      className: d.name,
      module: `@prismora/elements/${(mod.path as string).replace(/^src\/components\//, '').replace(/\.ts$/, '')}`,
      description,
      formAssociated: (d.members ?? []).some((m: { name: string; static?: boolean }) => m.name === 'formAssociated' && m.static),
      attributes,
      events: (d.events ?? []).filter((e: { name: string }) => e.name?.startsWith('pm-')).map((e: { name: string; description?: string }) => ({ name: e.name, description: e.description })),
      slots: (d.slots ?? []).map((s: { name: string; description?: string }) => ({ name: s.name, description: s.description })),
      parts: (d.cssParts ?? []).map((p: { name: string; description?: string }) => ({ name: p.name, description: p.description })),
      methods: (d.members ?? [])
        .filter((m: { kind: string; privacy?: string; name: string; static?: boolean }) => m.kind === 'method' && !m.privacy && !m.static && !m.name.startsWith('#') && !['render', 'connectedCallback', 'disconnectedCallback', 'attributeChangedCallback', 'formResetCallback', 'formStateRestoreCallback', 'formDisabledCallback'].includes(m.name))
        .map((m: { name: string }) => m.name),
      examples,
    });
  }
}
components.sort((a, b) => a.tag.localeCompare(b.tag));

const out: ApiManifest = {
  $schema: 'https://prismora.design/schemas/components.json',
  name: '@prismora/elements',
  contextAttributes: Object.fromEntries(
    (['Tone', 'Surface', 'Radius', 'Density', 'Motion'] as const).map((t) => {
      const values = ALIASES[t];
      if (!values) throw new Error(`src/base.ts no longer declares type ${t} as a string-literal union`);
      return [t.toLowerCase(), values];
    }),
  ),
  components,
};
writeFileSync(join(pkg, 'components.json'), `${JSON.stringify(out, null, 2)}\n`);
console.log(`manifest: ${components.length} components → packages/elements/components.json`);
