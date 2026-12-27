/**
 * What a listener in a template says of its event, against the tag it is written on. Lit's templates take any function, so
 * the compiler does not see that `@input=${(e: On<HTMLInputElement>) => …}` stands on a `<select>`: this test does.
 */
import { expect, setDefaultTimeout, test } from 'bun:test';
import { join, relative } from 'node:path';
import ts from 'typescript';

setDefaultTimeout(120_000);
const root = join(import.meta.dir, '..');
const src = join(root, 'packages/elements/src');

/** The tag that is open where `text` ends, in the markup of a template up to there. */
export const openTag = (text: string): string | undefined => /<([\w-]+)(?:[^<>"']|"[^"]*"|'[^']*')*$/.exec(text)?.[1];

test('the tag a listener is on', () => {
  expect(openTag('<ul><li class="a > b" @click=')).toBe('li');
  expect(openTag('<pm-menu><button ?disabled=${0} @click=')).toBe('button');
  expect(openTag('<p>text ')).toBeUndefined();
});

test('a listener in a template has the type of its tag and of its event', () => {
  const config = ts.getParsedCommandLineOfConfigFile(join(root, 'tsconfig.json'), { noEmit: true }, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, '\n')); } });
  if (!config) throw new Error('tsconfig.json cannot be read');
  const program = ts.createProgram(config.fileNames, config.options);
  const checker = program.getTypeChecker();
  /** `HTMLElementTagNameMap['input']`, and the like. */
  const maps = new Map<string, ts.Type>();
  const index = program.getSourceFile(join(src, 'index.ts'));
  if (!index) throw new Error('the elements were not read');
  for (const symbol of checker.getSymbolsInScope(index, ts.SymbolFlags.Interface)) {
    if (/^(HTMLElementTagNameMap|SVGElementTagNameMap|HTMLElementEventMap)$/.test(symbol.name)) maps.set(symbol.name, checker.getDeclaredTypeOfSymbol(symbol));
  }
  const inMap = (map: string, name: string): ts.Type | undefined => {
    const type = maps.get(map);
    const property = type && checker.getPropertyOfType(type, name);
    return property && checker.getTypeOfSymbol(property);
  };
  const wrong: string[] = [];
  let typed = 0;
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.startsWith(src)) continue;
    const visit = (node: ts.Node): void => {
      ts.forEachChild(node, visit);
      if (!ts.isTaggedTemplateExpression(node) || !ts.isTemplateExpression(node.template) || !/^(html|svg)$/.test(node.tag.getText(file))) return;
      let before = node.template.head.text;
      for (const { expression, literal } of node.template.templateSpans) {
        const event = /@([\w-]+)="?$/.exec(before)?.[1];
        if (event) check(node.tag.getText(file), before, event, expression);
        before += `0${literal.text}`;
      }
    };
    const check = (language: string, before: string, event: string, listener: ts.Expression) => {
      const given = checker.getNonNullableType(checker.getTypeAtLocation(listener)).getCallSignatures()[0]?.getParameters()[0];
      if (!given) return;
      const type = checker.getTypeOfSymbol(given);
      const at = `${relative(root, file.fileName)}:${file.getLineAndCharacterOfPosition(listener.getStart(file)).line + 1} @${event}`;
      const kind = inMap('HTMLElementEventMap', event);
      const target = checker.getPropertyOfType(type, 'currentTarget');
      const wanted = target && checker.getTypeOfSymbol(target);
      // `Event` leaves it open (`EventTarget | null`).
      if (!wanted || checker.isTypeAssignableTo(checker.getNullType(), wanted)) {
        if (kind && !checker.isTypeAssignableTo(kind, type)) wrong.push(`${at}: ${checker.typeToString(type)}, the event is ${checker.typeToString(kind)}`);
        return;
      }
      typed++;
      const tag = openTag(before) ?? '';
      const element = inMap('HTMLElementTagNameMap', tag) ?? inMap('SVGElementTagNameMap', tag);
      if (!element || !checker.isTypeAssignableTo(element, wanted)) wrong.push(`${at}: ${checker.typeToString(wanted)}, the tag is <${tag}>${language === 'svg' ? ' (svg)' : ''}`);
      // The event without what `On` adds to it.
      const [own] = type.isIntersection() ? type.types : [];
      if (kind && own && !checker.isTypeAssignableTo(kind, own)) wrong.push(`${at}: ${checker.typeToString(own)}, the event is ${checker.typeToString(kind)}`);
    };
    visit(file);
  }
  expect(wrong).toEqual([]);
  expect(typed).toBeGreaterThan(5);
});
