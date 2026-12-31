/**
 * Surface styles. A surface is one set of inherited tokens (`--pm-sf-*`), the same names on every surface. Components
 * paint with these and never with a fixed background colour or shadow, so every component follows every surface,
 * and a surface can be set on the root, on any ancestor (nearest wins) or on a single component.
 *
 * The tokens are named for what is being painted (SURFACE_TOKENS below): the page, a container on it, a bar or side
 * panel at its edge, a floating layer, a field, a recessed track, a raised piece, a quiet fill, a hover fill.
 * `Record<Surface, Record<SurfaceToken, string>>` makes a surface that leaves one out a type error, and
 * packages/elements/test/theme/surface-contract.test.ts fails when a component paints around them.
 *
 * No size, angle, strength or colour of a surface is fixed here: each one reads a style control (controls.ts) and
 * says in its `var()` what applies when the control is not set.
 */
import { ROLES } from '../color/palette';
import { shadowDeclarations, shadowLayer, shadowVector } from '../tokens/index';
import { themeAttribute } from './names';

/** Every surface. The type comes from this list, so a surface cannot be in one and not the other. */
export const SURFACES = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] as const;
export type Surface = (typeof SURFACES)[number];

/**
 * The surface contract: every token a surface defines, and what a component paints with it.
 * The docs table, the type of `surfaceTokens` and the contract test all read this list.
 */
