/** Words that cannot be an export name; those icons are exported with an `Icon` suffix (`importIcon`, `packageIcon`). */
const RESERVED = new Set(['import', 'package', 'export', 'delete', 'new', 'switch', 'case', 'default', 'function', 'class', 'void', 'with', 'public', 'private', 'protected', 'static', 'interface', 'enum', 'return', 'try', 'in', 'do', 'if', 'for', 'let', 'yield', 'await', 'var', 'const', 'this', 'super', 'null', 'true', 'false', 'typeof', 'while', 'break', 'continue', 'throw', 'catch', 'finally', 'else', 'extends', 'implements', 'instanceof', 'debugger', 'arguments', 'eval']);

/** The export an icon name is imported by: `chevron-down` → `chevronDown`, `grid-2x2` → `grid2x2`, `import` → `importIcon`. */
export function iconExportName(name: string): string {
  const camel = name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  return RESERVED.has(camel) ? `${camel}Icon` : camel;
}
