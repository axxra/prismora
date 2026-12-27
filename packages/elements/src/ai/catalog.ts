/**
 * The components an AI answer may use, and the props each one takes.
 *
 * This one typed list is the source of everything else: the JSON Schema and the tool definition a model is given,
 * the system prompt that explains them, the check that cleans what the model wrote, and the renderer that turns it
 * into Prismora elements. They cannot disagree, because none of them has a list of its own.
 *
 * No DOM and no Lit: a server imports this module to build its prompt.
 */

export const TONES = ['accent', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info'] as const;
export type UiTone = (typeof TONES)[number];

/**
 * What a prop holds:
 * - `string`, `number`, `boolean`;
 * - `text`: a string that may use inline Markdown (bold, code, links);
 * - `url`: a link (https, http, mailto, tel or a path of this site), `image`: an image address;
 * - `icon`: the name of a registered icon, `currency`: an ISO code ("EUR"), `ratio`: width by height ("16/9");
 * - `params`: a small JSON object handed back with an action;
 * - a list of strings: one of these values;
 * - `{ list }`: an array of that kind, or of objects with these fields. In a list of numbers `null` is a missing value: the ones after it keep their places.
 */
export type UiKind = 'string' | 'text' | 'number' | 'boolean' | 'url' | 'image' | 'icon' | 'currency' | 'ratio' | 'params' | readonly string[] | { list: UiKind | UiFields };
export interface UiField { kind: UiKind; about?: string | undefined; required?: boolean; bounds?: readonly [number, number] | undefined }
export type UiFields = Record<string, UiField>;

export interface UiComponent {
  /** One line for the model: what it is and when to use it. */
  about: string;
  /** Its props. `type` and `children` are taken: they are the component's own keys. */
  props: UiFields;
  /** It contains other components (and strings) in `children`. */
  children?: boolean | undefined;
  /** Only this type of component can be a direct child. */
  only?: string | undefined;
  /** Only valid inside this component. */
  within?: string | undefined;
  /** While its JSON is still arriving it can already be shown (containers and running text). A chart or a table waits until it is whole. */
  stream?: boolean | undefined;
}

const str = (about?: string): UiField => ({ kind: 'string', about });
const text = (about?: string): UiField => ({ kind: 'text', about });
const num = (about?: string, bounds?: readonly [number, number]): UiField => ({ kind: 'number', about, bounds });
const bool = (about?: string): UiField => ({ kind: 'boolean', about });
const one = (values: readonly string[], about?: string): UiField => ({ kind: values, about });
const list = (of: UiKind | UiFields, about?: string): UiField => ({ kind: { list: of }, about });
const req = (field: UiField): UiField => ({ ...field, required: true });

const tone = one(TONES, 'Colour role');
const icon: UiField = { kind: 'icon', about: 'Icon name' };
const action = str('Name of the action reported when it is used');
const params: UiField = { kind: 'params', about: 'Data handed back with the action' };
/** Props every form field has. */
const input = { name: req(str('Key of this value in the submitted form')), label: req(str()), hint: str(), required: bool() };
const options = req(list({ value: req(str()), label: str('Shown text; the value when left out'), description: str() }));

export const UI_CATALOG = {
  /* ---- Layout ---- */
  stack: { about: 'Children one under another.', props: { gap: one(['xs', 'sm', 'md', 'lg']) }, children: true, stream: true },
  row: { about: 'Children side by side, wrapping when there is no room. For buttons, badges and short items.', props: { gap: one(['xs', 'sm', 'md', 'lg']), align: one(['start', 'center', 'end', 'between']) }, children: true, stream: true },
  grid: { about: 'Children in equal columns that fold to fewer on narrow screens. For stats and cards to compare.', props: { min: one(['sm', 'md', 'lg'], 'Smallest column width') }, children: true, stream: true },
  card: { about: 'A bordered container with an optional heading. Groups one result, option or summary.', props: { heading: str(), description: str() }, children: true, stream: true },
  tabs: { about: 'Alternative views of the same thing, one visible at a time. Children are `tab`.', props: { label: str('What the tabs switch between') }, children: true, only: 'tab', stream: true },
  tab: { about: 'One view of `tabs`.', props: { label: req(str()) }, children: true, within: 'tabs', stream: true },
  accordion: { about: 'Sections that open and close, for details most readers skip. Children are `section`.', props: { single: bool('Only one section open at a time') }, children: true, only: 'section', stream: true },
  section: { about: 'One section of `accordion`.', props: { heading: req(str()), open: bool() }, children: true, within: 'accordion', stream: true },
  divider: { about: 'A line between two parts.', props: {} },

  /* ---- Text ---- */
  heading: { about: 'A heading inside a component.', props: { text: req(str()), level: num('2 (default), 3 or 4') }, stream: true },
  text: { about: 'A paragraph inside a component.', props: { text: req(text()), size: one(['sm', 'md', 'lg']), muted: bool() }, stream: true },
  markdown: { about: 'Markdown inside a component: lists, tables, code.', props: { text: req(str('Markdown source')) }, stream: true },
  badge: { about: 'A short label for a state or category.', props: { text: req(str()), tone, variant: one(['soft', 'solid', 'outline']) } },
  status: { about: 'A coloured dot with a label: online, failing, pending.', props: { text: req(str()), tone, pulse: bool('Draw attention: it is happening now') } },
  alert: { about: 'A highlighted note: a warning, a tip, an error, a success.', props: { tone, heading: str(), text: text() }, children: true, stream: true },
  code: { about: 'Source code with highlighting and a copy button.', props: { code: req(str()), language: str('ts, js, html, css, json, bash…'), label: str('File name or title') }, stream: true },

  /* ---- Data ---- */
  stat: { about: 'One key number with its label and change.', props: { label: req(str()), value: req(str('As shown: "$48,200", "12.4%"')), delta: str('Change, e.g. "+12%"'), trend: one(['up', 'down', 'neutral']), description: str(), icon } },
  table: {
    about: 'Rows and columns of data. Prefer it to a Markdown table when values need formatting or sorting.',
    props: {
      label: req(str('What the table lists')),
      columns: req(list({
        key: req(str('Field of a row')), label: req(str()), align: one(['start', 'center', 'end']),
        type: one(['text', 'number', 'currency', 'percent', 'date', 'datetime', 'time', 'boolean', 'bytes', 'badge'], 'How values are formatted'),
        currency: { kind: 'currency', about: 'ISO code for type "currency"' }, tones: { kind: 'params', about: 'For type "badge": tone per value, {"Paid":"success"}' }, sortable: bool(),
      })),
      rows: req(list('params', 'One object per row, keyed by column key')),
      striped: bool(),
    },
  },
  chart: {
    about: 'A chart of numbers. bar, line, area: trends and comparisons (stacked: parts of a total); combo: bars with a line on a second axis (a count and a rate); donut: shares; scatter: x against y (bubbles with size); radar: several measures per item; funnel: steps that lose people; heatmap: a grid of rows by columns (weekday by week); gauge: one value against its range.',
    props: {
      kind: req(one(['bar', 'line', 'area', 'combo', 'donut', 'scatter', 'radar', 'funnel', 'heatmap', 'gauge'])), label: req(str('What the chart shows, for screen readers')),
      labels: req(list('string', 'Category names, one per value (heatmap: columns; scatter with points: the axis names x, y, size)')),
      series: list({
        name: req(str('heatmap: the row')), values: list('number'), tone,
        kind: one(['bar', 'line', 'area'], 'combo only'), axis: one(['primary', 'secondary'], 'combo only'),
        points: list({ x: req(num()), y: req(num()), size: num('Bubble size'), label: str() }, 'scatter only, in place of values'),
        prefix: str(), suffix: str(),
      }, 'One or more series; or use `values` for a single one'),
      values: list('number'), stacked: bool(), min: num('Value axis start; gauge start', [-1e15, 1e15]), max: num('Value axis end; gauge end', [-1e15, 1e15]), height: num('Pixels', [1, 2000]), valuePrefix: str('"$"'), valueSuffix: str('"%"'),
    },
  },
  progress: { about: 'How far something has come.', props: { label: req(str()), value: req(num()), max: num('Default 100'), showValue: bool(), variant: one(['linear', 'circular']) } },
  rating: { about: 'A star rating. With `name` inside a form it is an input.', props: { label: req(str()), value: num(), max: num('Default 5', [1, 20]), name: str() } },
  details: { about: 'Label and value pairs: the facts of one thing (an order, a person, a booking).', props: { items: req(list({ label: req(str()), value: req(text()) })), layout: one(['horizontal', 'vertical']), columns: num() } },
  list: {
    about: 'A list of items with a heading, a description and an optional link or action each.',
    props: { label: req(str('What the list holds')), items: req(list({ heading: req(str()), description: str(), icon, end: str('Short text at the end: a price, a time'), href: { kind: 'url' }, action, params })), divided: bool() },
  },
  steps: { about: 'Numbered steps of a process, with the current one marked.', props: { label: str('What the steps lead to'), items: req(list({ label: req(str()), description: str(), status: one(['complete', 'current', 'upcoming', 'error']) })), current: num('Index of the current step, from 0'), orientation: one(['horizontal', 'vertical']) } },
  timeline: { about: 'Events in time order.', props: { label: str(), items: req(list({ heading: req(str()), time: str(), text: text(), icon })) } },
  image: { about: 'A picture with a caption.', props: { src: req({ kind: 'image' }), alt: req(str('What it shows')), caption: str(), ratio: { kind: 'ratio', about: '"16/9"' } } },
  avatar: { about: 'A person: picture or initials.', props: { name: req(str()), src: { kind: 'image' }, size: one(['sm', 'md', 'lg']) } },
  result: { about: 'The outcome of something that was done: success, failure.', props: { status: req(one(['success', 'error', 'warning', 'info'])), heading: req(str()), description: str() }, children: true },

  /* ---- Actions ---- */
  button: { about: 'A button. With `action` it reports back to you; with `href` it is a link.', props: { label: req(str()), action, params, href: { kind: 'url' }, variant: one(['solid', 'soft', 'outline', 'ghost']), tone, size: one(['sm', 'md', 'lg']), icon } },
  suggestions: { about: 'Short replies the reader can pick instead of typing. Put them last.', props: { items: req(list('string')) } },

  /* ---- Forms ---- */
  form: { about: 'Fields the reader fills in and sends back to you. Children are fields and text.', props: { action: req(action), params, submit: str('Text of the send button') }, children: true, stream: true },
  input: { about: 'One line of text.', props: { ...input, kind: one(['text', 'email', 'number', 'tel', 'url', 'search']), placeholder: str(), value: str() }, within: 'form' },
  textarea: { about: 'Several lines of text.', props: { ...input, placeholder: str(), value: str(), rows: num('Rows', [1, 50]) }, within: 'form' },
  select: { about: 'One choice from a dropdown. For more than five options.', props: { ...input, options, value: str(), placeholder: str() }, within: 'form' },
  choice: { about: 'One choice from a few visible options.', props: { ...input, options, value: str(), layout: one(['list', 'card']) }, within: 'form' },
  checkbox: { about: 'A yes or no the reader ticks.', props: { name: input.name, label: input.label, hint: input.hint, checked: bool() }, within: 'form' },
  switch: { about: 'A setting that is on or off.', props: { name: input.name, label: input.label, hint: input.hint, checked: bool() }, within: 'form' },
  slider: { about: 'A number picked on a scale.', props: { ...input, min: num(), max: num(), step: num(), value: num(), unit: str() }, within: 'form' },
  date: { about: 'A date, or a range of dates.', props: { ...input, value: str('YYYY-MM-DD'), min: str(), max: str(), range: bool() }, within: 'form' },
} satisfies Record<string, UiComponent>;

export type UiType = keyof typeof UI_CATALOG;
export const isUiType = (type: string): type is UiType => Object.hasOwn(UI_CATALOG, type);
export const UI_TYPES: UiType[] = Object.keys(UI_CATALOG).filter(isUiType);

/** A component as the model writes it: its type, that type's props, and for containers `children`. */
export interface UiNode { type: UiType; children?: (UiNode | string)[]; [prop: string]: unknown }

/** An action a button or a form may report, as the app declares it to the model. */
export interface UiAction { name: string; about: string; params?: string | undefined }

export const component = (type: string): UiComponent | undefined => (isUiType(type) ? UI_CATALOG[type] : undefined);

/** Explicit lists restrict model instructions and the answers an app accepts. */
export interface UiPolicy {
  /** Component names, including any required container and child. An empty list disables components. */
  types?: readonly UiType[] | undefined;
  /** Named actions handled by the app. An empty list disables forms and action props. */
  actions?: readonly UiAction[] | undefined;
}
