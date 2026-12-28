import type { Tune } from './theme/params';

/**
 * The choices of `pm-theme-settings`, kept here so the elements need no theme package. A unit test checks they are
 * the ones @prismora/elements/theme and @prismora/elements/tokens define (surfaces, corners, density, motion, transitions).
 */
export const THEME_SETTINGS = {
  surface: ['flat', 'outline', 'gradient', 'glass', 'neumorphic'],
  /** @deprecated Since 0.10, removed in 1.0: corners are a number (`THEME_TUNES`); these names are read as numbers. */
  radius: ['none', 'sharp', 'rounded', 'soft', 'pill'],
  /** @deprecated Since 0.10, removed in 1.0: density is a number (`THEME_TUNES`). */
  density: ['compact', 'comfortable', 'spacious'],
  textSize: ['sm', 'md', 'lg', 'xl'],
  motion: ['full', 'reduced', 'none'],
  transition: ['fade', 'circle', 'wipe', 'prism', 'blur', 'none'],
} as const;

export type ThemeSettingKey = keyof typeof THEME_SETTINGS;

/**
 * The parameters `pm-theme-settings` offers as sliders: any value in the range, saved as the visitor's tuning (`tune`
 * of `ThemeController`). A unit test checks each is the style control of the same custom property (range, step, default).
 */
export const THEME_TUNES = [
  { token: '--pm-radius', label: 'Corners', min: 0, max: 40, step: 1, unit: 'px', default: 8 },
  { token: '--pm-density', label: 'Density', min: 0.6, max: 1.6, step: 0.01, unit: '', default: 1 },
] as const;

/** The root attribute of each choice, by the name it is saved under. The no-flash script (`noFlashScript`) writes the same ones. */
export const THEME_ATTRS = {
  mode: 'data-mode', theme: 'data-theme', font: 'data-font', surface: 'data-surface', radius: 'data-radius', density: 'data-density',
  motion: 'data-motion', textSize: 'data-text-size', transition: 'data-theme-transition',
} as const;
export type ThemeAttr = keyof typeof THEME_ATTRS;
/** The choices `pm-theme-settings` shows as a list: all but the mode, and the font, which an app offers itself. */
export const LISTED = ['theme', 'surface', 'radius', 'density', 'textSize', 'motion', 'transition'] as const satisfies ThemeAttr[];
/** All of them. */
export const CHOICES = ['mode', 'font', ...LISTED] as const satisfies ThemeAttr[];

/** Where the choices are kept: the same entry the no-flash script and `ThemeController` read. */
export const THEME_STORAGE_KEY = 'pm-theme';

/** The colour modes a visitor can choose, in the order the switches show them; `system` follows the device. */
export const MODES = ['light', 'dark', 'system'] as const;
export type ModePreference = (typeof MODES)[number];

type Saved = Record<string, unknown>;
const chosen = (all: Saved): Saved => Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null && value !== undefined));

/**
 * What the visitor chose, and nothing they did not: empty where nothing (or something else) is saved, or storage is
 * blocked. Controllers up to 0.16 wrote down every choice there is, `null` where none was made and `system` for the
 * mode. That `system` was nobody's choice, so it does not count.
 */
export function savedTheme(): Saved {
  let raw: unknown;
  try { raw = JSON.parse(localStorage.getItem(THEME_STORAGE_KEY) ?? '{}'); } catch { /* blocked, or not JSON */ }
  if (typeof raw !== 'object' || !raw) return {};
  const { mode, ...rest } = chosen({ ...raw });
  return mode === undefined || (mode === 'system' && Object.values(raw).includes(null)) ? rest : { mode, ...rest };
}

/**
 * Change the saved choices: `change` gets what is saved and returns what to save (null: not chosen any more). Where
 * storage is blocked it only applies for this visit.
 */
export function saveTheme(change: (saved: Saved) => Saved): void {
  try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(chosen(change(savedTheme())))); } catch { /* storage blocked or full */ }
}

/**
 * What a root was written with where a choice went over it: its attributes, its `mobile` and its inline style controls.
 * Kept on the root itself, because the first to write there is the no-flash script, before any element or controller
 * exists: without it nobody could tell a page's own `<html mobile>` from one a saved choice put there, and a reset
 * could only guess. `mobile` is there once one was written over (null: the page had none), a control likewise
 * ('': none).
 */
export interface Authored { mobile?: string | null | undefined; tune: Record<string, string>; prefs?: Record<string, string | null> }
export const AUTHORED = '__pmAuthored';

/** The record of a root, complete: an attribute nobody has written over yet is the page's own. */
export function authored(root: HTMLElement): Required<Pick<Authored, 'prefs'>> & Authored {
  const holder: HTMLElement & { [AUTHORED]?: Authored } = root;
  const own = (holder[AUTHORED] ??= { tune: {} });
  const prefs = (own.prefs ??= {});
  const missing = Object.entries(THEME_ATTRS).filter(([, attr]) => !(attr in prefs));
  // A page's HTML can hold the no-flash script of an older release, which wrote the saved choice without this record.
  const saved = missing.length && root === document.documentElement ? savedTheme() : {};
  for (const [key, attr] of missing) {
    const value = root.getAttribute(attr);
    prefs[attr] = value === saved[key] ? null : value;
  }
  return Object.assign(own, { prefs });
}

