/**
 * Helpers for pages that run like an app: installed to the home screen, in a Capacitor or Cordova shell, or as a
 * Trusted Web Activity. No Lit and nothing happens on import; every function is safe during server rendering and
 * does nothing where the browser lacks the feature.
 */
import { reducedMotion } from './reduced-motion';
import { setMobile } from './sheet';

type Off = () => void;
const noop: Off = () => {};
const STANDALONE = '(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)';

/** The page runs as an installed app (home screen, Trusted Web Activity) or inside a native shell such as Capacitor. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const w: Window & { Capacitor?: { isNativePlatform?: (() => boolean) | undefined }; cordova?: unknown } = window;
  if (w.Capacitor?.isNativePlatform?.() || w.cordova) return true;
  const nav: Navigator & { standalone?: boolean | undefined } = navigator;
  if (nav.standalone) return true; // iOS home screen
  return typeof matchMedia === 'function' && matchMedia(STANDALONE).matches;
}

export type NativeWhen = 'standalone' | 'touch' | 'always';

/**
 * Turn native app layouts on by rule, and keep following it: `standalone` (default) when the page is installed or
 * in a native shell, `touch` on any device whose main pointer is a finger, `always` everywhere.
 * Returns a function that stops following (the mode stays as it is).
 */
export function autoNative(when: NativeWhen = 'standalone'): Off {
  if (typeof window === 'undefined' || typeof matchMedia !== 'function') return noop;
  if (when === 'always') { setMobile(true); return noop; }
  const query = matchMedia(when === 'touch' ? '(pointer: coarse)' : STANDALONE);
  const run = () => setMobile(when === 'touch' ? query.matches : isStandalone());
  run();
  query.addEventListener('change', run);
  return () => query.removeEventListener('change', run);
}

export type Haptic = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';
const PATTERNS: Record<Haptic, number | number[]> = { light: 10, medium: 20, heavy: 35, success: [12, 60, 18], warning: [20, 80, 20], error: [30, 60, 30, 60, 30] };

/**
 * A short vibration as touch feedback. Returns false where there is none (iOS Safari, desktops, or when the person
 * asked for reduced motion), so never rely on it alone.
 */
export function haptic(kind: Haptic = 'light'): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  if (reducedMotion()) return false;
  try { return navigator.vibrate(PATTERNS[kind]); } catch { return false; }
}

/**
 * Keep `<meta name="theme-color">` equal to a colour of the theme, so the browser or system bar around the page
 * matches it in light and dark mode and after a theme change. `token` is a custom property read from `<html>`.
 */
export function syncThemeColor(token = '--pm-color-bg-canvas'): Off {
  if (typeof document === 'undefined') return noop;
  const root = document.documentElement;
  const there = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  const meta = there ?? document.createElement('meta');
  if (!there) { meta.name = 'theme-color'; document.head.append(meta); }
  // A probe resolves the token to a colour the browser can use (tokens may be oklch(), light-dark() or color-mix()).
  const probe = document.createElement('span');
  probe.style.cssText = `position:absolute;inline-size:0;block-size:0;visibility:hidden;background-color:var(${token})`;
  const run = () => {
    root.append(probe);
    const color = getComputedStyle(probe).backgroundColor;
    probe.remove();
    if (color && meta.content !== color) meta.content = color;
  };
  run();
  const seen = new MutationObserver(run);
  seen.observe(root, { attributes: true, attributeFilter: ['data-mode', 'data-theme', 'class', 'style'] });
  const dark = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : undefined;
  dark?.addEventListener('change', run);
  return () => { seen.disconnect(); dark?.removeEventListener('change', run); if (!there) meta.remove(); };
}

/**
 * Publish the height of the on-screen keyboard as `--pm-keyboard-inset` on `<html>`, so bars pinned to the bottom
 * (`.pm-action-bar`, a chat composer) rise above it. Browsers that resize the page for the keyboard report 0.
 */
export function trackKeyboard(): Off {
  const view = typeof window === 'undefined' ? undefined : window.visualViewport;
  if (!view) return noop;
  const root = document.documentElement;
  const run = () => {
    const inset = Math.max(0, Math.round(window.innerHeight - view.height - view.offsetTop));
    // Small differences are browser toolbars, not a keyboard.
    if (inset > 80) root.style.setProperty('--pm-keyboard-inset', `${inset}px`);
    else root.style.removeProperty('--pm-keyboard-inset');
  };
  run();
  view.addEventListener('resize', run);
  view.addEventListener('scroll', run);
  return () => { view.removeEventListener('resize', run); view.removeEventListener('scroll', run); root.style.removeProperty('--pm-keyboard-inset'); };
}

/**
 * Handle "back" the way the platform asks for it: the Android back button or gesture and Esc (CloseWatcher), or Esc
 * alone where CloseWatcher is missing. Use it for your own full-screen views; Prismora's dialogs, drawers and sheets
 * already close this way. Returns a function that stops listening.
 */
export function onBack(handler: () => void): Off {
  if (typeof window === 'undefined') return noop;
  const page: Window & { CloseWatcher?: new () => { onclose: (() => void) | null; destroy(): void } } = window;
  const Watcher = page.CloseWatcher;
  if (Watcher) {
    let active = true;
    let watcher: InstanceType<typeof Watcher> | undefined;
    // A watcher is used up by one close request: make the next one after each.
    const arm = () => {
      try { watcher = new Watcher(); } catch { watcher = undefined; return; }
      watcher.onclose = () => { handler(); if (active) arm(); };
    };
    arm();
    if (watcher) return () => { active = false; watcher?.destroy(); };
  }
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) handler(); };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}
