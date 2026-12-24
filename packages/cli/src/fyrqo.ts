import { parse } from '@babel/parser';
import type { ObjectExpression, ObjectProperty, Program } from '@babel/types';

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

function configuration(program: Program) {
  const exp = program.body.find((node) => node.type === 'ExportDefaultDeclaration');
  const decl = exp?.declaration;
  const config = decl?.type === 'CallExpression' && decl.callee.type === 'Identifier' && decl.callee.name === 'defineConfig'
    ? decl.arguments[0] : decl;
  return config?.type === 'ObjectExpression' ? config : undefined;
}

/** Only literal element loaders can establish ownership without executing a project's config. */
export function fyrqoElements(source: string) {
  const entries = new Map<string, { module?: string; line: number }>();
  try {
    const config = configuration(parse(source, { sourceType: 'module', plugins: ['typescript'], createImportExpressions: false }).program);
    const elements = config && field(config, 'elements');
    if (elements?.type !== 'ObjectExpression') return entries;
    for (const item of elements.properties) {
      if (item.type !== 'ObjectProperty' || item.computed || item.key.type !== 'StringLiteral') continue;
      const tag = item.key.value;
      const value = field(elements, tag);
      const load = value?.type === 'ObjectExpression' ? field(value, 'load') : value;
      const arg = load?.type === 'ArrowFunctionExpression' && load.body.type === 'CallExpression'
        && load.body.callee.type === 'Import' ? load.body.arguments[0] : load;
      const line = item.loc?.start.line ?? 1;
      entries.set(tag, arg?.type === 'StringLiteral' ? { module: arg.value, line } : { line });
    }
  } catch { /* Never evaluate a dynamic or invalid config. */ }
  return entries;
}

/** Only the stock strict preset needs Lit added. Never replace an application's own CSP. */
function strictPreset(program: Program, config: ObjectExpression) {
  const imported = program.body.some((node) => node.type === 'ImportDeclaration' &&
    node.source.value === 'fyrqo/plugins' && node.specifiers.some((spec) =>
      spec.type === 'ImportSpecifier' && spec.local.name === 'securityHeaders' &&
      spec.imported.type === 'Identifier' && spec.imported.name === 'securityHeaders'));
  const plugins = field(config, 'plugins');
  if (!imported || plugins?.type !== 'ArrayExpression') return;
  for (const call of plugins.elements) {
    if (call?.type !== 'CallExpression' || call.callee.type !== 'Identifier' || call.callee.name !== 'securityHeaders') continue;
    const options = call.arguments[0];
    if (options?.type !== 'ObjectExpression' || options.properties.length !== 1) return;
    const preset = field(options, 'preset');
    if (preset?.type === 'StringLiteral' && preset.value === 'strict') return preset.end;
  }
}

/** Read the exported config without loading the application's code. Leave computed layouts to the owner. */
export function fyrqoSetup(source: string, script: string): { layout?: string; appCss?: string; next?: string } {
  try {
    const { program } = parse(source, { sourceType: 'module', plugins: ['typescript'] });
    const config = configuration(program);
    if (config?.start == null) return {};
    const path = (key: string, fallback: string) => {
      const node = field(config, key);
      if (node === undefined) return fallback;
      if (node?.type !== 'StringLiteral') return;
      const parts = node.value.split('/');
      if (parts.every((part) => /^[\w-]+$/.test(part))) return node.value;
    };
    const src = path('srcDir', 'src');
    const routes = path('routesDir', 'routes');
    const plan: { layout?: string; appCss?: string; next?: string } = {};
    if (src) plan.appCss = src + '/app.css';
    if (src && routes) plan.layout = src + '/' + routes + '/+layout.tsx';
    const app = field(config, 'app');
    const preset = strictPreset(program, config);
    const policy = ", csp: { 'trusted-types': ['fyrqo', 'lit-html', 'prismora'] }";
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
    if (plan.next && preset != null) {
      // The head edit may precede the plugins array. Account for its length before adding the policy.
      const at = app?.start != null && app.start > preset ? preset : preset + plan.next.length - source.length;
      plan.next = plan.next.slice(0, at) + policy + plan.next.slice(at);
    }
    return plan;
  } catch {
    return {};
  }
}

/** The limit for an app's styles (KB, brotli). The foundation, a font and a theme are 22 of them, and a page has some of its own. */
export const STYLES_LIMIT = 'css: 28';

/** The config with that limit, where the app has none: a build stops at 20 by itself. A limit that is there stays. */
export function fyrqoLimit(source: string): string | undefined {
  try {
    const config = configuration(parse(source, { sourceType: 'module', plugins: ['typescript'] }).program);
    if (config?.start == null) return;
    const budgets = field(config, 'budgets');
    const insert = (at: number, text: string) => source.slice(0, at) + text + source.slice(at);
    if (budgets === undefined) return insert(config.start + 1, `\n  // The styles of Prismora are 22 KB of it (brotli). Without a limit here a build stops at 20.\n  budgets: { ${STYLES_LIMIT} },`);
    if (budgets?.type === 'ObjectExpression' && budgets.start != null && field(budgets, 'css') === undefined) return insert(budgets.start + 1, ` ${STYLES_LIMIT},`);
  } catch { /* Not a config that can be read: its limits are the owner's. */ }
}
