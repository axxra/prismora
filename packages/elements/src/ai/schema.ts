/**
 * What a model is given so it can answer with components: a system prompt, a JSON Schema and a tool definition,
 * all generated from the catalogue. No DOM: call these on your server.
 *
 * @example
 * import { uiPrompt } from '@prismora/elements/ai';
 * const system = `${yourInstructions}\n\n${uiPrompt({ actions: [{ name: 'book', about: 'Book the chosen flight', params: '{ flight: string }' }] })}`;
 */
import { UI_CATALOG, UI_TYPES, type UiAction, type UiComponent, type UiField, type UiFields, type UiKind, type UiType } from './catalog';

export interface UiPromptOptions {
  /** Only these components (default: all). */
  types?: UiType[] | undefined;
  /** The actions buttons and forms may report, as your app handles them. Without any, the model is told not to add buttons with actions or forms. */
  actions?: UiAction[] | undefined;
}

type Json = Record<string, unknown>;
const isFields = (of: UiKind | UiFields): of is UiFields => typeof of === 'object' && !Array.isArray(of) && !('list' in of);

/* ---- JSON Schema ---- */

function kindSchema(kind: UiKind, about?: string): Json {
  const note = about ? { description: about } : {};
  if (typeof kind === 'string') {
    if (kind === 'number') return { type: 'number', ...note };
    if (kind === 'boolean') return { type: 'boolean', ...note };
    if (kind === 'params') return { type: 'object', ...note };
    return { type: 'string', ...note };
  }
  if (Array.isArray(kind)) return { type: 'string', enum: [...kind], ...note };
  const of = (kind as { list: UiKind | UiFields }).list;
  return { type: 'array', items: isFields(of) ? fieldsSchema(of) : kindSchema(of), ...note };
}
function fieldsSchema(fields: UiFields, extra: Json = {}, required: string[] = []): Json {
  const properties: Json = { ...extra };
  for (const [name, field] of Object.entries(fields)) properties[name] = kindSchema(field.kind, field.about);
  return { type: 'object', properties, required: [...required, ...Object.entries(fields).filter(([, f]) => f.required).map(([n]) => n)], additionalProperties: false };
}
const chosen = (types?: UiType[]): UiType[] => (types?.length ? UI_TYPES.filter((t) => types.includes(t)) : UI_TYPES);

/**
 * JSON Schema (2020-12) of an answer's components: `{ ui: [component, …] }`.
 * Use it for a tool's input or for structured output. Every component is an object with `type` and its props.
 */
export function uiSchema(options: UiPromptOptions = {}): Json {
  const children = { type: 'array', items: { anyOf: [{ type: 'string' }, { $ref: '#/$defs/component' }] } };
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: { ui: { type: 'array', items: { $ref: '#/$defs/component' }, description: 'The components to show, in order.' } },
    required: ['ui'],
    additionalProperties: false,
    $defs: {
      component: {
        anyOf: chosen(options.types).map((type) => {
          const spec: UiComponent = UI_CATALOG[type];
          return { description: spec.about, ...fieldsSchema(spec.props, { type: { const: type }, ...(spec.children ? { children } : {}) }, ['type']) };
        }),
      },
    },
  };
}

/**
 * A tool the model calls to show components, for APIs with tool use. The schema goes where your API wants it:
 * `input_schema` (Claude), `parameters` (OpenAI functions), `parametersJsonSchema` (Gemini).
 * Give the tool's input to `<pm-ai-response>` as its `ui` property.
 */
export function uiTool(options: UiPromptOptions = {}): { name: string; description: string; schema: Json } {
  return {
    name: 'show_ui',
    description: 'Show the reader interface components (cards, tables, charts, steps, forms, buttons) as part of the answer. Use it when a component is clearer than text; keep explanations in your normal text.',
    schema: uiSchema(options),
  };
}

/* ---- System prompt ---- */

function kindText(kind: UiKind): string {
  if (typeof kind === 'string') return kind === 'text' || kind === 'url' || kind === 'image' || kind === 'icon' ? 'string' : kind === 'params' ? 'object' : kind;
  if (Array.isArray(kind)) return kind.map((v) => JSON.stringify(v)).join(' | ');
  const of = (kind as { list: UiKind | UiFields }).list;
  return `${isFields(of) ? fieldsText(of) : kindText(of)}[]`;
}
const fieldText = ([name, field]: [string, UiField]) => `${name}${field.required ? '' : '?'}: ${kindText(field.kind)}`;
const fieldsText = (fields: UiFields): string => `{ ${Object.entries(fields).map(fieldText).join('; ')} }`;
/** Notes worth their tokens: only for props whose name does not say it. */
const notes = (fields: UiFields): string => Object.entries(fields).filter(([, f]) => f.about).map(([n, f]) => `${n}: ${f.about}`).join('. ');

/** One line per component: `stat { label: string; value: string; delta?: string } - One key number… (value: As shown…)`. */
export function describeComponents(types?: UiType[]): string {
  return chosen(types).map((type) => {
    const spec: UiComponent = UI_CATALOG[type];
    const props = Object.entries(spec.props).map(fieldText);
    if (spec.children) props.push('children');
    const hint = notes(spec.props);
    return `${type} ${props.length ? `{ ${props.join('; ')} }` : '{}'} - ${spec.about}${hint ? ` (${hint})` : ''}`;
  }).join('\n');
}

/**
 * Instructions for the model: how to add components to a Markdown answer, the rules, and the components with their props.
 * Add it to your system prompt. About 2,300 tokens for the whole catalogue; pass `types` to send fewer.
 */
export function uiPrompt(options: UiPromptOptions = {}): string {
  const actions = options.actions ?? [];
  const forms = actions.length > 0;
  const types = chosen(options.types).filter((t) => forms || (t !== 'form' && UI_CATALOG[t as UiType] && (UI_CATALOG[t] as UiComponent).within !== 'form'));
  return `# Answering with interface components

Write your answer in Markdown. Where a component is clearer than prose (numbers to compare, a table of results, steps, options to pick from${forms ? ', a form to fill in' : ''}), add a fenced code block with the language \`ui\` that holds JSON: one component, or an array of components.

\`\`\`ui
{"type":"grid","children":[
  {"type":"stat","label":"Revenue","value":"$48,200","delta":"+12%","trend":"up"},
  {"type":"stat","label":"Orders","value":"1,284","delta":"-3%","trend":"down"}
]}
\`\`\`

Rules:
- A component is an object with "type" and the props of that type. Types that list \`children\` take an array of components and strings in "children".
- Use only the types and props listed below. No HTML, no other keys, no comments in the JSON.
- Explanations stay in Markdown outside the block. Do not repeat in prose what a component already shows.
- Use components when they help, not in every answer. A short answer is plain text.
- Props of kind text and strings in "children" may use inline Markdown: **bold**, \`code\`, [links](https://example.com).
- Give every chart, table and list a "label" that says what it shows.
${forms ? `- A button with "action", or a form, reports back to you: the next user message carries the action name, its "params" and the form's values by field "name". Use only these actions:
${actions.map((a) => `  - ${a.name}${a.params ? ` ${a.params}` : ''}: ${a.about}`).join('\n')}` : '- Buttons may only be links ("href"). Do not use "action" and do not add forms: this conversation cannot receive them.'}
- "suggestions" offers short replies; picking one sends it as the next user message.

Components:
${describeComponents(types)}`;
}
