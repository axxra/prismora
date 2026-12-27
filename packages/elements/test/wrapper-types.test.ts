/**
 * The types of the wrappers against the element classes, as the compiler reads both: every prop, event and model of every
 * component, in each framework that has types of its own. A wrapper is generated from components.json, so what the
 * manifest gets wrong about a type is found here: `values` of the tree select, a list, was text in every wrapper.
 * Angular is not here: its templates use the elements themselves (CUSTOM_ELEMENTS_SCHEMA).
 */
import { expect, setDefaultTimeout, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import manifest from '../components.json';
import { componentName } from '../src/utils/names';
import { MODELS } from './forms/models';

setDefaultTimeout(60_000);
const src = join(import.meta.dir, '../src');
const FRAMEWORKS = ['react', 'vue', 'svelte', 'solid'] as const;

/** Where the class cannot say it: `form` is an attribute the browser reads, and HTML types `popover` as any text. */
const KNOWN = ['Button.form', 'Popover.popover'];

const components = manifest.components.map((c) => ({
  tag: c.tag, name: componentName(c.tag), type: `E.${c.className}${'typeParameters' in c ? '<AnyRow>' : ''}`,
  props: [...c.attributes.map((a) => a.property), ...c.properties.map((p) => p.name)], events: c.events.map((e) => e.name),
  model: MODELS.find((m) => m.tag === c.tag)?.prop,
}));

/** The scripts of the Svelte wrappers as modules, and one module that has every wrapper beside its element. */
const written = new Map(components.map(({ name }) => {
  const [, attributes = '', script = ''] = /<script lang="ts"([^>]*)>([\s\S]*?)<\/script>/.exec(readFileSync(join(src, `svelte/${name}.svelte`), 'utf8')) ?? [];
  // The row type of a table is a type parameter of the script: any row here, as in the element it is compared with.
  const row = /generics="(\w+)/.exec(attributes)?.[1];
  const props = /\}: (\w+|\{[\s\S]*?\n {2}\}) = \$props\(\);/.exec(script)?.[1];
  if (!props) throw new Error(`${name}.svelte does not say the type of its props`);
  return [join(src, `svelte/${name}.script.ts`), `${script}\n${row ? `type ${row} = AnyRow;\n` : ''}export type Given${name} = ${props};`];
}));
const entry = join(src, 'all-wrappers.ts');
written.set(entry, [
  "import type * as React from 'react';", "import type { JSX } from 'solid-js';", "import type {} from './solid';", "import type * as R from './react';", "import type * as V from './vue';",
  "import type * as E from './index';", "import type { EventDetail } from './base';", "import type { AnyRow } from './own';",
  ...components.map(({ name }) => `import type { Given${name} } from './svelte/${name}.script';`),
  ...components.map(({ name, tag, type, events }) => `export declare const ${name}: {
    react: React.ComponentPropsWithRef<typeof R.${name}>; vue: InstanceType<typeof V.${name}>['$props']; svelte: Given${name}; solid: JSX.IntrinsicElements['${tag}'];
    element: ${type}; events: { ${events.map((e) => `'${e}': CustomEvent<EventDetail<${type}, '${e}'>>`).join('; ')} } };`),
].join('\n'));

function compile() {
  const config = ts.getParsedCommandLineOfConfigFile(join(src, '../tsconfig.react.json'), { noEmit: true }, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } });
  if (!config) throw new Error('tsconfig.react.json cannot be read');
  const host = ts.createCompilerHost(config.options);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (file, version) => { const text = written.get(file); return text === undefined ? getSourceFile.call(host, file, version) : ts.createSourceFile(file, text, version, true); };
  host.fileExists = (file) => written.has(file) || fileExists.call(host, file);
  host.readFile = (file) => written.get(file) ?? readFile.call(host, file);
  return ts.createProgram([entry], config.options, host);
}

/** What the wrappers call the handler of an event. */
const camel = (event: string) => `onPm${componentName(event)}`;
const HANDLER = { react: camel, svelte: camel, vue: (event: string) => `onPm${event.slice(2)}`, solid: (event: string) => `on:${event}` };

test('every prop, event and model of a wrapper has the type that its element has', () => {
  const program = compile();
  const checker = program.getTypeChecker();
  const module = program.getSourceFile(entry);
  const all = module && checker.getSymbolAtLocation(module);
  if (!module || !all) throw new Error('the module of all wrappers was not read');
  expect(program.getSemanticDiagnostics(module).map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))).toEqual([]);

  const of = (type: ts.Type, name: string): ts.Type | undefined => {
    const property = checker.getPropertyOfType(type, name);
    return property && checker.getNonNullableType(checker.getTypeOfSymbol(property));
  };
  const parameter = (handler: ts.Type | undefined): ts.Type | undefined => {
    const first = handler?.getCallSignatures()[0]?.getParameters()[0];
    const type = first && checker.getTypeOfSymbol(first);
    // Vue's handlers have a list of parameters (`...args: [event]`).
    return type && checker.getNonNullableType(checker.isTupleType(type) ? checker.getIndexTypeOfType(type, ts.IndexKind.Number) ?? type : type);
  };
  const isAny = (type: ts.Type) => (type.flags & ts.TypeFlags.Any) !== 0;
  const text = (type: ts.Type | undefined) => (type ? checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation) : 'nothing');
  const wrong: string[] = [];
  let compared = 0;
  const same = (what: string, given: ts.Type | undefined, element: ts.Type | undefined) => {
    compared++;
    if (!given || !element || isAny(given) !== isAny(element) || !checker.isTypeAssignableTo(given, element) || !checker.isTypeAssignableTo(element, given)) wrong.push(`${what}: ${text(given)}, the element: ${text(element)}`);
  };

  for (const { name, props, events, model } of components) {
    const symbol = all.exports?.get(ts.escapeLeadingUnderscores(name));
    const row = symbol && checker.getTypeOfSymbol(symbol);
    const [element, fired] = row ? [of(row, 'element'), of(row, 'events')] : [];
    if (!row || !element || !fired) { wrong.push(`${name}: not read`); continue; }
    for (const framework of FRAMEWORKS) {
      const wrapper = of(row, framework);
      if (!wrapper) { wrong.push(`${name} (${framework}): not read`); continue; }
      for (const prop of props) if (!KNOWN.includes(`${name}.${prop}`)) same(`${name}.${prop} (${framework})`, of(wrapper, framework === 'solid' ? `prop:${prop}` : prop), of(element, prop));
      for (const event of events) same(`${name} ${event} (${framework})`, parameter(of(wrapper, HANDLER[framework](event))), of(fired, event));
      if (framework === 'vue' && model) same(`${name} v-model`, parameter(of(wrapper, 'onUpdate:modelValue')), of(element, model));
    }
  }
  expect(wrong).toEqual([]);
  expect(compared).toBeGreaterThan(7000);
});
