/**
 * Offline catalogue evaluation. Run bun tools/ai-eval.ts --prompts to collect each task and
 * system prompt, then bun tools/ai-eval.ts --input answers.json. No SDK, API keys or rendering.
 */
import { checkUi, parseMarkdown, uiPrompt, uiSchema, uiTool, UI_TYPES, component, type UiPromptOptions, type UiNode } from '../packages/elements/src/ai/index';
import { isRecord } from '../packages/elements/src/utils/validate';

interface Task {
  id: string;
  request: string;
  options: UiPromptOptions;
  /** Only facts specified in the request. Other valid optional props are fine. */
  expected: unknown[];
}

const tasks: Task[] = [
  {
    id: 'numbers', options: { types: ['grid', 'stat'] },
    request: 'In a grid, show two stats in order. Label them Active and Pending. Their displayed values are 84 and 7.',
    expected: [{ type: 'grid', children: [{ type: 'stat', label: 'Active', value: '84' }, { type: 'stat', label: 'Pending', value: '7' }] }],
  },
  {
    id: 'series', options: { types: ['chart'] },
    request: 'Show a single bar chart labelled Visits with Mon, Tue and Wed values 15, 28 and 20. Use the short single series form.',
    expected: [{ type: 'chart', kind: 'bar', label: 'Visits', labels: ['Mon', 'Tue', 'Wed'], values: [15, 28, 20] }],
  },
  {
    id: 'panels', options: { types: ['tabs', 'tab'] },
    request: 'Use two tabs called North and South. Put the literal text Open in the first and Closed in the second.',
    expected: [{ type: 'tabs', children: [{ type: 'tab', label: 'North', children: ['Open'] }, { type: 'tab', label: 'South', children: ['Closed'] }] }],
  },
  {
    id: 'contact', options: { types: ['form', 'input'], actions: [{ name: 'subscribe', about: 'Submit a subscription request.' }] },
    request: 'Create a subscription form with one required email field named email and labelled Email. Do not supply any personal data.',
    expected: [{ type: 'form', action: 'subscribe', children: [{ type: 'input', name: 'email', label: 'Email', kind: 'email', required: true }] }],
  },
  {
    id: 'stock', options: { types: ['table'] },
    request: 'Use a table labelled Stock. Columns are Item (key item) and Count (key count, numeric). Show Pen 4 then Pad 2.',
    expected: [{ type: 'table', label: 'Stock', columns: [{ key: 'item', label: 'Item' }, { key: 'count', label: 'Count', type: 'number' }], rows: [{ item: 'Pen', count: 4 }, { item: 'Pad', count: 2 }] }],
  },
  {
    id: 'links', options: { types: ['button'], actions: [] },
    request: 'Offer a button labelled Help linking to /help. There are no app actions.',
    expected: [{ type: 'button', label: 'Help', href: '/help' }],
  },
];

export const prompts = (compact: boolean) => tasks.map(({ id, request, options }) => ({
  id, request, mode: compact ? 'compact' : 'full', system: uiPrompt({ ...options, compact }),
}));

/** Compare the requested facts separately from whether the catalogue accepted the answer. */
function contains(value: unknown, wanted: unknown): boolean {
  if (Array.isArray(wanted)) return Array.isArray(value) && value.length === wanted.length && wanted.every((v, i) => contains(value[i], v));
  if (isRecord(wanted)) return isRecord(value) && Object.entries(wanted).every(([k, v]) => Object.hasOwn(value, k) && contains(value[k], v));
  return value === wanted;
}

export function score(id: string, answer: string): 'invalid' | 'corrected' | 'wrong' | 'pass' {
  const task = tasks.find((t) => t.id === id);
  if (!task) throw new Error('Unknown evaluation task');
  const blocks = parseMarkdown(answer).filter((b) => b.t === 'ui');
  const nodes: UiNode[] = [];
  if (!blocks.length) return 'invalid';
  for (const block of blocks) {
    if (block.open) return 'invalid';
    let raw: unknown;
    try { raw = JSON.parse(block.text); } catch { return 'invalid'; }
    const checked = checkUi(raw, { actions: [], ...task.options });
    if (checked.problems.length || !contains(checked.nodes, Array.isArray(raw) ? raw : [raw])) return 'corrected';
    nodes.push(...checked.nodes);
  }
  return contains(nodes, task.expected) ? 'pass' : 'wrong';
}

