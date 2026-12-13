/**
 * Type tests for theme data (checked by `bun run typecheck`, never run). The parameters (theme/params.ts) type a theme
 * config's groups and a visitor's tuning, and the elements' own attributes type the per-element defaults. Each
 * `@ts-expect-error` is a mistake the types catch; before, these were `Record<string, string>` and took anything.
 */
import { type ThemeConfig, ThemeController, defineTheme } from '../src/theme/index';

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
  ];
}

export function tune(): void {
  void controller.tune({ '--pm-radius': 12, '--pm-density': '0.9', '--pm-shadow-depth': null });
  // @ts-expect-error: not a parameter
  void controller.tune({ '--pm-radus': 12 });
  const saved = controller.state.tune?.['--pm-radius'];
  saved?.endsWith('px');
}
