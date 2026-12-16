/**
 * The style controls: the parameters (params.ts) with the words people read, a label and one sentence each, for the
 * tuning panel, the generator and the docs. The table of numbers is params.ts; this file adds only the prose, and the
 * type system checks that every parameter has it (a parameter added there without a label here is a type error).
 *
 * Each control is one custom property. The system never declares it: the CSS that reads it carries what applies
 * when it is not set. So it can be set anywhere, and the nearest one wins:
 * - in a theme config (`shadow: { depth: 1.5 }`), which writes it on the theme's root;
 * - in CSS or a `style` attribute, on the root or on any element that has `data-surface` (or a component's
 *   `surface`): surfaces and shadows are worked out again there;
 * - by a visitor, saved with their other preferences (`ThemeController.set({ tune })`).
 *
 * No colour engine here: the browser build of the runtime controller imports this file's parameters.
 */
import type { ColorInput } from '../color/index';
import { COLOR_PARAMS, PARAMS, PARAM_GROUPS, type ColorParamId, type Param, type ParamGroup, type ParamId, type ParamOptions, type ParamUnit, cleanTune, controlVar, paramValue } from './params';
import { SURFACES, type Surface as SurfaceName } from './surfaces';

export { cleanTune, controlVar };
export type { Tune, TuneInput, ParamToken, ParamId, ParamGroup } from './params';

/** The groups of parameters, in the order panels and docs show them. */
export const STYLE_GROUPS = PARAM_GROUPS;
export type StyleGroup = ParamGroup;

export interface StyleControl {
  /** Where it is set in a theme config: `shadow.depth`. */
  id: ParamId;
  group: StyleGroup;
  key: string;
  /** The custom property it writes. */
  token: Param['token'];
  label: string;
  /** One sentence for docs and hints. */
  about: string;
  unit: ParamUnit;
  min: number;
  max: number;
  step: number;
  /** What applies when it is not set. */
  default: number;
  /** Surfaces where another value applies when it is not set. */
  defaults?: Partial<Record<SurfaceName, number>> | undefined;
  /** The surfaces it changes. Every surface when left out. */
  surfaces?: readonly SurfaceName[] | undefined;
}

export interface StyleColor {
  id: ColorParamId;
  group: StyleGroup;
  key: string;
  token: `--pm-${string}`;
  label: string;
  about: string;
  /** What applies when it is not set, in words. */
  default: string;
  surfaces?: readonly SurfaceName[] | undefined;
}

