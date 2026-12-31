/**
 * prismora — CLI for the Prismora design system. Runs on Node 20+ and Bun (bin: bin/prismora.js, which loads the bundled dist/prismora.js).
 * `init` asks questions on a terminal; every command also takes flags and prints JSON with --json, so scripts and
 * coding agents can drive it without prompts.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_THEME, EXPORT_FORMATS, MODES, MOTION_LEVELS, SURFACES, exportFiles, exportTheme, type ThemeConfig } from '@prismora/elements/theme';
import { HARMONIES } from '@prismora/elements/color';
import { isKey, isRecord } from '@prismora/elements/utils/validate';
import { DENSITY_PRESETS, RADIUS_PRESETS } from '@prismora/elements/tokens';
import { FRAMEWORKS, PATTERN_IDS, SITE, auditSummary, generateTheme, importThemeUrl, listComponents, searchTokens, validateMarkup } from '@prismora/mcp/tools';
import { addCmd } from './add';
import { CliError, THEME_FLAGS, emit, flags, info, out, parseCommandLine, positionals } from './command';
import { configNotes, configPath, loadConfig, namedConfig, settings } from './config';
import type { Change } from './changes';
import { doctor } from './doctor';
import { check, editFile, indentOf, obstacle, writeFiles, writeOrPrint } from './files';
import {
  type InitOptions, CLI_PACKAGE, CONFIG_FILES, FLAG_CONTROLS, FONTS, KINDS, apply, ask, cliCommand, defaultOptions, detectProject, devInstallCommand, install, installCommand, isKind,
  packagesFor, readProjectJson, savedSettings, slashes, type Settings, themeCss, themeSource, tunableFlag, validSeed,
} from './init';
import { plan } from './plan';
import { PromptCancelled, Prompter } from './prompt';
import { leftThemeFiles, themeOutputs } from './theme-files';
import { VERSION } from './version';

/** What each choice flag accepts: the help text and the flag check both read it. */
const ENUMS = {
  surface: SURFACES,
  harmony: HARMONIES,
  contrast: ['normal', 'more'],
  font: FONTS,
  mode: MODES,
  mobile: ['native', 'web'],
  mcp: ['none', 'claude', 'cursor', 'vscode'],
} as const;
/** A choice flag's value, or undefined when it is not given. A value outside the list stops the command. */
function choice<K extends keyof typeof ENUMS>(name: K): (typeof ENUMS)[K][number] | undefined {
  const value = flags[name];
  const known: readonly (typeof ENUMS)[K][number][] = ENUMS[name];
  const found = known.find((option) => option === value);
  if (value !== undefined && found === undefined) throw new CliError(`--${name} must be one of ${known.join(', ')}`);
  return found;
}

/** Corners, density and motion are numbers (the older names still read, deprecated): what the help says of each. */
const NUMBERS = {
  radius: `a number of pixels, ${FLAG_CONTROLS.radius.min}–${FLAG_CONTROLS.radius.max} (deprecated names: ${Object.keys(RADIUS_PRESETS).join(', ')})`,
  density: `a number, ${FLAG_CONTROLS.density.min}–${FLAG_CONTROLS.density.max}, ${FLAG_CONTROLS.density.default} as designed (deprecated names: ${Object.keys(DENSITY_PRESETS).join(', ')})`,
  motion: `a duration scale, ${FLAG_CONTROLS.motion.min} to ${FLAG_CONTROLS.motion.max} (deprecated names: ${MOTION_LEVELS.join(', ')})`,
} as const;

/** A number flag (corners, density, motion), or one of the older names as the number it stands for. */
function numberFlag(k: keyof typeof NUMBERS): number | undefined {
  const v = flags[k];
  const n = v === undefined ? undefined : tunableFlag(k, v);
  if (v !== undefined && n === undefined) throw new CliError(`--${k} must be ${NUMBERS[k]}`);
  return n;
}
/** A colour flag. */
function colourFlag(k: 'seed' | 'secondary'): string | undefined {
  const err = flags[k] === undefined ? undefined : validSeed(flags[k]);
  if (err) throw new CliError(`--${k}: ${err}`);
  return flags[k];
}

/** Sets a key when there is a value: what is not given stays out, and the default counts. */
const setter = <T extends object>(target: T) => <K extends keyof T>(key: K, value: T[K] | undefined) => { if (value !== undefined) target[key] = value; };

