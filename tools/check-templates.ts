/**
 * Type-checks what `prismora add <template> --write` gives an app, for every template that has data and behaviour:
 * the React and Solid pages with their data.ts and behavior.ts, compiled strictly against the published entry points.
 * It catches sample data whose types do not fit the components' props, and support files that import repo paths.
 *
 *   bun tools/check-templates.ts
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { scaffoldPage, scaffoldShell } from '../packages/mcp/src/tools';
import { PATTERNS } from '../packages/elements/src/patterns';

const root = join(import.meta.dir, '..');
// Inside @prismora/elements, so imports (its subpaths, and the framework it has as a peer) resolve the way they do in an
// app that installed it.
const dirOf = (fw: string) => join(root, 'packages/elements/.template-check', fw);

const write = (fw: string, file: string, code: string) => {
  mkdirSync(dirname(join(dirOf(fw), file)), { recursive: true });
  writeFileSync(join(dirOf(fw), file), code);
};

const ids = PATTERNS.filter((p) => p.source).map((p) => p.id);
for (const fw of ['react', 'solid'] as const) {
  rmSync(dirOf(fw), { recursive: true, force: true });
  for (const id of ids) {
    const p = scaffoldPage(id, fw, { from: `./prismora/${id}` });
    write(fw, `${id}.tsx`, p.code);
    for (const f of p.files) write(fw, f.path, f.code);
  }
  // The app shell layout, and a page that puts something inside it.
  write(fw, 'AppShell.tsx', scaffoldShell(fw).code);
  write(fw, 'UsesShell.tsx', `import AppShell from './AppShell';\n\nexport default function UsesShell() {\n  return <AppShell><h1>Home</h1></AppShell>;\n}\n`);
  write(fw, 'tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', lib: ['ES2023', 'DOM', 'DOM.Iterable'], strict: true, noEmit: true, skipLibCheck: true,
      noUncheckedIndexedAccess: true, 
      // What a new Angular project turns on, on top of `strict`: the files a project receives must pass these too.
      noPropertyAccessFromIndexSignature: true, noImplicitReturns: true, noImplicitOverride: true, noFallthroughCasesInSwitch: true,
      verbatimModuleSyntax: true, allowImportingTsExtensions: true, types: [],
      jsx: fw === 'react' ? 'react-jsx' : 'preserve', ...(fw === 'solid' ? { jsxImportSource: 'solid-js' } : {}),
    },
    include: ['**/*.ts', '**/*.tsx'],
  }, null, 2));
}

let failed = false;
for (const fw of ['react', 'solid']) {
  const r = Bun.spawnSync(['bunx', 'tsc', '-p', dirOf(fw)], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  // The extra strict rules are checked for the files a project receives (they are compiled with the
  // project's own settings), not for the library sources this check happens to read through the workspace.
  const out = `${r.stdout.toString()}${r.stderr.toString()}`.trim().split('\n').filter((line) => !(/TS(4111|7030|4114|7029)\b/.test(line) && !line.includes('.template-check/'))).join('\n').trim();
  if (out) { failed = true; console.error(`templates (${fw}):\n${out}`); }
  else rmSync(dirOf(fw), { recursive: true, force: true });
}
if (failed) process.exit(1);
console.log(`templates: ${ids.length} with data and behaviour type-check as React and Solid pages (${ids.join(', ')})`);
