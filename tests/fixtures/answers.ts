/**
 * The answers the tests of `<pm-ai-response>` draw (tests/ai.test.ts), in one place: the unit tests and the browser
 * tests also cut every one of them at every position, as a stream does.
 */

/** Components as an answer carries them: JSON in a fenced block. */
export const ui = (json: unknown): string => `\`\`\`ui\n${JSON.stringify(json)}\n\`\`\``;

export const ANSWERS = {
  markdown: ['# Result', '', 'Revenue is **up** and `stable`. See [the report](/docs) or [the source](https://example.com/data).', '', '- [x] Checked', '- [ ] Open', '',
    '> [!WARNING]', '> Numbers are preliminary.', '', '| Month | Sales |', '| :-- | --: |', '| Jan | 12 |', '', '```ts', 'const a = 1;', '```', '', '```python', 'print(1)', '```'].join('\n'),

  components: ['Here are the numbers.', '', ui({ type: 'grid', children: [
    { type: 'stat', label: 'Revenue', value: '$48,200', delta: '+12%', trend: 'up' },
    { type: 'card', heading: 'Plan', children: ['Costs **fell**.', { type: 'badge', text: 'New', tone: 'success' }] },
  ] }), '', ui([
    { type: 'chart', kind: 'bar', label: 'Sales by month', labels: ['Jan', 'Feb'], values: [3, 5] },
    { type: 'table', label: 'Orders', columns: [{ key: 'id', label: 'Order' }, { key: 'total', label: 'Total', type: 'currency', currency: 'USD', align: 'end' }], rows: [{ id: 'A-1', total: 20 }, { id: 'A-2', total: 35.5 }] },
    { type: 'tabs', label: 'Views', children: [{ type: 'tab', label: 'One', children: ['First view'] }, { type: 'tab', label: 'Two', children: ['Second view'] }] },
    { type: 'steps', current: 1, items: [{ label: 'Order' }, { label: 'Pay' }, { label: 'Ship' }] },
    { type: 'details', items: [{ label: 'Status', value: '**Paid**' }] },
  ]), '', 'That is all.'].join('\n'),

  untrusted: ['<img src=x onerror="window.__xss=1"> <script>window.__xss=2</script> <b>bold?</b>', '',
    '[click](javascript:window.__xss=3) and [data](data:text/html,<script>window.__xss=4</script>) ![pic](javascript:window.__xss=5)', '',
    ui([
      { type: 'script', text: 'window.__xss=6' },
      { type: 'text', text: '<img src=x onerror="window.__xss=7">', onclick: 'window.__xss=8', style: 'position:fixed;inset:0' },
      { type: 'button', label: 'Go', href: 'javascript:window.__xss=9' },
      { type: 'button', label: 'Tabbed', href: 'java\tscript:window.__xss=10' },
      { type: 'image', src: 'data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9IndpbmRvdy5fX3hzcz0xMSI+', alt: 'svg' },
      { type: 'markdown', text: '<iframe src="javascript:window.__xss=12"></iframe>' },
      { type: 'table', label: '<script>window.__xss=13</script>', columns: [{ key: 'a', label: '<img src=x onerror="window.__xss=14">' }], rows: [{ a: '<img src=x onerror="window.__xss=15">' }] },
    ])].join('\n'),

  streamed: ['## Sales', '', 'Sales **rose** in every month.', '', ui([
    { type: 'chart', kind: 'line', label: 'Sales', labels: ['Jan', 'Feb', 'Mar'], values: [3, 5, 8] },
    { type: 'card', heading: 'Summary', children: [{ type: 'text', text: 'Best month: **March**.' }, { type: 'stat', label: 'Total', value: '16' }] },
  ]), '', '1. Keep the price', '2. Add stock', '', 'Done.'].join('\n'),

  form: ui({ type: 'form', action: 'book', params: { flight: 'LH 400' }, submit: 'Book', children: [
    { type: 'input', name: 'name', label: 'Name', required: true },
    { type: 'select', name: 'seat', label: 'Seat', options: [{ value: 'window', label: 'Window' }, { value: 'aisle', label: 'Aisle' }], value: 'aisle' },
    { type: 'choice', name: 'meal', label: 'Meal', options: [{ value: 'veg', label: 'Vegetarian' }, { value: 'std', label: 'Standard' }], value: 'std' },
    { type: 'slider', name: 'bags', label: 'Bags', min: 0, max: 4, value: 1 },
    { type: 'checkbox', name: 'insurance', label: 'Add insurance' },
    { type: 'switch', name: 'updates', label: 'Send updates', checked: true },
  ] }),

  // The start of an address with nothing behind it is a word like any other.
  addresses: ['## Is https:// enough?', '', 'Always check that the address starts with https:// before you type a password. Open http://<your-server>:8080, "https://", (http://) or https://.', '',
    '- https://', '- See https://example.com/a_(b), then <https://example.com/c>.', '', '| https:// | Address |', '| - | - |', '| http:// | https://example.com |', '', '> https://', '', 'https://'].join('\n'),
};