export const SURFACE_TOKENS = {
  'sf-page': 'The page: the colour everything sits on.',
  'sf-page-image': 'A layer over the page colour (what shows through glass), or `none`.',
  'sf-bg': 'A container: card, panel, table, list.',
  'sf-image': 'A layer over a container (gradient, sheen, curve), or `none`.',
  'sf-border': 'The line around a container, bar or floating layer.',
  'sf-shadow': 'The shadow of a container.',
  'sf-reach': "How far a container's shadow reaches past its edge towards the light: the least space between two raised pieces so their shadows do not run into each other, and the padding a scrolling row needs so it does not cut them off. `0px` where shadows only fall away from the light.",
  'sf-room': "How far a container's shadow reaches past its edge on the side where it reaches furthest: the room a box that scrolls or clips keeps inside its edges, so it does not cut the shadow of what is in it off in a straight line.",
  'sf-room-fade': "A mask for a row that clips where the next piece begins: `none`, or on neumorphic, where shadows reach to every side, a fade at both ends, so the next piece's shadow does not end in a line.",
  'sf-lift-1': 'The shadow of a container with `elevation="1"`: the lowest.',
  'sf-lift-2': 'The shadow with `elevation="2"`.',
  'sf-lift-3': 'The shadow with `elevation="3"`.',
  'sf-lift-4': 'The shadow with `elevation="4"`.',
  'sf-lift-5': 'The shadow with `elevation="5"`: the highest.',
  'sf-backdrop': 'The `backdrop-filter` of a container, or `none`.',
  'sf-opaque': 'A container colour that hides what scrolls under it: sticky headers, pinned columns, rings around avatars and badges.',
  'sf-subtle': 'A quiet fill inside a container: table head, group row, footer.',
  'sf-well': 'A recessed track or chip: segmented control, progress track, skeleton, inline code.',
  'sf-well-shadow': 'The shadow of a recessed track (pressed in on neumorphic, a ring on outline), or `none`.',
  'sf-neutral': 'The fill of neutral things that carry no tone: a neutral badge or button, an avatar, a count.',
  'sf-hover': 'The fill under the pointer on rows, items and quiet buttons.',
  'sf-active': 'The fill while such a row or item is pressed.',
  'sf-region-bg': 'A bar or side panel at the edge of the page: app bar, sidebar, tab bar.',
  'sf-region-shadow': 'The shadow of a bar or side panel, and of a panel that sits in a container (table, list box, choice card), or `none`.',
  'sf-region-backdrop': 'The `backdrop-filter` of a bar or side panel, or `none`.',
  'sf-float-bg': 'A layer above the page: menu, popover, dialog, drawer, toast, tooltip card.',
  'sf-float-solid': 'The same layer where it opens from inside a blurred piece (a card, a bar, a dialog on glass). A browser blurs nothing behind it there, so nothing may show through.',
  'sf-float-shadow': 'The shadow of a layer above the page.',
  'sf-float-backdrop': 'The `backdrop-filter` of a layer above the page, or `none`.',
  'sf-modal-shadow': 'The shadow of a modal layer over the dimmed page (dialog, drawer, command palette, bottom sheet): on neumorphic a crisp bevel and drop shadow, as the light shadow of a raised piece would glow on the dim.',
  'sf-control-bg': 'A text field or select.',
  'sf-control-border': 'The line around a field (3:1 against the page).',
  'sf-control-shadow': 'The shadow of a field, a drop zone or an empty slot (pressed in on neumorphic), or `none`.',
  'sf-raise-bg': 'The face of a raised piece: switch and slider thumb, the selected segment or pill.',
  'sf-raise': 'The shadow of a raised piece or button.',
  'sf-raise-reach': 'How far the shadow of a raised piece or button reaches past its edge, on any side: the room a row that scrolls (a toolbar) keeps around its pieces so it does not cut their shadows off.',
  'sf-press': 'The shadow of a button while pressed.',
  'sf-line-raise': 'The shadow of a small piece that is flat on other surfaces (outline and ghost button, badge, tag, key, toggle, step, chat bubble, timeline marker, today in a calendar): raised where every piece is, `none` where its line or fill is enough.',
  'sf-line-press': 'The same piece while pressed or on (a pressed toggle, the chosen day), or `none`.',
  'sf-solid-press': 'The shadow of a solid piece that is on (the chosen day, page or tag) and of the groove of a slider: pressed in on neumorphic, without the lit edge, which would wash the colour out. See-through elsewhere, so it can stand in a list of shadows.',
  'sf-press-image': 'A layer over the face of a quiet button (soft, outline, ghost) while it is pressed or on: `initial` for none, or on neumorphic in dark mode the shade that lies in what is pressed in.',
  'sf-hover-shadow': 'The shadow of a row, option or item under the pointer or the keyboard (menu, list box, table row, nav item): it rises on neumorphic, or `none` where the hover fill is enough.',
  'sf-ring': 'The colour of the focus ring: the theme\'s, and a step towards the text colour where the surface\'s own tint, light or shade lies under it, so it keeps 3:1 there.',
  'sf-tone-line': 'How much of the strong line of a tone is its own colour. The rest is the text colour: less than 100% where the surface\'s shade lies beside a line.',
  'sf-groove': 'The colour of a dividing line: the border colour, or on neumorphic the shaded edge, so with `sf-groove-lit` under it the line is cut into the surface.',
  'sf-groove-lit': 'The lit edge under a dividing line, which engraves it into the surface (neumorphic), or `transparent`.',
  'sf-mark-filter': 'A filter on drawn marks (chart bars, lines and slices, sparklines) and on shapes that rise as one outline (an avatar stack): `none`, or on neumorphic a soft lit and shaded edge that lifts them off the page.',
  'sf-mark-track': 'Whether a chart draws the slot each bar rises in: `1` on neumorphic (pressed into the surface), `0` elsewhere.',
  'sf-bezel': 'The shadow of a small round indicator (a status dot): `none`, or on neumorphic a raised ring of the surface around it.',
  'sf-track-min': 'The least height of a thin track (progress, meter, slider), so its groove reads on neumorphic; `0px` elsewhere.',
  'sf-joined-shadow': "The shadow of a piece inside a joined group (button group): `initial` keeps the piece's own shadow (read as `var(--pm-sf-joined-shadow, <own>)`); on neumorphic the group rises as one, so its pieces have none and their seams stay flat.",
  'sf-solid-image': 'A layer over solid colour fills (gloss), or `none`.',
  'sf-soft-mix': 'How much of a soft tone fill is its own colour (less on glass).',
  'sf-soft-line': "How much of its tone's line a soft piece draws (soft button, badge, avatar, chat bubble, the current nav item): `100%` on outline, where every piece is drawn by its line, `0%` elsewhere. Read as `color-mix(in oklab, var(--pm-tone-border) var(--pm-sf-soft-line), transparent)`.",
} as const;
export type SurfaceToken = keyof typeof SURFACE_TOKENS;

type Lifts = Record<`sf-lift-${1 | 2 | 3 | 4 | 5}`, string>;
/** What `elevation="1"` to `"5"` draw on a surface. */
const lifts = (shadow: (level: 1 | 2 | 3 | 4 | 5) => string): Lifts =>
  ({ 'sf-lift-1': shadow(1), 'sf-lift-2': shadow(2), 'sf-lift-3': shadow(3), 'sf-lift-4': shadow(4), 'sf-lift-5': shadow(5) });
const elevations = lifts((n) => `var(--pm-elevation-${n})`);
/** The page colour moved towards the light: a fill that stays readable under muted text on any base colour. */
const lit = (light: number, dark: number) =>
  `light-dark(color-mix(in oklab, var(--pm-neu-light, white) ${light}%, var(--pm-sf-page)), color-mix(in oklab, var(--pm-neu-light, white) ${dark}%, var(--pm-sf-page)))`;

/** `k` times the control, as an alpha or any other number. */
const times = (k: number, control: string) => `calc(${k}*var(${control}, 1))`;
/** White at `light` (light mode) or `dark` (dark mode) opacity, times a control. */
const white = (light: number, dark: number, control: string) =>
  `light-dark(oklch(100% 0 0 / ${times(light, control)}), oklch(100% 0 0 / ${times(dark, control)}))`;
