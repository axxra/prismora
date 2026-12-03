/**
 * Documentation quality gate for every element. The API manifest (components.json) feeds the docs site, llms.txt,
 * the MCP server and editor tooling, so gaps here show up everywhere.
 */
import { describe, expect, test } from 'bun:test';
import { CATALOG } from '../src/catalog';
import { COMPONENTS as components } from '../src/manifest';

describe('element documentation', () => {
  for (const c of components) {
    test(c.tag, () => {
      // First paragraph = the summary shown as the page intro, in tooltips and in llms.txt: one or two plain sentences.
      const summary = c.description.split(/\n\s*\n/)[0]!.trim();
      expect(summary.length, `${c.tag}: summary`).toBeGreaterThanOrEqual(20);
      expect(summary.length, `${c.tag}: summary is ${summary.length} chars; move details to a second paragraph`).toBeLessThanOrEqual(200);
      expect(summary, `${c.tag}: summary must not contain a list`).not.toMatch(/^\s*[-*] /m);
      expect(summary.endsWith('.') || summary.endsWith(')'), `${c.tag}: summary should be a sentence`).toBe(true);
      const missing = [
        ...c.attributes.filter((a) => !a.context && !a.description?.trim()).map((a) => `attribute ${a.name}`),
        ...c.events.filter((e) => !e.description?.trim()).map((e) => `event ${e.name}`),
        ...c.slots.filter((s) => !s.description?.trim()).map((s) => `slot ${s.name || '(default)'}`),
        ...c.parts.filter((p) => !p.description?.trim()).map((p) => `part ${p.name}`),
      ];
      expect(missing, `${c.tag}: undocumented`).toEqual([]);
      // Re-wrapped JSDoc must not split words at hyphens ("pm-data- table").
      expect(c.description, `${c.tag}: word broken at a hyphen`).not.toMatch(/[a-z]- [a-z]/);
      // Objects and arrays are typed as json (with their TS type), never mislabelled as plain strings.
      for (const a of c.attributes) {
        if (a.type === 'json') expect(a.tsType, `${c.tag} ${a.name}: json needs tsType`).toBeTruthy();
      }
      expect(CATALOG.some((e) => e.tag === c.tag), `${c.tag}: catalog entry (demo)`).toBe(true);
    });
  }
});