/** The theme that these flags describe, as a config. */
function themeFlags(names: readonly (typeof THEME_FLAGS)[number][] = THEME_FLAGS): Partial<ThemeConfig> {
  const config: Partial<ThemeConfig> = {};
  const set = setter(config);
  for (const name of names) {
    switch (name) {
      case 'seed': case 'secondary': set(name, colourFlag(name)); break;
      case 'surface': case 'harmony': case 'contrast': set(name, choice(name)); break;
      case 'radius': case 'density': case 'motion': set(name, numberFlag(name)); break;
      case 'font': { const font = choice(name); set('typography', font && { font }); break; }
      default: set(name, flags[name]);
    }
  }
  return config;
}

const HELP = `prismora ${VERSION} — one seed, every theme

Usage
  prismora init                 interactive setup (framework, colour, surface, fonts, files to change)
  prismora init --yes [options] same, no questions; see prismora init --help
  prismora theme generate --seed <colour> [options] [-o file] [--config file]
  prismora theme build [prismora.theme.ts] [-o file]
  prismora theme import <generator-url|code> [-o file] [--config prismora.theme.ts]
  prismora theme export [prismora.theme.ts] --format <${EXPORT_FORMATS.map((f) => f.id).join('|')}> [-o file]
  prismora add <component|pattern|app-shell> [--framework <fw>] [-o file | --write] [--force] [--dry-run]
  prismora list [components|patterns]
  prismora tokens <query>
  prismora validate <file...>
  prismora doctor [prismora.theme.ts] [--imports]
  prismora update [--to <version>] [--dry-run]
  prismora --version

Every command: --json machine-readable output · --cwd <dir> run in another folder · --help
Docs: ${SITE}/docs`;

const COMMAND_HELP = {
  init: `prismora init — set Prismora up in this project

  Detects the framework and package manager, shows every file it would change, then writes the theme config and CSS,
  wires the styles and no-flash script into your app, and installs the packages. Run it again to change an answer:
  the lines it wrote follow, and an existing theme config is kept (the CSS is rebuilt from it). The theme CSS needs a
  file of its own: init never replaces a stylesheet that it did not write.

Options
  -y, --yes                 no questions; apply with these flags and defaults (needed when there is no terminal)
  -f, --framework <name>    ${Object.keys(KINDS).join(' | ')}
      --seed <colour>       brand colour, hex, rgb(), hsl() or oklch() (default ${DEFAULT_THEME.seed})
      --surface <s>         ${ENUMS.surface.join(' | ')}
      --radius <r>          ${NUMBERS.radius}
      --density <d>         ${NUMBERS.density}
      --font <f>            ${ENUMS.font.join(' | ')}
      --name, --secondary, --harmony, --contrast, --motion   the other theme options (prismora theme --help)
      --mode <m>            ${ENUMS.mode.join(' | ')}
      --mobile <m>          ${ENUMS.mobile.join(' | ')} (phone layout)
      --css <file>          where the theme CSS goes;  --dir <folder> puts prismora.theme.css there
      --force               replace the file at that path even if it is yours, and keep a copy next to it
      --no-install          do not run the package manager
      --no-wire             do not edit app files (prints what to add)
      --agents, --no-agents add (or skip) Prismora notes in AGENTS.md
      --mcp <tool>          ${ENUMS.mcp.join(' | ')}
      --dry-run             show the changes, write nothing
      --json                print the result as JSON`,
  theme: `prismora theme — generate, build, import and export themes

  prismora theme generate --seed <colour> [--name n] [--secondary colour] [--surface s] [--radius r] [--density d]
                          [--motion m] [--harmony h] [--contrast more] [--font f] [-o theme.css] [--config prismora.theme.ts]
      ${(['surface', 'harmony', 'contrast', 'font'] as const).map((k) => `--${k}: ${ENUMS[k].join(' | ')}`).join('\n      ')}
      ${Object.entries(NUMBERS).map(([k, about]) => `--${k}: ${about}`).join('\n      ')}
  prismora theme build [config] [-o file]      config → CSS (default output: the css path in prismora.json)
      --split     a stylesheet of its own for each named theme, next to the one that every page loads. Kept in
                  prismora.json for the next build, unless -o names another file
      --no-split  one stylesheet with every theme again
      --no-switches  a smaller stylesheet for a site that keeps one look: without the rules for data-surface,
                  data-radius, data-density, data-motion, data-font and data-current-mark. Kept in the same way
      --switches  with them again
  prismora theme import <generator-url|code> [-o file] [--config prismora.theme.ts]
  prismora theme export [config] --format <${EXPORT_FORMATS.map((f) => f.id).join('|')}> [-o file]
      --format figma -o <folder>   the files that Figma imports, one per mode
      --config <file>   generate, import: also write the theme config there. build, export: the config to read

  Generated files are written again. A theme config, or a file with something of yours in it, is not:
      --force     replace it and keep a copy next to it
      --dry-run   say what would be written, write nothing`,
  add: `prismora add <component|pattern|app-shell> — print or write example code

  -f, --framework <fw>   fyrqo | ${FRAMEWORKS.join(' | ')} (default: this project's framework)
  -o, --out <file>       write to this file (refuses to replace an existing file without --force)
      --write            write a pattern into the project's pages folder, with its data and behaviour files
                         (prismora/<pattern>/data and behavior) when it has them; app-shell goes to components/
      --force            replace the page and its own files, and keep a copy of each next to it
      --dry-run          say what would be written, write nothing
  Patterns: ${PATTERN_IDS.join(', ')}`,
  list: 'prismora list [components|patterns] — every component (tag, category, summary) or every page pattern',
  tokens: 'prismora tokens <query> — search design tokens by name, category or value, e.g. prismora tokens "accent hover"',
  validate: 'prismora validate <file...> — check markup against the component API (unknown tags, attributes and values); exit code 1 on errors',
  doctor: `prismora doctor [config] [--imports] — check this project

  Packages installed and on one version, no duplicate copies, styles, elements and the no-flash script wired into the
  app (and what init left to you), theme contrast (WCAG 2.2 AA), and the theme CSS up to date with its config. Exit
  code 1 on failures.
      --imports   trace tag creators and registration owners by page through local, package and TS paths (read-only)
      --allow-imports <modules>   intentional registrations, comma-separated package paths
      --offline   skip the check for a newer release`,
  update: `prismora update — move every @prismora package in this project to one version, then rebuild the theme CSS

      --to <version>   version or tag to install (default: latest)
      --dry-run        show the command, change nothing`,
};

