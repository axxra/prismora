import { buildThemeCss } from './build';
import type { Density, RadiusPreset } from '../tokens/index';
import type { MotionLevel, ThemeConfig } from './config';
import { PARAMS, type Tune, type TuneInput, cleanTune } from './params';
import type { Surface } from './surfaces';
import { shared } from '../shared';
import { reducedMotion } from '../reduced-motion';

import { MODES, type ModePreference, THEME_STORAGE_KEY, savedTheme } from '../theme-options';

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

/** Preference → root attribute. */
const PREFS = { font: 'data-font', surface: 'data-surface', radius: 'data-radius', density: 'data-density', motion: 'data-motion', textSize: 'data-text-size', transition: 'data-theme-transition' } as const;
const ATTRS = { mode: 'data-mode', theme: 'data-theme', ...PREFS } as const;
const TOKEN = /^[a-z0-9-]{1,32}$/;
type Pref = keyof typeof PREFS;
/** One value for every preference of PREFS, so reading and resetting cannot leave one out. */
const prefs = (value: (key: Pref) => string | null) => Object.fromEntries((Object.keys(PREFS) as Pref[]).map((k) => [k, value(k)])) as Record<Pref, string | null>;

/** JSON for a literal inside an inline <script>: `<`, `>` and the line separators escaped, so no value can end the script. */
export const scriptJson = (value: unknown) => JSON.stringify(value).replace(/[<>\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * What a root was written with where a saved choice went over it: its `mobile` attribute and its inline style
 * controls. Kept on the root itself, because the first to write there is the no-flash script, before any controller
 * exists: without it nobody could tell a page's own `<html mobile>` from one a saved choice put there, and a reset
 * could only guess. `mobile` is there once one was written over (null: the page had none), a control likewise
 * ('': none).
 */
interface Authored { mobile?: string | null | undefined; tune: Record<string, string>; prefs?: Record<string, string | null> }
const AUTHORED = '__pmAuthored';
const authored = (root: HTMLElement): Authored => {
  const holder: HTMLElement & { [AUTHORED]?: Authored } = root;
  return (holder[AUTHORED] ??= { tune: {} });
};

/**
 * Inline this in <head> before any stylesheet to apply the saved mode/theme before first paint
 * (prevents a flash of the wrong theme). Framework-agnostic string; safe for SSR templates.
 */
export const noFlashScript = `(()=>{try{var s=JSON.parse(localStorage.getItem('${THEME_STORAGE_KEY}')||'{}'),d=document.documentElement,ok=function(v){return typeof v==='string'&&/^[a-z0-9-]{1,32}$/.test(v)},p=${scriptJson(ATTRS)};var a=d.${AUTHORED}||(d.${AUTHORED}={tune:{}}),w=a.prefs||(a.prefs={});for(var k in p)if(k==='mode'?s.mode==='light'||s.mode==='dark':ok(s[k])){if(!(p[k] in w))w[p[k]]=d.getAttribute(p[k]);d.setAttribute(p[k],s[k])}if(s.mobile==='native'||s.mobile==='web'){if(!('mobile' in a))a.mobile=d.getAttribute('mobile');d.setAttribute('mobile',s.mobile==='web'?'false':'')}var t=s.tune;if(t&&typeof t==='object')for(var n in t)if(/^--pm-[a-z-]{1,40}$/.test(n)&&typeof t[n]==='string'&&/^-?\\d{1,4}(\\.\\d{1,4})?(deg|px|%|rem|em)?$/.test(t[n])){if(!(n in a.tune))a.tune[n]=d.style.getPropertyValue(n);d.style.setProperty(n,t[n])}}catch(e){}})();`;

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

/**
 * Inject (or replace) a runtime-generated theme stylesheet. Returns the CSS. In a document it themes the page; in a
 * shadow root it themes that root's host and tree only (the CSS is then written for `:host`).
 */
export function createTheme(config: ThemeConfig, target: Document | ShadowRoot = document): string {
  const scoped = !(target instanceof Document);
  const cssText = scoped ? forHost(buildThemeCss(config, { selector: ':host' })) : buildThemeCss(config);
  const id = 'pm-runtime-theme';
  if ('adoptedStyleSheets' in target && typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype) {
    const holder = target as (Document | ShadowRoot) & { __pmSheet?: CSSStyleSheet | undefined };
    if (!holder.__pmSheet) {
      holder.__pmSheet = new CSSStyleSheet();
      target.adoptedStyleSheets = [...target.adoptedStyleSheets, holder.__pmSheet];
    }
    holder.__pmSheet.replaceSync(cssText);
  } else {
    // Without constructable sheets: a <style> where the theme belongs, the document's head or the shadow root itself.
    const doc = target instanceof Document ? target : target.ownerDocument;
    let el = target.querySelector<HTMLStyleElement>(`style#${id}`);
    if (!el) {
      el = doc.createElement('style');
      el.id = id;
      (target instanceof Document ? doc.head : target).append(el);
    }
    el.textContent = cssText;
  }
  return cssText;
}

type Listener = (state: ThemeState) => void;

/**
 * The controllers of this page, which all save under one key: a choice made with one is every one's, as it is for
 * the controllers of another tab (they hear of it through the `storage` event, which the browser does not send to the
 * page that wrote). Otherwise a second controller kept what it read when it was made, and its next change saved that
 * over a choice made with the first. Once per page (`shared`), so two copies of the package on a page agree too.
 */
const controllers = () => shared('theme-controllers', () => new Set<Listener>());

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

/**
 * Mode/theme controller: persists to localStorage, syncs across tabs, and animates
 * the switch with a circular View Transition reveal when motion is allowed.
 *
 * The saved choices are one set per page: every controller of the page (one per root, a preview's own) shows a change
 * made with any of them, and one made in another tab, until it is disposed. Clearing the storage in another tab
 * puts each root back to what its page was written with.
 */
export class ThemeController {
  #state: ThemeState;
  #listeners = new Set<Listener>();
  #root: HTMLElement;
  /** What the root was written with, where the no-flash script or a controller went over it (put back on reset). */
  #authored: Authored;

  constructor(root: HTMLElement = document.documentElement) {
    this.#root = root;
    this.#state = ThemeController.read();
    this.#authored = authored(root);
    // Nothing wrote `mobile` before this controller: what is there is the page's own.
    if (!('mobile' in this.#authored)) this.#authored.mobile = root.getAttribute('mobile');
    // The same for the preferences (`data-motion`, `data-radius`, …): one the page was written with stays until the
    // visitor picks one, and comes back when they let it go.
    const own = (this.#authored.prefs ??= {});
    for (const attr of Object.values(ATTRS)) if (!(attr in own)) own[attr] = root.getAttribute(attr);
    this.#apply();
    addEventListener('storage', this.#onStorage);
    controllers().add(this.#follow);
  }

  /**
   * Another tab saved a choice, removed it, or cleared the storage (an event without a key): this one follows, back
   * to the page's own defaults when nothing is saved any more, and tells its subscribers once.
   */
  #onStorage = (e: StorageEvent) => {
    if (e.key === null ? e.storageArea !== localStorage : e.key !== THEME_STORAGE_KEY) return;
    this.#state = ThemeController.read();
    this.#apply();
    this.#emit();
  };
  /** Another controller of this page saved a choice: this one shows it too. */
  #follow: Listener = (state) => {
    this.#state = state.tune ? { ...state, tune: { ...state.tune } } : { ...state };
    this.#apply();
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

  static read(): ThemeState {
    try {
      const raw = savedTheme();
      const tok = (v: unknown) => (typeof v === 'string' && TOKEN.test(v) ? v : null);
      const { mode, mobile } = raw;
      return {
        mode: mode === 'light' || mode === 'dark' ? mode : 'system',
        theme: tok(raw['theme']),
        ...prefs((k) => tok(raw[k])),
        mobile: mobile === 'native' || mobile === 'web' ? mobile : null,
        tune: cleanTune(raw['tune']),
      };
    } catch {
      return { mode: 'system', theme: null };
    }
  }

  /** The saved choices, as a copy: changing it (a draft in an editor) changes nothing until it is given to `set()`. */
  get state(): ThemeState {
    const { tune } = this.#state;
    return tune ? { ...this.#state, tune: { ...tune } } : { ...this.#state };
  }

  /** Resolved scheme currently shown. */
  get resolvedMode(): 'light' | 'dark' {
    if (this.#state.mode !== 'system') return this.#state.mode;
    const mode = this.#authored.prefs?.['data-mode'];
    if (mode === 'light' || mode === 'dark') return mode;
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  subscribe(fn: Listener): () => void {
    this.#listeners.add(fn);
    fn(this.state);
    return () => this.#listeners.delete(fn);
  }

  async set(next: Partial<ThemeState>, origin?: { x: number; y: number }): Promise<void> {
    // Subscribers hear about a change only once it is applied: inside a view transition the update runs later, in
    // the transition's callback, and listeners read resolvedMode then.
    const update = () => {
      this.#state = { ...this.#state, ...next };
      if ('tune' in next) this.#state.tune = cleanTune(next.tune);
      try { localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(this.#state)); } catch { /* storage full or blocked: apply anyway */ }
      this.#apply();
      this.#emit();
      for (const follow of controllers()) if (follow !== this.#follow) follow(this.state);
    };
    type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
    // Only colour changes (mode, theme) are animated; every other preference applies at once, in this call.
    const changes = (k: 'mode' | 'theme') => k in next && next[k] !== this.#state[k];
    const recolour = changes('mode') || changes('theme');
    const kind = (next.transition ?? this.#state.transition ?? (origin ? 'circle' : 'fade')) as ThemeTransition;
    if (recolour && kind !== 'none' && doc.startViewTransition && (THEME_TRANSITIONS as readonly string[]).includes(kind)
      && !reducedMotion(this.#root) && motionScale(this.#root) > 0) {
      // The whole page changes as one picture: no part of it (a header with its own view-transition-name) moves on
      // its own, and the new picture is taken with the new colours in place. Colour transitions on the page and in
      // shadow roots would otherwise be caught at their first frame, the old text colour on the new background,
      // which reads as missing text and empty boxes until the reveal ends.
      const root = document.documentElement;
      root.setAttribute('data-pm-recolour', kind);
      const vt = doc.startViewTransition(() => {
        update();
        // Styles of the whole page, shadow roots included, brought up to date (layout forces them), then any colour
        // transition that started anyway (inside shadow roots) jumped to its end.
        void document.body.offsetHeight;
        for (const a of document.getAnimations()) if (a.constructor.name === 'CSSTransition') a.finish();
      });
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
      update();
    }
  }

  /** Switch between light and dark in one step: sets the opposite of what is shown now. For a two-state button. */
  flip(origin?: { x: number; y: number }) {
    return this.set({ mode: this.resolvedMode === 'dark' ? 'light' : 'dark' }, origin);
  }

  /** Cycle system → light → dark. For a three-way control; use `flip()` for a two-state button. */
  toggle(origin?: { x: number; y: number }) {
    // MODES in a ring: light → dark → system → light.
    return this.set({ mode: MODES[(MODES.indexOf(this.#state.mode) + 1) % MODES.length] ?? 'system' }, origin);
  }

  /**
   * Forget every saved preference: back to system mode, the theme's defaults, and what the page itself was written
   * with (`<html mobile>`, a style control set inline).
   */
  reset(origin?: { x: number; y: number }) {
    return this.set({ mode: 'system', theme: null, ...prefs(() => null), mobile: null, tune: null }, origin);
  }

  /**
   * Change single style controls and keep the others: `tune({ '--pm-shadow-depth': 1.5 })`. `null` puts a control
   * back to what the theme says. Values are numbers in the control's own unit (degrees, pixels, percent, or times).
   */
  tune(values: TuneInput) {
    const next: Record<string, unknown> = { ...this.#state.tune };
    for (const [token, value] of Object.entries(values)) {
      if (value === null) delete next[token]; else next[token] = value;
    }
    return this.set({ tune: cleanTune(next) });
  }

  #apply() {
    // Attribute observers also run for a write of the same value. A slider should touch only its token.
    const write = (name: string, value: string | null) => {
      if (this.#root.getAttribute(name) === value) return;
      if (value === null) this.#root.removeAttribute(name); else this.#root.setAttribute(name, value);
    };
    for (const [key, attr] of Object.entries(ATTRS)) {
      const value = this.#state[key as keyof typeof ATTRS];
      write(attr, value && !(key === 'mode' && value === 'system') ? value : this.#authored.prefs?.[attr] ?? null);
    }
    // `mobile` is the visitor's when they chose; otherwise what the page was written with, or without.
    const m = this.#state.mobile === 'native' ? '' : this.#state.mobile === 'web' ? 'false' : this.#authored.mobile ?? null;
    write('mobile', m);
    // Style controls: one written here goes back to what the page had inline (a value, or nothing) when it is let
    // go. The others are never touched, so a page's own inline values stay.
    const tune = this.#state.tune ?? {};
    const was = this.#authored.tune;
    const style = this.#root.style;
    for (const { token } of PARAMS) {
      const value = tune[token];
      if (value !== undefined) {
        if (!(token in was)) was[token] = style.getPropertyValue(token);
        if (style.getPropertyValue(token) !== value) style.setProperty(token, value);
      } else if (token in was) {
        const before = was[token];
        delete was[token];
        if (before) style.setProperty(token, before); else style.removeProperty(token);
      }
    }
  }

  #emit() {
    for (const fn of this.#listeners) fn(this.state);
  }
}
