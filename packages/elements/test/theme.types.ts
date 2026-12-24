/**
 * Type tests for theme data (checked by `bun run typecheck`, never run). The parameters (theme/params.ts) type a theme
 * config's groups and a visitor's tuning, and the elements' own attributes type the per-element defaults. Each
 * `@ts-expect-error` is a mistake the types catch; before, these were `Record<string, string>` and took anything.
 */
import { type ThemeConfig, ThemeController, defineTheme, pmStyle } from '../src/theme/index';

declare const controller: ThemeController;

export function config(): ThemeConfig[] {
  return [
    defineTheme({ seed: '#7c5cff', radius: { base: 12, control: 1.5 }, space: { density: 0.9 }, focus: { width: 3 }, components: { button: { variant: 'soft', size: 'sm' }, card: { surface: 'glass' } } }),
    // @ts-expect-error: not a parameter of the radius group
    defineTheme({ seed: '#7c5cff', radius: { corner: 12 } }),
    // @ts-expect-error: a button does not take this variant
    defineTheme({ seed: '#7c5cff', components: { button: { variant: 'fancy' } } }),
    // @ts-expect-error: a button does not read this prop from the theme
    defineTheme({ seed: '#7c5cff', components: { button: { label: 'Go' } } }),
    // @ts-expect-error: no element takes theme defaults by this name
    defineTheme({ seed: '#7c5cff', components: { buton: { variant: 'soft' } } }),
    // A named theme takes what the page takes.
    defineTheme({ seed: '#7c5cff', themes: { night: { radius: 12, density: 0.9, motion: 0.5, currentMark: 'soft', typography: { font: 'inter' }, components: { button: { variant: 'soft' } } } } }),
    // @ts-expect-error: not an option of the theme
    defineTheme({ seed: '#7c5cff', sufrace: 'glass' }),
    // @ts-expect-error: not an option of a named theme
    defineTheme({ seed: '#7c5cff', themes: { night: { sufrace: 'glass' } } }),
    // @ts-expect-error: no font pairing has this name
    defineTheme({ seed: '#7c5cff', typography: { font: 'Inter' } }),
    // @ts-expect-error: no step of a colour scale has this name
    defineTheme({ seed: '#7c5cff', pins: { 'acent-9': '#7c5cff' } }),
  ];
}

export function tune(): void {
  void controller.tune({ '--pm-radius': 12, '--pm-density': '0.9', '--pm-shadow-depth': null });
  // @ts-expect-error: not a parameter
  void controller.tune({ '--pm-radus': 12 });
  const saved = controller.state.tune?.['--pm-radius'];
  saved?.endsWith('px');
}

/** Settings in a `style`: each takes the kind of value it is (theme/inputs.ts, theme/params.ts). */
export function styles(): string[] {
  return [
    pmStyle({ '--pm-dialog-width': '40rem', '--pm-listbox-max': 'min(60vh, 24rem)', '--pm-density': 0.9, '--pm-light-angle': '315deg' }),
    pmStyle({ '--pm-carousel-per-view': 3, '--pm-marquee-duration': '45s', '--pm-qr-fg': 'oklch(0.3 0.1 280)', '--pm-chevron': 'url("arrow.svg")' }),
    pmStyle({ '--pm-breadcrumb-separator': '"›"', '--pm-ratio': '4 / 3', '--pm-dialog-width': 'var(--my-width)', '--pm-gap': 'inherit' }),
    // @ts-expect-error: a typo is not a length
    pmStyle({ '--pm-dialog-width': '40rme' }),
    // @ts-expect-error: a length where a duration goes
    pmStyle({ '--pm-marquee-duration': '45px' }),
    // @ts-expect-error: not a setting of any element
    pmStyle({ '--pm-dialog-widht': '40rem' }),
    // @ts-expect-error: the separator is a string, written quoted
    pmStyle({ '--pm-breadcrumb-separator': '›' }),
    // @ts-expect-error: the density is a number, not a length
    pmStyle({ '--pm-density': '0.9rem' }),
  ];
}
