/**
 * Documentation quality gate for every element. The API manifest (components.json) feeds the docs site, llms.txt,
 * the MCP server and editor tooling, so gaps here show up everywhere.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
        ...c.properties.filter((p) => !p.description?.trim()).map((p) => `property ${p.name}`),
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

test('the manifest has every example of the sources', () => {
  const written = [...new Bun.Glob('*.ts').scanSync(join(import.meta.dir, '../src/components'))]
    .flatMap((file) => readFileSync(join(import.meta.dir, '../src/components', file), 'utf8').match(/^ \* @example .*$/gm) ?? []);
  expect(components.flatMap((c) => c.examples).length).toBe(written.length);
  expect(components.find((c) => c.tag === 'pm-accordion')?.examples).toEqual(['<pm-accordion single><pm-accordion-item heading="Shipping">…</pm-accordion-item></pm-accordion>']);
});

test('an event says that it can be cancelled when the element waits for the answer, and only then', () => {
  const said = components.flatMap((c) => c.events.filter((e) => /\bcancelable\b|\bcancel it\b|unless the event is cancelled|preventDefault/i.test(e.description ?? '')).map((e) => `${c.tag} ${e.name}`));
  expect(said).toEqual(components.flatMap((c) => c.events.filter((e) => e.cancelable).map((e) => `${c.tag} ${e.name}`)));
  expect(said.length).toBeGreaterThan(20);
});

test('the manifest has the whole text of every element', () => {
  const analyzed = JSON.parse(readFileSync(join(import.meta.dir, '../custom-elements.json'), 'utf8')) as { modules: { declarations?: { tagName?: string; description?: string }[] }[] };
  const texts = new Map(analyzed.modules.flatMap((m) => m.declarations ?? []).map((d) => [d.tagName, d.description?.trim()]));
  expect(components.filter((c) => c.description !== texts.get(c.tag)).map((c) => c.tag)).toEqual([]);
});

// `document.querySelector('pm-button')` and `createElement('pm-toast')` are typed because each module says which
// class its tag is. A new element without the declaration gives `Element` back, which nobody notices.
test('every element declares the type of its tag (HTMLElementTagNameMap)', () => {
  const missing = components.filter((c) => {
    const source = readFileSync(join(import.meta.dir, '../src/components', `${c.module.replace('@prismora/elements/', '')}.ts`), 'utf8');
    return !new RegExp(`interface HTMLElementTagNameMap \\{[^}]*'${c.tag}': ${c.className};`).test(source);
  }).map((c) => `${c.tag}: add \`'${c.tag}': ${c.className};\` to \`declare global { interface HTMLElementTagNameMap { … } }\` at the end of its module`);
  expect(missing).toEqual([]);
});

// The docs playground draws a control for each name in a catalog entry's `playground`, and a menu for each key of
// `choices`. A renamed or removed attribute would leave a control that changes nothing.
test('playground controls and choice lists of the catalog name real attributes', () => {
  const api = new Map(components.map((c) => [c.tag, c]));
  const wrong = CATALOG.flatMap((entry) => {
    const attributes = api.get(entry.tag)?.attributes ?? [];
    return [...(entry.playground ?? []), ...Object.keys(entry.choices ?? {})]
      .filter((name) => !attributes.some((a) => a.name === name))
      .map((name) => `${entry.tag}: \`${name}\` is not one of its attributes`);
  });
  expect(wrong).toEqual([]);
  // A choice list for an attribute with fixed values would say the same thing twice (and could say it differently).
  const twice = CATALOG.flatMap((entry) => Object.entries(entry.choices ?? {})
    .filter(([name, list]) => { const values = api.get(entry.tag)?.attributes.find((a) => a.name === name)?.values; return !!values && list.some((v) => !values.includes(v)); })
    .map(([name]) => `${entry.tag}: \`choices.${name}\` offers a value the attribute does not take`));
  expect(twice).toEqual([]);
});

/*
 * Regions are shown. A named slot is a region of the component: a card's picture, an alert's actions, the footer of
 * a dialog. One that the docs list and the demo never fills is a region nobody sees on the component's page, in its
 * thumbnail or in the code people copy. So a new element, or a new slot, comes with a demo that uses it.
 * A child-only element is shown on its parent's page: its slots are filled in the parent's demo.
 */

