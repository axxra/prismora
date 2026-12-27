/**
 * What the code cannot show, for the test registry (tools/registry.ts writes tools/registry.json from the code and
 * this file). Everything else is derived: the files from git, the import graph from the TypeScript parser, the
 * elements and their areas from the manifest and the catalog, the packages from their package.json, the suites and
 * engines from ci.yml. Each entry here says why it has to be written by hand.
 */

/**
 * The areas of the repository, and which paths belong to each. A path ending in `/` is a folder, one with `*` a
 * pattern (`*` stays within a folder); anything else is one file. The longest match wins. An element's files
 * (`src/components/<name>.ts`, its stylesheet, its generated styles module and its `src/<name>/` folder) are in the
 * area of its catalog category instead (actions, forms, display, data, overlays, navigation): that list is the
 * catalog's, not repeated here. A file no area matches fails the registry.
 */
export const AREAS: Record<string, { about: string; paths: string[] }> = {
  'elements core': {
    about: 'the base classes, shared helpers and entry points of @prismora/elements, its manifest and catalog',
    paths: ['packages/elements/'],
  },
  css: { about: 'the layered stylesheets (css/src) other than one element\'s own', paths: ['packages/elements/css/'] },
  theme: {
    about: 'theme engine, tokens, colour and motion',
    paths: ['packages/elements/src/theme/', 'packages/elements/src/tokens/', 'packages/elements/src/color/', 'packages/elements/src/motion/', 'packages/elements/src/theme-options.ts'],
  },
  wrappers: {
    about: 'the generated React, Vue, Svelte, Solid and Angular wrappers and their configurations',
    paths: [
      'packages/elements/src/react/', 'packages/elements/src/vue/', 'packages/elements/src/svelte/', 'packages/elements/src/solid/',
      'packages/elements/src/angular/', 'packages/elements/tsconfig.*.json', 'packages/elements/svelte.config.js',
    ],
  },
  templates: { about: 'the page templates (patterns)', paths: ['packages/elements/src/patterns/'] },
  ai: { about: 'AI answers as components', paths: ['packages/elements/src/ai/'] },
  utils: { about: 'the DOM helpers of @prismora/elements/utils', paths: ['packages/elements/src/utils/'] },
  'unit tests': {
    about: 'the unit tests of the packages and the site (`bun run test`)',
    paths: ['packages/elements/test/', 'packages/icons/test/', 'packages/fonts/test/', 'packages/brand/test/', 'packages/mcp/test/', 'packages/cli/test/', 'apps/site/test/'],
  },
  icons: { about: '@prismora/icons', paths: ['packages/icons/'] },
  fonts: { about: '@prismora/fonts', paths: ['packages/fonts/'] },
  brand: { about: '@prismora/brand, the logo geometry', paths: ['packages/brand/'] },
  mcp: { about: '@prismora/mcp, the MCP server', paths: ['packages/mcp/'] },
  cli: { about: '@prismora/cli and its create-prismora launcher', paths: ['packages/cli/', 'packages/create-prismora/'] },
  site: { about: 'www.prismora.design (apps/site)', paths: ['apps/site/'] },
  examples: { about: 'the reference apps, one per framework', paths: ['examples/'] },
  playgrounds: { about: 'test fixtures: the kitchen sinks and the tree-shaking builds', paths: ['playgrounds/'] },
  'browser tests': { about: 'the browser suites of CI and their fixtures', paths: ['tests/'] },
  tools: { about: 'build, check and release scripts', paths: ['tools/'] },
  ci: { about: 'GitHub workflows, templates and settings', paths: ['.github/', 'osv-scanner.toml'] },
  docs: { about: 'documents for people: the changelog, the guides, the decisions', paths: ['docs/', '*.md', 'LICENSE'] },
  repo: {
    about: 'the workspace: dependencies, the Node version of CI, compiler and linter settings',
    paths: ['package.json', 'bun.lock', '.node-version', 'tsconfig.json', 'tsconfig.base.json', 'tsconfig.tests.json', 'biome.json', 'frameworks.json', '.editorconfig', '.gitattributes', '.gitignore'],
  },
};

/**
 * What the build makes that git does not hold, and what each is made from. The tests load these (a fixture links the
 * standalone bundle, a suite serves the site's build), so a test that loads one depends on its sources: a built
 * file is hashed by what it is made from, never by its bytes. `out` are the paths an import or a test may name
 * (folders end in `/`); `from` the files and folders it is built from (with everything they import). `{app}` stands
 * for each folder of `examples/`.
 */
