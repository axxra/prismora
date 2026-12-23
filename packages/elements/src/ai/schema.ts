/** The prompt, JSON Schema and tool share the catalogue. All three can run on a server. */
import { UI_CATALOG, UI_TYPES, type UiComponent, type UiFields, type UiKind, type UiPolicy, type UiType } from './catalog';

export interface UiPromptOptions extends UiPolicy {
  /** Omit examples, descriptions and optional hints from the Markdown prompt. */
  compact?: boolean | undefined;
}

type Json = Record<string, unknown>;
const isFields = (of: UiKind | UiFields): of is UiFields => typeof of === 'object' && !Array.isArray(of) && !('list' in of);
const specOf = (type: UiType): UiComponent => UI_CATALOG[type];

/** A requested subset stays a subset, even if no usable root component remains. */
function chosen({ types, actions }: UiPolicy): UiType[] {
  const selected = UI_TYPES.filter((t) => (!types || types.includes(t)) && !(t === 'form' && actions?.length === 0));
  const names = new Set<string>(selected);
  return selected.filter((type) => {
    const { within, only } = specOf(type);
    return (!within || names.has(within)) && (!only || names.has(only));
  });
}

/** Apply the same action restrictions to a nested list item as to a top-level button. */
function allowed(fields: UiFields, actions: UiPolicy['actions']): UiFields {
  if (!actions) return fields;
  const result: UiFields = {};
  for (const [name, field] of Object.entries(fields)) {
    if (!actions.length && (name === 'action' || name === 'params')) continue;
    const kind = field.kind;
    if (name === 'action') result[name] = { ...field, kind: [...new Set(actions.map((a) => a.name))] };
    else if (typeof kind === 'object' && 'list' in kind && isFields(kind.list)) {
      result[name] = { ...field, kind: { list: allowed(kind.list, actions) } };
    } else result[name] = field;
  }
  return result;
}

function kindSchema(kind: UiKind, about?: string): Json {
  const note = about ? { description: about } : {};
  if (typeof kind === 'string') {
    if (kind === 'number' || kind === 'boolean') return { type: kind, ...note };
    if (kind === 'params') return { type: 'object', ...note };
    if (kind === 'icon') return { type: 'string', pattern: '^[a-z0-9-]{1,40}$', ...note };
    if (kind === 'currency') return { type: 'string', pattern: '^[A-Za-z]{3}$', ...note };
    if (kind === 'ratio') return { type: 'string', pattern: '^[0-9.]+([/:][0-9.]+)?$', ...note };
    return { type: 'string', ...note };
  }
  if (!('list' in kind)) return { type: 'string', enum: [...kind], ...note };
  const of = kind.list;
  return { type: 'array', items: isFields(of) ? fieldsSchema(of) : of === 'number' ? { type: ['number', 'null'] } : kindSchema(of), ...note };
}
function fieldsSchema(fields: UiFields, extra: Json = {}, required: string[] = []): Json {
  const properties: Json = { ...extra };
  for (const [name, field] of Object.entries(fields)) properties[name] = {
    ...kindSchema(field.kind, field.about), ...(field.bounds ? { minimum: field.bounds[0], maximum: field.bounds[1] } : {}),
  };
  return { type: 'object', properties, required: [...required, ...Object.entries(fields).filter(([, f]) => f.required).map(([n]) => n)], additionalProperties: false };
}

/** JSON Schema (2020-12) of the tool input, `{ ui: [component, …] }`. Set actions to [] to exclude form controls and action props. */
export function uiSchema(options: UiPromptOptions = {}): Json {
  const types = chosen(options);
  const alternatives = (accept: (type: UiType) => boolean, text = false) => {
    const anyOf: Json[] = text ? [{ type: 'string' }] : [];
    types.forEach((type, i) => {
      if (accept(type)) anyOf.push({ $ref: `#/$defs/component/anyOf/${i}` });
    });
    return anyOf.length ? { anyOf } : false;
  };
  const root = alternatives((type) => !specOf(type).within);
  const entries = types.map((type) => {
    const spec = specOf(type);
    const items = spec.only ? alternatives((child) => child === spec.only)
      : type === 'form' ? alternatives((child) => child !== 'form' && (!specOf(child).within || specOf(child).within === type), true)
        : { anyOf: [{ type: 'string' }, { $ref: '#/$defs/root' }] };
    const children = spec.children ? { children: { type: 'array', items } } : {};
    const fields = allowed(spec.props, options.actions);
    return { description: spec.about, ...fieldsSchema(fields, { type: { const: type }, ...children }, ['type']) };
  });
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: { ui: { type: 'array', items: { $ref: '#/$defs/root' }, description: 'The components to show, in order.' } },
    required: ['ui'],
    additionalProperties: false,
    $defs: { root, component: entries.length ? { anyOf: entries } : false },
  };
}

