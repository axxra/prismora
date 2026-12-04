import { buildThemeCss } from './build';
import type { Density, RadiusPreset } from '@prismora/tokens';
import type { MotionLevel, ThemeConfig } from './config';
import { STYLE_CONTROLS, cleanTune } from './controls';
import type { Surface } from './surfaces';

export type ModePreference = 'system' | 'light' | 'dark';

/** The values the system has (offered by the editor), or a name of your own: the root attribute takes any short token. */
type Known<T extends string> = T | (string & {});

export interface ThemeState {
  mode: ModePreference;
  /** Named theme (`data-theme`), or null for the default. */
  theme: string | null;
  /** Saved visual preferences, applied as `data-*` on the root (null = the theme's default). */
  surface?: Known<Surface> | null;
  radius?: Known<RadiusPreset> | null;
  density?: Known<Density> | null;
  motion?: Known<MotionLevel> | null;
  /** Font pairing id (`data-font`), e.g. inter, editorial, system. Load its fonts with @prismora/fonts. */
  font?: string | null;
  /** Root text size: sm (93.75%), md, lg (112.5%), xl (125%). Every rem-based token scales with it. */
  textSize?: Known<'sm' | 'md' | 'lg' | 'xl'> | null;
  /** Phone UI: 'native' sets the `mobile` attribute (bottom sheets, swipe, tab bar); 'web' keeps responsive web. */
  mobile?: 'native' | 'web' | null;
  /**
   * Fine-tuning of the style controls (STYLE_CONTROLS): custom property → value, for example
   * `{ '--pm-shadow-depth': '1.5', '--pm-light-angle': '315deg' }`. Written as inline custom properties on the
   * root. Anything that is not a control, or not a number in its range, is dropped. `tune()` changes single ones.
   */
  tune?: Record<string, string> | null;
}

const STORAGE_KEY = 'pm-theme';
/** Preference → root attribute. */
const PREFS = { font: 'data-font', surface: 'data-surface', radius: 'data-radius', density: 'data-density', motion: 'data-motion', textSize: 'data-text-size' } as const;
const TOKEN = /^[a-z0-9-]{1,32}$/;
type Pref = keyof typeof PREFS;
/** One value for every preference of PREFS, so reading and resetting cannot leave one out. */
const prefs = (value: (key: Pref) => string | null) => Object.fromEntries((Object.keys(PREFS) as Pref[]).map((k) => [k, value(k)])) as Record<Pref, string | null>;

/**
 * Inline this in <head> before any stylesheet to apply the saved mode/theme before first paint
 * (prevents a flash of the wrong theme). Framework-agnostic string; safe for SSR templates.
 */
export const noFlashScript = `(()=>{try{var s=JSON.parse(localStorage.getItem('${STORAGE_KEY}')||'{}'),d=document.documentElement,ok=function(v){return typeof v==='string'&&/^[a-z0-9-]{1,32}$/.test(v)},p=${JSON.stringify(PREFS)};if(s.mode==='light'||s.mode==='dark')d.dataset.mode=s.mode;if(ok(s.theme))d.dataset.theme=s.theme;for(var k in p)if(ok(s[k]))d.setAttribute(p[k],s[k]);if(s.mobile==='native')d.setAttribute('mobile','');else if(s.mobile==='web')d.setAttribute('mobile','false');var t=s.tune;if(t&&typeof t==='object')for(var n in t)if(/^--pm-[a-z-]{1,40}$/.test(n)&&typeof t[n]==='string'&&/^-?\\d{1,4}(\\.\\d{1,3})?(deg|px|%)?$/.test(t[n]))d.style.setProperty(n,t[n]);}catch(e){}})();`;

/** Inject (or replace) a runtime-generated theme stylesheet. Returns the CSS. */
export function createTheme(config: ThemeConfig, target: Document | ShadowRoot = document): string {
  const cssText = buildThemeCss(config);
  const id = 'pm-runtime-theme';
  if ('adoptedStyleSheets' in target && typeof CSSStyleSheet !== 'undefined' && 'replaceSync' in CSSStyleSheet.prototype) {
    const holder = target as (Document | ShadowRoot) & { __pmSheet?: CSSStyleSheet };
    if (!holder.__pmSheet) {
      holder.__pmSheet = new CSSStyleSheet();
      target.adoptedStyleSheets = [...target.adoptedStyleSheets, holder.__pmSheet];
    }
    holder.__pmSheet.replaceSync(cssText);
  } else {
    const doc = target instanceof Document ? target : target.ownerDocument;
    let el = doc.getElementById(id) as HTMLStyleElement | null;
    if (!el) {
      el = doc.createElement('style');
      el.id = id;
      doc.head.append(el);
    }
    el.textContent = cssText;
  }
  return cssText;
}

type Listener = (state: ThemeState) => void;

/**
 * Mode/theme controller: persists to localStorage, syncs across tabs, and animates
 * the switch with a circular View Transition reveal when motion is allowed.
 */
export class ThemeController {
  #state: ThemeState;
  #listeners = new Set<Listener>();
  #root: HTMLElement;
  /** The page's own `mobile` attribute before any saved choice (restored on reset). */
  #pageMobile: string | null | undefined;
  /** The style controls this controller (or the no-flash script) wrote on the root. */
  #tuned: Set<string>;