export const ARTIFACTS: Record<string, { out: string[]; from: string[] }> = {
  'standalone bundle': { out: ['packages/elements/dist/prismora.standalone.js'], from: ['packages/elements/src/standalone.ts', 'tools/build-elements.ts'] },
  'theme browser runtime': { out: ['packages/elements/dist/theme/'], from: ['packages/elements/src/theme/browser.ts', 'packages/elements/package.json'] },
  'prismora.css': { out: ['packages/elements/css/dist/'], from: ['packages/elements/css/src/', 'tools/build-css.ts'] },
  'CLI bundle': { out: ['packages/cli/dist/'], from: ['packages/cli/'] },
  'site': {
    out: ['apps/site/build/', 'apps/site/static/_pm/', 'apps/site/static/site-themes/', 'apps/site/static/og/', 'apps/site/static/docs/', 'apps/site/src/lib/generated/', 'apps/site/.fyrqo/'],
    from: ['apps/site/src/', 'apps/site/static/', 'apps/site/scripts/', 'apps/site/fyrqo.config.ts', 'apps/site/package.json', 'apps/site/tsconfig.json'],
  },
  'example {app}': { out: ['examples/{app}/dist/', 'examples/{app}/build/', 'examples/{app}/.output/', 'examples/{app}/.next/', 'examples/{app}/out/'], from: ['examples/{app}/'] },
  'tree-shaking builds': { out: ['playgrounds/treeshake/dist/'], from: ['playgrounds/treeshake/'] },
};

/**
 * Files that import every element, and the generated module that loads each by its tag. A page runs only the
 * elements it shows: a test group that covers one element (a per-element unit) does not follow these files into the
 * other elements. A whole suite does.
 */
export const AGGREGATORS: Record<string, string> = {
  'packages/elements/src/registry.ts': 'imports every element to register them all',
  'packages/elements/src/define.ts': 'registers every element (`@prismora/elements/define`)',
  'packages/elements/src/index.ts': 'exports every element class beside the helpers',
  'packages/elements/src/standalone.ts': 'the standalone bundle: every element',
  'apps/site/src/lib/generated/': 'the site\'s loaders, one dynamic import per tag (scripts/assets.ts writes them from the manifest)',
};

/**
 * Files that name tags as data (every demo, every template, the manifest), not as what they draw. A file outside
 * this list that names a tag (`<pm-drawer>` in the site's header) loads that element on the pages it is part of.
 */
export const NAMES_ARE_DATA: Record<string, string> = {
  'packages/elements/src/catalog-data.ts': 'registration and attribute lookup tables generated from the manifest',
  'packages/elements/src/catalog.ts': 'the demos of every element; a group covers its own demo\'s tags',
  'packages/elements/src/patterns/': 'the templates; component pages do not show them',
  'packages/elements/components.json': 'the manifest',
  'packages/elements/custom-elements.json': 'the analyzer\'s manifest',
  'apps/site/src/lib/api.ts': 'reads the manifest and the catalog for the page of any tag',
  'apps/site/src/lib/gallery.ts': 'the galleries list every element; component pages do not draw them',
  'apps/site/src/lib/seo.ts': 'the code shown on each page\'s preview image',
  'apps/site/src/lib/llms.ts': 'the text of llms.txt',
};

/**
 * The site files a component's page is made from, besides what they import: its routes, the layout, the build
 * scripts and the static files. A per-element unit depends on these and on the elements its page shows, not on the
 * rest of the site (the docs, the templates, the generator).
 */
export const COMPONENT_PAGE: string[] = [
  'apps/site/src/routes/+layout.tsx', 'apps/site/src/routes/components/[tag]/', 'apps/site/src/hooks.ts', 'apps/site/src/site.css',
  'apps/site/src/text-imports.d.ts', 'apps/site/scripts/', 'apps/site/static/', 'apps/site/fyrqo.config.ts', 'apps/site/package.json',
];

/**
 * Suites whose tests are grouped by element, run as one unit per element (and the element's children). `only` is the
 * variable the suite reads to run those groups alone (a comma-separated list of tags). `save` and `from`, where set:
 * the suite also has checks over every group's results, so each group saves its results (`save`: the file) and a last
 * unit runs those checks over the saved files of all groups (`from`: the folder), without a browser.
 * Suites not listed run whole, and the reason is in the report of the change that split these: the others are not
 * grouped by element (one test walks every page), or every group loads the standalone bundle of every element.
 */
export const SPLITS: Record<string, { only: string; save?: string | undefined; from?: string; why: string }> = {
  props: {
    only: 'PROPS_ONLY', save: 'PROPS_SAVE', from: 'PROPS_FROM',
    why: 'one test per element on its own preview page; the lists of exceptions are checked over the saved results of all of them',
  },
  'site-components': { only: 'SITE_COMPONENTS_ONLY', why: 'two tests per element, each on that element\'s own pages' },
};

/** What a step reads, for the steps of the check job that are not a suite. */
export type StepInputs = 'everything' | 'producer' | { code: true; under?: string[] | undefined; also?: string[] | undefined } | { biome: true } | { under: string[] };

