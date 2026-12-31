/**
 * Which of Prismora's style sheets a project loads, and the `pm-*` classes in its files that none of them styles.
 * Its files are read as text: nothing is imported or run.
 */
import { kebabCase } from '@prismora/elements/utils/names';
import { utilityClasses } from '../../../tools/utilities-css';
import { classSheets, sheetPath } from '../../elements/src/class-sheets';
import { APART_CLASSES, PAGE_SHEETS, SHEET_IMPORTS } from '../../elements/src/sheet-classes';
import type { Kind } from './init';
import { codeIn, sources } from './sources';
import { angularStyles } from './wire';

/** `@prismora/elements/css/components/card.css`, `@prismora/elements/css`, a path in node_modules or on a CDN. The sheet's name is the group. */
const SHEET = /@prismora\/(?:elements(?:@[\w.-]+)?\/)?css(?:@[\w.-]+)?(?:\/dist)?(?:\/(?:components\/)?([\w-]+))?(?:\.css)?(?=["'`);\s?#]|$)/g;
/** Where a class is written: an attribute (also a bound one), `className`, `classList` and the usual helpers that join classes. */
const PLACES = new RegExp([
  String.raw`\bclass(?:Name|:list)?["']?\]?\s*[:=]\s*(?:"[^"]*"|'[^']*'|\{[^}]*\}|[^;\n>]+)`,
  String.raw`\[ngClass\]\s*=\s*"[^"]*"`, String.raw`\bclassList\.\w+\([^)]*\)`, String.raw`\[class\.pm-[\w-]+`,
  String.raw`\b(?:clsx|classNames|classnames|cn|cx|twMerge)\([^;]*?\)`,
].join('|'), 'g');
/** A whole class name: `pm-gap-${n}` is the start of one. */
const CLASS = /(?<![\w-])pm-[a-z0-9]+(?:-[a-z0-9]+)*(?![\w-]|\$?\{)/g;
const WRAPPERS = /import\s*\{([^}]*)\}\s*from\s*['"]@prismora\/(?:elements\/)?(?:react|vue|svelte)['"]/g;

export interface ProjectStyles {
  /** The component sheets its files import, with those they import themselves. */
  imported: ReadonlySet<string>;
  /** Every sheet is loaded: `@prismora/elements/css` or `core.css`. */
  every: boolean;
  /** Files with elements, where only the base for classes is loaded. */
  unheld: string[];
  /** The classes no sheet styles, with their files, by the import that would bring them. */
  missing: { imports: string[]; classes: string[]; files: string[] }[];
}

/** Reads the project in the current folder. */
export function projectStyles(): ProjectStyles {
  const names = new Set<string>();
  const imported = new Set<string>();
  const used = new Map<string, Set<string>>();
  const tags = new Set<string>();
  const elements = new Set<string>();
  for (const file of sources()) {
    const code = codeIn(file);
    if (!code.includes('pm-') && !code.includes('@prismora/')) continue;
    for (const [, name = 'prismora'] of code.matchAll(SHEET)) names.add(name);
    for (const [, tag = ''] of code.matchAll(/<pm-([\w-]+)/g)) { tags.add(tag); elements.add(file); }
    for (const [, list = ''] of code.matchAll(WRAPPERS)) for (const name of list.split(',')) tags.add(kebabCase(name.trim().replace(/\s.*/, '')));
    if (/@prismora\/elements(?:\/define|\/dist\/prismora\.standalone\.js)?["'?]/.test(code)) for (const tag of Object.keys(PAGE_SHEETS)) tags.add(tag);
    for (const [place] of code.matchAll(PLACES)) for (const [name] of place.matchAll(CLASS)) used.set(name, (used.get(name) ?? new Set()).add(file));
  }
  for (const name of names) for (const sheet of [name, ...(SHEET_IMPORTS[name]?.split(' ') ?? [])]) imported.add(sheet);
  const every = names.has('prismora') || names.has('core');
  const loaded = new Set([...imported, ...[...tags].flatMap((tag) => PAGE_SHEETS[tag]?.split(' ') ?? [])]);
  const utilities = new Set(names.has('utilities') ? [] : utilityClasses());
  // The foundation has the classes of layout and text. A smaller base leaves them to sheets of their own.
  const whole = every || ['foundation', 'foundation-core'].some((name) => names.has(name));
  const small = !whole && ['base', 'base-classes'].some((name) => names.has(name));
  const apart = new Map(small ? Object.entries(APART_CLASSES).filter(([sheet]) => !names.has(sheet)).flatMap(([sheet, list]) => list.split(' ').map((name): [string, string] => [`pm-${name}`, sheet])) : []);
  const missing = new Map<string, { imports: string[]; classes: string[]; files: string[] }>();
  // A project that loads nothing of Prismora is not set up, which is another check's message.
  for (const [name, files] of names.size ? used : []) {
    const sheets = every ? [] : classSheets([name]);
    // The layout only places a card or a badge, which have sheets of their own.
    const own = sheets.length ? undefined : apart.get(name);
    const imports = utilities.has(name) ? ['@prismora/elements/css/utilities.css'] : own ? [`@prismora/elements/css/${own}.css`] : sheets.some((sheet) => loaded.has(sheet)) ? [] : sheets.map(sheetPath);
    if (!imports.length) continue;
    const entry = missing.get(imports.join()) ?? { imports, classes: [], files: [] };
    missing.set(imports.join(), { imports, classes: [...entry.classes, name], files: [...new Set([...entry.files, ...files])] });
  }
  return { imported, every, unheld: small && !names.has('base') && !names.has('base-elements') ? [...elements] : [], missing: [...missing.values()] };
}

const few = (all: readonly string[], n: number) => (all.length > n + 1 ? `${all.slice(0, n).join(', ')} and ${all.length - n} more` : all.join(', '));

/** The checks of `doctor`: one warning for each import that is missing. */
export function classChecks(kind: Kind) {
  // Angular does not import CSS from code.
  const styles = kind === 'angular' ? angularStyles('.') ?? 'src/styles.css' : undefined;
  const { missing, unheld } = projectStyles();
  const warnings = missing.map(({ imports, classes, files }) => {
    const fix = styles ? `add ${imports.map((path) => `@import '${path}'`).join(' and ')} to ${styles}` : `import ${imports.map((path) => `'${path}'`).join(' and ')}`;
    return { level: 'warn' as const, message: `no loaded style sheet has ${few(classes.map((c) => `.${c}`), 3)} (${few(files, 2)}) — ${fix}` };
  });
  // Without it a page moves when its elements start.
  if (unheld.length) warnings.push({ level: 'warn', message: `base-classes.css keeps no room for elements before their script has run (${few(unheld, 2)}) — load '@prismora/elements/css/base-elements.css' too` });
  return warnings;
}
