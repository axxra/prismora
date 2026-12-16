/**
 * One spelling rule for each kind of name: attributes and events are kebab-case (`icon-start`, `pm-change`),
 * properties camelCase (`iconStart`), components PascalCase (`ButtonGroup`) and wrapper event props `onPmChange`.
 * The elements, their wrappers, the catalogue, the CLI and the MCP server all spell names with these.
 */

/** `icon-start` → `iconStart`. */
export const camelCase = (name: string): string => name.replace(/-(\w)/g, (_, c: string) => c.toUpperCase());

/** `iconStart` → `icon-start`, `ButtonGroup` → `button-group`. */
export const kebabCase = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** `button-group` → `ButtonGroup`. */
export const pascalCase = (name: string): string => {
  const camel = camelCase(name);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
};

/** A tag's component name in the framework wrappers: `pm-button-group` → `ButtonGroup`. */
export const componentName = (tag: string): string => pascalCase(tag.replace(/^pm-/, ''));

/** An event's prop in the React and Svelte wrappers: `pm-change` → `onPmChange`. */
export const eventProp = (event: string): string => `on${pascalCase(event)}`;
