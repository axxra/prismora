/**
 * What the texts say about an element or a parameter, against the code: a name that nothing has, a default that is
 * another one by now and a range that has moved all read well, and no compiler looks at them.
 */
import { describe, expect, test } from 'bun:test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COMPONENTS } from '../../elements/src/manifest';
import { INPUTS } from '../../elements/src/theme/inputs';
import { PARAMS } from '../../elements/src/theme/params';
import SUPPORT from '../../../frameworks.json';
import { ar } from '../../elements/src/utils/ar';
import { SURFACES } from '../../elements/src/theme/surfaces';
import { isRecord } from '../../elements/src/utils/validate';
import { utilityClasses } from '../../../tools/utilities-css';

const ROOT = join(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const files = (dir: string, type: RegExp) => readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f.replaceAll('\\', '/')}`).filter((f) => type.test(f)).sort();

/** The upgrade guide names what is gone. JSX writes a space between elements as {' '}. */
const DOCS = [...files('apps/site/src/routes', /\.tsx$/), ...files('apps/site/src/lib', /\.tsx$/)].filter((f) => !f.includes('/upgrading/')).concat('apps/site/src/lib/llms.ts', 'apps/site/src/lib/seo.ts', 'README.md', 'AGENTS.md', ...files('packages', /^packages\/[^/]+\/README\.md$/))
  .map((file) => ({ file, text: read(file).replaceAll("{' '}", ' ') }));
const CSS = files('packages/elements/css/src', /\.css$/).map(read).join('\n');
const byTag = new Map(COMPONENTS.map((c) => [c.tag, c]));

describe('names in the docs', () => {
  test('every pm-… is an element, an event or a class', () => {
    const known = new Set([
      ...byTag.keys(), ...COMPONENTS.flatMap((c) => c.events.map((e) => e.name)),
      ...[...CSS.matchAll(/(?:\.|@(?:keyframes|layer) |data-)(pm-[\w-]+)/g)].map(([, name = '']) => name),
      ...utilityClasses().map((name) => name.replace(/^\./, '')),
      'pm-ui', // the name of the fence of an AI answer
      'pm-no-flash', // the key that the reader's own script tag gets
    ]);
    // What the site keeps and sends under names of its own.
    const SITE = /^pm-(?:gen|preview|site)-/;
    // Solid spells a listener `onPm-change`.
    const wrong = DOCS.flatMap(({ file, text }) => [...text.matchAll(/(?<![\w-])(?:on)?(pm-[a-z][a-z0-9-]*[a-z0-9])(?![\w*-])/gi)]
      .filter(([, name = '']) => !known.has(name.toLowerCase()) && !SITE.test(name)).map(([, name]) => `${file}: ${name}`));
    expect([...new Set(wrong)], 'Name an element, an event or a class that exists.').toEqual([]);
  });

  test('an attribute that stands in a tag is one of that element', () => {
    // The attributes of any element, those of the frameworks, and `mobile`, which works on any element.
    const ANY = /^(?:class|id|slot|style|hidden|lang|dir|title|role|autofocus|key|ref|mobile|(?:aria|data|client|v|prop|bind|on)[-:].*|[:@].*|on[A-Z].*)$/;
    let seen = 0;
    const wrong = DOCS.flatMap(({ file, text }) => [...text.matchAll(/(?:&lt;|<)(pm-[a-z-]+)((?:\s+[^<>&]*?)?)\/?(?:&gt;|>)/g)].flatMap(([, tag = '', inner = '']) => {
      const element = byTag.get(tag);
      if (!element) return [`${file}: <${tag}>`];
      const names = [...inner.replace(/"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\}/g, '').matchAll(/(?:^|\s)([\w:@.-]+)/g)].map(([, name = '']) => name);
      seen += names.length;
      return names.filter((name) => !ANY.test(name) && ![...element.attributes, ...element.properties].some((a) => a.name === name)).map((name) => `${file}: <${tag} ${name}>`);
    }));
    expect([...new Set(wrong)], 'Name an attribute that the element has (packages/elements/components.json).').toEqual([]);
    expect(seen).toBeGreaterThan(20);
  });
});

describe('defaults in the comments of the elements', () => {
  const DEFAULT = /\b[Dd]efaults?(?: is| to|:)?\s+"([^"]+)"/g;

  test('a label is a phrase of the messages: that is what is shown without the attribute', () => {
    // No labels: a list of units, a key, the name of the field, separators and a phrase made of a count.
    const OTHER = new Set(['d,h,m,s', 'id', 'files', '/', ' / ', 'Please fix 2 fields']);
    const said = COMPONENTS.flatMap((c) => c.attributes.flatMap((a) => [...(a.description ?? '').matchAll(DEFAULT)].map(([, text = '']) => ({ text, where: `${c.tag} ${a.name}` }))));
    expect(said.length).toBeGreaterThan(40);
    expect(said.filter(({ text }) => !Object.hasOwn(ar, text) && !OTHER.has(text)).map(({ text, where }) => `${where}: "${text}"`), 'Write the phrase that the element shows.').toEqual([]);
  });

  test('a default that stands in the code is the one that the comment states', () => {
    // Said in words: a switch that is on, a day of the week.
    const WORDS = new Set(['pm-data-table column-menu', 'pm-scheduler week-start']);
    const said = COMPONENTS.flatMap((c) => c.attributes.flatMap((a) => {
      const text = a.description ?? '';
      const value = (/\([Dd]efault:?\s+([`"]?)([^`"\s();,:]+)\1[);,:]/.exec(text) ?? /([`"]?)([\w-]+)\1 \((?:[^()]*, )?default[),;:]/.exec(text))?.[2];
      return a.default === undefined || value === undefined || WORDS.has(`${c.tag} ${a.name}`) ? [] : [{ where: `${c.tag} ${a.name}`, value, real: a.default }];
    }));
    expect(said.length).toBeGreaterThan(30);
    expect(said.filter(({ value, real }) => value !== real), 'Edit the comment of the attribute.').toEqual([]);
  });

  test('the default of a custom property stands in one place, the list that the stylesheet is compared with', () => {
    const said = [
      ...files('packages/elements/src/components', /\.ts$/).flatMap((file) => [...read(file).matchAll(/@cssprop (--pm-[^\n]*)/g)].map(([, text = '']) => `${file}: ${text}`)),
      ...INPUTS.map(({ token, about }) => `${token}: ${about}`),
    ];
    expect(said.length).toBeGreaterThan(INPUTS.length);
    expect(said.filter((text) => /\bdefaults?:? [\d.]+(?:[a-z]+|%)/.test(text)), 'Write it as the default of INPUTS (packages/elements/src/theme/inputs.ts) alone.').toEqual([]);
  });

  test('`height` says the height that the stylesheet falls back to', () => {
    for (const [name, rule] of [['scheduler', 'pm-scheduler-scroll'], ['signature', 'pm-signature'], ['transfer', 'pm-transfer-head'], ['virtual-list', 'pm-vlist']] as const) {
      const said = /default ([\d.]+rem)/.exec(byTag.get(`pm-${name}`)?.attributes.find((a) => a.name === 'height')?.description ?? '')?.[1];
      expect(said, `the comment of height in pm-${name}`).toBeDefined();
      expect(/var\(--_height, ([^()]+)\)/.exec(CSS.slice(CSS.indexOf(`:where(.${rule})`)))?.[1], `Edit the comment of height in pm-${name}`).toBe(said);
    }
  });
});

describe('ranges in the docs', () => {
  const rangeOf = (token: string) => { const p = PARAMS.find((one) => one.token === token); return p && [p.min, p.max]; };

  test('a parameter named with its range has that range', () => {
    // A property that is no parameter (`--pm-progress`, 0 to 1) has no table to be compared with.
    const said = DOCS.flatMap(({ file, text }) => [...text.matchAll(/(--pm-[\w-]+)(?:<\/code>|`)?,? \((-?[\d.]+)(?: to |–)(-?[\d.]+)/g)].map(([, token = '', min, max]) => ({ file, token, range: [Number(min), Number(max)] }))).filter(({ token }) => rangeOf(token));
    expect(said.length).toBeGreaterThan(1);
    for (const { file, token, range } of said) expect(rangeOf(token), `Edit ${file}: the range of ${token} (packages/elements/src/theme/params.ts)`).toEqual(range);
  });
});

