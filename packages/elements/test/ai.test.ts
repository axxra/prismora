/**
 * AI answers: the Markdown reader, the reader of JSON that is still arriving, the check of what a model wrote, what
 * the model is given (prompt, schema, tool), and that the catalogue only uses attributes the elements really have.
 */
import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type MdBlock, UI_CATALOG, UI_LIMITS, UI_TYPES, type UiComponent, type UiFields, type UiKind, type UiNode, type UiType, checkUi, describeComponents, inlineText, isOpen, parseInline, parseMarkdown, parsePartial, renderMarkdown, renderUi, safeUrl, uiOf, uiPrompt, uiSchema, uiTool } from '../src/ai/index';
import type { ApiManifest } from '../src/manifest';
import { ANSWERS, ui } from '../../../tests/fixtures/answers';

const manifest = JSON.parse(readFileSync(join(import.meta.dir, '../components.json'), 'utf8')) as ApiManifest;

describe('answer policies', () => {
  test('bounds in the model schema also constrain runtime answers', () => {
    const rating = checkUi({ type: 'rating', value: 4, max: 1e9 });
    expect(rating.nodes[0]).not.toHaveProperty('max');
    expect(rating.problems).not.toEqual([]);
    expect(uiSchema({ types: ['rating'] })).toMatchObject({ $defs: { component: { anyOf: [
      { properties: { max: { minimum: 1, maximum: 20 } } },
    ] } } });
    const chart = checkUi({ type: 'chart', label: 'Sales', min: -1e30, max: 1e30, height: 1e8 });
    expect(chart.problems.length).toBeGreaterThanOrEqual(3);
    expect(parseMarkdown('> '.repeat(5000) + 'End')).not.toEqual([]);
  });
  test('disallow password fields even inside an allowed form', () => {
    const form = checkUi({ type: 'form', action: 'submit', children: [{ type: 'input', kind: 'password', name: 'pw', label: 'Password' }] });
    expect(form.problems.join(' ')).toContain('password');
    expect(JSON.stringify(form.nodes)).not.toContain('password');
    expect(JSON.stringify(uiSchema())).not.toContain('password');
  });
});