/** A colour at `light` or `dark` percent of itself, times a control: the rest is transparent. */
const part = (colour: string, light: number, dark: number, control: string) => {
  const mix = (percent: number) => `color-mix(in oklab, ${colour} calc(${percent}%*var(${control}, 1)), transparent)`;
  return `light-dark(${mix(light)}, ${mix(dark)})`;
};
/** The direction a highlight runs in: away from the light. `from` is where the light is when no control says. */
const awayFromLight = (from: string) => `calc(var(--pm-light-angle, ${from}) + 180deg)`;

/** Shadow colours: the ink (controls.ts: `shadow.color`) at three strengths, times `--pm-shadow-strength`. */
export const shadowColorDeclarations = (): string[] => [
  `--pm-shadow-color-soft: ${part('var(--pm-shadow-ink)', 8, 30, '--pm-shadow-strength')};`,
  `--pm-shadow-color: ${part('var(--pm-shadow-ink)', 14, 45, '--pm-shadow-strength')};`,
  `--pm-shadow-color-strong: ${part('var(--pm-shadow-ink)', 24, 60, '--pm-shadow-strength')};`,
];

/** A colour at `light` or `dark` percent of itself, the rest transparent: a fill that works on any colour under it. */
const veil = (colour: string, light: number, dark: number) =>
  `light-dark(color-mix(in oklab, ${colour} ${light}%, transparent), color-mix(in oklab, ${colour} ${dark}%, transparent))`;
/** Bars at the edge of the page let a little of what scrolls under them through, softened. */
const BAR_BLUR = 'blur(var(--pm-blur-md, 12px))';
const bar = (colour: string) => `color-mix(in oklab, ${colour} 88%, transparent)`;
const RING = 'inset 0 0 0 var(--pm-border-width, 1px) var(--pm-color-border-strong)';

const GLASS = 'var(--pm-glass-tint, var(--pm-color-bg-surface))';
const GLASS_BLUR = 'blur(var(--pm-glass-blur, 18px)) saturate(var(--pm-glass-saturation, 170%))';
const glass = (more: number) => `color-mix(in oklab, ${GLASS} ${more ? `min(100%, calc(var(--pm-glass-opacity, 58%) + ${more}%))` : 'var(--pm-glass-opacity, 58%)'}, transparent)`;
/** What shows through glass: soft light in the accent and secondary colours behind the page (`glass.backdrop` scales it). */
const glow = (at: string, colour: string, light: number, dark: number) =>
  `radial-gradient(ellipse at ${at}, ${part(colour, light, dark, '--pm-glass-backdrop')}, transparent 62%)`;
const GLASS_PAGE = [
  // Light mode stays pale: muted and tone text (lightness 50%) must keep 4.5:1 over the brightest spot, measured on
  // every component. Its depth comes from the white panes, their rim and shadow. Dark mode has room for more colour.
  glow('8% -6%', 'var(--pm-glow-accent)', 23, 40),
  glow('104% 12%', 'var(--pm-glow-secondary)', 19, 34),
  glow('46% 112%', 'var(--pm-glow-accent)', 15, 28),
].join(', ');
/** That light is no darker (light mode) and no lighter (dark mode) than this, so text keeps its contrast with every brand's colour. */
const GLOW_LIGHTNESS = 0.58;
const GLOWS = ['accent', 'secondary'] as const;
const boundedGlows = () => GLOWS.map((role) => {
  const glow = (bound: 'max' | 'min') => `oklch(from var(--pm-color-${role}-solid) ${bound}(l, ${GLOW_LIGHTNESS}) c h)`;
  return `--pm-glow-${role}: light-dark(${glow('max')}, ${glow('min')});`;
}).join(' ');
/**
 * Neumorphic: everything is made of the page, so the page needs a tone that both a highlight and a shade show on.
 * Between the canvas and the pressed fill in light mode, the muted fill in dark mode: text keeps its contrast there.
 */
const NEU_PAGE = 'var(--pm-neu-base, light-dark(color-mix(in oklab, var(--pm-color-bg-canvas) 35%, var(--pm-color-bg-active)), var(--pm-color-bg-muted)))';
const EDGE = '--pm-glass-edge';
const neu = { vector: 'neu' } as const;
const value = (declaration: string) => declaration.slice(declaration.indexOf(': ') + 2, -1);
const [neuX, neuY] = shadowVector('neu', '315deg');
const NEU_VECTOR = { x: value(neuX), y: value(neuY) };
const LIT = 'var(--pm-neu-lit)';
const SHADE = 'var(--pm-neu-shade)';
const CURVE = 'var(--pm-neu-curve, 0)';
/**
 * A small raised piece (button, chip, selected segment): a short, tight pair of shadows and a 1px bevel inside its
 * edge, lit towards the light and shaded away from it. Wide soft shadows alone blur the outline of something this
 * small (most of all on a dark page, where the lit one is a grey haze); the bevel draws the edge sharp.
 */
