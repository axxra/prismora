// svelte-package (tools/pack.ts) reads this. The published components are plain JavaScript (the types ship beside them
// as .svelte.d.ts), so every Svelte 5 compiler reads them: Svelte before 5.14 could not parse all TypeScript syntax.
// `verbatimModuleSyntax` keeps every import that is not `import type`, including the ones only the markup uses.
import ts from 'typescript';

export default {
  preprocess: {
    script: ({ content, attributes: { lang, ...attributes } }) => lang === 'ts'
      ? { code: ts.transpileModule(content, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, verbatimModuleSyntax: true } }).outputText, attributes }
      : undefined,
  },
};
