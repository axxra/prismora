import { keysOf } from '../tables';
/**
 * How every navigation element marks where you are (the page, the section being read, the chosen tab): one choice
 * of the theme, drawn by each element in its own geometry. A vertical list (a side nav, an "On this page" list,
 * vertical tabs, a menu of places) and a horizontal row (tabs, a top or bottom bar) read the same tokens:
 *
 * - `track`: a line runs along the list (beside a column, under a row) and a heavier bar on it marks the current item;
 * - `bar`: only the bar, beside or under the current item;
 * - `soft`: a soft fill of the tone behind the current item;
 * - `pill`: the current item raised as a pill, as a chosen segment is;
 * - `pressed`: the soft fill, and the current item pressed in as a key that is on (the surface's `--pm-sf-line-press`:
 *   sunk in on neumorphic, the fill alone where a surface draws no press).
 *
 * The tokens are switches (0 or 1) and the widths worked out from them; colours are the element's tone, mixed where
 * the element is (a tone set on a nav colours its mark). `press` is a switch an element reads in its own place, as
 * `var(--pm-current-press) var(--pm-sf-line-press)` with the edge as the fallback: the surface's press is the one where
 * the element is, and a theme without the switch draws as before.
 */
export const CURRENT_MARKS = {
  track: { bar: 1, track: 1, fill: 0, raise: 0, press: 0 },
  bar: { bar: 1, track: 0, fill: 0, raise: 0, press: 0 },
  soft: { bar: 0, track: 0, fill: 1, raise: 0, press: 0 },
  pill: { bar: 0, track: 0, fill: 0, raise: 1, press: 0 },
  pressed: { bar: 0, track: 0, fill: 1, raise: 0, press: 1 },
} as const;

/** A way of marking the current item: `track`, `bar`, `soft`, `pill` or `pressed`. */
export type CurrentMark = keyof typeof CURRENT_MARKS;
/** Every way, in the order a picker shows them. */
export const CURRENT_MARK_NAMES = keysOf(CURRENT_MARKS);
/** The way a theme marks the current item when it does not choose. */
export const DEFAULT_CURRENT_MARK: CurrentMark = 'track';

/**
 * The colours of the current item's mark, from the tone where they are declared (the root, a scope with a tone or a
 * way of marking of its own): its text, its fill (a soft tone, or the raised pill's) and its bar.
 */
export function currentColorDeclarations(): string[] {
  return [
    '--pm-current-fg: var(--pm-tone-text);',
    '--pm-current-mark: var(--pm-tone-mark, var(--pm-tone-solid));',
    '--pm-current-bg: color-mix(in oklab, color-mix(in oklab, var(--pm-sf-raise-bg) calc(var(--pm-current-raise) * 100%), var(--pm-tone-soft)) calc((var(--pm-current-fill) + var(--pm-current-raise)) * 100%), transparent);',
  ];
}

/** The switches of one way of marking. */
export function currentSwitchDeclarations(mark: CurrentMark = DEFAULT_CURRENT_MARK): string[] {
  const m = CURRENT_MARKS[mark];
  return [
    `--pm-current-bar: ${m.bar};`, `--pm-current-track: ${m.track};`, `--pm-current-fill: ${m.fill};`, `--pm-current-raise: ${m.raise};`,
    // On: empty, so what follows it is used. Off: the guaranteed-invalid value, so the element's fallback is.
    `--pm-current-press:${m.press ? ' ' : ' initial'};`,
  ];
}

/**
 * The widths of the bar, the track and the pill's edge, worked out from the switches and the border width. A var()
 * resolves where it is declared: they are declared wherever one of the two may be set.
 */
export function currentWidthDeclarations(): string[] {
  return [
    '--pm-current-mark-width: calc(var(--pm-current-bar) * var(--pm-border-width-strong));',
    '--pm-current-track-width: calc(var(--pm-current-track) * var(--pm-border-width, 1px));',
    '--pm-current-edge-width: calc(var(--pm-current-raise) * var(--pm-border-width, 1px));',
  ];
}

/** The widths and the colours: what a scope that changes the mark declares once more. */
export function currentDerivedDeclarations(): string[] {
  return [...currentWidthDeclarations(), ...currentColorDeclarations()];
}

/** The declarations of one way of marking: its switches and what is worked out from them. */
export function currentMarkDeclarations(mark: CurrentMark = DEFAULT_CURRENT_MARK): string[] {
  return [...currentSwitchDeclarations(mark), ...currentDerivedDeclarations()];
}
