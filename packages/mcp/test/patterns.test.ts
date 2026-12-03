/** Every page template is valid, accessible-by-construction markup that converts to every framework. */
import { describe, expect, test } from 'bun:test';
import { PATTERNS, PATTERN_ROUTES, PATTERN_CATEGORIES } from '@prismora/elements/patterns';
import { FRAMEWORKS, snippet } from '@prismora/elements/catalog';
import { ICON_NAMES } from '@prismora/icons/all';
import { validateMarkup } from '../src/tools';

const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

test('ids, titles and categories are unique and known', () => {
  expect(new Set(PATTERNS.map((p) => p.id)).size).toBe(PATTERNS.length);
  for (const p of PATTERNS) {
    expect(p.id).toMatch(/^[a-z][a-z-]*$/);
    expect(PATTERN_CATEGORIES).toContain(p.category);
    expect(p.description.length).toBeGreaterThan(40);
    expect(p.description.length).toBeLessThanOrEqual(160);
  }
  for (const id of Object.values(PATTERN_ROUTES)) expect(PATTERNS.some((p) => p.id === id)).toBe(true);
  // Every category has templates.
  for (const c of PATTERN_CATEGORIES) expect(PATTERNS.some((p) => p.category === c)).toBe(true);
});

describe.each(PATTERNS.map((p) => [p.id, p] as const))('%s', (_id, p) => {
  test('passes the markup validator', () => {
    const r = validateMarkup(p.html);
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
  });
  test('one h1 and one main; no comments or scripts', () => {
    expect(count(p.html, /<h1[\s>]/g)).toBe(1);
    expect(count(p.html, /<main[\s>]/g)).toBe(1);
    expect(p.html).not.toMatch(/<!--|<script/);
  });
  test('ids are unique and every reference points at one', () => {
    const ids = [...p.html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of p.html.matchAll(/\s(?:for|commandfor|popovertarget|aria-labelledby)="([^"]+)"/g)) expect(ids).toContain(m[1]!);
    for (const m of p.html.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(m[1]!);
  });
  test('icon names exist', () => {
    const used = [...p.html.matchAll(/\s(?:icon|icon-start|icon-end|name)="([a-z0-9-]+)"/g)]
      .filter((m) => /(icon|icon-start|icon-end)=/.test(m[0]) || p.html.includes(`<pm-icon name="${m[1]}"`))
      .map((m) => m[1]!);
    for (const n of used) expect(ICON_NAMES).toContain(n);
  });
  test('converts to every framework', () => {
    for (const fw of FRAMEWORKS) expect(snippet(p.html, fw).length).toBeGreaterThan(p.html.length / 3);
  });
});