/**
 * The inputs of each step of the check job (and of code scanning). `everything`: every file (the unit tests read the
 * docs, the workflows and each other). `producer`: a step that makes what the others test; it runs whenever one of
 * them does, and is never cached on its own. `code`: the source files and their imports (what a type check or a code
 * scanner reads); `also`: other files that the step reads. `biome`: the files biome.json's `files.includes` selects.
 */
export const STEP_INPUTS: Record<string, StepInputs> = {
  install: 'producer',
  build: 'producer',
  'build-apps': 'producer',
  generated: 'everything',
  // The samples of the READMEs are compiled too (tools/check-samples.ts).
  typecheck: { code: true, also: ['README.md', 'packages/*/README.md', 'examples/*/README.md', 'docs/figma.md'] },
  'typecheck-site': { code: true, under: ['apps/site/'] },
  lint: { biome: true },
  'feature-docs': 'everything',
  unit: 'everything',
  pack: { under: ['packages/', 'tools/', 'package.json', 'tsconfig.base.json'] },
  codeql: { code: true },
};

/** The extensions a type check and the code scanner read. */
export const CODE = ['ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs', 'svelte', 'vue', 'astro', 'json', 'html', 'yml', 'yaml'];

/**
 * Inputs from outside the repository, each part of the hash of the units it can change. The values are read when the
 * preflight runs (tools/preflight-cache.ts).
 */
export const EXTERNAL: Record<string, { units: 'all' | 'browser' | 'codeql' | 'feature-docs'; why: string }> = {
  lockfile: { units: 'all', why: 'bun.lock: every installed package, Playwright and the frameworks of the examples included' },
  bun: { units: 'all', why: 'the runtime of every step and test' },
  node: { units: 'all', why: 'the CLI bundle is tested under it, Angular builds with it, CodeQL extracts with it' },
  os: { units: 'all', why: 'the system: its fonts, its libraries' },
  scripts: { units: 'all', why: 'the preflight and the registry themselves: a change in how a unit runs or what it reads runs it again' },
  browser: { units: 'browser', why: 'the engine and its version (Chrome as installed, Firefox and WebKit as Playwright pins them)' },
  fonts: { units: 'browser', why: 'tools/ci-fonts.conf, and the faces fontconfig gives the generic families: layout tests measure text' },
  slow: { units: 'browser', why: '--slow: a pass on all processor threads says nothing about one' },
  base: { units: 'feature-docs', why: 'the commit the branch left main at: the changelog is compared with it' },
  codeql: { units: 'codeql', why: 'the CodeQL CLI and its queries, and the alerts main already has (asked of GitHub): only new ones fail' },
};

/**
 * Units that are never cached, each with why: they run every time. Network and the wall clock are the usual
 * reasons; today no unit needs it (the CLI tests run offline, no browser test reads the date, the build reads no
 * clock), and code scanning's one network input (main's alerts) is part of its hash instead.
 */
export const NEVER_CACHED: Record<string, string> = {};

/**
 * The real apps that use Prismora, for `usedBy` in the registry and `bun tools/registry.ts --usage`: which element
 * each app uses, and how (its tag, its CSS class, an import of it). A `dir` ending in `/*` is one consumer per folder
 * in it (the `*` of the name is the folder's). `repo` is another checkout, a folder beside this repository's: read
 * when it is there and skipped with a note when not, and never written to tools/registry.json (CI has no such
 * checkout, and the registry has to be the same everywhere). `skip`: the files that show elements rather than use
 * them (the site's demo catalog).
 */
export const CONSUMERS: Record<string, { dir: string; repo?: string | undefined; skip?: string[]; why: string }> = {
  site: {
    dir: 'apps/site',
    skip: [
      'apps/site/src/routes/components/', 'apps/site/src/routes/docs/', 'apps/site/src/routes/examples/', 'apps/site/src/routes/generator/',
      'apps/site/src/lib/examples/', 'apps/site/src/lib/generator/', 'apps/site/src/lib/gallery.ts', 'apps/site/src/lib/api.ts',
      'apps/site/src/lib/seo.ts', 'apps/site/src/lib/llms.ts', 'apps/site/src/lib/generated/', 'apps/site/test/', 'apps/site/static/',
    ],
    why: 'the site\'s own pages and chrome; its component pages, docs pages, template gallery and generator are the demo catalog',
  },
  'example *': { dir: 'examples/*', why: 'the reference app of each framework' },
  'template *': { dir: 'packages/elements/src/patterns/*', why: 'the app templates `prismora add` writes into a project' },
  'fyrqo-site': { dir: '', repo: 'fyrqo-site', why: 'www.fyrqo.com, built with Prismora' },
  'create-fyrqo': { dir: 'packages/create-fyrqo/template', repo: 'framework', why: 'the starter of `bun create fyrqo`' },
};