describe('markdown', () => {
  test('inline: emphasis, code, links, bare addresses, markup stays text', () => {
    expect(parseInline('**bold** and *soft* and ~~gone~~ and `a < b`')).toEqual([{ t: 'b', c: ['bold'] }, ' and ', { t: 'i', c: ['soft'] }, ' and ', { t: 's', c: ['gone'] }, ' and ', { t: 'code', text: 'a < b' }]);
    expect(parseInline('See [the docs](https://example.com/a_b) now')).toEqual(['See ', { t: 'a', href: 'https://example.com/a_b', c: ['the docs'] }, ' now']);
    expect(parseInline('Go to https://example.com/x. Done')).toEqual(['Go to ', { t: 'a', href: 'https://example.com/x', c: ['https://example.com/x'] }, '. Done']);
    expect(parseInline('<img src=x onerror=alert(1)> snake_case_name 2 * 3 * 4')).toEqual(['<img src=x onerror=alert(1)> snake_case_name 2 * 3 * 4']);
    expect(inlineText(parseInline('**Total** of `3` [items](/x)'))).toBe('Total of 3 items');
  });
  test('inline: text that is still arriving reads as what it will become', () => {
    expect(parseInline('This is **bol')).toEqual(['This is ', { t: 'b', c: ['bol'] }]);
    expect(parseInline('Run `npm inst')).toEqual(['Run ', { t: 'code', text: 'npm inst' }]);
    // An underscore without its partner is a name, not emphasis.
    expect(parseInline('window.__name = 1 and snake_case_name and _private')).toEqual(['window.__name = 1 and snake_case_name and _private']);
    expect(parseInline('__bold__ and _soft_')).toEqual([{ t: 'b', c: ['bold'] }, ' and ', { t: 'i', c: ['soft'] }]);
  });
  test('inline: an address needs something behind https://, and ends before the punctuation of its sentence', () => {
    const links = (text: string) => parseInline(text).flatMap((n) => (typeof n === 'object' && n.t === 'a' ? [n.href] : []));
    for (const text of ['https://', 'http://', 'It starts with https:// and', 'Is it https://?', '(https://)', '"http://"', 'http://<your-server>:8080', 'https://\nnext', '[https://', '**https://**', 'https://.']) {
      expect(links(text)).toEqual([]);
      expect(inlineText(parseInline(text))).toBe(text.replaceAll('**', '').replaceAll('\n', ' '));
    }
    expect(links('https://a.example/b_(c) (https://b.example/d) https://c.example/e?f=1, "https://d.example"! https://e.example/)).')).toEqual(['https://a.example/b_(c)', 'https://b.example/d', 'https://c.example/e?f=1', 'https://d.example', 'https://e.example/']);
  });
  test('blocks: headings, lists, tasks, quotes, notes, tables, rules, code', () => {
    const blocks = parseMarkdown(['# Title', '', 'A paragraph', 'on two lines.', '', '- one', '- two', '  - nested', '', '1. first', '2. second', '', '- [x] done', '- [ ] open', '', '> quoted', '', '> [!WARNING]', '> Careful.', '',
      '| Name | Qty |', '| :-- | --: |', '| Tea | 2 |', '', '---', '', '```ts', 'const a = 1;', '```'].join('\n'));
    expect(blocks.map((b) => b.t)).toEqual(['h', 'p', 'list', 'list', 'list', 'quote', 'quote', 'table', 'hr', 'code']);
    const of = <T extends MdBlock['t']>(t: T) => blocks.filter((b): b is Extract<MdBlock, { t: T }> => b.t === t);
    const [h, p, table, code] = [blocks[0], of('p')[0], of('table')[0], of('code')[0]];
    const [ul, ol, tasks] = of('list');
    const [quote, note] = of('quote');
    expect(h).toMatchObject({ level: 1, c: ['Title'] });
    expect(inlineText(p?.c ?? [])).toContain('A paragraph');
    expect(ul?.items[1]?.blocks.map((b) => b.t)).toEqual(['p', 'list']);
    expect(ol).toMatchObject({ ordered: true, start: 1 });
    expect(tasks?.items.map((i) => i.task)).toEqual([true, false]);
    expect(quote).toBeDefined();
    expect(quote?.note).toBeUndefined();
    expect(note).toMatchObject({ note: 'warning' });
    expect(table).toMatchObject({ head: [['Name'], ['Qty']], align: ['start', 'end'], rows: [[['Tea'], ['2']]] });
    expect(code).toMatchObject({ lang: 'ts', text: 'const a = 1;', open: false });
  });
  test('a ui block is kept as source; an unclosed fence is open; every top-level block knows its source', () => {
    const blocks = parseMarkdown('Before\n\n```ui\n{"type":"divider"}\n```\n\nAfter\n\n```ui\n{"type":"stat","label":"A"');
    expect(blocks.map((b) => b.t)).toEqual(['p', 'ui', 'p', 'ui']);
    expect(blocks[1]).toMatchObject({ text: '{"type":"divider"}', open: false });
    expect(blocks[3]).toMatchObject({ open: true });
    expect(blocks.every((b) => typeof b.raw === 'string' && b.raw.length > 0)).toBe(true);
    for (const lang of ['prismora', 'pm-ui']) expect(parseMarkdown(`\`\`\`${lang}\n[]\n\`\`\``)[0]!.t).toBe('ui');
    expect(parseMarkdown('```json\n[]\n```')[0]!.t).toBe('code');
  });
  test('the same text gives the same blocks, however it was cut while arriving', () => {
    const source = '## Plan\n\nFirst **do** this:\n\n1. One\n2. Two\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\n```js\nlet x;\n```\n\nDone.';
    const whole = JSON.stringify(parseMarkdown(source));
    for (let cut = 1; cut < source.length; cut++) expect(() => parseMarkdown(source.slice(0, cut))).not.toThrow();
    expect(JSON.stringify(parseMarkdown(source))).toBe(whole);
  });
  test('headings: the marks that close one are not part of it; a table row keeps the cells it has', () => {
    const text = (line: string) => parseMarkdown(line).map((b) => (b.t === 'h' ? inlineText(b.c) : b.t));
    expect(['# One #', '## Two ##  ', '# C#', '# a # b', '#  Wide   '].map((line) => text(line)[0])).toEqual(['One', 'Two', 'C#', 'a # b', 'Wide']);
    expect(parseMarkdown('| a | b | c |\n| - | - | - |\n| 1 |\n| 1 | 2 | 3 | 4 |')).toMatchObject([{ rows: [[['1']], [['1'], ['2'], ['3']]] }]);
  });
  test('the time a text takes grows with its length, whatever is in it', () => {
    const n = 100_000;
    const slow = Object.entries({
      'open brackets': '['.repeat(n), 'open pictures': '!['.repeat(n / 2), 'nested brackets': '['.repeat(n / 2) + ']'.repeat(n / 2), 'a link that never closes': `[a](${' '.repeat(n)}x y)`,
      'brackets after an address': `https://a.example${')'.repeat(n)}`, 'blank lines in a list': `- a\n${'\n'.repeat(n)}  b`, 'spaces in a heading': `# a${' '.repeat(n)}b`,
      'spaces under a table head': `|a\n|-${' '.repeat(n)}x`, 'spaces before a line break': `a${' '.repeat(n)}b\nc`, 'a wide table of empty rows': `${'|a'.repeat(n / 8)}|\n${'|-'.repeat(n / 8)}|\n${'|\n'.repeat(n / 4)}`,
    }).map(([name, text]) => {
      const start = performance.now();
      parseMarkdown(text);
      return [name, performance.now() - start] as const;
    }).filter(([, ms]) => ms > 1000);
    expect(slow).toEqual([]);
  }, 120_000);
});