const neuSmallRaise = (neu: { vector: string }) =>
  `${shadowLayer(1.41, 0, LIT, { ...neu, inset: true })}, ${shadowLayer(-1.41, 0, SHADE, { ...neu, inset: true })}, ` +
  `${shadowLayer(-2.83, 5, LIT, neu)}, ${shadowLayer(2.83, 6, SHADE, neu)}`;

/** The face of a neumorphic surface: lighter towards the light when rounded out, darker when hollowed. */
const curve = (amount: string, order: 'out' | 'in') => {
  const lit = `light-dark(oklch(100% 0 0 / calc(0.6*${amount})), oklch(100% 0 0 / calc(0.07*${amount})))`;
  const dim = `light-dark(oklch(0% 0 0 / calc(0.1*${amount})), oklch(0% 0 0 / calc(0.3*${amount})))`;
  return `linear-gradient(${awayFromLight('315deg')}, ${order === 'out' ? `${lit}, ${dim}` : `${dim}, ${lit}`})`;
};

/**
 * `light` or `dark` percent of a colour, the rest the text colour: what stands on a surface's own tint, light or shade is
 * a step stronger than on the plain page the palette was solved for, as far as the darkest spot measured there needs.
 */
const firmer = (colour: string, light: number, dark: number) =>
  `light-dark(color-mix(in oklab, ${colour} ${light}%, var(--pm-color-fg)), color-mix(in oklab, ${colour} ${dark}%, var(--pm-color-fg)))`;

/** Values a surface works out for itself before its tokens read them (the neumorphic shadow numbers). */
const surfaceLocals: Partial<Record<Surface, Record<string, string>>> = {
  neumorphic: {
    // Its own shadow numbers: lit from the top left unless a light direction is set.
    'neu-x': NEU_VECTOR.x,
    'neu-y': NEU_VECTOR.y,
    // Muted text in a field lies in the shade of its upper edge.
    'color-fg-muted': firmer('var(--pm-color-neutral-text)', 80, 100),
    'neu-lit': part('var(--pm-neu-light, white)', 90, 9, '--pm-neu-highlight'),
    'neu-shade': part('var(--pm-shadow-ink)', 34, 65, '--pm-shadow-strength'),
    // Its light and shade are the page's. On a solid colour they are a glow that a label and a ring drown in.
    'solid-raise': 'none',
  },
  gradient: { 'solid-raise': 'none' },
  glass: {
    ...Object.fromEntries(GLOWS.map((role) => [`glow-${role}`, `var(--pm-color-${role}-solid)`])),
    // Muted text is set for a plain background; glass is never one (the page's colour shows through every pane), so
    // here it is mixed from the theme's own text and canvas colours, a step darker in light mode: it keeps 4.5:1
    // over the tinted glass (in dark mode too, where the glass lets the page's light through).
    'color-fg-muted': 'light-dark(color-mix(in oklab, var(--pm-color-fg) 80%, var(--pm-color-bg-canvas)), color-mix(in oklab, var(--pm-color-fg) 88%, var(--pm-color-bg-canvas)))',
  },
};

// Only the neumorphic surface raises individual lines and bevels the track.
const levelEdges = {
  'sf-ring': 'var(--pm-color-ring)',
  'sf-tone-line': '100%',
  'sf-line-raise': 'none',
  'sf-line-press': 'none',
  'sf-solid-press': '0 0 0 0 transparent',
  'sf-groove': 'var(--pm-color-border)',
  'sf-groove-lit': 'transparent',
  'sf-joined-shadow': 'initial',
  'sf-press-image': 'initial',
  'sf-mark-filter': 'none',
  'sf-track-min': '0px',
  'sf-mark-track': '0',
  'sf-bezel': 'none',
  'sf-hover-shadow': 'none',
};

/** What flat and gradient share: they lie on the page without a reach, and their wells, tints and hover are plain colours. */
const ground = {
  'sf-reach': '0px',
  'sf-room': 'var(--pm-sf-raise-reach)',
  'sf-room-fade': 'none',
  'sf-backdrop': 'none',
  'sf-opaque': 'var(--pm-color-bg-surface)',
  'sf-subtle': 'var(--pm-color-bg-subtle)',
  'sf-well': 'var(--pm-color-bg-muted)',
  'sf-well-shadow': 'none',
  'sf-neutral': 'var(--pm-color-neutral-soft)',
  ...elevations,
  'sf-hover': 'var(--pm-color-bg-hover)',
  'sf-active': 'var(--pm-color-bg-active)',
} satisfies Partial<Record<SurfaceToken, string>>;

