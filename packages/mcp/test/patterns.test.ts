/** Every page template is valid, accessible-by-construction markup that converts to every framework. */
import { join } from 'node:path';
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

test('every page of the app shell can be reached from it: the navigation, the bar or the command palette', () => {
  const html = PATTERNS.find((p) => p.id === 'dashboard')!.html;
  const palette = html.slice(html.indexOf('<pm-command '));
  const outside = html.slice(0, html.indexOf('<pm-command '));
  const missing: string[] = [];
  for (const p of PATTERNS.filter((x) => x.html.includes('id="command-palette"'))) {
    const route = Object.entries(PATTERN_ROUTES).find(([, id]) => id === p.id)?.[0];
    if (!route) { missing.push(`${p.id}: no route`); continue; }
    if (!palette.includes(`href="${route}"`)) missing.push(`${p.id}: ${route} is not in the palette`);
    // In the sidebar or the bar (profile, notifications); or below a page that is, whose item it highlights (an order: Orders).
    if (!outside.includes(`href="${route}"`) && !/<pm-nav-item [^>]*\scurrent[\s>]/.test(p.html)) missing.push(`${p.id}: ${route} is in neither the navigation nor the bar, and highlights nothing`);
  }
  expect(missing).toEqual([]);
});

/**
 * Layout comes from classes (.pm-page-header, .pm-filter-bar, .pm-bento, …), not from inline styles. A template may
 * keep at most two style attributes, and only to set --pm-* variables.
 */
test('inline styles: only --pm-* variables, at most two per template', () => {
  const bad: string[] = [];
  for (const p of PATTERNS) {
    const styles = [...p.html.matchAll(/\sstyle="([^"]*)"/g)].map((m) => m[1]!);
    const raw = styles.filter((s) => s.split(';').map((d) => d.trim()).filter(Boolean).some((d) => !d.startsWith('--pm-'))).length;
    if (raw || styles.length > 2) bad.push(`${p.id}: ${raw} with plain CSS (limit 0), ${styles.length} in all (limit 2)`);
  }
  expect(bad).toEqual([]);
});

describe.each(PATTERNS.map((p) => [p.id, p] as const))('%s', (_id, p) => {
  test('passes the markup validator', () => {
    const r = validateMarkup(p.html);
    expect(r.issues.filter((i) => i.level === 'error')).toEqual([]);
  });
  test('one h1 and one main; no comments or scripts', () => {
    expect(count(p.html, /<h1[\s>]/g)).toBe(1);
    expect(count(p.html, /<main[\s>]/g)).toBe(1);
    expect(p.html).not.toMatch(/<!--|<script/i);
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