describe('partial JSON', () => {
  test('a deeply truncated array never overflows the stack', () => {
    expect(parsePartial('['.repeat(20_000)).done).toBe(false);
  });
  test('whole JSON is done; cut-off JSON keeps what is complete and marks what is open', () => {
    expect(parsePartial('{"a":[1,2,{"b":"c"}]}')).toEqual({ value: { a: [1, 2, { b: 'c' }] }, done: true });
    const cut = parsePartial('{"type":"grid","children":[{"type":"stat","label":"Rev","value":"$4') as { value: { type: string; children: Record<string, unknown>[] }; done: boolean };
    expect(cut.done).toBe(false);
    expect(cut.value).toEqual({ type: 'grid', children: [{ type: 'stat', label: 'Rev', value: '$4' }] });
    expect(isOpen(cut.value)).toBe(true);
    expect(isOpen(cut.value.children[0])).toBe(true);
    expect(parsePartial('[{"a":1},{"b":tr').value).toEqual([{ a: 1 }, {}]);
    expect(parsePartial('{"n":12').value).toEqual({});
    expect(parsePartial('{"s":"a\\nb\\u00e9","ke').value).toEqual({ s: 'a\nbé' });
    expect(parsePartial('[1,2,]').value).toEqual([1, 2]);
    expect(parsePartial('').value).toBeUndefined();
  });
  test('every prefix of a document parses without throwing, and ends at the document', () => {
    const doc = JSON.stringify([{ type: 'table', label: 'T', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1.5e3 }, { a: null }, { a: true }] }, { type: 'text', text: 'q"uo\\te' }]);
    for (let cut = 0; cut <= doc.length; cut++) expect(() => parsePartial(doc.slice(0, cut))).not.toThrow();
    expect(parsePartial(doc)).toEqual({ value: JSON.parse(doc), done: true });
  });
});