export const surfaceTokens: Record<Surface, Record<SurfaceToken, string>> = {
  flat: {
    'sf-page': 'var(--pm-color-bg-canvas)',
    'sf-page-image': 'none',
    'sf-bg': 'var(--pm-color-bg-surface)',
    'sf-image': 'none',
    'sf-border': 'var(--pm-color-border)',
    'sf-shadow': 'var(--pm-elevation-1)',
    ...ground,
    'sf-region-bg': bar('var(--pm-color-bg-subtle)'),
    'sf-region-shadow': 'none',
    'sf-region-backdrop': BAR_BLUR,
    'sf-float-bg': 'var(--pm-color-bg-surface)',
    'sf-float-solid': 'var(--pm-color-bg-surface)',
    'sf-float-shadow': 'var(--pm-elevation-4)',
    'sf-modal-shadow': 'var(--pm-sf-float-shadow)',
    'sf-float-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-surface)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise-bg': 'var(--pm-color-bg-surface)',
    'sf-raise': 'var(--pm-elevation-1)',
    'sf-raise-reach': 'calc(var(--pm-shadow-depth, 1) * 1px + var(--pm-shadow-blur, 1) * 2px)',
    'sf-press': 'none',
    ...levelEdges,
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
    'sf-soft-line': '0%',
  },
  outline: {
    'sf-page': 'var(--pm-color-bg-canvas)',
    'sf-page-image': 'none',
    'sf-bg': 'transparent',
    'sf-image': 'none',
    'sf-border': 'var(--pm-color-border-strong)',
    'sf-shadow': 'none',
    'sf-reach': '0px',
    'sf-room': '0px',
    'sf-room-fade': 'none',
    'sf-backdrop': 'none',
    'sf-opaque': 'var(--pm-color-bg-canvas)',
    'sf-subtle': 'transparent',
    // Lines only: a track is drawn as its outline.
    'sf-well': 'transparent',
    'sf-well-shadow': RING,
    'sf-neutral': 'var(--pm-color-neutral-soft)',
    ...elevations,
    'sf-hover': 'var(--pm-color-bg-hover)',
    'sf-active': 'var(--pm-color-bg-active)',
    'sf-region-bg': bar('var(--pm-color-bg-canvas)'),
    'sf-region-shadow': 'none',
    'sf-region-backdrop': BAR_BLUR,
    // Layers above the page always need a fill, whatever the surface.
    'sf-float-bg': 'var(--pm-color-bg-surface)',
    'sf-float-solid': 'var(--pm-color-bg-surface)',
    'sf-float-shadow': 'var(--pm-elevation-4)',
    'sf-modal-shadow': 'var(--pm-sf-float-shadow)',
    'sf-float-backdrop': 'none',
    'sf-control-bg': 'transparent',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise-bg': 'var(--pm-color-bg-surface)',
    // Lines only: nothing is raised. Not `none`, because components put this in a list with other shadows.
    'sf-raise': '0 0 0 0 transparent',
    'sf-raise-reach': '0px',
    'sf-press': 'none',
    ...levelEdges,
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
    'sf-soft-line': '100%',
  },
  gradient: {
    'sf-page': 'var(--pm-color-bg-canvas)',
    'sf-page-image': 'none',
    'sf-bg': 'var(--pm-color-bg-surface)',
    'sf-image': `linear-gradient(var(--pm-gradient-angle, 150deg) in oklab, color-mix(in oklab, var(--pm-gradient-from, var(--pm-color-accent-soft)) calc(75%*var(--pm-gradient-strength, 1)), transparent), transparent 55%, color-mix(in oklab, var(--pm-gradient-to, var(--pm-color-secondary-soft)) calc(70%*var(--pm-gradient-strength, 1)), transparent))`,
    'sf-border': 'color-mix(in oklab, var(--pm-color-accent-border) 70%, var(--pm-color-border))',
    'sf-shadow': 'var(--pm-elevation-2)',
    ...ground,
    'sf-region-bg': bar('var(--pm-color-bg-surface)'),
    'sf-region-shadow': 'var(--pm-elevation-1)',
    'sf-region-backdrop': BAR_BLUR,
    'sf-float-bg': 'var(--pm-color-bg-surface)',
    'sf-float-solid': 'var(--pm-color-bg-surface)',
    'sf-float-shadow': 'var(--pm-elevation-4)',
    'sf-modal-shadow': 'var(--pm-sf-float-shadow)',
    'sf-float-backdrop': 'none',
    'sf-control-bg': 'var(--pm-color-bg-surface)',
    'sf-control-border': 'var(--pm-color-border-strong)',
    'sf-control-shadow': 'none',
    'sf-raise-bg': 'var(--pm-color-bg-surface)',
    'sf-raise': 'var(--pm-elevation-2)',
    'sf-raise-reach': 'calc(var(--pm-shadow-depth, 1) * 2px + var(--pm-shadow-blur, 1) * 8px)',
    'sf-press': 'var(--pm-elevation-1)',
    ...levelEdges,
    'sf-solid-image': `linear-gradient(${awayFromLight('340deg')} in oklab, oklch(100% 0 0 / ${times(0.12, '--pm-gradient-sheen')}), oklch(100% 0 0 / 0) 33%, oklch(0% 0 0 / 0) 67%, oklch(0% 0 0 / ${times(0.12, '--pm-gradient-sheen')}))`,
    'sf-soft-mix': '100%',
    'sf-soft-line': '0%',
  },
  glass: {
    'sf-page': 'var(--pm-color-bg-canvas)',
    'sf-page-image': GLASS_PAGE,
    'sf-bg': glass(0),
    'sf-image': `linear-gradient(${awayFromLight('340deg')} in oklab, ${white(0.34, 0.08, '--pm-glass-sheen')}, oklch(100% 0 0 / 0) 40%)`,
    // The rim. In dark mode a light rim on a dark pane; in light mode a white rim on a white pane over a pale page is
    // invisible, so it is a fine dark hairline there (the white highlight stays, along the top in sf-shadow).
    'sf-border': `light-dark(color-mix(in oklab, var(--pm-color-fg) calc(16%*var(${EDGE}, 1)), transparent), oklch(100% 0 0 / ${times(0.14, EDGE)}))`,
    'sf-shadow': `inset 0 1px 0 ${white(0.7, 0.1, EDGE)}, var(--pm-elevation-3)`,
    'sf-reach': '0px',
    'sf-room': 'calc(var(--pm-shadow-depth, 1) * 6px + var(--pm-shadow-blur, 1) * 10px)',
    'sf-room-fade': 'none',
    'sf-backdrop': GLASS_BLUR,
    // What must hide the rows scrolling under it cannot be see-through.
    'sf-opaque': GLASS,
    // Quiet fills and wells are frost: lighter than what they sit on in both modes (white over a dark pane in dark
    // mode, whiter over a white pane in light mode). A veil of the text colour turned them a muddy grey in light mode.
    'sf-subtle': veil('oklch(100% 0 0)', 38, 6),
    'sf-well': veil('oklch(100% 0 0)', 50, 12),
    'sf-well-shadow': 'none',
    'sf-neutral': veil('var(--pm-color-fg)', 8, 12),
    ...lifts((n) => `inset 0 1px 0 ${white(0.7, 0.1, EDGE)}, var(--pm-elevation-${n})`),
    'sf-hover': veil('var(--pm-color-fg)', 7, 10),
    'sf-active': veil('var(--pm-color-fg)', 11, 15),
    'sf-region-bg': glass(0),
    'sf-region-shadow': 'var(--pm-elevation-1)',
    'sf-region-backdrop': GLASS_BLUR,
    // Menus and dialogs are read over anything: more solid than the glass of a card.
    'sf-float-bg': glass(28),
    'sf-float-solid': GLASS,
    'sf-float-shadow': `inset 0 1px 0 ${white(0.7, 0.1, EDGE)}, var(--pm-elevation-4)`,
    'sf-modal-shadow': 'var(--pm-sf-float-shadow)',
    'sf-float-backdrop': GLASS_BLUR,
    // Fields and soft fills are a little more solid than the glass they sit on.
    'sf-control-bg': glass(12),
    'sf-control-border': firmer('var(--pm-color-border-strong)', 90, 85),
    'sf-control-shadow': `inset 0 1px 0 ${white(0.5, 0.06, EDGE)}`,
    'sf-raise-bg': glass(34),
    'sf-raise': `inset 0 1px 0 oklch(100% 0 0 / ${times(0.25, EDGE)}), var(--pm-elevation-1)`,
    'sf-raise-reach': 'calc(var(--pm-shadow-depth, 1) * 1px + var(--pm-shadow-blur, 1) * 2px)',
    'sf-press': 'none',
    ...levelEdges,
    'sf-ring': firmer('var(--pm-color-ring)', 82, 66),
    'sf-solid-image': `linear-gradient(${awayFromLight('0deg')}, oklch(100% 0 0 / ${times(0.1, '--pm-glass-sheen')}), oklch(100% 0 0 / 0) 35%)`,
    'sf-soft-mix': 'calc(var(--pm-glass-opacity, 58%) + 14%)',
    'sf-soft-line': '0%',
  },
  neumorphic: {
    'sf-page': NEU_PAGE,
    'sf-page-image': 'none',
    'sf-bg': NEU_PAGE,
    'sf-image': `${curve(`max(0, ${CURVE})`, 'out')}, ${curve(`max(0, 0 - ${CURVE})`, 'in')}`,
    // A visible boundary is kept so components meet WCAG 1.4.11 without relying on shadows.
    'sf-border': 'color-mix(in oklab, var(--pm-color-border) 70%, transparent)',
    'sf-shadow': `${shadowLayer(-8.49, 14, LIT, neu)}, ${shadowLayer(8.49, 16, SHADE, neu)}`,
    // The lit shadow: 8.49 away from the edge towards the light, blurred by 14, both following the shadow controls.
    'sf-reach': 'calc(var(--pm-shadow-depth, 1) * 8.49px + var(--pm-shadow-blur, 1) * 14px)',
    'sf-room': 'calc(var(--pm-shadow-depth, 1) * 8.49px + var(--pm-shadow-blur, 1) * 16px)',
    'sf-room-fade': 'linear-gradient(to right, transparent, #000 var(--pm-space-2), #000 calc(100% - var(--pm-space-2)), transparent)',
    'sf-backdrop': 'none',
    'sf-opaque': NEU_PAGE,
    // Under text (a table head, a drop zone): towards the light like every fill under text here, so tone text keeps 4.5:1.
    'sf-subtle': lit(18, 3),
    // A track is pressed into the page.
    'sf-well': NEU_PAGE,
    'sf-well-shadow': `${shadowLayer(2.83, 5, SHADE, { ...neu, inset: true })}, ${shadowLayer(-2.83, 5, LIT, { ...neu, inset: true })}`,
    // Fills under text go towards the light: a darker one would take muted text under 4.5:1 on this page tone.
    'sf-neutral': lit(40, 5),
    // The rise shows the hover; the face keeps the surface's colour, only a touch lighter.
    'sf-hover': lit(25, 4),
    // What is pressed in is darker than the page, in dark mode too: there a veil of the text colour would make it glow.
    'sf-active': 'light-dark(color-mix(in oklab, var(--pm-color-fg) 10%, transparent), oklch(0% 0 0 / 0.28))',
    'sf-press-image': 'linear-gradient(light-dark(transparent, oklch(0% 0 0 / 0.5)) 0 0)',
    // Higher is further from the page: both shadows reach further and blur more.
    ...lifts((n) => `${shadowLayer(-2.83 * (n + 0.5), 5 + 4 * n, LIT, neu)}, ${shadowLayer(2.83 * (n + 0.5), 6 + 4.5 * n, SHADE, neu)}`),
    'sf-region-bg': NEU_PAGE,
    'sf-region-shadow': `${shadowLayer(-4.24, 8, LIT, neu)}, ${shadowLayer(4.24, 10, SHADE, neu)}`,
    'sf-region-backdrop': 'none',
    'sf-float-bg': NEU_PAGE,
    'sf-float-solid': NEU_PAGE,
    'sf-float-shadow': `${shadowLayer(-8.49, 14, LIT, neu)}, ${shadowLayer(8.49, 16, SHADE, neu)}, var(--pm-elevation-3)`,
    'sf-modal-shadow': `inset 0 1px 0 ${LIT}, var(--pm-elevation-4)`,
    'sf-float-backdrop': 'none',
    'sf-control-bg': NEU_PAGE,
    // The page is a tone darker than the canvas here: the line is a little stronger to stay 3:1 against it.
    'sf-control-border': 'color-mix(in oklab, var(--pm-color-border-strong) 78%, var(--pm-color-fg))',
    'sf-control-shadow': `${shadowLayer(4.24, 6, SHADE, { ...neu, inset: true })}, ${shadowLayer(-4.24, 6, LIT, { ...neu, inset: true })}`,
    'sf-raise-bg': NEU_PAGE,
    'sf-raise': neuSmallRaise(neu),
    'sf-raise-reach': 'calc(var(--pm-shadow-depth, 1) * 2.83px + var(--pm-shadow-blur, 1) * 6px)',
    'sf-press': `${shadowLayer(2.83, 5, SHADE, { ...neu, inset: true })}, ${shadowLayer(-2.83, 5, LIT, { ...neu, inset: true })}`,
    'sf-ring': firmer('var(--pm-color-ring)', 78, 95),
    'sf-tone-line': '78%',
    'sf-line-raise': neuSmallRaise(neu),
    'sf-line-press': `${shadowLayer(2.83, 5, SHADE, { ...neu, inset: true })}, ${shadowLayer(-2.83, 5, LIT, { ...neu, inset: true })}`,
    // A little shorter than the press above, so it ends before the words of a small piece.
    'sf-solid-press': shadowLayer(2.12, 3, SHADE, { ...neu, inset: true }),
    'sf-groove': part('var(--pm-shadow-ink)', 20, 55, '--pm-shadow-strength'),
    'sf-groove-lit': LIT,
    'sf-joined-shadow': 'inset 0 0 0 transparent',
    'sf-mark-filter': `drop-shadow(${shadowLayer(2.12, 3, SHADE, neu)}) drop-shadow(${shadowLayer(-2.12, 3, LIT, neu)})`,
    'sf-track-min': '0.625rem',
    'sf-mark-track': '1',
    'sf-bezel': `0 0 0 3px ${NEU_PAGE}, ${shadowLayer(-1.41, 3, LIT, { ...neu, spread: 3 })}, ${shadowLayer(1.41, 3, SHADE, { ...neu, spread: 3 })}`,
    // The same raise as a small piece (a button, badge, tag): a crisp lit and shaded rim inside the edge, so the
    // top is sharp, not only a soft glow.
    'sf-hover-shadow': neuSmallRaise(neu),
    'sf-solid-image': 'none',
    'sf-soft-mix': '100%',
    'sf-soft-line': '0%',
  },
};