test('the number of surfaces, in words, is the number of SURFACES', () => {
  const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const said = [...DOCS, ...['packages/brand/src/index.ts', 'packages/elements/src/catalog.ts'].map((file) => ({ file, text: read(file) }))]
    .flatMap(({ file, text }) => [...text.matchAll(new RegExp(`\\b(${words.join('|')}) surfaces?(?: styles)?\\b`, 'gi'))].map(([, word = '']) => ({ file, word: word.toLowerCase() })));
  expect(said.length).toBeGreaterThan(5);
  // One surface, in a sentence about one, is no count.
  expect(said.filter(({ word }) => word !== 'one' && word !== words[SURFACES.length]).map(({ file, word }) => `${file}: ${word}`)).toEqual([]);
});

describe('versions in the texts', () => {
  const page = (name: string) => read(`apps/site/src/routes/docs/${name}/+page.tsx`);
  /** One value of a JSON file. */
  const field = (file: string, ...path: string[]) => path.reduce<unknown>((at, key) => (isRecord(at) ? at[key] : undefined), JSON.parse(read(file)));

  test('the supported browsers are the newest that a required feature asks for, the same in every place', () => {
    const text = page('browser-support');
    const rows = (id: string) => [...(new RegExp(`id="${id}"[\\s\\S]*?</table>`).exec(text)?.[0] ?? '').matchAll(/<tr><td>.*?<\/tr>/g)].map(([row]) => [...row.matchAll(/<td>(.*?)<\/td>/g)].map(([, cell = '']) => cell));
    const newest = [2, 3, 4].map((column) => Math.max(...rows('required').map((row) => Number(row[column]))));
    const supported = rows('versions').map((row) => Number(row[1]));
    expect(supported, 'Edit the first table of /docs/browser-support: the second one says what needs what').toEqual(newest);
    const said = (text: string) => ['Chrome(?: and Edge)?', 'Firefox', 'Safari'].map((name) => Number(new RegExp(`${name} ([\\d.]+\\d)`).exec(text)?.[1]));
    expect(said(/Supported browsers:[^(]*/.exec(read('README.md'))?.[0] ?? ''), 'Edit "Supported browsers" in README.md').toEqual(supported);
    expect(said(/'\/docs\/browser-support': .*/.exec(read('apps/site/src/lib/seo.ts'))?.[0] ?? ''), "Edit DOCS['/docs/browser-support'] in apps/site/src/lib/seo.ts").toEqual(supported);
  });

  test('the wrappers: the README names the oldest release that frameworks.json supports', () => {
    const readme = /typed wrappers for .*/.exec(read('README.md'))?.[0] ?? '';
    const peers = SUPPORT.frameworks.flatMap((f) => ('peer' in f && f.peer ? [`${f.name} ${f.peer.replace('>=', '')}+`] : []));
    expect(peers.length).toBeGreaterThan(4);
    expect(peers.filter((peer) => !readme.includes(peer)), 'Edit "Every framework" in README.md').toEqual([]);
    const react = SUPPORT.frameworks.find((f) => f.name === 'React')?.peer?.replace('>=', '');
    for (const [file, found] of [
      ['packages/elements/README.md', /React components \(([\d.]+) and later\)/], ['frameworks.json', /Works with React ([\d.]+) and later/], ['apps/site/src/routes/docs/frameworks/+page.tsx', /React ([\d.]+) or later/],
    ] as const) expect(found.exec(read(file))?.[1], `Edit ${file}: the oldest React`).toBe(react);
  });

  test('Node: what the packages ask for, and what reading a TypeScript config needs', () => {
    const engines = ['cli', 'mcp', 'create-prismora'].map((name) => field(`packages/${name}/package.json`, 'engines', 'node'));
    expect(new Set(engines).size, 'The command line packages ask for one version of Node').toBe(1);
    const least = String(engines[0]).replace('>=', '');
    const strip = /needs Node ([\d.]+)\+/.exec(read('packages/cli/src/config.ts'))?.[1];
    expect(strip).toBeDefined();
    const files = ['packages/cli/README.md', 'packages/create-prismora/README.md', 'AGENTS.md', 'packages/cli/src/cli.ts', 'packages/cli/src/init.ts', ...['cli', 'troubleshooting', 'browser-support'].map((name) => `apps/site/src/routes/docs/${name}/+page.tsx`)];
    for (const file of files) {
      const said = [...read(file).matchAll(/Node(?:\.js)?(?: older than)? (\d+(?:\.\d+)?)/g)].map(([, version]) => version);
      expect(said.length, `${file} names Node`).toBeGreaterThan(0);
      expect(said.filter((version) => version !== least && version !== strip), `Edit ${file}: Node ${least} (engines), or ${strip} to read a TypeScript config`).toEqual([]);
    }
  });

  test('an example that has the major version of its framework in its title has that one installed', () => {
    let seen = 0;
    for (const file of files('examples', /^examples\/[^/]+\/README\.md$/)) {
      const [, name = '', major] = /^# Prismora × ([A-Z]\w+) (\d+)\b/.exec(read(file)) ?? [];
      if (!major) continue;
      seen++;
      expect(String(field(file.replace('README.md', 'package.json'), 'dependencies', name.toLowerCase())).replace(/^[^\d]*(\d+).*/, '$1'), `Edit the name in ${file}`).toBe(major);
    }
    expect(seen).toBeGreaterThan(1);
  });
});
