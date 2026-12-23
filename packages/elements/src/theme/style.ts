/**
 * Typed settings for a `style`: every theme-wide parameter (params.ts) and every setting of an element or a layout
 * (inputs.ts), each with the kind of value it takes. `pmStyle({ '--pm-dialog-width': '40rem' })` compiles;
 * `'40rme'`, a colour for a length or a name that is not a setting does not.
 */
import type { InputEntry, InputSyntax } from './inputs';
import type { ColorParam, Param, ParamUnit } from './params';
import { tuneFromStyle } from '../tuned';

/** A value worked out by the browser: another property, arithmetic, or the environment. */
type Computed = `${'var' | 'calc' | 'min' | 'max' | 'clamp' | 'env' | 'attr'}(${string})`;
/** What every property accepts. */
type Wide = 'inherit' | 'initial' | 'unset' | 'revert' | 'revert-layer';
type LengthUnit =
  | 'px' | 'rem' | 'em' | 'ch' | 'ex' | 'cap' | 'ic' | 'lh' | 'rlh' | 'vw' | 'vh' | 'vi' | 'vb' | 'vmin' | 'vmax'
  | 'svw' | 'svh' | 'lvw' | 'lvh' | 'dvw' | 'dvh' | 'cqw' | 'cqh' | 'cqi' | 'cqb' | 'cqmin' | 'cqmax'
  | 'cm' | 'mm' | 'Q' | 'in' | 'pt' | 'pc';

export type CssLength = `${number}${LengthUnit}` | '0' | 0 | Computed | Wide;
export type CssPercentage = `${number}%` | Computed | Wide;
export type CssLengthPercentage = CssLength | CssPercentage;
export type CssNumber = number | `${number}` | Computed | Wide;
export type CssTime = `${number}${'s' | 'ms'}` | Computed | Wide;
export type CssAngle = `${number}${'deg' | 'turn' | 'rad' | 'grad'}` | 0 | '0' | Computed | Wide;
/** A colour: any CSS colour is a string here (named, hex, oklch(), color-mix(), light-dark()…). */
export type CssColor = string;
export type CssImage =
  | `url(${string})` | `${'' | 'repeating-'}${'linear' | 'radial' | 'conic'}-gradient(${string})` | `image-set(${string})`
  | 'none' | Computed | Wide;
export type CssString = `"${string}"` | `'${string}'` | Computed | Wide;

/** The kind of value a setting of this syntax takes. */
export type ValueOf<S extends InputSyntax> =
  S extends '<length>' ? CssLength
  : S extends '<length-percentage>' ? CssLengthPercentage
  : S extends '<percentage>' ? CssPercentage
  : S extends '<number>' | '<integer>' ? CssNumber
  : S extends '<time>' ? CssTime
  : S extends '<color>' ? CssColor
  : S extends '<image>' ? CssImage
  : S extends '<string>' ? CssString
  : string;

/** The kind of value a parameter of this unit takes. */
type ParamValue<U extends ParamUnit> =
  U extends '' ? CssNumber : U extends 'deg' ? CssAngle : U extends '%' ? CssPercentage : CssLength;

/** Every setting an app may write in a `style`, each with the kind of value it takes. One that is `undefined` is not set. */
export type PmStyle =
  & { [I in InputEntry as I['token']]?: ValueOf<I['syntax']> | undefined }
  & { [P in Param as P['token']]?: ParamValue<P['unit']> | undefined }
  & { [C in ColorParam as C['token']]?: CssColor | undefined };

/**
 * The settings as a `style` attribute's text, in the order given: `--pm-dialog-width: 40rem; --pm-density: 0.9`.
 * A value that could end the declaration or the attribute (`;`, braces, angle brackets) is left out: a colour is any
 * string to the type system, and one may come from a visitor.
 *
 * With an `element` the settings are written on it (one that is `undefined` is taken off), and `data-tune` with
 * them where a parameter is set, so that everything below follows it. In a template a section needs that attribute
 * beside the text: `<section data-tune style={pmStyle({ '--pm-radius': '16px' })}>`. An element of Prismora sets it by itself.
 */
export function pmStyle(values: PmStyle, element?: Element & ElementCSSInlineStyle): string {
  const all = Object.entries(values);
  const given = all.filter((entry): entry is [string, string | number] => entry[1] !== undefined && !/[;{}<>]/.test(String(entry[1])));
  if (element) {
    for (const [token] of all) element.style.removeProperty(token);
    for (const [token, value] of given) element.style.setProperty(token, String(value));
    tuneFromStyle(element);
  }
  return given.map(([token, value]) => `${token}: ${value}`).join('; ');
}

/** Values a browser can hold as a registered property's initial value: no unit that depends on the page (rem, em). */
const INDEPENDENT = /^(?:-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|s|ms|deg|%)?|#[0-9a-f]{3,8}|transparent|"[^"]*")$/i;

/**
 * `@property` rules for every setting a browser can type: one default it can hold as an initial value. With them a
 * value of the wrong kind (`--pm-marquee-duration: 45px`) gives the default instead of breaking the part, and the
 * setting can be animated. Opt-in (css/dist/properties.css): a setting registered this way always has a value, so it
 * is left out when its default differs by context or depends on the page's font size.
 */
export function typedProperties(
  params: readonly { token: string; unit: ParamUnit; default: number; defaults?: unknown; byPlace?: true }[],
  inputs: readonly InputEntry[],
): string {
  const rule = (token: string, syntax: string, initial: string) => `@property ${token} { syntax: "${syntax}"; inherits: true; initial-value: ${initial}; }`;
  const fromParams = params
    .filter((p) => !p.defaults && !p.byPlace && p.unit !== 'rem' && p.unit !== 'em')
    .map((p) => rule(p.token, p.unit === '' ? '<number>' : p.unit === 'deg' ? '<angle>' : p.unit === '%' ? '<percentage>' : '<length>', `${p.default}${p.unit}`));
  const fromInputs = inputs
    // Not `<string>`: Bun's CSS parser rejects it in a registration yet, and an app's bundler must take the sheet.
    .filter((i) => typeof i.default === 'string' && i.syntax !== '*' && i.syntax !== '<string>' && !('inherits' in i) && INDEPENDENT.test(i.default))
    .map((i) => rule(i.token, i.syntax, i.syntax === '<length>' && i.default === '0' ? '0px' : String(i.default)));
  return [...fromParams, ...fromInputs].join('\n');
}