export function surfaceDeclarations(surface: Surface): string[] {
  return Object.entries({ ...surfaceLocals[surface], ...surfaceTokens[surface] }).map(([k, v]) => `--pm-${k}: ${v};`);
}

/**
 * How much of a scale's muted text step is in its stronger colours, in percent; the rest is its strong text step. With
 * these shares text reaches 7:1, and a line, a mark and the ring 4.5:1, on every ground of every brand.
 */
const MORE_CONTRAST = { text: 40, line: 80 } as const;
/** The colours for somebody who asks their system for more contrast. A theme needs no second palette for it. */
function strongerColors(): string[] {
  const strong = (role: string, use: keyof typeof MORE_CONTRAST) => `color-mix(in oklab, var(--pm-${role}-11) ${MORE_CONTRAST[use]}%, var(--pm-${role}-12))`;
  return [
    `--pm-color-fg-muted: ${strong('neutral', 'text')};`, `--pm-color-border-strong: ${strong('neutral', 'line')};`, `--pm-color-ring: ${strong('accent', 'line')};`,
    ...ROLES.flatMap((role) => [`--pm-color-${role}-text: ${strong(role, 'text')};`, `--pm-color-${role}-border-strong: ${strong(role, 'line')};`, `--pm-color-${role}-mark: var(--pm-color-${role}-border-strong);`]),
  ];
}