const printNotes = (file: string, config: ThemeConfig) => { for (const note of configNotes(file, config)) info(`! ${note}`); };

function reportAudit(config: ThemeConfig) {
  const a = auditSummary(config);
  if (!a.failures.length) info(`✓ contrast: all ${a.checks} checks pass (WCAG 2.2 AA)`);
  else {
    info(`✗ contrast: ${a.failures.length} of ${a.checks} checks fail`);
    for (const f of a.failures.slice(0, 12)) info(`  ${f.theme}/${f.mode}: ${f.fg} on ${f.bg} = ${f.ratio}:1 (needs ${f.required}:1)`);
  }
  return a;
}

/* ------------------------------------------------------------------ */
/** Answers given as flags (validated); the rest are asked or defaulted. */
function initFlags(): Partial<InitOptions> {
  const kind = flags.framework === 'svelte-kit' ? 'sveltekit' : flags.framework;
  if (kind !== undefined && !isKind(kind)) throw new CliError(`--framework must be one of ${Object.keys(KINDS).join(', ')}`);
  const given: Partial<InitOptions> = {};
  const set = setter(given);
  set('kind', kind);
  set('seed', colourFlag('seed'));
  set('surface', choice('surface'));
  set('radius', numberFlag('radius'));
  set('density', numberFlag('density'));
  set('font', choice('font'));
  set('theme', themeFlags(['name', 'secondary', 'harmony', 'contrast', 'motion']));
  set('mode', choice('mode'));
  set('mobile', choice('mobile'));
  set('mcp', choice('mcp'));
  if (flags.css && flags.dir) throw new CliError('Pass --css <file> or --dir <folder>, not both: each says where the theme CSS goes.');
  const css = flags.css ?? (flags.dir && join(flags.dir, 'prismora.theme.css'));
  set('css', css ? slashes(css) : undefined);
  if (flags['no-install']) given.install = false;
  if (flags['no-wire']) given.wire = false;
  if (flags.agents) given.agents = true;
  if (flags['no-agents']) given.agents = false;
  return given;
}

