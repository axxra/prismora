import { buildThemeCss } from './build';
import type { Density, RadiusPreset } from '../tokens/index';
import type { MotionLevel, ThemeConfig } from './config';
import { PARAMS, type Tune, type TuneInput, cleanTune } from './params';
import type { Surface } from './surfaces';
import { shared } from '../shared';
import { reducedMotion } from '../reduced-motion';
import { themeWarnings } from './validate';

import { AUTHORED, type Authored, MODES, type ModePreference, THEME_ATTRS, THEME_STORAGE_KEY, type ThemeAttr, attributeOf, authored, fixedMode, recolour, saveTheme, savedTheme, shownMode, writeAttribute, writeTune } from '../theme-options';

export { MODES, type ModePreference };

/**
 * How a change of colours (mode or theme) plays out, as a View Transition: `fade` cross-fades, `circle` grows
 * from where the change was made, `wipe` sweeps across in the reading direction, `prism` sweeps diagonally while the
 * new colours refract into place, `blur` focuses from the old view into the new, `none` changes at once. Without a
 * choice: `circle` when the change has a point (a click), else `fade`. Nothing moves under reduced motion.
 */
export const THEME_TRANSITIONS = ['fade', 'circle', 'wipe', 'prism', 'blur', 'none'] as const;
export type ThemeTransition = (typeof THEME_TRANSITIONS)[number];

/** The values the system has (offered by the editor), or a name of your own: the root attribute takes any short token. */
type Known<T extends string> = T | (string & {});

export interface ThemeState {
  /** The visitor's choice. Where they made none, the mode the page was written with (`<html data-mode="dark">`), else `system`. */
  mode: ModePreference;
  /** Named theme (`data-theme`), or null for the default. */
  theme: string | null;
  /** Saved visual preferences, applied as `data-*` on the root (null = the theme's default). */
  surface?: Known<Surface> | null | undefined;
  /** @deprecated Since 0.10, removed in 1.0: the corners are a parameter, `tune({ '--pm-radius': 12 })`. */
  radius?: Known<RadiusPreset> | null | undefined;
  /** @deprecated Since 0.10, removed in 1.0: density is a parameter, `tune({ '--pm-density': 0.9 })`. */
  density?: Known<Density> | null | undefined;
  /** The visitor's motion level (`data-motion`: none, reduced, full); `tune({ '--pm-motion-scale': … })` sets any duration scale. */
  motion?: Known<MotionLevel> | null | undefined;
  /** Font pairing id (`data-font`), e.g. inter, editorial, system. Load its fonts with @prismora/fonts. */
  font?: string | null | undefined;
  /** Root text size: sm (93.75%), md, lg (112.5%), xl (125%). Every rem-based token scales with it. */
  textSize?: Known<'sm' | 'md' | 'lg' | 'xl'> | null | undefined;
  /** How colour changes play out (THEME_TRANSITIONS); null = circle from a click, else fade. */
  transition?: Known<ThemeTransition> | null | undefined;
  /** Phone UI: 'native' sets the `mobile` attribute (bottom sheets, swipe, tab bar); 'web' keeps responsive web. */
  mobile?: 'native' | 'web' | null | undefined;
  /**
   * Fine-tuning of the parameters (PARAMS): custom property → value, for example
   * `{ '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg' }`. Written as inline custom properties on the
   * root. Anything that is not a control, or not a number in its range, is dropped. `tune()` changes single ones.
   */
  tune?: Tune | null | undefined;
}

/** What `set()` changes: any part of the state. `null` lets go of a choice, so that the page's own is back. */
export type ThemeChange = Partial<Omit<ThemeState, 'mode'>> & { mode?: ModePreference | null | undefined };
/** What the visitor chose. No mode: the page's own stands. */
type Choices = Omit<ThemeState, 'mode'> & { mode: ModePreference | null };

/** A saved preference is a short word. A theme may have any name, so its name is any text (an attribute takes it as it is). */
const TOKEN = /^[a-z0-9-]{1,32}$/;
type Pref = Exclude<ThemeAttr, 'mode' | 'theme'>;
const PREFS = (Object.keys(THEME_ATTRS) as ThemeAttr[]).filter((key): key is Pref => key !== 'mode' && key !== 'theme');
/** One value for every preference, so reading and resetting cannot leave one out. */
const prefs = (value: (key: Pref) => string | null) => Object.fromEntries(PREFS.map((k) => [k, value(k)])) as Record<Pref, string | null>;