/** Label and description of every parameter. */
const WORDS: Record<ParamId, readonly [label: string, about: string]> = {
  'shadow.angle': ['Light direction', 'Where the light comes from: 0 is above (shadows fall straight down), 90 from the right, 315 from the top left. Shadows, glass and gloss highlights follow it.'],
  'shadow.depth': ['Shadow depth', 'How far shadows reach: 1 as designed, 0 no shadows, 2 twice as far.'],
  'shadow.softness': ['Shadow softness', 'How much shadows blur: 1 as designed, 0 a hard edge.'],
  'shadow.strength': ['Shadow strength', 'How dark shadows are: 1 as designed, 0 invisible.'],
  'border.width': ['Border width', 'The line around surfaces, fields and controls, in pixels.'],
  'focus.width': ['Focus ring width', 'The width of the ring around the control that has the keyboard focus, in pixels.'],
  'focus.offset': ['Focus ring gap', 'The space between a control and its focus ring, in pixels. Rows, cells and tabs inside a list or a bar draw the ring inside their box instead.'],
  'glass.blur': ['Blur', 'How much the glass blurs what is behind it.'],
  'glass.opacity': ['Opacity', 'How much of the glass is its own colour: 100 is solid.'],
  'glass.saturation': ['Saturation', 'How vivid the colours behind the glass become: 100 leaves them as they are.'],
  'glass.sheen': ['Sheen', 'The highlight across the glass: 1 as designed, 0 none.'],
  'glass.edge': ['Edge', 'How bright the rim of the glass is: 1 as designed, 0 none.'],
  'glass.backdrop': ['Backdrop', 'How much colour the page behind the glass carries: 1 as designed, 0 a plain page.'],
  'gradient.angle': ['Direction', 'The direction the gradient runs in, like a CSS gradient: 180 runs down, 90 to the right.'],
  'gradient.strength': ['Strength', 'How much colour the gradient carries: 1 as designed, 0 none.'],
  'gradient.sheen': ['Gloss', 'The gloss on buttons and other solid fills: 1 as designed, 0 none.'],
  'neumorphic.highlight': ['Highlight', 'How bright the lit edge is: 1 as designed, 0 none. Shadow strength sets the shaded edge.'],
  'neumorphic.curve': ['Curve', 'The shape of the face: 0 flat, 1 rounded out (convex), -1 hollowed (concave).'],
  'radius.base': ['Corner radius', 'The base corner radius, in pixels. Every step of the radius scale and every role below is a multiple of it.'],
  'radius.surface': ['Surfaces', 'Cards, panels, overlays, code blocks and media frames: this many times the base radius.'],
  'radius.control': ['Controls', 'Buttons, fields, tabs, menu and list items: this many times the base radius. 10 rounds them fully (pills).'],
  'radius.chip': ['Chips', 'Keys, small tags, tooltips and inline code: this many times the base radius.'],
  'space.density': ['Density', 'Padding inside components and the height of controls: 1 as designed, less is tighter.'],
  'space.scale': ['Spacing', 'Every step of the spacing scale (gaps, margins, layout): 1 is a 4 px grid.'],
  'space.control': ['Control height', 'The height of a medium control, in rem; the other sizes are in proportion (xs 0.6, sm 0.8, lg 1.2, xl 1.4).'],
  'typography.base': ['Text size', 'Body text, in rem (1 is the browser\'s text size); every step of the type scale grows from it.'],
  'typography.scale': ['Type scale', 'How much larger each step of the type scale is than the one below.'],
  'typography.headingWeight': ['Heading weight', 'The weight of every heading, title and label heading.'],
  'typography.bodyLeading': ['Body line height', 'The line height of running text; relaxed (prose) is 0.15 more.'],
  'typography.headingLeading': ['Heading line height', 'The line height of headings; snug (titles of cards and sections) is 0.15 more.'],
  'typography.tracking': ['Letter spacing', 'The letter spacing of text, in em; the wide steps (labels, eyebrows) add to it.'],
  'typography.headingTracking': ['Heading letter spacing', 'The letter spacing of headings, in em; display sizes take twice as much.'],
  'typography.code': ['Code size', 'Inline code, relative to the text around it (in prose, tables, cards and headings alike).'],
  'icon.size': ['Icon size', 'The small icon, in rem; medium is 1.25 times it, large 1.5 times, an icon tile 2.5 times.'],
  'icon.stroke': ['Icon stroke', 'The line width of the stroke icons (on their 24-unit grid).'],
  'motion.speed': ['Motion duration', 'Every duration: 1 as designed, 0 changes at once without movement, 2 twice as slow.'],
  'motion.spring': ['Expressiveness', 'How much things move and spring: 0 plain fades and no overshoot, 1 lively (press, open, indicators).'],
};

/** Label, description and default (in words) of every colour parameter. */
const COLOR_WORDS: Record<ColorParamId, readonly [label: string, about: string, def: string]> = {
  'shadow.color': ['Shadow colour', 'The colour shadows are made of. Strength decides how much of it shows.', 'a dark tone of the neutral hue, black in dark mode'],
  'glass.tint': ['Tint', 'The colour of the glass.', 'the surface colour'],
  'gradient.from': ['From', 'The colour the gradient starts with.', 'the soft accent colour'],
  'gradient.to': ['To', 'The colour the gradient ends with.', 'the soft secondary colour'],
  'neumorphic.light': ['Highlight colour', 'The colour of the lit edge.', 'white'],
  'neumorphic.base': ['Base colour', 'The colour of the page and of everything made from it.', 'the canvas colour, a tone darker in light mode and lighter in dark mode'],
};