function describeChanges(changes: Change[]) {
  const icon = { create: '+', edit: '~', manual: '•' } as const;
  return changes.map((c) => {
    if (c.type !== 'manual') return `  ${icon[c.type]} ${c.file.padEnd(34)} ${c.summary}${c.backup ? ` (replaces your file, a copy stays as ${c.backup})` : ''}`;
    return `  ${icon.manual} ${c.summary}${c.code ? `\n${c.code.split('\n').map((l) => `      ${l}`).join('\n')}` : ''}`;
  }).join('\n');
}

async function init() {
  const p = detectProject(process.cwd());
  const given = initFlags();
  if (p.workspace && !given.kind && p.kind === 'html' && !p.settings.framework) {
    const apps = p.workspace.apps;
    throw new CliError(`This folder is a workspace root, not an app. Run init inside the app that will use Prismora${apps.length
      ? `:\n${apps.map((a) => `  cd ${a} && ${cliCommand(p, false)} init`).join('\n')}`
      : ` (cd <app folder> && ${cliCommand(p, false)} init)`}\nTo set it up here anyway, pass --framework.`);
  }
  // The project's own theme config wins over the init defaults: the CSS is rebuilt from it, never reset.
  let existing: ThemeConfig | undefined;
  if (p.themeFile) {
    try { existing = await loadConfig(p.themeFile); printNotes(p.themeFile, existing); } catch (e) { info(`! ${e instanceof Error ? e.message : String(e)}`); }
  }
  // Questions only on a terminal (PRISMORA_INTERACTIVE=1 reads answers from piped stdin); --yes and --json never ask.
  const interactive = !flags.yes && !flags.json && (!!process.stdin.isTTY || !!process.env.PRISMORA_INTERACTIVE);
  // Files are written after a confirmation on the terminal, or with --yes. Anything else is a preview.
  const unconfirmed = !interactive && !flags.yes && !flags['dry-run'];
  const preview = !!flags['dry-run'] || unconfirmed;
  // Without a config that loads, an existing theme config keeps its CSS as it is: nothing to check.
  const blocked = (css: string) => (p.themeFile && !existing ? undefined : obstacle(themeCss(css, existing)));
  // A path that is not asked for is checked now, before the questions.
  const css = given.css ?? (interactive ? undefined : defaultOptions(p, given).css);
  if (css && blocked(css)) check([themeCss(css, existing)]);
  const prompt = new Prompter();
  try {
    if (interactive) prompt.intro(`Prismora init${p.hasPkg ? ` · detected ${KINDS[p.kind].label} (${p.pm})` : ''}`);
    const answers = interactive ? await ask(p, given, prompt, blocked) : defaultOptions(p, given);
    const { changes, options: o } = plan(p, answers, { existing, given: THEME_FLAGS.filter((name) => flags[name] !== undefined) });
    const packages = packagesFor(o);
    const files = changes.filter((c) => c.type !== 'manual');
    info(`\n${preview ? 'Would change' : 'Changes'}:\n${describeChanges(changes)}\n`);
    if (!preview && interactive && files.length && !(await prompt.confirm(`Write ${files.length} file${files.length === 1 ? '' : 's'}?`, true))) {
      throw new PromptCancelled();
    }
    let installed = false;
    if (!preview) {
      apply(p, changes);
      if (o.install && p.hasPkg) {
        info(`$ ${installCommand(p.pm)} ${packages.join(' ')}`);
        installed = install(p, packages);
        if (!installed) throw new CliError(`Files are written, but the install failed. Run: ${installCommand(p.pm)} ${packages.join(' ')}`);
        if (!(CLI_PACKAGE in p.deps)) {
          info(`$ ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`);
          if (!install(p, [CLI_PACKAGE], true)) throw new CliError(`Packages are installed, but adding the CLI failed. Run: ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`);
        }
      }
    }
    const k = KINDS[o.kind];
    const run = cliCommand(p, installed || CLI_PACKAGE in p.deps);
    const config = changes.find((c) => c.type === 'create' && /prismora\.theme\.m?[jt]s$/.test(c.file));
    emit({
      framework: o.kind, options: o, packageManager: p.pm, packages, installed, dryRun: preview,
      changes: changes.map((c) => (c.type === 'manual' ? c : { type: c.type, file: c.file, summary: c.summary, backup: c.backup })),
    }, () => [
      preview ? 'Dry run: nothing was written.' : `✓ Prismora is set up for ${k.label}.`,
      installed ? '' : `\nInstall: ${installCommand(p.pm)} ${packages.join(' ')}\n         ${devInstallCommand(p.pm)} ${CLI_PACKAGE}`,
      '\nNext:',
      `  • Use components: ${k.wrapper && k.fw !== 'html' && k.fw !== 'solid' && k.fw !== 'angular' ? `import { Button } from '${k.wrapper}'` : '<pm-button variant="soft">Save</pm-button>'}`,
      `  • Start from a template: ${run} add dashboard --write   (list: ${run} list patterns)`,
      `  • Change the theme: edit ${config && config.type !== 'manual' ? config.file : configPath()}, then ${run} theme build`,
      `  • Check the setup any time: ${run} doctor   ·   ${SITE}/docs/frameworks`,
    ].filter(Boolean).join('\n'));
    if (unconfirmed) throw new CliError('Nothing was written: there is no terminal to confirm on. Pass --yes to apply these changes, or --dry-run to preview them.');
  } finally {
    prompt.close();
  }
}