describe('check', () => {
  test('server checks enforce the same type and action policy on tool input and nested rows', () => {
    const input = { ui: [
      { type: 'button', label: 'Save', action: 'save', params: { id: 1 } },
      { type: 'list', label: 'Files', items: [{ heading: 'Remove', action: 'delete', params: { id: 1 } }] },
      { type: 'image', src: '/pixel', alt: '' },
    ] };
    const result = checkUi(input, { types: ['button', 'list'], actions: [] });
    expect(result.nodes).toEqual([{ type: 'button', label: 'Save' }, { type: 'list', label: 'Files', items: [{ heading: 'Remove' }] }]);
    expect(result.problems).toHaveLength(3);
    expect(checkUi(input, { actions: [{ name: 'save', about: 'Save a file' }] }).problems).toHaveLength(1);
    expect(checkUi(input, { types: [] }).nodes).toEqual([]);
    expect(checkUi({ type: 'form', action: 'save' }, { actions: [] }).nodes).toEqual([]);
    expect(checkUi(Object.create({ type: 'divider' })).nodes).toEqual([]);
    for (const path of ['/\\example.com', '\\/example.com', '\\\\example.com']) expect(safeUrl(path)).toBeUndefined();
  });
  test('illegal nesting is removed, and malformed nodes count toward the limit', () => {
    const invalid = { type: 'text', text: 'outside a panel' };
    const tab = { type: 'tab' as const, label: 'Valid', children: [] };
    expect(checkUi({ type: 'tabs', children: [] }, { types: ['tabs'] }).nodes).toEqual([]);
    const checked = checkUi([
      { type: 'tabs', children: [invalid, tab] },
      { type: 'accordion', children: ['wrong'] },
      { type: 'form', action: 'save', children: [{ type: 'card', children: [{ type: 'form', action: 'other' }] }] },
    ]);
    expect(checked.problems).toHaveLength(3);
    expect(checked.nodes[0]?.children).toEqual([tab]);
    expect(checked.nodes[1]?.children).toEqual([]);
    expect(checked.nodes[2]?.children).toEqual([{ type: 'card', children: [] }]);
    expect(checkUi(Array(1_000).fill(null), { nodes: 2 }).problems).toHaveLength(3);
    expect(checkUi({ type: 'tabs', children: Array(1_000).fill(invalid) }, { nodes: 2 }).problems).toHaveLength(2);
  });
  test('addresses: only http(s), mailto, tel and site paths for links; only http(s) and inline pictures for images', () => {
    for (const ok of ['https://example.com', 'http://example.com/a?b=1', 'mailto:a@example.com', 'tel:+123', '/docs', '#top', 'page.html']) expect(safeUrl(ok)).toBe(ok);
    for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'file:///etc/passwd', 'blob:https://example.com/x', '//evil.example/x', '', 5, null, {}]) expect(safeUrl(bad)).toBeUndefined();
    expect(safeUrl('data:image/png;base64,iVBORw0KGgo=', 'image')).toBe('data:image/png;base64,iVBORw0KGgo=');
    for (const bad of ['data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png,<svg onload=alert(1)>', 'mailto:a@example.com', 'javascript:alert(1)']) expect(safeUrl(bad, 'image')).toBeUndefined();
  });
  test('what is not in the catalogue is left out and reported', () => {
    const { nodes, problems } = checkUi([
      { type: 'script', text: 'alert(1)' },
      { type: 'button', label: 'Go', href: 'javascript:alert(1)', onclick: 'alert(1)', style: 'position:fixed' },
      { type: 'stat', label: 'Users', value: 12, trend: 'sideways' },
      { type: 'input', name: 'email', label: 'Email' },
      { type: 'chart', label: 'No kind' },
      'just a string',
    ]);
    expect(nodes).toEqual([{ type: 'button', label: 'Go' }, { type: 'stat', label: 'Users', value: '12' }]);
    expect(problems.join('\n')).toContain('unknown component "script"');
    expect(problems.join('\n')).toContain('onclick: not a prop');
    expect(problems.join('\n')).toContain('link address not allowed');
    expect(problems.join('\n')).toContain('input belongs inside form');
    expect(problems.length).toBeGreaterThanOrEqual(7);
  });
  test('a component without what it requires is dropped; values are coerced to their kind', () => {
    expect(checkUi({ type: 'stat', label: 'Only a label' }).nodes).toEqual([]);
    expect(checkUi({ type: 'progress', label: 'Done', value: '40', showValue: 'true' }).nodes).toEqual([{ type: 'progress', label: 'Done', value: 40, showValue: true }]);
    expect(checkUi({ type: 'card', children: 'One string' }).nodes).toEqual([{ type: 'card', children: ['One string'] }]);
    const table = checkUi({ type: 'table', label: 'T', columns: [{ key: 'a', label: 'A', onclick: 'x' }, 'bad'], rows: [{ a: 1 }, 'bad'] });
    expect(table.nodes).toEqual([{ type: 'table', label: 'T', columns: [{ key: 'a', label: 'A' }], rows: [{ a: 1 }] }]);
  });
  test('prototype names are not components or props', () => {
    for (const type of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(checkUi({ type }).nodes).toEqual([]);
    const { nodes } = checkUi(JSON.parse('{"type":"badge","text":"x","__proto__":{"polluted":true},"constructor":"y"}'));
    expect(nodes).toEqual([{ type: 'badge', text: 'x' }]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });
  test('limits: depth and number of components; images can be turned off or decided by the app', () => {
    let deep: Record<string, unknown> = { type: 'text', text: 'bottom' };
    for (let i = 0; i < 30; i++) deep = { type: 'stack', children: [deep] };
    const checked = checkUi(deep);
    expect(JSON.stringify(checked.nodes)).not.toContain('bottom');
    expect(checked.problems.join()).toContain('nested too deep');
    const many = checkUi(Array.from({ length: 1000 }, () => ({ type: 'divider' })));
    expect(many.nodes).toHaveLength(400);
    expect(many.problems).toEqual(['[400]: too many components']);
    expect(checkUi(Array.from({ length: 9 }, () => ({ type: 'divider' })), { nodes: 3 }).nodes).toHaveLength(3);
    const image = { type: 'image', src: 'https://cdn.example.com/a.png', alt: 'A' };
    expect(checkUi(image).nodes).toHaveLength(1);
    expect(checkUi(image, { images: false }).nodes).toEqual([]);
    expect(checkUi(image, { allowUrl: (url) => url.startsWith('https://mine.example/') }).nodes).toEqual([]);
  });
  test('limits: rows, cells, points, options and texts count too, and so do the places nothing was given for', () => {
    const many = (n: number, item: unknown) => Array.from({ length: n }, () => item);
    // What becomes an element of its own counts as a component; the component around it is one as well.
    for (const [type, item] of [['list', { heading: 'Row' }], ['details', { label: 'Fact', value: 'x' }], ['steps', { label: 'Step' }], ['timeline', { heading: 'Event' }], ['suggestions', 'Yes']] as const) {
      const { nodes, problems } = checkUi({ type, label: 'L', items: many(2000, item) });
      expect(nodes[0]!['items']).toHaveLength(UI_LIMITS.nodes - 1);
      expect(problems.filter((p) => p.includes('too many'))).toEqual([`ui(${type}).items[${UI_LIMITS.nodes - 1}]: too many components`]);
    }
    expect(checkUi({ type: 'card', children: many(2000, 'Text') }).nodes[0]!.children).toHaveLength(UI_LIMITS.nodes - 1);
    expect(checkUi({ type: 'list', label: 'L', items: many(20, { heading: 'Row' }) }, { nodes: 10 }).nodes[0]!['items']).toHaveLength(9);

    const columns = Array.from({ length: 100 }, (_, i) => ({ key: `k${i}`, label: `K${i}` }));
    const labels = many(1000, 'Day');
    const size = (n: UiNode) => {
      const of = (key: string) => (Array.isArray(n[key]) ? (n[key] as unknown[]) : []);
      const series = of('series') as { values?: unknown[]; points?: unknown[] }[];
      return n.type === 'table' ? of('columns').length * of('rows').length : Math.max(of('labels').length, of('values').length, ...series.map((s) => s.values?.length ?? 0)) * Math.max(1, series.length) + series.reduce((sum, s) => sum + (s.points?.length ?? 0), 0);
    };
    for (const [name, big] of Object.entries({
      'a table without a single value': { type: 'table', label: 'T', columns, rows: many(1000, {}) },
      'a table with values': { type: 'table', label: 'T', columns, rows: many(1000, { k1: 1 }) },
      'one long series': { type: 'chart', kind: 'bar', label: 'C', labels, values: many(50_000, 1) },
      'many series of one value': { type: 'chart', kind: 'line', label: 'C', labels, series: many(300, { name: 'S', values: [1] }) },
      'points': { type: 'chart', kind: 'scatter', label: 'C', labels: [], series: [{ name: 'S', points: many(50_000, { x: 1, y: 2 }) }] },
    })) {
      const { nodes, problems } = checkUi(big);
      expect([name, nodes.length, problems.length, problems[0]?.endsWith('too many values')]).toEqual([name, 1, 1, true]);
      expect(size(nodes[0]!)).toBeGreaterThan(UI_LIMITS.values / 2);
      expect(size(nodes[0]!)).toBeLessThanOrEqual(UI_LIMITS.values);
    }
    const form = checkUi({ type: 'form', action: 'a', children: [{ type: 'select', name: 's', label: 'S', options: many(50_000, { value: 'v' }) }] });
    expect((form.nodes[0]!.children![0] as UiNode)['options']).toHaveLength(UI_LIMITS.values);
    expect(checkUi({ type: 'chart', kind: 'bar', label: 'C', labels: ['a'], values: [1, 2, 3] }, { values: 3 }).nodes[0]).toMatchObject({ labels: ['a'], values: [1, 2] });
  });
  test('a value that is missing or cannot be read leaves its own place empty', () => {
    const { nodes, problems } = checkUi({ type: 'chart', kind: 'line', label: 'C', labels: ['Mon', null, 'Wed'], values: [4, null, '6', 'n/a', 8], series: [{ name: 'S', values: [null, 2] }] });
    expect(nodes[0]).toMatchObject({ labels: ['Mon', '', 'Wed'], values: [4, null, 6, null, 8], series: [{ values: [null, 2] }] });
    expect(problems).toEqual(['ui(chart).values[3]: expected number']);
  });
  test('a picture keeps a shape that fits a page; amounts of an unknown currency are plain numbers', () => {
    const image = { type: 'image', src: '/a.png', alt: 'A' };
    for (const ratio of ['16/9', '4:3', '16 / 9', '1.5', '1/10', '10']) expect(checkUi({ ...image, ratio })).toEqual({ nodes: [{ ...image, ratio } as unknown as UiNode], problems: [] });
    for (const ratio of ['1/100000', '100', '0', '-1', '1/0', 'wide', '16/9/1', '16/9;color:red', '']) expect(checkUi({ ...image, ratio })).toEqual({ nodes: [image as unknown as UiNode], problems: ['ui(image).ratio: expected width by height from 1/10 to 10, such as 16/9'] });
    const column = { key: 'a', label: 'Price', type: 'currency' };
    const table = (currency: string) => checkUi({ type: 'table', label: 'T', columns: [{ ...column, currency }], rows: [{ a: 1 }] });
    expect(table('EUR')).toMatchObject({ nodes: [{ columns: [{ ...column, currency: 'EUR' }] }], problems: [] });
    for (const wrong of ['€', 'Euro']) {
      expect(table(wrong).nodes[0]!['columns']).toEqual([{ ...column, type: 'number' }]);
      expect(table(wrong).problems).toEqual(['ui(table).columns[0].currency: expected an ISO currency code such as EUR']);
    }
  });
  test('an address the rule of the app cannot read is not allowed', () => {
    const allowUrl = (url: string) => new URL(url, 'https://site.example').hostname.endsWith('.example');
    const hrefs = ['https://a.example/', 'https://[/x', 'https://a.example:99999/', 'http://%zz/', '/docs'];
    const { nodes, problems } = checkUi(hrefs.map((href) => ({ type: 'button', label: 'Go', href })), { allowUrl });
    expect(nodes.map((n) => n['href'])).toEqual(['https://a.example/', undefined, undefined, undefined, '/docs']);
    expect(problems).toHaveLength(3);
  });
  test('while it arrives: containers and text show, a chart waits, and nothing is reported yet', () => {
    const arriving = parsePartial('[{"type":"card","heading":"Sales","children":[{"type":"text","text":"Up 12'
      + '%"},{"type":"chart","kind":"bar","label":"Sales","labels":["Jan","Fe').value;
    const { nodes, problems } = checkUi(arriving);
    expect(nodes).toEqual([{ type: 'card', heading: 'Sales', children: [{ type: 'text', text: 'Up 12%' }] }]);
    expect(problems).toEqual([]);
    expect(isOpen(nodes[0])).toBe(true);
  });
});