/**
 * CSS for all `[data-surface]` selectors plus accessibility fallbacks.
 *
 * A named theme inside a surface draws that surface again with its own colours (surface tokens are worked out where
 * they are declared), unless the theme names a surface of its own (`ownSurface`: those theme names).
 */
export function surfacesCss(ownSurface: readonly string[] = [], nested = false): string {
  // Match a named theme's specificity. A stronger fallback in the default sheet would
  // override the explicit surface in a generated theme loaded after it.
  const themed = `:where([data-theme]:not(${['[data-surface]', ...ownSurface.map(themeAttribute)].join(', ')}))`;
  const blocks = SURFACES.map(
    (s) => `[data-surface="${s}"], :root[data-surface="${s}"], [data-surface="${s}"] ${themed} {\n  --pm-surface: ${s};\n  ${surfaceDeclarations(s).join('\n  ')}\n}`,
  );
  // Scope proximity breaks ties between two matching ancestors. Write these rules only for
  // themes that can inherit a surface. Older engines keep the unscoped single-surface rules.
  if (nested) {
    const boundaries = ['[data-surface]', ...ownSurface.map(themeAttribute)];
    for (const s of SURFACES) {
      blocks.push(`@scope ([data-surface="${s}"]) to (${boundaries.join(', ')}) {\n  :scope ${themed} {\n    --pm-surface: ${s};\n    ${surfaceDeclarations(s).join('\n    ')}\n  }\n}`);
    }
  }
  // A style control set where a surface is set (or above it) changes the shadows there: they are worked out again.
  const shadows = `[data-surface], :root[data-surface] {\n  ${[...shadowColorDeclarations(), ...shadowDeclarations()].join('\n  ')}\n}`;
  return `${shadows}\n${blocks.join('\n')}\n${everySurfaceCss()}`;
}

/** What holds on every surface: the light behind glass, and what people asked their system for. `surfacesCss()` ends with it. */
export function everySurfaceCss(): string {
  // It wins wherever a surface or a theme is declared: the id that no element has only lifts these rules above every
  // selector before them.
  const everywhere = ':is(:root, [data-surface], [data-theme]):not(#_)';
  return `/* The light behind glass: the brand's colour, as light or as dark as text over it needs. */
@supports (color: oklch(from currentcolor l c h)) {
  ${everywhere} { ${boundedGlows()} }
}
/* Glass fallbacks: opaque when blur is unsupported or the user prefers less transparency. */
@supports not (backdrop-filter: blur(1px)) {
  ${everywhere} { --pm-glass-opacity: 96%; }
}
@media (prefers-reduced-transparency: reduce) {
  ${everywhere} { --pm-glass-opacity: 96%; --pm-sf-backdrop: none; --pm-sf-float-backdrop: none; }
}
@media (prefers-contrast: more) {
  ${everywhere} { --pm-glass-opacity: 92%; --pm-sf-border: var(--pm-color-border-strong); ${strongerColors().join(' ')} }
}`;
}
