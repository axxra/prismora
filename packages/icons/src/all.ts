/** The whole icon set, addressable by name. Ships every icon — prefer named imports from '@prismora/icons'. */
import * as ALL from './icons';
import type { IconData } from './types';

export { iconExportName } from './names';

export const ICONS: Readonly<Record<string, IconData>> = Object.fromEntries(Object.values(ALL).map((d) => [d.name, d]));
export const ICON_NAMES: readonly string[] = Object.keys(ICONS);
export function iconByName(name: string): IconData {
  const d = Object.hasOwn(ICONS, name) ? ICONS[name] : undefined;
  if (!d) throw new Error(`Unknown icon "${name}"`);
  return d;
}