/* ------------------------------------------------------------------ */
/** A new theme as CSS (printed without -o) and, with --config, as a theme config. */
function writeTheme({ config, css }: { config: ThemeConfig; css: string }) {
  writeFiles([
    ...(flags.config ? [{ file: flags.config, option: '--config <file>', content: themeSource(config, flags.config) }] : []),
    ...(flags.out ? [{ file: flags.out, option: '-o <file>', content: css, generated: true }] : []),
  ]);
  if (!flags.out && !flags.json) out(css);
}

/** A choice for the theme CSS: as asked, or as the project keeps it for its own, or as it is without one. */
function themeChoice(name: 'split' | 'switches', target: string | undefined, saved: Settings, otherwise: boolean): boolean {
  if (flags[name] && flags[`no-${name}`]) throw new CliError(`--${name} and --no-${name} exclude each other.`);
  if (flags[name] || flags[`no-${name}`]) return !!flags[name];
  return (isProjectCss(target, saved) ? saved[name] : undefined) ?? otherwise;
}
/** Whether this is the theme CSS that prismora.json names, however the path is written. */
const isProjectCss = (target: string | undefined, saved: Settings) => !!target && !!saved.css && resolve(target) === resolve(saved.css);

async function theme(sub: string | undefined, args: string[]) {
  switch (sub) {
    case 'generate': {
      const seed = colourFlag('seed');
      if (!seed) throw new CliError('theme generate needs --seed <colour>');
      const r = await generateTheme({ ...themeFlags(), seed });
      writeTheme(r);
      if (flags.json) return emit({ ...r, css: flags.out ? undefined : r.css, file: flags.out, dryRun: flags['dry-run'] }, () => '');
      reportAudit(r.config);
      info(`↗ open in generator: ${r.shareUrl}`);
      return;
    }
    case 'build': {
      const file = configPath(namedConfig(args[0]));
      const config = await loadConfig(file);
      const saved = settings();
      const target = flags.out ?? saved.css;
      const [split, switches] = [themeChoice('split', target, saved, false), themeChoice('switches', target, saved, true)];
      if (split && !target) throw new CliError('theme build --split writes several files. Name the first with -o <file>.');
      printNotes(file, config);
      const outputs = themeOutputs(target ?? '', config, { split, switches }, flags.out ? '-o <file>' : '"css" in prismora.json');
      const [{ content: css } = { content: '' }] = outputs;
      if (target) writeFiles(outputs);
      else if (!flags.json) out(css);
      // What this project keeps, the next build and doctor go by.
      const kept = [
        ...(split !== (saved.split ?? false) ? [split ? 'a stylesheet for each named theme' : 'one stylesheet for all themes'] : []),
        ...(switches !== (saved.switches ?? true) ? [switches ? 'the switches (data-surface and the like)' : 'a theme without switches'] : []),
      ];
      if (isProjectCss(target, saved) && kept.length && !flags['dry-run']) {
        const settled = { ...savedSettings(process.cwd()), ...(split !== (saved.split ?? false) && { split }), ...(switches !== (saved.switches ?? true) && { switches }) };
        editFile('prismora.json', (text) => `${JSON.stringify(settled, null, indentOf(text))}\n`);
        info(`✓ prismora.json keeps ${kept.join(' and ')}`);
      }
      const left = target ? leftThemeFiles(target, outputs) : [];
      if (left.length) info(`! Not written any more: ${left.join(', ')}. Delete ${left.length > 1 ? 'them' : 'it'} when no page loads ${left.length > 1 ? 'them' : 'it'}.`);
      const audit = reportAudit(config);
      if (flags.json) emit({ config: file, file: target, files: target ? outputs.map((output) => output.file) : undefined, css: target ? undefined : css, warnings: configNotes(file, config), audit, dryRun: flags['dry-run'] }, () => '');
      return;
    }
    case 'import': {
      if (!args[0]) throw new CliError('theme import needs a generator URL or code');
      const r = await importThemeUrl(args[0]);
      writeTheme(r);
      if (flags.json) return emit({ ...r, css: flags.out ? undefined : r.css, file: flags.out, dryRun: flags['dry-run'] }, () => '');
      reportAudit(r.config);
      return;
    }
    case 'export': {
      const format = EXPORT_FORMATS.find((f) => f.id === flags.format)?.id;
      if (!format) throw new CliError(`--format must be one of ${EXPORT_FORMATS.map((f) => f.id).join(', ')}`);
      const file = configPath(namedConfig(args[0]));
      const config = await loadConfig(file);
      const text = exportTheme(config, format);
      printNotes(file, config);
      // Figma imports a file per mode, so its files go to a folder. One .json file is for other tools.
      if (format === 'figma' && flags.out && !/\.json$/i.test(flags.out)) {
        const folder = flags.out;
        const files = exportFiles(config, format).map(({ name, content }) => ({ file: join(folder, name), content, generated: true, option: '-o <folder>' }));
        writeFiles(files);
        if (flags.json) emit({ config: file, format, files: files.map((f) => f.file), warnings: configNotes(file, config), dryRun: flags['dry-run'] }, () => '');
        else info('In Figma, open Variables and drag these files into one collection: each is a mode.');
        return;
      }
      // A theme config is a person's file, in JSON too.
      const isConfig = format === 'ts' || [file, ...CONFIG_FILES].some((f) => flags.out && resolve(f) === resolve(flags.out));
      if (flags.out || !flags.json) writeOrPrint(text, flags.out, { generated: !isConfig });
      if (flags.json) emit({ config: file, format, file: flags.out, text: flags.out ? undefined : text, warnings: configNotes(file, config), dryRun: flags['dry-run'] }, () => '');
      else if (format === 'figma') info('This is one file for other tools. Figma imports a file per mode: name a folder, such as -o figma.');
      return;
    }
    default:
      throw new CliError('Usage: prismora theme <generate|build|import|export>');
  }
}

