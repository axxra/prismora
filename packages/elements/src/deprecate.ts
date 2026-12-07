const warned = new Set<string>();

/**
 * Warn once that an API is deprecated: what it is, the version that deprecated it, and what to use instead.
 * Deprecated APIs keep working until the next major version (see https://www.prismora.design/docs/versioning).
 * @example deprecated('define()', '0.2.0', "import '@prismora/elements/define'");
 */
export function deprecated(what: string, since: string, use: string): void {
  if (warned.has(what)) return;
  warned.add(what);
  console.warn(`Prismora: ${what} is deprecated since ${since}. Use ${use} instead.`);
}
