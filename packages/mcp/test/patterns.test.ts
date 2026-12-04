/** Every page template is valid, accessible-by-construction markup that converts to every framework. */
import { join } from 'node:path';
import { describe, expect, test } from 'bun:test';
import { PATTERNS, PATTERN_ROUTES, PATTERN_CATEGORIES } from '@prismora/elements/patterns';
import { FRAMEWORKS, snippet } from '@prismora/elements/catalog';
import { ICON_NAMES } from '@prismora/icons/all';
import { validateMarkup } from '../src/tools';
import baseline from './inline-styles.json';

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

/**
 * Inline styles are being replaced by layout classes (.pm-page-header, .pm-filter-bar, .pm-bento, …). A template may
 * keep at most two style attributes, and only to set --pm-* variables. Templates written before that rule are listed
 * in inline-styles.json with what they had; the numbers may only go down, and a rebuilt template leaves the list.
 */
test('the markup of a template does not depend on the day it is built', () => {
  // Thumbnails and generated files are compared with the markup: a date worked out from "today" in a data.ts
  // would make them stale every morning. Start from a fixed day and let behavior.ts move it.
  const hashes = (days: number) => {
    const run = Bun.spawnSync([process.execPath, '--preload', join(import.meta.dir, 'fixtures/later.ts'), join(import.meta.dir, 'fixtures/template-hashes.ts')],
      { env: { ...process.env, LATER_DAYS: String(days) } });
    expect(run.exitCode).toBe(0);
    return run.stdout.toString().trim().split('\n');
  };
  const [today, later] = [hashes(0), hashes(41)];
  expect(today.length).toBe(PATTERNS.length);
  expect(today.filter((line, i) => line !== later[i]).map((line) => line.split(' ')[0])).toEqual([]);
});

test('inline styles: only --pm-* variables, at most two per template (older templates may not get worse)', () => {
  const allowed = baseline as Record<string, { raw: number; all: number }>;
  const worse: string[] = [];
  const stale: string[] = [];
  for (const p of PATTERNS) {
    const styles = [...p.html.matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]!);
    const raw = styles.filter((s) => s.split(';').map((d) => d.trim()).filter(Boolean).some((d) => !d.startsWith('--pm-'))).length;
    const limit = allowed[p.id] ?? { raw: 0, all: 2 };
    if (raw > limit.raw || styles.length > Math.max(limit.all, 2)) worse.push(`${p.id}: ${raw} with plain CSS (limit ${limit.raw}), ${styles.length} in all (limit ${Math.max(limit.all, 2)})`);
    if (allowed[p.id] && (raw < limit.raw || styles.length < limit.all)) stale.push(`${p.id}: now { "raw": ${raw}, "all": ${styles.length} }`);
  }
  expect(worse).toEqual([]);
  // Lower the recorded numbers when a template improves, so it cannot slip back.
  expect(stale).toEqual([]);
  for (const id of Object.keys(allowed)) expect(PATTERNS.some((p) => p.id === id), `inline-styles.json lists "${id}", which is not a template`).toBe(true);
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
