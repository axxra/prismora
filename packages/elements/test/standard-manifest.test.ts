/**
 * `custom-elements.json` is what editors, Storybook and frameworks read of the elements; `components.json` is what our
 * own docs, wrappers and tools read. Both are written by tools/manifest.ts, so they say the same.
 */
import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import type { ApiManifest } from '../src/manifest';

interface Named { name: string; description?: string; type?: { text: string } }
interface Standard { modules: { declarations?: { tagName?: string; attributes?: Named[]; events?: Named[]; cssParts?: Named[] }[] }[] }

const read = (file: string) => Bun.file(join(import.meta.dir, '..', file)).json();
const standard: Standard = await read('custom-elements.json');
const own: ApiManifest = await read('components.json');
const declarations = standard.modules.flatMap((m) => m.declarations ?? []);
const byTag = new Map(declarations.flatMap((d) => (d.tagName ? [[d.tagName, d] as const] : [])));

describe('the standard manifest', () => {
  test('has each element with the same events and parts as our own', () => {
    const names = (list?: { name: string }[]) => (list ?? []).map((x) => x.name).sort();
    const all = (list: { tag: string; events: string[]; parts: string[] }[]) => list.sort((a, b) => (a.tag < b.tag ? -1 : 1));
    expect(all([...byTag].map(([tag, d]) => ({ tag, events: names(d.events), parts: names(d.cssParts) }))))
      .toEqual(all(own.components.map((c) => ({ tag: c.tag, events: names(c.events), parts: names(c.parts) }))));
  });

  test('names no event that is none: they all begin with pm-', () => {
    expect(declarations.flatMap((d) => d.events ?? []).map((e) => e.name).filter((name) => !name.startsWith('pm-'))).toEqual([]);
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

  test('says what each part and event is', () => {
    expect([...byTag].flatMap(([tag, d]) => [...d.events ?? [], ...d.cssParts ?? []].filter((x) => !x.description?.trim()).map((x) => `${tag} ${x.name}`))).toEqual([]);
  });
});