/** JSON for a literal inside an inline <script>: `<`, `>` and the line separators escaped, so no value can end the script. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * Inline this in <head> before any stylesheet to apply the saved mode/theme before first paint
 * (prevents a flash of the wrong theme). Framework-agnostic string; safe for SSR templates.
 *
 * It keeps the record of `authored()` and reads what is saved as `savedTheme()` does: a `system` that was chosen
 * takes the page's own `data-mode` off, the one that older controllers wrote beside every `null` does not.
 */
export const noFlashScript = `(()=>{try{var s=JSON.parse(localStorage.getItem('${THEME_STORAGE_KEY}')||'{}'),d=document.documentElement,p=${scriptJson(THEME_ATTRS)};var a=d.${AUTHORED}||(d.${AUTHORED}={tune:{}}),w=a.prefs||(a.prefs={});for(var k in p){var v=s[k],y=v==='system'&&!Object.values(s).includes(null);if(k==='mode'?v==='light'||v==='dark'||y:typeof v==='string'&&(k==='theme'?v:${TOKEN}.test(v))){if(!(p[k] in w))w[p[k]]=d.getAttribute(p[k]);if(k==='mode'&&y)d.removeAttribute(p[k]);else d.setAttribute(p[k],v)}}if(s.mobile==='native'||s.mobile==='web'){if(!('mobile' in a))a.mobile=d.getAttribute('mobile');d.setAttribute('mobile',s.mobile==='web'?'false':'')}var t=s.tune;if(t&&typeof t==='object')for(var n in t)if(/^--pm-[a-z-]{1,40}$/.test(n)&&typeof t[n]==='string'&&/^-?\\d{1,4}(\\.\\d{1,4})?(deg|px|%|rem|em)?$/.test(t[n])){if(!(n in a.tune))a.tune[n]=d.style.getPropertyValue(n);d.style.setProperty(n,t[n])}}catch(e){}})();`;

/**
 * A theme's CSS for a shadow tree. `:root` is the document's element and matches nothing in a shadow tree: what the
 * document's sheet says of `:root`, this one says of the host (`:host`, and `:host([data-mode="dark"])` for an
 * attribute on it), so the theme reaches the host and everything in its tree, and nothing outside.
 */
