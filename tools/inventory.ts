/**
 * What exists: elements, CSS classes, utility classes, JavaScript helpers and which templates use each element.
 * Run it before adding something, so nothing that exists is built twice:
 *
 *   bun tools/inventory.ts            a summary
 *   bun tools/inventory.ts marquee    everything whose name contains "marquee"
 *   bun tools/inventory.ts --unused   elements no template uses
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PATTERNS } from '../packages/elements/src/patterns';
import { TAGS } from '../packages/elements/src/registry';
import { utilityClasses } from './utilities-css';

const root = join(import.meta.dir, '..');
const css = join(root, 'packages/elements/css/src');
const read = (p: string) => readFileSync(p, 'utf8');
const classesOf = (text: string) => [...new Set([...text.matchAll(/\.(pm-[a-z0-9-]+)/g)].map((m) => m[1] ?? ''))].sort();

const elements = Object.keys(TAGS).sort();
const componentCss = readdirSync(join(css, 'components')).filter((f) => f.endsWith('.css'));
const classes = new Map<string, string>();
for (const f of ['utilities.css', 'layout.css', 'typography.css']) for (const c of classesOf(read(join(css, f)))) classes.set(c, f);
for (const f of componentCss) for (const c of classesOf(read(join(css, 'components', f)))) if (!classes.has(c)) classes.set(c, `components/${f}`);
const utils = readdirSync(join(root, 'packages/elements/src/utils')).filter((f) => f !== 'index.ts').flatMap((f) =>
  [...read(join(root, 'packages/elements/src/utils', f)).matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => `${m[1]} (utils/${f.replace('.ts', '')})`));
const usedBy = new Map<string, string[]>(elements.map((e) => [e, []]));
for (const p of PATTERNS) for (const tag of new Set([...p.html.matchAll(/<(pm-[a-z-]+)/g)].map((m) => m[1] ?? ''))) usedBy.get(tag)?.push(p.id);

/** In how many templates an element is. */
const templates = (tag: string) => usedBy.get(tag)?.length ?? 0;

const arg = process.argv[2];
if (arg === '--unused') {
  const unused = elements.filter((e) => !templates(e));
  console.log(`${unused.length} of ${elements.length} elements are in no template:\n${unused.join(', ')}`);
} else if (arg) {
  const hit = (s: string) => s.includes(arg);
  console.log('elements:   ', elements.filter(hit).map((e) => `${e} (${templates(e)} templates)`).join(', ') || '-');
  console.log('classes:    ', [...classes].filter(([c]) => hit(c)).map(([c, f]) => `.${c} (${f})`).join(', ') || '-');
  console.log('utilities:  ', utilityClasses().filter(hit).map((c) => `.${c}`).join(', ') || '-');
  console.log('helpers:    ', utils.filter((u) => hit(u.toLowerCase())).join(', ') || '-');
} else {
  console.log(`${elements.length} elements, ${classes.size} classes in the core CSS, ${utilityClasses().length} opt-in utility classes, ${utils.length} helpers, ${PATTERNS.length} templates`);
  console.log(`elements in no template: ${elements.filter((e) => !templates(e)).length}`);
  console.log('search: bun tools/inventory.ts <part of a name>');
}
