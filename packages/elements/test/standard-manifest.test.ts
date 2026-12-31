/**
 * `custom-elements.json` is what editors, Storybook and frameworks read of the elements; `components.json` is what our
 * own docs, wrappers and tools read. Both are written by tools/manifest.ts, so they say the same.
 */
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import type { ApiManifest } from '../src/manifest';
import { INPUTS } from '../src/theme/inputs';

interface Reference { name: string; package?: string; start?: number; end?: number }
interface Named { name: string; description?: string; type?: { text: string; references?: Reference[] } }
interface Standard { modules: { declarations?: { tagName?: string; attributes?: Named[]; events?: Named[]; cssParts?: Named[]; cssProperties?: Named[] }[] }[] }

const read = (file: string) => Bun.file(join(import.meta.dir, '..', file)).json();
const standard: Standard = await read('custom-elements.json');
const own: ApiManifest = await read('components.json');
const declarations = standard.modules.flatMap((m) => m.declarations ?? []);
const byTag = new Map(declarations.flatMap((d) => (d.tagName ? [[d.tagName, d] as const] : [])));

describe('the standard manifest', () => {
  test('has each element with the same events, parts and custom properties as our own', () => {
    const names = (list?: { name: string }[]) => (list ?? []).map((x) => x.name).sort();
    const all = (list: { tag: string; events: string[]; parts: string[]; css: string[] }[]) => list.sort((a, b) => (a.tag < b.tag ? -1 : 1));
    expect(all([...byTag].map(([tag, d]) => ({ tag, events: names(d.events), parts: names(d.cssParts), css: names(d.cssProperties) }))))
      .toEqual(all(own.components.map((c) => ({ tag: c.tag, events: names(c.events), parts: names(c.parts), css: names(c.cssProperties) }))));
  });

  test('names no attribute that an element does not take', () => {
    const extra = own.components.flatMap((c) => (byTag.get(c.tag)?.attributes ?? []).filter((a) => !c.attributes.some((x) => x.name === a.name)).map((a) => `${c.tag} ${a.name}`));
    expect(extra).toEqual([]);
  });

  test('names no event that is none: they all begin with pm-', () => {
    expect(declarations.flatMap((d) => d.events ?? []).map((e) => e.name).filter((name) => !name.startsWith('pm-'))).toEqual([]);
  });

  test('gives each event the type of its detail, and says where every name in it is imported from', async () => {
    const root = await Bun.file(join(import.meta.dir, '../src/index.ts')).text();
    const exported = new Set([...root.matchAll(/^export\s+(?:type\s+)?\{([^}]*)\}/gm)].flatMap(([, list = '']) => list.split(',').map((one) => one.trim().split(/\s+/).at(-1))));
    const events = declarations.flatMap((d) => (d.events ?? []).map((e) => ({ at: `${d.tagName ?? 'a base class'} ${e.name}`, type: e.type })));
    expect(events.filter(({ type }) => !/^CustomEvent<.+>$/.test(type?.text ?? '')).map(({ at }) => at)).toEqual([]);
    const wrong = events.flatMap(({ at, type: { text, references = [] } = { text: '' } }) => {
      // Without what is between quotes, what TypeScript has itself, and what has a reference, no name of a type is left.
      const rest = references.reduce((left, { start = 0, end = 0 }) => left.slice(0, start) + ' '.repeat(end - start) + left.slice(end), text);
      const unknown = rest.replace(/'[^']*'/g, '').match(/\b(?!CustomEvent\b|Record\b)[A-Z]\w*\b(?!\??:)/g) ?? [];
      const lost = references.filter((r) => text.slice(r.start, r.end) !== r.name || !(r.package === 'global:' ? /^(?:File|HTMLElement|EventTarget)$/.test(r.name) : r.package === own.name && exported.has(r.name)));
      return [...unknown, ...lost.map((r) => r.name)].map((name) => `${at}: ${name}`);
    });
    expect(wrong).toEqual([]);
    const type = (tag: string, name: string) => byTag.get(tag)?.events?.find((e) => e.name === name)?.type;
    expect(type('pm-kanban', 'pm-move')).toEqual({ text: 'CustomEvent<KanbanMove>', references: [{ name: 'KanbanMove', package: '@prismora/elements', start: 12, end: 22 }] });
    expect(type('pm-dialog', 'pm-request-close')?.text).toContain("'escape' | 'backdrop'");
    // The rows of a table are the app's own.
    expect(type('pm-data-table', 'pm-row-click')).toEqual({ text: 'CustomEvent<{ row: any; key: string }>' });
  });

  test('writes the values of an attribute out, where a type name of ours would say nothing to another tool', () => {
    const wrong = own.components.flatMap((c) => c.attributes.filter((a) => a.values).flatMap((a) => {
      const text = byTag.get(c.tag)?.attributes?.find((x) => x.name === a.name)?.type?.text;
      // The theme attributes of an element without a shadow root are written down in our own file alone.
      return text === undefined || text === a.values?.map((v) => `'${v}'`).join(' | ') ? [] : [`${c.tag} ${a.name}: ${text}`];
    }));
    expect(wrong).toEqual([]);
    expect(byTag.get('pm-badge')?.attributes?.find((a) => a.name === 'tone')?.type?.text).toContain("'success'");
  });

  test('gives an element the settings that name its tag or its class, and no other one', () => {
    const css = (tag: string) => own.components.find((c) => c.tag === tag)?.cssProperties ?? [];
    expect(css('pm-marquee').find((p) => p.name === '--pm-marquee-size')).toEqual({ name: '--pm-marquee-size', syntax: '<length>', default: '16rem', description: 'The height of a vertical marquee.' });
    expect(css('pm-nav')).toEqual([]);
    const lost = INPUTS.flatMap((i) => (i.for.match(/(?<![\w.-])pm-[a-z-]+/g) ?? []).filter((tag) => !css(tag).some((p) => p.name === i.token)).map((tag) => `${tag} ${i.token}`));
    expect(lost).toEqual([]);
  });

  test('says what each part, event and custom property is', () => {
    expect([...byTag].flatMap(([tag, d]) => [...d.events ?? [], ...d.cssParts ?? [], ...d.cssProperties ?? []].filter((x) => !x.description?.trim()).map((x) => `${tag} ${x.name}`))).toEqual([]);
  });
});