describe('what the model is given', () => {
  test('empty, restricted and parent-only selections never fall back to unrelated examples', () => {
    expect(uiPrompt({ types: ['form', 'input'] })).toBe(uiPrompt({ types: [] }));
    expect(uiPrompt({ types: ['tab'] })).toBe(uiPrompt({ types: [] }));
    expect(uiPrompt({ types: ['chart'] })).not.toContain('"type":"grid"');
    expect(uiPrompt({ types: ['list'], compact: true })).not.toContain('action?:');
    expect(uiSchema({ types: [] })).toMatchObject({ $defs: { component: false, root: false } });
    const actions = [{ name: 'book', about: 'Book a ticket' }];
    expect(uiSchema({ types: ['tabs', 'tab', 'button'], actions })).toMatchObject({ $defs: {
      root: { anyOf: [{ $ref: '#/$defs/component/anyOf/0' }, { $ref: '#/$defs/component/anyOf/2' }] },
      component: { anyOf: [
        { properties: { children: { items: { anyOf: [{ $ref: '#/$defs/component/anyOf/1' }] } } } },
        { properties: { type: { const: 'tab' } } },
        { properties: { action: { enum: ['book'] } } },
      ] },
    } });
    expect(uiSchema({ types: ['list'], actions })).toMatchObject({ $defs: { component: { anyOf: [
      { properties: { items: { items: { properties: { action: { enum: ['book'] } } } } } },
    ] } } });
  });
  test('schema: one entry per component, with its required props; the tool carries it', () => {
    const schema = uiSchema() as { properties: { ui: unknown }; $defs: { component: { anyOf: { properties: Record<string, { const?: string }>; required: string[]; additionalProperties: boolean }[] } } };
    const entries = schema.$defs.component.anyOf;
    expect(entries.map((e) => e.properties['type']!.const)).toEqual(UI_TYPES);
    expect(entries.every((e) => e.additionalProperties === false && e.required[0] === 'type')).toBe(true);
    const stat = entries.find((e) => e.properties['type']!.const === 'stat')!;
    expect(stat.required).toEqual(['type', 'label', 'value']);
    expect(Object.keys(stat.properties)).toEqual(['type', ...Object.keys(UI_CATALOG.stat.props)]);
    expect(entries.find((e) => e.properties['type']!.const === 'card')!.properties).toHaveProperty('children');
    expect(uiSchema({ types: ['stat', 'table'] })).toMatchObject({ $defs: { component: { anyOf: [{}, {}] } } });
    const tool = uiTool();
    expect(tool.name).toBe('show_ui');
    expect(tool.schema).toEqual(uiSchema());
    expect(() => JSON.stringify(tool)).not.toThrow();
  });
  test('prompt: every component with its props; forms and actions only when the app declared actions', () => {
    const plain = uiPrompt();
    for (const type of UI_TYPES.filter((t) => t !== 'form' && (UI_CATALOG[t] as UiComponent).within !== 'form')) expect(plain).toContain(`\n${type} {`);
    expect(plain).not.toContain('\nform {');
    expect(plain).not.toContain('\ninput {');
    expect(plain).toContain('Do not use "action"');
    const withActions = uiPrompt({ actions: [{ name: 'book', about: 'Book the chosen flight', params: '{ flight: string }' }] });
    expect(withActions).toContain('\nform {');
    expect(withActions).toContain('- book { flight: string }: Book the chosen flight');
    expect(describeComponents(['stat'])).toBe('stat { label: string; value: string; delta?: string; trend?: "up" | "down" | "neutral"; description?: string; icon?: string } - One key number with its label and change. (value: As shown: "$48,200", "12.4%". delta: Change, e.g. "+12%". icon: Icon name)');
    // The prompt is sent with every request: its size is a cost. Raise this only with a line saying what was added.
    expect(withActions.length).toBeLessThan(11_000);
  });
  test('the example in the prompt passes the check', () => {
    const example = /```ui\n([\s\S]*?)\n```/.exec(uiPrompt())![1]!;
    const { nodes, problems } = checkUi(JSON.parse(example));
    expect(problems).toEqual([]);
    expect(nodes).toHaveLength(1);
  });
});