export const STYLE_CONTROLS: readonly StyleControl[] = PARAMS.map((c) => ({ ...c, label: WORDS[c.id][0], about: WORDS[c.id][1] }));

export const STYLE_COLORS: readonly StyleColor[] = COLOR_PARAMS.map((c) => ({ ...c, label: COLOR_WORDS[c.id][0], about: COLOR_WORDS[c.id][1], default: COLOR_WORDS[c.id][2] }));

/** The colours a theme config sets in one group: `{ color: '#000' }` for `shadow`. */
type ColorOptions<G extends ParamGroup> = { [C in Extract<(typeof COLOR_PARAMS)[number], { group: G }> as C['key']]?: ColorInput | undefined };
type GroupOptions<G extends ParamGroup> = ParamOptions<G> & ColorOptions<G>;

/**
 * Shadows, borders, the focus ring and the make-up of each surface, as a theme config sets them. Every key is
 * optional; each is a parameter of params.ts (its range, unit and default are there, its description in the docs).
 */
export interface StyleOptions {
  /** Shadows of every surface: `angle` where the light comes from (degrees, 0 above), `depth`, `softness`, `strength` (1 as designed), `color`. */
  shadow?: GroupOptions<'shadow'> | undefined;
  /** `width` of the line around surfaces, fields and controls, in pixels. */
  border?: GroupOptions<'border'> | undefined;
  /** The focus ring: `width` and `offset` in pixels. */
  focus?: GroupOptions<'focus'> | undefined;
  /** Glass: `blur` in pixels, `opacity` and `saturation` in percent, `sheen`, `edge` and `backdrop` 1 as designed, `tint`. */
  glass?: GroupOptions<'glass'> | undefined;
  /** Gradient: `angle` in degrees (180 runs down), `strength` and `sheen` 1 as designed, `from` and `to`. */
  gradient?: GroupOptions<'gradient'> | undefined;
  /** Neumorphic: `highlight` 1 as designed, `curve` from -1 (hollowed) to 1 (rounded out), `light` and `base` colours. */
  neumorphic?: GroupOptions<'neumorphic'> | undefined;
}

/** Corners. Each a number: `base` in pixels, the roles as multiples of it. `radius: 12` in a theme config is `{ base: 12 }`. */
export type RadiusOptions = ParamOptions<'radius'>;
/** Space: `density` of components, `scale` of the spacing steps (1 is a 4 px grid), `control` height in rem. */
export type SpaceOptions = ParamOptions<'space'>;
/** Type: `base` text size and `scale` ratio, heading weight, line heights and letter spacing (em), code size. */
export type TypeOptions = ParamOptions<'typography'>;
/** Icons: `size` of the small icon in rem, `stroke` width on the 24-unit grid. */
export type IconOptions = ParamOptions<'icon'>;
/** Motion: `speed` multiplies every duration (0: changes at once), `spring` how much things move and spring (0 to 1). */
export type MotionOptions = ParamOptions<'motion'>;

/** The tunable parameters by group, as `styleDeclarations` reads them (the theme config takes the same, plus older names). */
export interface TuningOptions { radius?: RadiusOptions | undefined; space?: SpaceOptions; typography?: TypeOptions | undefined; icon?: IconOptions; motion?: MotionOptions | undefined }

const SURFACE_NAMES: readonly string[] = SURFACES;
const isSurface = (s: string | undefined): s is SurfaceName => s !== undefined && SURFACE_NAMES.includes(s);

/** What a control is when it is not set, on a surface. */
export const controlDefault = (c: StyleControl, surface?: string): number => (isSurface(surface) ? c.defaults?.[surface] : undefined) ?? c.default;

/** The controls and colours that change a surface. */
export const controlsFor = <T extends { surfaces?: readonly SurfaceName[] | undefined }>(list: readonly T[], surface: string): T[] =>
  list.filter((c) => !c.surfaces || (isSurface(surface) && c.surfaces.includes(surface)));

/** A number as the control's CSS value, kept inside its range; `undefined` when it is not a number. */
export const controlValue = (c: StyleControl, value: unknown): string | undefined => paramValue(c, value);
