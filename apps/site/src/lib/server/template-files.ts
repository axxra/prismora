/** The files a template's page imports, as its own page shows them beside the code. */
import { PATTERN_SOURCES } from '@prismora/elements/patterns/sources'

/**
 * Each file where it goes in an app: the template's data and behaviour, and for an application page the app shell's
 * two files, which its behaviour starts.
 */
export function supportFiles(id: string): { name: string; code: string }[] {
  const own = PATTERN_SOURCES[id]
  const shell = own?.behavior?.ts.includes("'../app-shell/behavior'") ? PATTERN_SOURCES['app-shell'] : undefined
  return Object.entries({ [id]: own, 'app-shell': shell }).flatMap(([folder, files]) =>
    (['data', 'behavior'] as const).flatMap((kind) => (files?.[kind] ? [{ name: `prismora/${folder}/${kind}.ts`, code: files[kind].ts }] : [])))
}
