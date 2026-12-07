import { PATTERN_SOURCES } from '@prismora/elements/patterns/sources';
import type { PageServerLoad } from './$types';

/**
 * The text of the template's data and behaviour files (only templates with working controls have them). Read at build
 * time: each prerendered page carries its own files, and the browser never loads every template's source.
 */
export const load: PageServerLoad = ({ params }) => ({ files: PATTERN_SOURCES[params.id] });