/* ------------------------------------------------------------------ */

function listCmd(what = 'components') {
  if (what !== 'components' && what !== 'patterns') throw new CliError(`prismora list shows components or patterns, not "${what}".`);
  if (what === 'patterns') return emit(PATTERN_IDS, () => PATTERN_IDS.join('\n'));
  const list = listComponents();
  emit(list, () => list.map((c) => `${c.tag.padEnd(20)} ${c.category.padEnd(11)} ${c.summary}`).join('\n'));
}

function validateCmd(files: string[]) {
  if (!files.length) throw new CliError('Usage: prismora validate <file...>');
  let errors = 0;
  const results = files.map((f) => {
    const found = statSync(f, { throwIfNoEntry: false });
    if (!found?.isFile()) throw new CliError(`${f} is ${found ? 'a folder' : 'not there'}. Name the files to check: prismora validate <file...>`);
    const r = validateMarkup(readFileSync(f, 'utf8'));
    errors += r.errors;
    return { file: f, ...r };
  });
  emit(results, () => results.map((r) =>
    r.issues.length
      ? r.issues.map((i) => `${r.file}:${i.line}  ${i.level === 'error' ? '✗' : '!'} ${i.message}`).join('\n')
      : `${r.file}  ✓ no issues`).join('\n'));
  if (errors) process.exitCode = 1;
}