const forHost = (cssText: string) => cssText
  // `:is(:root, …):not(#_)`: the host cannot stand inside :is(), so it gets a selector of its own.
  // ([^()]: the list holds no brackets, and stopping at any bracket keeps a long sheet from being read again and again.)
  .replace(/:is\(:root, ([^()]*)\)(:not\(#_\))/g, ':host($2), :is($1)$2')
  .replace(/:root((?:\[[^\]]*\]|:not\([^)]*\))+)/g, ':host($1)')
  .replace(/:root\b/g, ':host');

/** A document of any window: `instanceof Document` knows only this window's. */
const isDocument = (target: Document | ShadowRoot): target is Document => target.nodeType === 9;

/** The options that were named in the console, by their path: a slider calls `createTheme` for every step. */
const told = new Set<string>();

/**
 * Inject (or replace) a runtime-generated theme stylesheet. Returns the CSS. In a document (this page's, or a frame's or
 * a second window's) it themes the page; in a shadow root it themes that root's host and tree only (the CSS is then
 * written for `:host`). An option that the theme does not use is named in the console, once.
 */
export function createTheme(config: ThemeConfig, target: Document | ShadowRoot = document): string {
  const doc = isDocument(target) ? target : target.ownerDocument;
  const cssText = doc === target ? buildThemeCss(config) : forHost(buildThemeCss(config, { selector: ':host' }));
  for (const { path, message } of themeWarnings(config)) {
    if (told.has(path)) continue;
    told.add(path);
    console.warn(`Prismora: theme option ${path}: ${message}`);
  }
  const id = 'pm-runtime-theme';
  // A sheet belongs to the window that made it. A document without one (`createHTMLDocument()`) gets a <style>.
  const Sheet = (doc.defaultView as (Window & typeof globalThis) | null)?.CSSStyleSheet;
  if ('adoptedStyleSheets' in target && Sheet && 'replaceSync' in Sheet.prototype) {
    const holder: (Document | ShadowRoot) & { __pmSheet?: CSSStyleSheet | undefined } = target;
    let sheet = holder.__pmSheet;
    // Not there any more where a script set the list anew, or the host moved into another document.
    if (!sheet || !target.adoptedStyleSheets.includes(sheet)) {
      sheet = holder.__pmSheet = new Sheet();
      target.adoptedStyleSheets = [...target.adoptedStyleSheets, sheet];
    }
    sheet.replaceSync(cssText);
  } else {
    // Without constructable sheets: a <style> where the theme belongs, the document's head or the shadow root itself.
    let el = target.querySelector<HTMLStyleElement>(`style#${id}`);
    if (!el) {
      el = doc.createElement('style');
      el.id = id;
      (isDocument(target) ? target.head : target).append(el);
    }
    el.textContent = cssText;
  }
  return cssText;
}

type Listener = (state: ThemeState) => void;
type Follower = (choices: Choices) => void;

/**
 * The controllers of this page, which all save under one key: a choice made with one is every one's, as it is for
 * the controllers of another tab (they hear of it through the `storage` event, which the browser does not send to the
 * page that wrote). Otherwise a second controller kept what it read when it was made, and its next change saved that
 * over a choice made with the first. Once per page (`shared`), so two copies of the package on a page agree too.
 */
const controllers = () => shared('theme-controllers', () => new Set<Follower>());

/** Where a change made without a pointer came from: the focused control, else the middle of the screen. */
function focusPoint(): { x: number; y: number } {
  const el = document.activeElement;
  if (el && el !== document.body) {
    const r = el.getBoundingClientRect();
    if (r.width || r.height) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: innerWidth / 2, y: innerHeight / 2 };
}

/**
 * The transition's own movement, on the snapshots of the page before (`old`) and after (`new`). Script animations
 * win over the browser's default cross-fade, so each one says what both snapshots do.
 */
/** The duration scale set on the page (--pm-motion-scale), 1 where it is not. */
function motionScale(el: Element): number {
  const n = Number.parseFloat(getComputedStyle(el).getPropertyValue('--pm-motion-scale'));
  return Number.isFinite(n) && n >= 0 ? n : 1;
}

function playTransition(kind: Exclude<ThemeTransition, 'fade' | 'none'>, at: { x: number; y: number }) {
  const root = document.documentElement;
  const rtl = getComputedStyle(root).direction === 'rtl';
  const old = '::view-transition-old(root)';
  const neu = '::view-transition-new(root)';
  const ease = 'cubic-bezier(0.2, 0, 0, 1)';
  // A reveal draws the new picture over the old one as it is: Chrome's own animation would blend the two with
  // plus-lighter (right for its cross-fade), summing light and dark into a white page.
  const blend = kind === 'blur' ? {} : { mixBlendMode: ['normal', 'normal'] };
  // The reveal keeps time with every other motion: the duration scale (--pm-motion-scale) stretches it.
  const scale = motionScale(root);
  const play = (pseudoElement: string, keyframes: PropertyIndexedKeyframes, duration: number) =>
    root.animate({ ...blend, ...keyframes } as PropertyIndexedKeyframes, { duration: duration * scale, easing: ease, pseudoElement });
  const still = { opacity: [1, 1] };
  if (kind === 'circle') {
    const r = Math.hypot(Math.max(at.x, innerWidth - at.x), Math.max(at.y, innerHeight - at.y));
    play(old, still, 450);
    play(neu, { ...still, clipPath: [`circle(0 at ${at.x}px ${at.y}px)`, `circle(${r}px at ${at.x}px ${at.y}px)`] }, 450);
  } else if (kind === 'wipe') {
    play(old, still, 500);
    play(neu, { ...still, clipPath: [rtl ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', 'inset(0 0 0 0)'] }, 500);
  } else if (kind === 'prism') {
    // A facet edge crossing from the start corner; the new colours enter shifted along the spectrum and settle.
    const edge = (p: number) => rtl
      ? `polygon(100% 0, ${100 - p}% 0, ${160 - p}% 100%, 100% 100%)`
      : `polygon(0 0, ${p}% 0, ${p - 60}% 100%, 0 100%)`;
    play(old, { opacity: [1, 1], filter: ['none', 'saturate(1.4) brightness(1.05)'] }, 650);
    play(neu, { opacity: [1, 1], clipPath: [edge(0), edge(160)], filter: ['hue-rotate(-70deg) saturate(1.8)', 'hue-rotate(0deg) saturate(1)'] }, 650);
  } else if (kind === 'blur') {
    play(old, { opacity: [1, 0], filter: ['blur(0)', 'blur(12px)'] }, 420);
    play(neu, { opacity: [0, 1], filter: ['blur(12px)', 'blur(0)'] }, 420);
  }
}

export interface ThemeControllerOptions {
  /**
   * Whether the choices are the visitor's own (default `true`): they are saved, and every controller of the page and
   * of other tabs shows them. `false` keeps them to this root, for a preview or a theme editor: it starts with the
   * saved choices, and from then on nothing it does reaches the page, and nothing chosen elsewhere reaches it.
   */
  save?: boolean | undefined;
}

/**
 * Mode/theme controller: persists to localStorage, syncs across tabs, and animates
 * the switch with a circular View Transition reveal when motion is allowed.
 *
 * The saved choices are one set per page: every controller of the page (one per root) shows a change made with any of
 * them, and one made in another tab, until it is disposed. Clearing the storage in another tab puts each root back to
 * what its page was written with. One made with `{ save: false }` stands alone.
 */
export class ThemeController {
  #state: Choices;
  #listeners = new Set<Listener>();
  #root: HTMLElement;
  /** What the root was written with, where the no-flash script or a controller went over it (put back on reset). */
  #authored: Required<Pick<Authored, 'prefs'>> & Authored;
  #save: boolean;

  constructor(root: HTMLElement = document.documentElement, { save = true }: ThemeControllerOptions = {}) {
    this.#root = root;
    this.#save = save;
    this.#state = choices();
    // What the page was written with stays until the visitor picks something else, and comes back when they let it go.
    this.#authored = authored(root);
    // Nothing wrote `mobile` before this controller: what is there is the page's own.
    if (!('mobile' in this.#authored)) this.#authored.mobile = root.getAttribute('mobile');
    this.#apply();
    if (!save) return;
    addEventListener('storage', this.#onStorage);
    controllers().add(this.#follow);
  }

  /**
   * Another tab saved a choice, removed it, or cleared the storage (an event without a key): this one follows, back
   * to the page's own defaults when nothing is saved any more, and tells its subscribers once.
   */
  #onStorage = (e: StorageEvent) => {
    if (e.key === null ? e.storageArea !== localStorage : e.key !== THEME_STORAGE_KEY) return;
    this.#state = choices();
    this.#show();
    this.#emit();
  };
  /** Another controller of this page saved a choice: this one shows it too. */
  #follow: Follower = (state) => {
    this.#state = copy(state);
    this.#show();
    this.#emit();
  };

  /**
   * Stop this controller: it no longer follows other tabs or the other controllers of the page, and its subscribers hear nothing more. For a controller
   * made for a root that goes away (a preview, a dialog): until then the window keeps it, and its root, and writes
   * every change another tab saves to it. What it wrote on the root stays.
   */
  dispose(): void {
    removeEventListener('storage', this.#onStorage);
    controllers().delete(this.#follow);
    this.#listeners.clear();
  }

  /** The saved choices, without a page: `mode` is `system` where none is saved. */
  static read(): ThemeState {
    const saved = choices();
    return { ...saved, mode: saved.mode ?? 'system' };
  }

  /** The saved choices, as a copy: changing it (a draft in an editor) changes nothing until it is given to `set()`. */
  get state(): ThemeState {
    const own = this.#authored.prefs['data-mode'];
    return { ...copy(this.#state), mode: this.#state.mode ?? (own === 'light' || own === 'dark' ? own : 'system') };
  }

  /** The scheme that is drawn now, whoever decided it: the visitor, the page, the device or a theme that has only one. */
  get resolvedMode(): 'light' | 'dark' {
    return shownMode(this.#root);
  }

  /** The one scheme the theme in use has (`scheme` of a named theme), or null. With one, choosing a mode changes nothing. */
  get fixedMode(): 'light' | 'dark' | null {
    return fixedMode(this.#root);
  }

  subscribe(fn: Listener): () => void {
    this.#listeners.add(fn);
    fn(this.state);
    return () => this.#listeners.delete(fn);
  }

  async set(next: ThemeChange, origin?: { x: number; y: number }): Promise<void> {
    const { mode, theme, tune, ...others } = next;
    const change = (now: Choices): Choices => ({
      ...now, ...others,
      ...(mode !== undefined && { mode }), ...(theme !== undefined && { theme }), ...('tune' in next && { tune: cleanTune(tune) }),
    });
    // Subscribers hear about a change only once it is applied: inside a view transition the update runs later, in
    // the transition's callback, and listeners read resolvedMode then.
    const update = (apply: VoidFunction) => {
      this.#state = change(this.#state);
      if (this.#save) saveTheme(() => ({ ...this.#state }));
      apply();
      this.#emit();
      if (this.#save) for (const follow of controllers()) if (follow !== this.#follow) follow(this.#state);
    };
    type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
    // Only colour changes (mode, theme) are animated; every other preference applies at once, in this call.
    const kind = (next.transition ?? this.#state.transition ?? (origin ? 'circle' : 'fade')) as ThemeTransition;
    if (this.#recolours(change(this.#state)) && kind !== 'none' && doc.startViewTransition && (THEME_TRANSITIONS as readonly string[]).includes(kind)
      && !reducedMotion(this.#root) && motionScale(this.#root) > 0) {
      // The whole page changes as one picture: no part of it (a header with its own view-transition-name) moves on
      // its own, and the new picture is taken with the new colours in place. Colour transitions on the page and in
      // shadow roots would otherwise be caught at their first frame, the old text colour on the new background,
      // which reads as missing text and empty boxes until the reveal ends.
      const root = document.documentElement;
      root.setAttribute('data-pm-recolour', kind);
      const vt = doc.startViewTransition(() => { update(() => { recolour(() => { this.#apply(); }); }); });
      vt.finished.finally(() => root.removeAttribute('data-pm-recolour')).catch(() => {});
      // A newer change can cut a transition short; that is expected, not an error.
      const quiet = () => {};
      vt.finished.catch(quiet);
      vt.updateCallbackDone.catch(quiet);
      vt.ready.catch(quiet);
      // `await set(…)` resolves once the new state is applied.
      await vt.updateCallbackDone.catch(quiet);
      if (kind === 'fade') return;
      try { await vt.ready; } catch { return; }
      playTransition(kind, origin ?? focusPoint());
    } else {
      update(() => { this.#show(); });
    }
  }

  /** Switch between light and dark in one step: sets the opposite of what is shown now. For a two-state button. */
  flip(origin?: { x: number; y: number }): Promise<void> {
    return this.set({ mode: this.resolvedMode === 'dark' ? 'light' : 'dark' }, origin);
  }

  /** Cycle system → light → dark. For a three-way control; use `flip()` for a two-state button. */
  toggle(origin?: { x: number; y: number }): Promise<void> {
    // MODES in a ring: light → dark → system → light.
    return this.set({ mode: MODES[(MODES.indexOf(this.state.mode) + 1) % MODES.length] ?? 'system' }, origin);
  }

  /**
   * Forget every saved preference: back to what the page itself was written with (its `data-mode` and `data-theme`,
   * `<html mobile>`, a style control set inline), else the device's mode and the theme's defaults.
   */
  reset(origin?: { x: number; y: number }): Promise<void> {
    return this.set({ mode: null, theme: null, ...prefs(() => null), mobile: null, tune: null }, origin);
  }

  /**
   * Change single style controls and keep the others: `tune({ '--pm-shadow-depth': 1.5 })`. `null` puts a control
   * back to what the theme says. Values are numbers in the control's own unit (degrees, pixels, percent, or times).
   */
  tune(values: TuneInput): Promise<void> {
    const next: Record<string, unknown> = { ...this.#state.tune };
    for (const [token, value] of Object.entries(values)) {
      if (value === null) delete next[token]; else next[token] = value;
    }
    return this.set({ tune: cleanTune(next) });
  }

  /** Whether these choices draw the root in other colours than it has now. */
  #recolours(next: Choices): boolean {
    return (['mode', 'theme'] as const).some((key) => attributeOf(this.#authored.prefs, key, next[key]) !== this.#root.getAttribute(THEME_ATTRS[key]));
  }

  /** Apply the choices at once. */
  #show() {
    if (this.#recolours(this.#state)) recolour(() => { this.#apply(); }); else this.#apply();
  }

  #apply() {
    for (const key of Object.keys(THEME_ATTRS) as ThemeAttr[]) writeAttribute(this.#root, THEME_ATTRS[key], attributeOf(this.#authored.prefs, key, this.#state[key]));
    // `mobile` is the visitor's when they chose; otherwise what the page was written with, or without.
    writeAttribute(this.#root, 'mobile', this.#state.mobile === 'native' ? '' : this.#state.mobile === 'web' ? 'false' : this.#authored.mobile ?? null);
    // The style controls that nobody tuned are never touched, so a page's own inline values stay.
    for (const { token } of PARAMS) writeTune(this.#root, this.#authored.tune, token, this.#state.tune?.[token]);
  }

  #emit() {
    for (const fn of this.#listeners) fn(this.state);
  }
}

const copy = (state: Choices): Choices => ({ ...state, ...(state.tune && { tune: { ...state.tune } }) });

/** What is saved, read as choices: anything else than a value a choice can have is none. */
function choices(): Choices {
  const saved = savedTheme();
  const { mobile, theme } = saved;
  const word = (value: unknown) => (typeof value === 'string' && TOKEN.test(value) ? value : null);
  return {
    mode: MODES.find((mode) => mode === saved['mode']) ?? null,
    theme: typeof theme === 'string' && theme ? theme : null,
    ...prefs((key) => word(saved[key])),
    mobile: mobile === 'native' || mobile === 'web' ? mobile : null,
    tune: cleanTune(saved['tune']),
  };
}
