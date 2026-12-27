/**
 * A value for a style that is written as text (`style="block-size: …"`): one value, whoever gave it. None that ends its
 * declaration, opens a comment or loads something; such a value says nothing.
 */
export function cssValue(value: string): string {
  // `10rem;`, as it is copied out of a sheet.
  const one = String(value).replace(/;\s*$/, '');
  return /[;{}\\]|\/\*|(?:url|src|image|image-set)\(/i.test(one) ? '' : one;
}