/** Move every @prismora package of this project to one version, then rebuild the theme CSS with the new code. */
async function update() {
  const p = detectProject(process.cwd());
  const pkg = existsSync('package.json') ? readProjectJson('package.json') : {};
  const mine = (deps: unknown) => (isRecord(deps) ? Object.keys(deps).filter((n) => n.startsWith('@prismora/')) : []);
  const to = flags.to ?? 'latest';
  const prod = mine(isRecord(pkg) && pkg['dependencies']).map((n) => `${n}@${to}`);
  const dev = mine(isRecord(pkg) && pkg['devDependencies']).map((n) => `${n}@${to}`);
  if (!prod.length && !dev.length) throw new CliError('No @prismora packages in package.json. Run prismora init first.');
  const commands = [prod.length ? `${installCommand(p.pm)} ${prod.join(' ')}` : '', dev.length ? `${devInstallCommand(p.pm)} ${dev.join(' ')}` : ''].filter(Boolean);
  if (flags['dry-run']) return emit({ dryRun: true, to, commands }, () => `Would run:\n${commands.map((c) => `  $ ${c}`).join('\n')}`);
  for (const [list, isDev] of [[prod, false], [dev, true]] as const) {
    if (!list.length) continue;
    info(`$ ${isDev ? devInstallCommand(p.pm) : installCommand(p.pm)} ${list.join(' ')}`);
    if (!install(p, list, isDev)) throw new CliError(`The install failed. Run it yourself: ${commands.join(' && ')}`);
  }
  // The CSS generator ships in @prismora/cli: the freshly installed CLI rebuilds the theme, so its output matches the new packages.
  const s = settings();
  let css: string | undefined;
  if (s.css && p.themeFile) {
    const build = `${cliCommand(p, CLI_PACKAGE in p.deps, to)} theme build`;
    const [cmd = '', ...args] = build.split(' ');
    const { spawnSync } = await import('node:child_process');
    if (spawnSync(cmd, args, { stdio: ['inherit', 2, 2], shell: process.platform === 'win32' }).status === 0) css = s.css;
    else info(`! The packages are updated, but the theme CSS was not rebuilt. Run: ${build}`);
  }
  emit({ updated: [...prod, ...dev], to, commands, css }, () => `✓ Updated ${prod.length + dev.length} packages to ${to}.${css ? ` Rebuilt ${css}.` : ''}\n  Check the changes: ${SITE}/docs/changelog`);
}

/* ------------------------------------------------------------------ */
export async function main(argv: string[] = process.argv.slice(2)) {
  parseCommandLine(argv);
  if (flags.version) return out(VERSION);
  if (flags.cwd) {
    try { process.chdir(flags.cwd); } catch { throw new CliError(`--cwd: no such folder: ${flags.cwd}`); }
  }
  const [cmd, sub, ...rest] = positionals;
  if (flags.help || !cmd || cmd === 'help') {
    const name = cmd === 'help' ? sub : cmd;
    return out(isKey(COMMAND_HELP, name) ? COMMAND_HELP[name] : HELP);
  }
  switch (cmd) {
    case 'init': return init();
    case 'theme': return theme(sub, rest);
    case 'add': return addCmd(sub);
    case 'list': return listCmd(sub);
    case 'tokens': {
      const q = [sub, ...rest].filter(Boolean).join(' ');
      if (!q) throw new CliError('Usage: prismora tokens <query>');
      const r = searchTokens(q);
      return emit(r, () => r.map((t) => `${t.name.padEnd(34)} ${t.category.padEnd(16)} ${t.value}`).join('\n'));
    }
    case 'validate': return validateCmd([sub, ...rest].filter((x): x is string => !!x));
    case 'doctor': return doctor(namedConfig(sub));
    case 'update': case 'upgrade': return update();
    default: throw new CliError(`Unknown command "${cmd}". Run prismora --help.`);
  }
}

/** Entry point for the bin: errors become one line on stderr and exit code 1 (130 when cancelled). */
export async function run() {
  try {
    await main();
  } catch (e) {
    if (e instanceof PromptCancelled) { process.stderr.write('Cancelled. Nothing else was changed.\n'); process.exitCode = 130; return; }
    process.stderr.write(`✗ ${e instanceof Error ? e.message : String(e)}\n`);
    process.exitCode = 1;
  }
}

if (import.meta.main) await run();
