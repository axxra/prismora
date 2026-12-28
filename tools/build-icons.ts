/**
 * Generates the icon sources of @prismora/icons from the curated lists in `packages/icons/icons.list.ts`:
 *
 *   src/icons.ts    one named export per stroke icon, drawn by Lucide (ISC licence)
 *   src/brands.ts   one named export per brand mark, from Simple Icons (CC0; the marks are their owners' trademarks)
 *   src/meta.ts     categories and search words for icon pickers and the docs page
 *   LICENSE         Prismora's MIT licence followed by Lucide's licence text, as its terms require
 *
 * The output is committed, so installing the packages is enough to build; run this after editing the lists or
 * updating `lucide-static` / `simple-icons`: `bun run icons`. `packages/icons/test/icons.test.ts` fails when the
 * committed files and the lists disagree.
 */
import { jsonOf, objectsOf, readJson, textOf, textsOf } from './json';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BRANDS, ICON_GROUPS } from '../packages/icons/icons.list';
import { iconExportName } from '../packages/icons/src/names';

const ROOT = join(import.meta.dir, '..');
const PKG = join(ROOT, 'packages/icons');
const LUCIDE = join(PKG, 'node_modules/lucide-static');
const SIMPLE = join(PKG, 'node_modules/simple-icons');

export const exportName = iconExportName;

const ALLOWED: Record<string, string[]> = { path: ['d'], circle: ['cx', 'cy', 'r', 'fill'], rect: ['x', 'y', 'width', 'height', 'rx', 'ry'], ellipse: ['cx', 'cy', 'rx', 'ry'] };

/** The children of a Lucide SVG as one line, using only path, circle, rect and ellipse. */
function strokeBody(file: string, svg: string): { body: string; canonical: string } {
  const canonical = /class="lucide lucide-([a-z0-9-]+)"/.exec(svg)?.[1];
  if (!canonical) throw new Error(`${file}: not a Lucide icon`);
  const inner = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  const parts: string[] = [];
  for (const [, tag = '', written = ''] of inner.matchAll(/<(\w+)\s+([^>]*?)\s*\/>/g)) {
    const attrs = Object.fromEntries([...written.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, name = '', value = '']) => [name, value]));
    if (tag === 'line') { parts.push(`<path d="M${attrs.x1} ${attrs.y1}L${attrs.x2} ${attrs.y2}"/>`); continue; }
    if (tag === 'polyline') {
      const n = (attrs.points ?? '').trim().split(/[\s,]+/);
      parts.push(`<path d="${n.map((v, i) => (i % 2 ? ` ${v}` : `${i ? 'L' : 'M'}${v}`)).join('')}"/>`);
      continue;
    }
    const allowed = ALLOWED[tag];
    if (!allowed) throw new Error(`${file}: <${tag}> is not supported`);
    const unknown = Object.keys(attrs).filter((a) => !allowed.includes(a));
    if (unknown.length) throw new Error(`${file}: <${tag}> has unsupported attributes: ${unknown.join(', ')}`);
    parts.push(`<${tag} ${allowed.filter((a) => a in attrs).map((a) => `${a}="${attrs[a]}"`).join(' ')}/>`);
  }
  if (!parts.length || inner.replace(/<(\w+)\s+([^>]*?)\s*\/>/g, '').trim()) throw new Error(`${file}: unexpected markup`);
  return { body: parts.join(''), canonical };
}

export interface Generated {
  snippetNames: string; icons: string; brands: string; meta: string; license: string;
  /** `src/lazy.ts`: `loadIcon(name)` and its map; `lazyIcons`: small groups shared with named exports. */
  lazy: string; lazyIcons: { file: string; text: string }[];
  count: { icons: number; brands: number };
}

