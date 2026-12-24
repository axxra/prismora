import { SHEET_CLASSES } from './sheet-classes';

/** The names of the component sheets that style these classes, in the order of the cascade. The foundation's classes need none. */
export function classSheets(classes: Iterable<string>): string[] {
  const used = new Set(classes);
  return Object.entries(SHEET_CLASSES).filter(([, names]) => names.split(' ').some((name) => used.has(`pm-${name}`))).map(([sheet]) => sheet);
}

/** How an app imports a component sheet. */
export const sheetPath = (sheet: string) => `@prismora/elements/css/components/${sheet}.css`;