/** Write an attribute, or take it off (null). Observers also hear a write of the same value, so that is none. */
export function writeAttribute(el: Element, name: string, value: string | null): void {
  if (el.getAttribute(name) === value) return;
  if (value === null) el.removeAttribute(name); else el.setAttribute(name, value);
}

/** What the attribute of a choice is: what was chosen, else the page's own. `system` is a choice too, of no `data-mode`. */
export function attributeOf(own: Required<Authored>['prefs'], key: ThemeAttr, value: string | null | undefined): string | null {
  if (!value) return own[THEME_ATTRS[key]] ?? null;
  return key === 'mode' && value === 'system' ? null : value;
}

/** A style control on a root: the visitor's value, or (none) the page's own, back where one had been written over it. */
export function writeTune({ style }: HTMLElement, was: Authored['tune'], token: string, value: string | undefined): void {
  if (value !== undefined) {
    if (!(token in was)) was[token] = style.getPropertyValue(token);
    if (style.getPropertyValue(token) !== value) style.setProperty(token, value);
  } else if (token in was) {
    const before = was[token];
    delete was[token];
    if (before) style.setProperty(token, before); else style.removeProperty(token);
  }
}

/**
 * A slider's parameter as the page has it without the visitor (the app's theme, a preset, an inline style), as a number
 * in the parameter's unit, or nothing where the app leaves it at its default or works it out in CSS.
 */
export function pageTune(token: string): number | undefined {
  const root = getComputedStyle(document.documentElement);
  const [, number, unit] = /^(-?[\d.]+)(px|rem|em)?$/.exec(root.getPropertyValue(token).trim()) ?? [];
  const value = Number.parseFloat(number ?? '') * (unit === 'rem' || unit === 'em' ? Number.parseFloat(root.fontSize) : 1);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * A choice on a page without a controller, written on `<html>` and saved. `null` lets go of it: the page's own mode,
 * theme or setting is back, as `reset()` of a `ThemeController` gives it.
 */
export function choose(key: ThemeAttr, value: string | null): void {
  const root = document.documentElement;
  const next = attributeOf(authored(root).prefs, key, value);
  const write = () => { writeAttribute(root, THEME_ATTRS[key], next); };
  if (key === 'mode' || key === 'theme') recolour(write); else write();
  saveTheme((saved) => ({ ...saved, [key]: value }));
}

/**
 * Change the colours of the page at once: no part of it fades from the old ones to the new (base.css, by
 * `data-pm-recolour`). A fade in every part of every element is thousands of them on a large page, and until they end
 * the old text colour stands on the new ground.
 */
export function recolour(change: VoidFunction): void {
  const root = document.documentElement;
  const held = root.hasAttribute('data-pm-recolour');
  if (!held) root.setAttribute('data-pm-recolour', '');
  try {
    change();
    // The new colours are worked out now (layout asks for the styles of every element), while nothing may fade.
    void document.body?.offsetHeight;
  } finally { if (!held) root.removeAttribute('data-pm-recolour'); }
}

type Scheme = 'light' | 'dark';
const scheme = (value: string | null | undefined): Scheme | null => (value === 'light' || value === 'dark' ? value : null);
/** The one scheme the styles of an element allow, or null where they allow both or name none. */
const only = (style: CSSStyleDeclaration) => scheme(/^(?:only )?(\w+)(?: only)?$/.exec(style.colorScheme)?.[1]);
/** The scheme the theme of an element was made for alone (theme/build.ts writes it), or nothing. */
const madeFor = (el: Element | null) => el && getComputedStyle(el).getPropertyValue('--pm-scheme').trim();

/** What a root is drawn in: the scheme its styles give it, or the device's where they leave it open. */
export function shownMode(root: HTMLElement): Scheme {
  const style = getComputedStyle(root);
  // Styles that name no scheme at all belong to a page without a theme (yet): the attribute is all there is to go by.
  return only(style) ?? (style.colorScheme === 'normal' ? scheme(root.getAttribute('data-mode')) : null)
    ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

/**
 * The scheme a root is drawn in whatever mode is asked for, because its named theme has only this one (`scheme`), or
 * null. In a theme file of an older release it shows where the mode asked for is not the one drawn.
 */
export function fixedMode(root: HTMLElement): Scheme | null {
  if (!root.hasAttribute('data-theme')) return null;
  const drawn = only(getComputedStyle(root));
  const own = drawn && madeFor(root) === drawn && madeFor(root.parentElement) !== drawn;
  return own || (root === document.documentElement && root.getAttribute('data-mode') !== drawn) ? drawn : null;
}

/** What `pm-theme-settings` shows: the mode, the theme and one choice per setting (null or absent: the default). */
export type ThemeSettingsState = Partial<Record<ThemeSettingKey | 'theme' | 'mode', string | null>> & { tune?: Tune | null | undefined };

/**
 * Whether two states draw the same settings: no mode is the system's, and an absent, null or empty choice is the
 * default. Anything else a state carries (a controller also holds the font, the phone layout, the other style
 * controls) is not shown, so it does not count.
 */
export function sameSettings(a: ThemeSettingsState, b: ThemeSettingsState): boolean {
  if ((a.mode || 'system') !== (b.mode || 'system')) return false;
  return LISTED.every((k) => (a[k] || null) === (b[k] || null)) && THEME_TUNES.every(({ token }) => (a.tune?.[token] || null) === (b.tune?.[token] || null));
}