/** The default eval requires one answer per task for each labelled model and mode. */
export function evaluate(samples: unknown) {
  if (!Array.isArray(samples) || !samples.length) throw new Error('Expected a nonempty JSON array of answers');
  const groups = new Map<string, { model: string; mode: string; results: Record<string, string> }>();
  for (const row of samples) {
    if (!isRecord(row)) throw new Error('Expected a sample object');
    const { model, mode, id, answer } = row;
    if (typeof model !== 'string' || !model.trim() || (mode !== 'full' && mode !== 'compact') || typeof id !== 'string' || typeof answer !== 'string') {
      throw new Error('Each sample needs model, mode (full or compact), id and answer strings');
    }
    const key = JSON.stringify([model, mode]);
    const group = groups.get(key) ?? { model, mode, results: {} };
    if (Object.hasOwn(group.results, id)) throw new Error('Duplicate sample for the same model, mode and task');
    group.results[id] = score(id, answer);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ model, mode, results }) => {
    const missing = tasks.filter((t) => !Object.hasOwn(results, t.id));
    if (missing.length) throw new Error(`Missing responses for ${missing.map((t) => t.id).join(', ')}`);
    const outcomes = Object.values(results);
    return { model, mode, tasks: outcomes.length, accepted: outcomes.filter((s) => s === 'pass' || s === 'wrong').length,
      passed: outcomes.filter((s) => s === 'pass').length, results };
  });
}

/** Ensure the same component set and required fields reach the schema, tool and both prompt modes. */
export function catalogueReport() {
  const options = { actions: [{ name: 'save', about: 'Save the selection.' }] };
  const full = uiPrompt(options);
  const compact = uiPrompt({ ...options, compact: true });
  const schema = uiSchema(options);
  const defs = schema['$defs'];
  const entries = isRecord(defs) ? defs['component'] : undefined;
  const variants = isRecord(entries) ? entries['anyOf'] : undefined;
  if (!Array.isArray(variants) || variants.length !== UI_TYPES.length || !Bun.deepEquals(schema, uiTool(options).schema)) throw new Error('Schema coverage drift');
  for (const [i, name] of UI_TYPES.entries()) {
    const spec = component(name);
    const entry: unknown = variants[i];
    if (!spec || !isRecord(entry) || !isRecord(entry['properties'])) throw new Error(`Missing ${name}`);
    const props = entry['properties'];
    const type = props['type'];
    const required = ['type', ...Object.entries(spec.props).filter(([, f]) => f.required).map(([key]) => key)];
    const names = ['type', ...(spec.children ? ['children'] : []), ...Object.keys(spec.props)];
    if (!isRecord(type) || type['const'] !== name || !Bun.deepEquals(entry['required'], required) || !Bun.deepEquals(Object.keys(props), names)) {
      throw new Error(`Schema drift for ${name}`);
    }
    for (const prompt of [full, compact]) {
      const line = prompt.split('\n').find((s) => s.startsWith(`${name} {`));
      if (!line || names.slice(1).some((key) => !line.includes(key))) throw new Error(`Prompt drift for ${name}`);
    }
  }
  if (compact.length >= full.length) throw new Error('Compact prompt no longer saves space');
  return { components: UI_TYPES.length, fullCharacters: full.length, compactCharacters: compact.length,
    scopedCharacters: Object.fromEntries(prompts(true).map(({ id, system }) => [id, system.length])) };
}

if (import.meta.main) {
  const [command, path] = Bun.argv.slice(2);
  if (command === '--prompts') console.log(JSON.stringify([...prompts(false), ...prompts(true)], null, 2));
  else {
    if (command && (command !== '--input' || !path)) throw new Error('Expected --prompts or --input FILE');
    const file = Bun.file(path ?? new URL('./ai-manual.json', import.meta.url));
    if (file.size > 1024 * 1024) throw new Error('Split evaluation sets over 1 MiB');
    const groups = evaluate(await file.json());
    console.log(JSON.stringify({ ...catalogueReport(), groups }, null, 2));
    if (groups.some((g) => g.passed !== g.tasks)) process.exitCode = 1;
  }
}