/* ---- The catalogue against the elements ---- */

/** Just enough of a document for the renderer: it records which elements are made and what is set on them. */
class FakeNode { kids: unknown[] = []; append(...kids: unknown[]) { this.kids.push(...kids); } }
class FakeElement extends FakeNode {
  attrs = new Map<string, string>();
  dataset: Record<string, string> = {};
  constructor(readonly localName: string) { super(); made.push(this); }
  setAttribute(name: string, value: string) { this.attrs.set(name, value); }
  querySelectorAll() { return []; }
}
let made: FakeElement[] = [];
let reported: unknown[] = [];
const FAKES: Record<string, unknown> = {
  document: { createElement: (tag: string) => new FakeElement(tag), createTextNode: (text: string) => text, createDocumentFragment: () => new FakeNode() },
  customElements: { get: () => undefined },
  reportError: (error: unknown) => { reported.push(error); },
};
const BUILT_IN = new Set(['localName', 'attrs', 'dataset', 'kids']);

/** A value of each kind; `n` picks which value of a choice. */
function sample(kind: UiKind, n: number): unknown {
  if (Array.isArray(kind)) return kind[n % kind.length];
  if (typeof kind === 'object') { const of = (kind as { list: UiKind | UiFields }).list; return [typeof of === 'object' && !Array.isArray(of) && !('list' in of) ? fill(of as UiFields, n) : sample(of as UiKind, n)]; }
  return { string: 'Text', text: 'Some **text**', number: 3, boolean: true, url: 'https://example.com/a', image: 'https://example.com/a.png', icon: 'check', currency: 'EUR', ratio: '16/9', params: { id: 1 } }[kind as string];
}
const fill = (fields: UiFields, n: number): Record<string, unknown> => Object.fromEntries(Object.entries(fields).map(([name, field]) => [name, sample(field.kind, n)]));
function sampleNode(type: UiType, n: number): Record<string, unknown> {
  const spec: UiComponent = UI_CATALOG[type];
  // A button is a link or an action, not both; the action form is the one a form needs.
  const node: Record<string, unknown> = { type, ...fill(spec.props, n), ...(type === 'button' && n % 2 ? { href: undefined } : {}), ...(spec.children ? { children: spec.only ? [] : ['A string child'] } : {}) };
  return spec.within ? { type: spec.within, ...fill((UI_CATALOG[spec.within as UiType] as UiComponent).props, n), children: [node] } : node;
}