  constructor(root: HTMLElement = document.documentElement) {
    this.#root = root;
    this.#state = ThemeController.read();
    this.#tuned = new Set(Object.keys(this.#state.tune ?? {}));
    this.#apply();
    addEventListener('storage', (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY) return;
      this.#state = ThemeController.read();
      this.#apply();
      this.#emit();
    });
  }

  static read(): ThemeState {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<ThemeState>;
      const tok = (v: unknown) => (typeof v === 'string' && TOKEN.test(v) ? v : null);
      return {
        mode: raw.mode === 'light' || raw.mode === 'dark' ? raw.mode : 'system',
        theme: tok(raw.theme),
        ...prefs((k) => tok(raw[k])),
        mobile: raw.mobile === 'native' || raw.mobile === 'web' ? raw.mobile : null,
        tune: cleanTune(raw.tune),
      };
    } catch {
      return { mode: 'system', theme: null };
    }
  }

  get state(): ThemeState {
    return { ...this.#state };
  }

  /** Resolved scheme currently shown. */
  get resolvedMode(): 'light' | 'dark' {
    if (this.#state.mode !== 'system') return this.#state.mode;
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
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.#state)); } catch { /* storage full or blocked: apply anyway */ }
      this.#apply();
      this.#emit();
    };
    type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
    const doc = document as Document & { startViewTransition?: (cb: () => void) => VT };
    const motionOk =
      !matchMedia('(prefers-reduced-motion: reduce)').matches &&
      !['none', 'reduced'].includes(this.#root.closest('[data-motion]')?.getAttribute('data-motion') ?? '');
    // Only colour changes (mode, theme) get the cross-fade / circular reveal; layout preferences apply instantly.
    const recolour = ('mode' in next && next.mode !== this.#state.mode) || ('theme' in next && next.theme !== this.#state.theme);
    if (doc.startViewTransition && motionOk && recolour) {
      const vt = doc.startViewTransition(update);
      // A newer change can cut a transition short; that is expected, not an error.
      const quiet = () => {};
      vt.finished.catch(quiet);
      vt.updateCallbackDone.catch(quiet);
      vt.ready.catch(quiet);
      // `await set(…)` resolves once the new state is applied.
      await vt.updateCallbackDone.catch(quiet);
      if (origin) {
        try { await vt.ready; } catch { return; }
        const r = Math.hypot(Math.max(origin.x, innerWidth - origin.x), Math.max(origin.y, innerHeight - origin.y));
        document.documentElement.animate(
          { clipPath: [`circle(0 at ${origin.x}px ${origin.y}px)`, `circle(${r}px at ${origin.x}px ${origin.y}px)`] },
          { duration: 450, easing: 'cubic-bezier(0.2, 0, 0, 1)', pseudoElement: '::view-transition-new(root)' },
        );
      }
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
    const order: ModePreference[] = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(this.#state.mode) + 1) % order.length] as ModePreference;
    return this.set({ mode: next }, origin);
  }

  /** Forget every saved preference (back to system mode and the theme's defaults). */
  reset(origin?: { x: number; y: number }) {
    return this.set({ mode: 'system', theme: null, ...prefs(() => null), mobile: null, tune: null }, origin);
  }

  /**
   * Change single style controls and keep the others: `tune({ '--pm-shadow-depth': 1.5 })`. `null` puts a control
   * back to what the theme says. Values are numbers in the control's own unit (degrees, pixels, percent, or times).
   */
  tune(values: Record<string, number | string | null>) {
    const next: Record<string, unknown> = { ...this.#state.tune };
    for (const [token, value] of Object.entries(values)) {
      if (value === null) delete next[token]; else next[token] = value;
    }
    return this.set({ tune: next as Record<string, string> });
  }

  #apply() {
    const { mode, theme } = this.#state;
    if (mode === 'system') delete this.#root.dataset.mode;
    else this.#root.dataset.mode = mode;
    if (theme) this.#root.dataset.theme = theme;
    else delete this.#root.dataset.theme;
    for (const [k, attr] of Object.entries(PREFS)) {
      const v = this.#state[k as Pref];
      if (v) this.#root.setAttribute(attr, v); else this.#root.removeAttribute(attr);
    }
    // Only touch `mobile` when the user chose; otherwise the page's own markup decides.
    if (this.#pageMobile === undefined) this.#pageMobile = this.#state.mobile ? null : this.#root.getAttribute('mobile');
    const m = this.#state.mobile === 'native' ? '' : this.#state.mobile === 'web' ? 'false' : this.#pageMobile;
    if (m === null) this.#root.removeAttribute('mobile'); else this.#root.setAttribute('mobile', m);
    // Style controls: only the ones written here are taken off again, so a page's own inline values stay.
    const tune = this.#state.tune ?? {};
    for (const { token } of STYLE_CONTROLS) {
      const value = tune[token];
      if (value !== undefined) { this.#root.style.setProperty(token, value); this.#tuned.add(token); }
      else if (this.#tuned.delete(token)) this.#root.style.removeProperty(token);
    }
  }

  #emit() {
    for (const fn of this.#listeners) fn(this.state);
  }
}