export function generate(): Generated {
  if (!existsSync(LUCIDE) || !existsSync(SIMPLE)) throw new Error('lucide-static and simple-icons are missing: run `bun install`');
  const tags = readJson(join(LUCIDE, 'tags.json'));

  // Stroke icons: the first mention of a name decides its place in the file; later groups may list it again.
  const seen = new Map<string, { source: string; body: string; words: string[] }>();
  const usedExports = new Map<string, string>();
  for (const group of ICON_GROUPS) {
    for (const entry of group.icons) {
      const [name = '', source = name] = entry.split('=');
      if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) throw new Error(`"${name}" is not a kebab-case name`);
      const known = seen.get(name);
      if (known) { if (known.source !== source) throw new Error(`"${name}" is listed with two sources: ${known.source} and ${source}`); continue; }
      const file = join(LUCIDE, 'icons', `${source}.svg`);
      if (!existsSync(file)) throw new Error(`${group.id}: Lucide has no icon "${source}" (for "${name}")`);
      const { body, canonical } = strokeBody(file, readFileSync(file, 'utf8'));
      const id = exportName(name);
      if (usedExports.has(id)) throw new Error(`"${name}" and "${usedExports.get(id)}" would both be exported as ${id}`);
      usedExports.set(id, name);
      // Search words: Lucide's tags plus the words of every name the icon goes by.
      const words = [...new Set([...name.split('-'), ...canonical.split('-'), ...textsOf(tags[canonical] ?? tags[source])].map((w) => w.toLowerCase()))].filter((w) => w.length > 1 && !name.split('-').includes(w));
      seen.set(name, { source, body, words: words.slice(0, 12) });
    }
  }

  // Keep related names together in list order. Named imports and lazy lookup use the
  // same drawing, including when an app imports both entries.
  const groupSize = 24;
  const entries = [...seen];
  const lazyIcons: Generated['lazyIcons'] = [];
  const paths: string[] = [];
  for (let i = 0; i < entries.length; i += groupSize) {
    const group = entries.slice(i, i + groupSize);
    const path = 'lazy/group-' + paths.length;
    paths.push('./' + path);
    lazyIcons.push({
      file: 'src/' + path + '.ts',
      text: `// Generated by tools/build-icons.ts. Do not edit. Lucide (https://lucide.dev), ISC licence.
import type { IconData } from '../types';

${group.map(([name, { body }]) => `export const ${exportName(name)}: IconData = { name: '${name}', body: '${body}' };`).join('\n')}
`,
    });
  }
  const icons = `// Generated by tools/build-icons.ts. Named exports stay tree-shakable.
${paths.map((path) => `export * from '${path}';`).join('\n')}
`;

  // Brand marks: filled shapes, so each path sets its own fill and removes the stroke the <svg> applies.
  const listed: unknown = JSON.parse(readFileSync(join(SIMPLE, 'data/simple-icons.json'), 'utf8'));
  const simple = objectsOf(listed).map((b) => ({ title: textOf(b, 'title'), slug: textOf(b, 'slug'), license: jsonOf(b.license).type }));
  const titles = new Map(simple.map((b) => [b.slug, b.title]));
  const info = new Map(simple.map((b) => [b.slug, b]));
  /** CC0 marks only, for everything past the curated list: other licences need terms an MIT package cannot pass on. */
  const isCc0 = (slug: string) => (info.get(slug)?.license ?? 'CC0-1.0') === 'CC0-1.0';
  const brandRows: { name: string; title: string; body: string }[] = [];
  const used = new Set<string>(); // Simple Icons slugs already drawn
  const add = (name: string, slug: string) => {
    if (seen.has(name)) throw new Error(`Brand "${name}" has the same name as a stroke icon`);
    // Only CC0 marks: anything else (GPL, CC-BY-SA, non-commercial, custom terms) would bind every app that ships it.
    if (!isCc0(slug)) throw new Error(`"${name}" (Simple Icons "${slug}") is ${info.get(slug)?.license}, not CC0: remove it from BRANDS in packages/icons/icons.list.ts`);
    const file = join(SIMPLE, 'icons', `${slug}.svg`);
    if (!existsSync(file)) throw new Error(`Simple Icons has no "${slug}" (for "${name}")`);
    const d = /<path d="([^"]+)"\/>/.exec(readFileSync(file, 'utf8'))?.[1];
    if (!d) throw new Error(`${slug}: unexpected markup`);
    brandRows.push({ name, title: titles.get(slug) ?? name, body: `<path fill="currentColor" stroke="none" d="${d}"/>` });
    used.add(slug);
  };
  // The curated list first: its names (`apple-logo`, `nodejs`) are kept as they are.
  for (const entry of BRANDS) {
    const [name = '', slug = name] = entry.split('=');
    add(name, slug);
  }
  // Then every other CC0 mark Simple Icons has, named by its slug. A slug that is already a stroke icon's or a curated
  // brand's name gets "-logo", like the curated `apple-logo`.
  const names = new Set(brandRows.map((b) => b.name));
  for (const slug of [...titles.keys()].sort()) {
    if (used.has(slug) || !isCc0(slug)) continue;
    const name = seen.has(slug) || names.has(slug) ? `${slug}-logo` : slug;
    if (seen.has(name) || names.has(name)) throw new Error(`Brand "${slug}": no free name (tried "${name}")`);
    add(name, slug);
    names.add(name);
  }
  brandRows.sort((a, b) => a.name.localeCompare(b.name));
  const brands = `/**
 * Generated by tools/build-icons.ts from packages/icons/icons.list.ts. Do not edit: change the list and run \`bun run icons\`.
 * Brand marks from Simple Icons (https://simpleicons.org), CC0. The marks are trademarks of their owners: use them
 * only to refer to the brand, and follow each brand's guidelines.
 */
import type { IconData } from './types';

${brandRows.map((b) => `/** ${b.title} */\nexport const ${exportName(b.name)}: IconData = { name: '${b.name}', body: '${b.body}' };`).join('\n')}
`;

  const meta = `/**
 * Generated by tools/build-icons.ts. Categories and search words for icon pickers and the docs page.
 * Not needed to render icons: import it only where people browse or search the set.
 */
export { iconExportName } from './names';

export interface IconGroup { readonly id: string; readonly label: string; readonly icons: readonly string[] }

/** Every icon by use. An icon can be in more than one group. */
export const ICON_GROUPS: readonly IconGroup[] = ${JSON.stringify(ICON_GROUPS.map((g) => ({ id: g.id, label: g.label, icons: [...new Set(g.icons.map((e) => e.split('=')[0]))] })))};

/** Extra words an icon is found by, e.g. \`trash\` → delete, remove, bin. */
export const ICON_WORDS: Readonly<Record<string, string>> = ${JSON.stringify(Object.fromEntries([...seen].map(([name, { words }]) => [name, words.join(' ')])))};

/** Brand marks in \`@prismora/icons/brands\`: icon name and the brand's own spelling. */
export const BRAND_ICONS: readonly { readonly name: string; readonly title: string }[] = ${JSON.stringify(brandRows.map(({ name, title }) => ({ name, title })))};
`;

  const license = `${readFileSync(join(ROOT, 'LICENSE'), 'utf8').trimEnd()}

---

Icon drawings in this package (src/lazy/, dist/lazy/) come from Lucide (https://lucide.dev) under the
following licence. Brand marks (src/brands.ts, dist/brands.js) come from Simple Icons (https://simpleicons.org),
released under CC0 1.0 (the generator includes no mark under any other licence); the marks themselves are
trademarks of their respective owners.

${readFileSync(join(LUCIDE, 'LICENSE'), 'utf8').trimEnd()}

`;
  const lazy = `// Generated by tools/build-icons.ts from packages/icons/icons.list.ts. Do not edit.
import type { IconData } from './types';
import { iconExportName } from './names';

const groups: readonly (() => Promise<Readonly<Record<string, IconData>>>)[] = [
${paths.map((path) => `  () => import('${path}'),`).join('\n')}
];
const index = new Map<string, number>();
'${[...seen.keys()].join(' ')}'.split(' ').forEach((name, i) => index.set(name, Math.floor(i / ${groupSize})));

/** Fetch the small group containing this stroke icon. Unknown names make no request. */
export async function loadIcon(name: string): Promise<IconData | undefined> {
  const group = index.get(name);
  const load = group === undefined ? undefined : groups[group];
  return load ? (await load())[iconExportName(name)] : undefined;
}
`;
  // Elements has no dependency on icons. Only include the smaller stroke-name set and the export
  // naming rule in the catalog, leaving both the drawings and thousands of brand names out.
  const snippetNames = `// Generated by tools/build-icons.ts. Run bun run icons to update.
${readFileSync(join(PKG, 'src/names.ts'), 'utf8')}
export const STROKE_NAMES = new Set('${[...seen.keys()].sort().join(' ')}'.split(' '));
`;
  return { snippetNames, icons, brands, meta, license, lazy, lazyIcons, count: { icons: seen.size, brands: brandRows.length } };
}

if (import.meta.main) {
  const out = generate();
  const write = (file: string, text: string) => {
    const dest = join(PKG, file);
    if (!existsSync(dest) || readFileSync(dest, 'utf8') !== text) writeFileSync(dest, text);
  };
  const dir = join(PKG, 'src/lazy');
  mkdirSync(dir, { recursive: true });
  const keep = new Set(out.lazyIcons.map((f) => f.file));
  for (const f of out.lazyIcons) write(f.file, f.text);
  write('../elements/src/icon-names.ts', out.snippetNames);
  write('src/icons.ts', out.icons);
  write('src/brands.ts', out.brands);
  write('src/meta.ts', out.meta);
  write('LICENSE', out.license);
  write('src/lazy.ts', out.lazy);
  for (const name of readdirSync(dir)) {
    if (name.endsWith('.ts') && !keep.has('src/lazy/' + name) &&
        readFileSync(join(dir, name), 'utf8').startsWith('// Generated by tools/build-icons.ts.')) unlinkSync(join(dir, name));
  }
  console.log(`icons: ${out.count.icons} stroke icons, ${out.count.brands} brand marks → packages/icons/src`);
}