/** Slots that stay out of the demo, each with the reason. An entry that is no longer needed fails. */
const SLOTS_NOT_SHOWN: Record<string, string> = {
  'pm-data-table.empty': 'drawn only when there are no rows: <pm-table> shows the same slot, and a second, empty data table would double the heaviest demo',
};

/** Named slots in an element's template that are its own business: filled by the element, never by the page. */
const SLOTS_INTERNAL: Record<string, string> = {
  'tabs.tab': 'the tab strip: the element moves each <pm-tab> there itself',
};

/** Which named slots each element fills in a piece of demo markup: tag → the `slot` values of its direct children. */
function filledSlots(markup: string): Map<string, Set<string>> {
  const filled = new Map<string, Set<string>>();
  const open: string[] = [];
  const VOID = new Set(['hr', 'br', 'input', 'img']);
  for (const m of markup.matchAll(/<\/([\w-]+)>|<([\w-]+)((?:\s+[\w:-]+(?:="[^"]*"|='[^']*')?)*)\s*(\/?)>/g)) {
    if (m[1]) { open.pop(); continue; }
    const slot = /(?:^|\s)slot="([\w-]+)"/.exec(m[3] ?? '')?.[1];
    const parent = open[open.length - 1];
    if (slot && parent) filled.set(parent, (filled.get(parent) ?? new Set()).add(slot));
    if (!m[4] && !VOID.has(m[2]!)) open.push(m[2]!);
  }
  return filled;
}

test('every named slot is filled in the demo on the element\'s page', () => {
  const entries = new Map(CATALOG.map((e) => [e.tag, e]));
  const missing: string[] = [];
  const stale = new Set(Object.keys(SLOTS_NOT_SHOWN));
  for (const c of components) {
    const entry = entries.get(c.tag);
    if (!entry) continue; // reported by the documentation test above
    const page = entries.get(entry.childOf ?? entry.tag)!;
    const filled = filledSlots(page.demo).get(c.tag) ?? new Set<string>();
    for (const slot of c.slots) {
      if (!slot.name) continue;
      const key = `${c.tag}.${slot.name}`;
      if (filled.has(slot.name)) continue; // an exemption for a slot that is shown stays in `stale`
      if (key in SLOTS_NOT_SHOWN) stale.delete(key);
      else missing.push(`${key}: add an element with slot="${slot.name}" inside <${c.tag}> to the demo of ${page.tag} in src/catalog.ts (not on the first <${c.tag}> if the slot replaces an attribute), or say in SLOTS_NOT_SHOWN why a demo cannot show it`);
    }
  }
  expect(missing).toEqual([]);
  expect([...stale].map((key) => `${key}: shown in the demo now (or gone), remove it from SLOTS_NOT_SHOWN`)).toEqual([]);
  for (const reason of Object.values(SLOTS_NOT_SHOWN)) expect(reason.length).toBeGreaterThan(20);
});

// The other way round: a slot the template has and the docs do not is a region nobody can find (and the test above
// cannot ask for its demo).
test('every named slot in an element\'s template is documented', () => {
  const modules = new Map<string, Set<string>>();
  for (const c of components) {
    const name = c.module.replace('@prismora/elements/', '');
    const documented = modules.get(name) ?? new Set<string>();
    for (const slot of c.slots) if (slot.name) documented.add(slot.name);
    modules.set(name, documented);
  }
  const undocumented: string[] = [];
  const stale = new Set(Object.keys(SLOTS_INTERNAL));
  for (const [name, documented] of modules) {
    const source = readFileSync(join(import.meta.dir, '../src/components', `${name}.ts`), 'utf8');
    for (const slot of new Set([...source.matchAll(/<slot name="([\w-]+)"/g)].map((m) => m[1]!))) {
      const key = `${name}.${slot}`;
      if (key in SLOTS_INTERNAL) stale.delete(key);
      else if (!documented.has(slot)) undocumented.push(`${key}: add \`@slot ${slot} - …\` to the element's comment in src/components/${name}.ts, or list it in SLOTS_INTERNAL if the page never fills it`);
    }
  }
  expect(undocumented).toEqual([]);
  expect([...stale].map((key) => `${key}: no such slot in the template any more, remove it from SLOTS_INTERNAL`)).toEqual([]);
});
