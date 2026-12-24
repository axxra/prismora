import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COMPONENTS } from '../src/manifest';
import { ar } from '../src/utils/ar';
import { fr } from '../src/utils/fr';

describe('component language catalogs', () => {
  test('the optional packs have the same keys and preserve every substitution', () => {
    expect(Object.keys(fr)).toEqual(Object.keys(ar));
    const fields = (text: string) => text.match(/\{\w+\}/g)?.sort() ?? [];
    for (const pack of [ar, fr]) {
      for (const [key, text] of Object.entries(pack)) {
        expect(text.trim().length, key).toBeGreaterThan(0);
        expect(fields(text), key).toEqual(fields(key));
      }
    }
  });

  test('what is empty says "No results" after a search and "Nothing here" otherwise, in every element', () => {
    const other = ['No QR code', 'No data', 'Nothing to encode']; // a picture that cannot be drawn, and a figure that is missing
    expect(Object.keys(ar).filter((key) => /^(No|Nothing)\b/.test(key) && !other.includes(key))).toEqual(['No results', 'Nothing here']);
  });
});

test('both manifests opt in only text labels, scoped to the owning element', () => {
  type Entry = { name: string; translatable?: boolean | undefined };
  type Module = { declarations?: { tagName?: string; attributes?: (Entry & { type?: { text: string } })[] }[] };
  const cem: { modules: Module[] } = JSON.parse(readFileSync(join(import.meta.dir, '../custom-elements.json'), 'utf8'));
  const copy = (entries: Entry[]) => entries.filter((a) => a.translatable === true).map((a) => a.name).sort();
  const attributes = new Map(cem.modules.flatMap((m) => (m.declarations ?? []).map((d) => [d.tagName, d.attributes ?? []] as const)));
  const tags = new Map([...attributes].map(([tag, attrs]) => [tag, copy(attrs)]));
  for (const component of COMPONENTS) {
    const marked = component.attributes.filter((a) => a.translatable);
    expect(tags.get(component.tag), component.tag).toEqual(copy(marked));
    for (const a of marked) {
      expect(a.type).toBe('string');
      expect(a.name).not.toMatch(/^(?:value|name|id|href|src|for|target|command|action|locale|dir|lang|form|prompt|separator-text|icon|type|key)$/);
    }
  }
  expect(tags.get('pm-copy-button')).toContain('copied-label');
  expect(tags.get('pm-dialog')).toEqual(['close-label', 'description', 'heading']);
  expect(tags.get('pm-input')).toContain('label');
  expect(tags.get('pm-share-button')).toContain('text');
  // Numeric JSX in the framework guide depends on the same manifest as extraction.
  for (const [tag, names] of Object.entries({ 'pm-progress': ['max', 'value'], 'pm-command': ['min-chars', 'debounce'] })) {
    for (const name of names) {
      const attribute = attributes.get(tag)?.find(entry => entry.name === name);
      expect(attribute?.type?.text.split(' | ').filter(t => t !== 'undefined'), `${tag} ${name}`).toEqual(['number']);
      expect(attribute?.translatable).not.toBe(true);
    }
  }
});
