/**
 * The built-in theme's mark colours (what a slider, a progress bar or a status dot is filled with), worked out from its
 * solid colours in place of written ones. A theme file of an older release, and an app that sets
 * `--pm-color-accent-solid` in its own CSS, do not name the marks: they would get this theme's. A generated theme names
 * its own, which win over this rule whatever the order of the sheets.
 */
import { ROLES, type Oklch, contrastRatio } from '@prismora/elements/color';
import { type ResolvedTheme } from '@prismora/elements/theme';

// Not those of the rule for more contrast, which follow the theme that is in force.
const MARKS = /\s*--pm-color-\w+-mark: (?!var\()[^;]+;/g;
const ROOT = /^( *):root \{/m;

/** `share` percent of a colour mixed with white (1) or black (0), as `color-mix(in oklab, …)` does it. */
const mixed = (color: Oklch, share: number, to: 0 | 1): Oklch => {
  const part = share / 100;
  return { l: color.l * part + to * (1 - part), c: color.c * part, h: color.h };
};

/** The mark of a role in one mode: the solid colour, with as much white or black as its contrast with the track needs. */
function mark(theme: ResolvedTheme, mode: 'light' | 'dark', role: string): string {
  const { semantic, scales } = theme[mode];
  const solid = semantic[`${role}-solid`];
  const own = semantic[`${role}-mark`];
  const track = scales.neutral[4];
  if (!solid || !own || !track) throw new Error(`The built-in theme has no ${role} colours.`);
  const name = `var(--pm-color-${role}-solid)`;
  // Less what is lost as a colour is fitted into the screen's range.
  const needed = contrastRatio(own, track) - 0.02;
  const to = mode === 'dark' ? 1 : 0;
  let share = 100;
  while (share && contrastRatio(mixed(solid, share, to), track) < needed) share--;
  return share === 100 ? name : `color-mix(in oklab, ${name} ${share}%, ${to ? 'white' : 'black'})`;
}

/** The theme's CSS with its marks following its solid colours. */
export function followingMarks(css: string, theme: ResolvedTheme): string {
  if (css.match(MARKS)?.length !== ROLES.length || !ROOT.test(css)) throw new Error('The built-in theme does not name its mark colours where tools/css-marks.ts looks for them.');
  const marks = ROLES.map((role) => {
    const [light, dark] = [mark(theme, 'light', role), mark(theme, 'dark', role)];
    return `--pm-color-${role}-mark: ${light === dark ? light : `light-dark(${light}, ${dark})`};`;
  });
  // Every theme's section works them out from its own colours.
  return css.replace(MARKS, '').replace(ROOT, (rule, space: string) => `${space}:where(:root, [data-theme]) { ${marks.join(' ')} }\n${rule}`);
}