describe('catalogue and elements agree', () => {
  const own = Object.fromEntries(Object.keys(FAKES).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  beforeAll(() => { for (const [name, value] of Object.entries(FAKES)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); });
  afterAll(() => { for (const [name, before] of Object.entries(own)) if (before) Object.defineProperty(globalThis, name, before); else Reflect.deleteProperty(globalThis, name); });

  test('an answer cut at any position is read, checked and drawn without an error', () => {
    reported = [];
    for (const [name, answer] of Object.entries(ANSWERS)) for (let cut = 0; cut <= answer.length; cut++) {
      const problems: string[] = [];
      renderMarkdown(answer.slice(0, cut), { problems });
      expect([name, cut, reported, problems.filter((p) => p.includes('could not be drawn'))]).toEqual([name, cut, [], []]);
    }
  });
  test('a field has a name of its own in the page, whatever the answer called it', () => {
    made = [];
    const fields = UI_TYPES.filter((type) => 'name' in UI_CATALOG[type].props && type !== 'avatar');
    expect(fields).toContain('rating');
    renderUi({ type: 'form', action: 'a', children: [...fields.map((type) => ({ type, name: 'submit', label: 'L', value: type === 'rating' ? 1 : undefined, options: ['select', 'choice'].includes(type) ? [{ value: 'a' }] : undefined })), { type: 'rating', label: 'Only shown', value: 4 }] });
    const names = made.filter((el) => el.localName.startsWith('pm-') && !['pm-button', 'pm-radio'].includes(el.localName)).map((el) => el.attrs.get('name'));
    expect(names).toEqual([...fields.map(() => 'ui.submit'), undefined]);
  });
  test('what is left out of the text is reported as well, and an empty suggestion is no button', () => {
    made = [];
    const problems: string[] = [];
    renderMarkdown(`[a](javascript:alert(1)) ![b](/b.png) https://c.example\n\n${ui({ type: 'suggestions', items: ['Yes', '', null] })}`, { problems, images: false });
    expect(problems).toEqual(['markdown: link address not allowed', 'markdown: image address not allowed']);
    expect(made.filter((el) => el.localName === 'pm-button')).toHaveLength(1);
  });
  test('a table draws the cells its rows have, not every place under its head', () => {
    made = [];
    renderMarkdown(`${'|a'.repeat(1000)}|\n${'|-'.repeat(1000)}|\n${'|x\n'.repeat(1000)}`);
    const cells = made.filter((el) => el.localName === 'td');
    expect(cells).toHaveLength(2000);
    expect(cells[1]!.attrs.get('colspan')).toBe('999');
  });
  test('identical controls stay distinct when a parent is reused and later updated', () => {
    made = [];
    const link = { type: 'button', label: 'Help', href: '/help' };
    const card = { type: 'card', heading: 'First', children: [link, link] };
    const before = new Map<string, HTMLElement>();
    const same = new Map<string, HTMLElement>();
    const after = new Map<string, HTMLElement>();
    const buttons = (map: Map<string, HTMLElement>) => [...map.values()].filter((el) => el.localName === 'pm-button');
    renderUi(card, { built: before });
    const initial = buttons(before);
    expect(initial).toHaveLength(2);
    expect(initial[0]).not.toBe(initial[1]);
    renderUi(card, { reuse: before, built: same });
    renderUi({ ...card, heading: 'Updated' }, { reuse: same, built: after });
    expect(buttons(after)[0]).toBe(initial[0]);
    expect(buttons(after)[1]).toBe(initial[1]);
    expect(made.filter((el) => el.localName === 'pm-button')).toHaveLength(2);
  });
  test('fences have separate caches, nested fences remain code and changed image policy redraws inline text', () => {
    made = [];
    const fence = '```ui\n{"type":"button","label":"Help","href":"/help"}\n```';
    const built = new Map<string, HTMLElement>();
    let links = 0;
    renderMarkdown([fence, fence].join('\n\n'), { built, allowUrl: () => { links++; return true; } });
    expect(links).toBe(2);
    expect(built.size).toBe(2);
    renderUi({ type: 'markdown', text: fence });
    expect(made.filter((el) => el.localName === 'pm-button')).toHaveLength(2);
    expect(made.some((el) => el.localName === 'pm-code-block')).toBe(true);
    const before = new Map<string, HTMLElement>();
    const after = new Map<string, HTMLElement>();
    const node = { type: 'text', text: '![picture](/image.png)' };
    renderUi(node, { built: before });
    renderUi(node, { reuse: before, built: after, images: false });
    expect([...after.values()][0]).not.toBe([...before.values()][0]);
    expect(made.filter((el) => el.localName === 'img')).toHaveLength(1);
  });
  test('no prop is called like a key of the component itself', () => {
    for (const type of UI_TYPES) for (const taken of ['type', 'children']) expect(Object.keys((UI_CATALOG[type] as UiComponent).props)).not.toContain(taken);
  });
  test('every sample passes the check untouched', () => {
    for (const type of UI_TYPES) for (let n = 0; n < 8; n++) {
      const { problems } = checkUi(JSON.parse(JSON.stringify(sampleNode(type, n))));
      expect(problems).toEqual([]);
    }
  });
  test('the renderer sets only attributes and properties the elements have, with values they accept', () => {
    const wrong: string[] = [];
    const used = new Set<string>();
    for (const type of UI_TYPES) for (let n = 0; n < 8; n++) {
      made = [];
      renderUi(JSON.parse(JSON.stringify(sampleNode(type, n))));
      expect(made.length).toBeGreaterThan(0);
      for (const el of made) {
        if (!el.localName.startsWith('pm-')) continue;
        used.add(el.localName);
        const entry = manifest.components.find((c) => c.tag === el.localName);
        if (!entry) { wrong.push(`${type}: no element <${el.localName}>`); continue; }
        for (const [name, value] of el.attrs) {
          if (name === 'slot' || name === 'class' || name.startsWith('data-')) continue;
          const attr = entry.attributes.find((a) => a.name === name);
          if (!attr) wrong.push(`${type}: <${el.localName}> has no attribute "${name}"`);
          else if (attr.type === 'enum' && attr.values && !attr.values.includes(value)) wrong.push(`${type}: <${el.localName} ${name}="${value}"> is not one of ${attr.values.join(', ')}`);
        }
        for (const prop of Object.keys(el).filter((key) => !BUILT_IN.has(key))) {
          if (!entry.attributes.some((a) => a.property === prop)) wrong.push(`${type}: <${el.localName}> has no property "${prop}"`);
        }
      }
    }
    expect(wrong).toEqual([]);
    // Every element an answer can use is one <pm-ai-response> knows how to load.
    const loader = readFileSync(join(import.meta.dir, '../src/ai/load.ts'), 'utf8');
    const children = new Set(['pm-tab', 'pm-tab-panel', 'pm-accordion-item', 'pm-description-item', 'pm-list-item', 'pm-step', 'pm-timeline-item', 'pm-radio']);
    for (const tag of used) if (!children.has(tag)) expect(loader).toContain(`'${tag}': () => import(`);
  });
  test('markup in an answer never becomes an element', () => {
    made = [];
    renderMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[link](javascript:alert(1)) ![pic](javascript:alert(1))\n\n```ui\n{"type":"text","text":"<b onclick=alert(1)>x</b>"}\n```');
    expect(made.map((el) => el.localName).filter((tag) => ['script', 'img', 'b', 'a', 'iframe'].includes(tag))).toEqual([]);
    expect(made.every((el) => [...el.attrs.keys()].every((name) => !name.startsWith('on')))).toBe(true);
    expect(made.flatMap((el) => [...el.attrs.values()]).some((value) => /javascript:/i.test(value))).toBe(false);
  });
});

test('uiOf: the show_ui input without its { ui } wrapper; a block, a list or a component with a ui prop as they are', () => {
  const list = [{ type: 'text', text: 'Hi' }];
  expect(uiOf({ ui: list })).toBe(list);
  expect(uiOf(list)).toBe(list);
  const component = { type: 'card', ui: 'kept' };
  expect(uiOf(component)).toBe(component);
  expect(uiOf(null)).toBe(null);
});
