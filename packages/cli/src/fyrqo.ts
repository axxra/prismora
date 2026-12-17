import { parse } from '@babel/parser';
import type { ObjectExpression, ObjectProperty } from '@babel/types';

/** Only edit literal objects with unambiguous keys. A spread may already supply the option. */
function field(object: ObjectExpression, name: string) {
  let found: ObjectProperty['value'] | undefined;
  for (const prop of object.properties) {
    if (prop.type !== 'ObjectProperty' || prop.computed) return null;
    const key = prop.key.type === 'Identifier' ? prop.key.name : prop.key.type === 'StringLiteral' ? prop.key.value : undefined;
    if (key !== name) continue;
    if (found || prop.shorthand) return null;
    found = prop.value;
  }
  return found;
}

/** Read the exported config without loading the application's code. Leave computed layouts to the owner. */
export function fyrqoSetup(source: string, script: string): { layout?: string; next?: string } {
  try {
    const { program } = parse(source, { sourceType: 'module', plugins: ['typescript'] });
    const exp = program.body.find((node) => node.type === 'ExportDefaultDeclaration');
    if (!exp) return {};
    const decl = exp.declaration;
    const config = decl.type === 'CallExpression' && decl.callee.type === 'Identifier' && decl.callee.name === 'defineConfig'
      ? decl.arguments[0] : decl;
    if (config?.type !== 'ObjectExpression' || config.start == null) return {};
    const path = (key: string, fallback: string) => {
      const node = field(config, key);
      if (node === undefined) return fallback;
      if (node?.type !== 'StringLiteral') return;
      const parts = node.value.split('/');
      if (parts.every((part) => /^[\w-]+$/.test(part))) return node.value;
    };
    const src = path('srcDir', 'src');
    const routes = path('routesDir', 'routes');
    const plan: { layout?: string; next?: string } = {};
    if (src && routes) plan.layout = src + '/' + routes + '/+layout.tsx';
    const app = field(config, 'app');
    const insert = (at: number, text: string) => source.slice(0, at) + text + source.slice(at);
    if (app === undefined) {
      plan.next = insert(config.start + 1, `\n  app: { head: \`${script}\` },`);
    } else if (app?.type === 'ObjectExpression' && app.start != null) {
      const head = field(app, 'head');
      if (head === undefined) plan.next = insert(app.start + 1, `\n    head: \`${script}\`,`);
      else if (head?.type === 'StringLiteral' && head.start != null && head.end != null) {
        const content = head.value.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
        plan.next = source.slice(0, head.start) + '`' + script + content + '`' + source.slice(head.end);
      }
    }
    return plan;
  } catch {
    return {};
  }
}