/** A show_ui tool whose input can be passed to the component's ui property. */
export function uiTool(options: UiPromptOptions = {}): { name: string; description: string; schema: Json } {
  const actions = options.actions?.map((a) => `${a.name}${a.params ? ` ${a.params}` : ''}: ${a.about}`).join('\n');
  return {
    name: 'show_ui',
    description: 'Show interface components where they help. Keep explanations in your normal text.' + (actions ? `\nActions:\n${actions}` : ''),
    schema: uiSchema(options),
  };
}

function kindText(kind: UiKind): string {
  if (typeof kind === 'string') return kind === 'number' || kind === 'boolean' ? kind : kind === 'params' ? 'object' : 'string';
  if (!('list' in kind)) return kind.map((v) => JSON.stringify(v)).join(' | ');
  const of = kind.list;
  return `${isFields(of) ? `{ ${fieldsText(of).join('; ')} }` : of === 'number' ? '(number | null)' : kindText(of)}[]`;
}
const fieldsText = (fields: UiFields) => Object.entries(fields).map(([name, field]) => `${name}${field.required ? '' : '?'}: ${kindText(field.kind)}`);

function descriptions(types: readonly UiType[], options: UiPromptOptions): string {
  return types.map((type) => {
    const spec = specOf(type);
    const fields = allowed(spec.props, options.actions);
    const props = fieldsText(fields);
    if (spec.children) props.push(spec.only ? `children?: ${spec.only}[]` : 'children?');
    const kind = props.length ? `{ ${props.join('; ')} }` : '{}';
    const line = `${type} ${kind}${spec.within ? ` in ${spec.within}` : ''}`;
    if (options.compact) return line;
    const hints = Object.entries(fields).filter(([, f]) => f.about).map(([n, f]) => `${n}: ${f.about}`).join('. ');
    return `${line} - ${spec.about}${hints ? ` (${hints})` : ''}`;
  }).join('\n');
}

/** One line per component with props, usage and field descriptions. */
export function describeComponents(types: readonly UiType[] = UI_TYPES): string {
  return descriptions(UI_TYPES.filter((type) => types.includes(type)), {});
}

/** Instructions for Markdown answers. Restrict types or use compact mode to reduce prompt size. */
export function uiPrompt(options: UiPromptOptions = {}): string {
  const actions = options.actions ?? [];
  const types = chosen({ ...options, actions });
  if (!types.length) return 'Answer in Markdown without interface components or ui fences.';
  const example = types.includes('grid') && types.includes('stat') && !options.compact ? `
\`\`\`ui
{"type":"grid","children":[
  {"type":"stat","label":"Revenue","value":"$48,200","delta":"+12%","trend":"up"},
  {"type":"stat","label":"Orders","value":"1,284","delta":"-3%","trend":"down"}
]}
\`\`\`
` : '';
  const guidance = options.compact ? '' : `
Explain in Markdown outside the block. Do not repeat what the components show.
Use plain text for short answers. Strings in "children" may use inline Markdown.
Give each chart, table and list a descriptive label. Suggestions send the selected text as the next message.`;
  const actionRule = actions.length ? `Only these actions are allowed:
${actions.map((a) => `  - ${a.name}${a.params ? ` ${a.params}` : ''}: ${a.about}`).join('\n')}`
    : 'Do not use "action" or forms. Buttons need an href.';
  return `Answer in Markdown. Where UI helps, put JSON in a fenced \`ui\` block: one object with "type" and its listed props, or an array of them. No HTML, comments or extra keys. ? means optional. "children" takes an array of components or strings unless restricted. "in" means direct parent.
${example}${guidance}
${actionRule}

Components:
${descriptions(types, { ...options, actions })}`;
}
